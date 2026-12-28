# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2"]
# ///
"""Makes the decks of a wide bridge one carriageway: an addition for a world, made from the world's own files (no bake inputs needed).

decks.py lays one deck per mapped way. Where the two directions of a road, a ramp and a slip road share one bridge, they overlap at
heights that differ by up to 1.4 m, and each deck's parapet stands in the lanes of its neighbour. For the bridges of the job this tool

  1. finds one height for every place of the carriageway: level across, bent as little as possible along the road, as it was where it
     meets the ground; and moves decks, marks, parapets, soffits and the upper ends of the piers there, drawn and solid;
  2. takes away what stands up inside the carriageway: inner parapets, rails, loose plates, lane marks of a deck that lies under another,
     and the remains of a house below that reached through (windows are copies: a passage does not cut them);
  3. sets a guard rail between the two directions, smooth and solid like those of the motorways (docs/dev/motorway.md).

  uv run tools/bake/full_area/one_deck.py --world <world> --job regions/<id>/tools/one_deck.json --out <addition>

Writes the squares it changed as an addition for tools/mix_world.py, with FILES.txt (file, bytes, md5, md5 of the file it replaces)
and report.json. Never writes into the world.
"""
import argparse
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi
from scipy import sparse
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
from shapely.geometry import LineString


CELL = 0.5
SCRAP = 40.0  # m2: a smaller piece of asphalt is a plate laid over a step
FLAT = ("road_", "drive_", "mark", "path_", "pave_", "gutter")
SINK = 0.012  # a deck lies this much lower where another one covers it
W = [(0.75, 0.0), (0.68, 0.08), (0.60, 0.01), (0.52, 0.08), (0.44, 0.0)]  # a guard rail: height, metres before the posts (motorway/roadside/rails.py)
APART = 0.07  # its two rails stand this far from the middle
END = 10.0  # metres in which it goes down into the road at a free end


def md5(b):
    return hashlib.md5(b).hexdigest()


# ------------------------------------------------------------ files
TYPES = {5120: "<i1", 5121: "<u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(raw):
    """→ [name, kind, triangles, {attribute: (values per corner, accessor head)}], and the file's head."""
    n = struct.unpack_from("<I", raw, 12)[0]
    g, start = json.loads(raw[20 : 20 + n]), 28 + n

    def acc(i):
        a = g["accessors"][i]
        v = g["bufferViews"][a["bufferView"]]
        t, k = np.dtype(TYPES[a["componentType"]]), SIZES[a["type"]]
        return np.ndarray((a["count"], k), t, raw, start + v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride") or t.itemsize * k, t.itemsize)).copy()

    parts = []
    for node in g["nodes"]:
        assert not {"matrix", "translation", "rotation", "scale"} & set(node), "a node with a pose of its own"
        for p in g["meshes"][node["mesh"]]["primitives"]:
            parts.append({"node": node, "material": p["material"], "at": {k: (acc(i), g["accessors"][i]) for k, i in p["attributes"].items()}, "tri": acc(p["indices"])[:, 0].astype(np.int64).reshape(-1, 3)})
    return g, parts


def write_glb(g, parts):
    """The same file with other corners and triangles; a part without triangles is left out."""
    out = {k: v for k, v in g.items() if k not in ("nodes", "meshes", "accessors", "bufferViews", "buffers", "scenes")}
    out |= {"nodes": [], "meshes": [], "accessors": [], "bufferViews": [], "scenes": [{**g["scenes"][0], "nodes": []}]}
    blob = bytearray()

    def put(a, head, target):
        blob.extend(b"\0" * (-len(blob) % 4))
        view = {"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, "target": target}
        if target == 34962:
            view["byteStride"] = a.dtype.itemsize * a.shape[1]
        blob.extend(a.tobytes())
        out["bufferViews"].append(view)
        out["accessors"].append({**head, "bufferView": len(out["bufferViews"]) - 1, "count": len(a)})
        return len(out["accessors"]) - 1

    for p in parts:
        if not len(p["tri"]):
            continue
        used, tri = np.unique(p["tri"], return_inverse=True)
        at = {}
        for k, (v, head) in p["at"].items():
            head = {q: w for q, w in head.items() if q in ("componentType", "type", "normalized")}
            v = v[used]
            if k == "POSITION":
                head |= {"min": v.min(0).tolist(), "max": v.max(0).tolist()}
            at[k] = put(v, head, 34962)
        big = len(used) > 65535
        i = put(tri.reshape(-1, 1).astype("<u4" if big else "<u2"), {"componentType": 5125 if big else 5123, "type": "SCALAR"}, 34963)
        out["scenes"][0]["nodes"].append(len(out["nodes"]))
        out["nodes"].append({**p["node"], "mesh": len(out["meshes"])})
        out["meshes"].append({"name": p["node"].get("name", ""), "primitives": [{"attributes": at, "indices": i, "material": p["material"]}]})
    blob.extend(b"\0" * (-len(blob) % 4))
    out["buffers"] = [{"byteLength": len(blob)}]
    js = json.dumps(out, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    return struct.pack("<4sIIII", b"glTF", 2, 28 + len(js) + len(blob), len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob)


def read_solid(raw):
    nv, nt = struct.unpack_from("<II", raw)
    return np.frombuffer(raw, "<f4", nv * 3, 8).reshape(-1, 3).copy(), np.frombuffer(raw, "<u4", nt * 3, 8 + nv * 12).reshape(-1, 3).astype(np.int64)


def write_solid(P, T):
    used, tri = np.unique(T, return_inverse=True)
    return struct.pack("<II", len(used), len(T)) + P[used].astype("<f4").tobytes() + tri.astype("<u4").tobytes()


def pieces(P, tri):
    """Number of the connected piece of each triangle (corners at one place count as one)."""
    _, i = np.unique(np.round(P * 500).astype(np.int64), axis=0, return_inverse=True)
    i = i.reshape(-1)[tri]
    n = int(i.max()) + 1 if len(i) else 0
    g = sparse.coo_matrix((np.ones(2 * len(i)), (np.r_[i[:, 0], i[:, 1]], np.r_[i[:, 1], i[:, 2]])), (n, n))
    return connected_components(g, False)[1][i[:, 0]]


def area(T):
    a, b = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    return np.abs(a[:, 0] * b[:, 2] - a[:, 2] * b[:, 0]) / 2


# ------------------------------------------------------------ pictures of heights
class Grid:
    def __init__(self, box):
        self.x0, self.z0 = box[0], box[1]
        self.nx, self.nz = int(np.ceil((box[2] - box[0]) / CELL)), int(np.ceil((box[3] - box[1]) / CELL))

    def paint(self, T, pick=np.fmax):
        G = np.full((self.nz, self.nx), np.nan)
        for t in T:
            a, b, c = t[:, [0, 2]]
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-6:
                continue
            i0, j0 = np.maximum(((t[:, [0, 2]].min(0) - (self.x0, self.z0)) / CELL - 0.5).astype(int), 0)
            i1, j1 = ((t[:, [0, 2]].max(0) - (self.x0, self.z0)) / CELL - 0.5).astype(int) + 1
            i1, j1 = min(i1, self.nx - 1), min(j1, self.nz - 1)
            if i1 < i0 or j1 < j0:
                continue
            X, Z = np.meshgrid(self.x0 + (np.arange(i0, i1 + 1) + 0.5) * CELL, self.z0 + (np.arange(j0, j1 + 1) + 0.5) * CELL)
            u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Z - a[1])) / d
            v = ((b[0] - a[0]) * (Z - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
            m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
            y = t[0, 1] * (1 - u - v) + t[1, 1] * u + t[2, 1] * v
            s = G[j0 : j1 + 1, i0 : i1 + 1]
            s[m] = pick(s[m], y[m])
        return G

    def cell(self, x, z):
        return np.clip(((z - self.z0) / CELL).astype(int), 0, self.nz - 1), np.clip(((x - self.x0) / CELL).astype(int), 0, self.nx - 1)

    def at(self, G, x, z):
        """Between the middles of the cells; G has no gaps."""
        return ndi.map_coordinates(G, [(z - self.z0) / CELL - 0.5, (x - self.x0) / CELL - 0.5], order=1, mode="nearest")

    def middle(self, j, i):
        return self.x0 + (i + 0.5) * CELL, self.z0 + (j + 0.5) * CELL


def spread(G, reach=10.0):
    """Fills round a sheet with its nearest height; also metres to the sheet."""
    d, (j, i) = ndi.distance_transform_edt(~np.isfinite(G), return_indices=True)
    return G[j, i], d * CELL


def level(mean, slope, ux, uz, fixed):
    """One height per cell: E = (F - mean)² + across (slope as it was within the decks, no step) + along (little bend)."""
    here = np.isfinite(mean)
    n = int(here.sum())
    num = np.full(here.shape, -1)
    num[here] = np.arange(n)
    J, I = np.nonzero(here)
    ux, uz = ux[here], uz[here]
    rows, cols, vals, rhs, m = [], [], [], [], 0

    def sample(dx, dz):
        """The cell nearest to a step away: its number, -1 outside."""
        j, i = J + np.rint(dz / CELL).astype(int), I + np.rint(dx / CELL).astype(int)
        ok = (j >= 0) & (i >= 0) & (j < here.shape[0]) & (i < here.shape[1])
        out = np.full(n, -1)
        out[ok] = num[j[ok], i[ok]]
        return out

    def add(ids, weights, value, w):
        nonlocal m
        k = len(value)
        for a, b in zip(ids, weights):
            rows.append(m + np.arange(k)), cols.append(a), vals.append(np.full(k, b) * w)
        rhs.append(value * w)
        m += k

    me = np.arange(n)
    add([me], [1.0], mean[here], np.where(fixed[here], 300.0, 1.0))
    for r in (0.5, 1.5):  # across: neighbours that touch, and a longer arm that reaches over a seam
        q = sample(-uz * r, ux * r)
        ok = q >= 0
        j, i = J[ok], I[ok]
        dx, dz = (I[q[ok]] - i) * CELL, (J[q[ok]] - j) * CELL
        add([q[ok], me[ok]], [1.0, -1.0], slope[0][here][ok] * dx + slope[1][here][ok] * dz, 45.0 / max(r, 0.5) * np.ones(ok.sum()))
    for r, w in ((3.0, 20.0), (8.0, 8.0)):
        a, b = sample(ux * r, uz * r), sample(-ux * r, -uz * r)
        ok = (a >= 0) & (b >= 0)
        add([a[ok], b[ok], me[ok]], [1.0, 1.0, -2.0], np.zeros(ok.sum()), w * np.ones(ok.sum()))
    for dx, dz in ((CELL, 0), (0, CELL)):  # no cell on its own
        a, b = sample(dx, dz), sample(-dx, -dz)
        ok = (a >= 0) & (b >= 0)
        add([a[ok], b[ok], me[ok]], [1.0, 1.0, -2.0], np.zeros(ok.sum()), 20.0 * np.ones(ok.sum()))
    A = sparse.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (m, n))
    F = np.full(here.shape, np.nan)
    F[here] = spsolve((A.T @ A).tocsc(), A.T @ np.concatenate(rhs))
    return F


# ------------------------------------------------------------ the two directions
def lanes(r):
    k = r.get("lanes") or 2
    return k * min(r["width"] / k, 3.6) / 2


def middle(roads, along, widest=6.0):
    """The line between the lanes of the ways `along` and of those that come the other way on their left: pieces of points, one per metre."""
    out, run = [], []
    for way in along:
        for r, l in roads.get(way, []):
            for s in np.arange(0.5, l.length, 1.0):
                p = np.array(l.interpolate(s).coords[0])
                d = np.array(l.interpolate(min(s + 1, l.length)).coords[0]) - np.array(l.interpolate(max(s - 1, 0)).coords[0])
                d /= np.hypot(*d)
                n = np.array([d[1], -d[0]])
                ray, best = LineString([p + n * 0.5, p + n * 22]), None
                for many in roads.values():
                    for r2, l2 in many:
                        x = ray.intersection(l2) if r2.get("oneway") else None
                        for q in getattr(x, "geoms", [x]) if x is not None else ():
                            if q.is_empty or q.geom_type != "Point":
                                continue
                            t = l2.project(q)
                            e = np.array(l2.interpolate(min(t + 1, l2.length)).coords[0]) - np.array(l2.interpolate(max(t - 1, 0)).coords[0])
                            a, c = ray.project(q) + 0.5, float(e @ d) / np.hypot(*e)
                            if (r2.get("layer") or 0) != (r.get("layer") or 0) and c > -0.97:
                                continue  # a road that runs below
                            if best is None or a < best[0]:
                                best = a, c, r2
                a, b = lanes(r), best[0] - lanes(best[2]) if best else 99
                if best and best[1] < -0.8 and b - a < widest:
                    q = p + n * (a + b) / 2
                    if run and np.hypot(*(q - run[-1])) > 8:
                        out.append(run)
                        run = []
                    if not run or (q - run[-1]) @ d > 0.3:
                        run.append(q)
    out = [np.array(q) for q in out + [run] if len(q) > 20]
    done = []
    for q in out:
        s = np.r_[0, np.hypot(*np.diff(q, axis=0).T).cumsum()]
        t = np.arange(0, s[-1], 1.0)
        q = np.stack([np.interp(t, s, q[:, k]) for k in (0, 1)], 1)
        e = np.concatenate([2 * q[0] - q[1:25][::-1], q, 2 * q[-1] - q[-25:-1][::-1]])
        done.append(ndi.gaussian_filter1d(e, 6, axis=0)[24:-24])
    return done


def rail(q, y):
    """Two guard rails back to back along the points q (n, 2) at the heights y: drawn triangles with normal and uv, posts, solid runs."""
    s = np.r_[0, np.hypot(*np.diff(q, axis=0).T).cumsum()]
    d = np.gradient(q, axis=0)
    d /= np.hypot(*d.T)[:, None]
    e = np.clip(np.minimum(s, s[-1] - s) / END, 0, 1)
    sink = 0.85 * (1 - e * e * (3 - 2 * e))
    pos, nrm, uv, posts, solids = [], [], [], [], []
    for side in (-1, 1):
        n = np.stack([-d[:, 1], d[:, 0]], 1) * side
        N = np.stack([n[:, 0], 0 * s, n[:, 1]], 1)
        foot = np.stack([q[:, 0], y - sink, q[:, 1]], 1) + N * APART
        L = [foot + [0, h, 0] + N * o for h, o in W]
        for a, b, up in zip(L[:-1], L[1:], (1, -1, 1, -1)):
            f = N + [0, 0.8 * up, 0]
            f = f / np.linalg.norm(f, axis=1)[:, None]
            k = np.arange(len(s) - 1)
            P = np.concatenate([np.stack([a[k], b[k], a[k + 1]], 1), np.stack([a[k + 1], b[k], b[k + 1]], 1)])
            F = np.concatenate([np.stack([f[k], f[k], f[k + 1]], 1), np.stack([f[k + 1], f[k], f[k + 1]], 1)])
            A, B = np.stack([0 * s, s], 1), np.stack([0 * s + 0.1, s], 1)
            U = np.concatenate([np.stack([A[k], B[k], A[k + 1]], 1), np.stack([A[k + 1], B[k], B[k + 1]], 1)])
            turn = (np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]) * F.mean(1)).sum(1) < 0
            P[turn], F[turn], U[turn] = P[turn][:, ::-1], F[turn][:, ::-1], U[turn][:, ::-1]
            pos.append(P), nrm.append(F), uv.append(U)
        for a in np.arange(1.0 if side < 0 else 3.0, s[-1] - 0.5, 4.0):
            m = int(np.searchsorted(s, a))
            if sink[m] < 0.35:
                posts.append((*(q[m] + n[m] * (APART - 0.05)), float(y[m] - sink[m]), float(np.arctan2(*n[m]))))
        solids.append((foot, n))
    return np.concatenate(pos), np.concatenate(nrm), np.concatenate(uv), posts, solids


def square(x, z):
    return f"{int(x // 500)}_{int(z // 500)}"


def runs(foot, n):
    """The solid of a rail per square: [1 = begins here, 1 = ends here, then x, y, z, direction to the road x, z ...]; the squares share a point."""
    keep = np.unique(np.r_[np.arange(0, len(foot), 4), np.arange(min(12, len(foot))), np.arange(max(0, len(foot) - 12), len(foot))])
    f, n = foot[keep], n[keep]
    mid = (f[:-1] + f[1:]) / 2
    names = [square(p[0], p[2]) for p in mid]
    a = 0
    for b in range(1, len(names) + 1):
        if b == len(names) or names[b] != names[a]:
            line = [int(a == 0), int(b == len(names))]
            for p, v in zip(f[a : b + 1], n[a : b + 1]):
                line += [round(float(p[0]), 2), round(float(p[1]), 2), round(float(p[2]), 2), round(float(v[0]), 3), round(float(v[1]), 3)]
            yield names[a], line
            a = b


# ------------------------------------------------------------ one bridge
def height_file(world, t):
    f = world / "tiles" / t / "height.bin"
    return np.fromfile(f, "<f4").reshape(251, 251) if f.exists() else None


class Bridge:
    def __init__(self, world, job, files, changed, report):
        self.world, self.job, self.files, self.changed, self.report = world, job, files, changed, report
        x0, z0, x1, z1 = job["box"]
        self.G = Grid(job["box"])
        self.squares = [f"{i}_{j}" for i in range(x0 // 500, x1 // 500 + 1) for j in range(z0 // 500, z1 // 500 + 1) if (world / "bridges" / f"{i}_{j}" / "bridges.glb").exists()]
        self.lines = [np.array(u["line"], float) for u in json.loads((world / "bridges" / "crossings.json").read_text())["upperLines"] if u["structure"] in job["decks"]]
        self.roads = {}
        for i in range(x0 // 500, x1 // 500 + 1):
            for j in range(z0 // 500, z1 // 500 + 1):
                f = world / "tiles" / f"{i}_{j}" / "data.json"
                for r in json.loads(f.read_text())["roads"] if f.exists() else ():
                    l = LineString(np.reshape(r["line"], (-1, 2)))
                    if r["class"].startswith(("motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified")) and not r.get("tunnel") and l.length > 0.5:
                        self.roads.setdefault(r["id"], []).append((r, l))

        for many in self.roads.values():  # the pieces of a way, cut at the squares' edges, one behind the other
            for k in range(len(many)):
                ends = [l.coords[-1] for _, l in many[k:]]
                first = [min(np.hypot(l.coords[0][0] - e[0], l.coords[0][1] - e[1]) for e in ends) for _, l in many[k:]] if not k else [np.hypot(l.coords[0][0] - many[k - 1][1].coords[-1][0], l.coords[0][1] - many[k - 1][1].coords[-1][1]) for _, l in many[k:]]
                q = k + int(np.argmin(first) if k else np.argmax(first))
                many[k], many[q] = many[q], many[k]

    def glb(self, t):
        k = f"bridges/{t}/bridges.glb"
        if k not in self.files:
            self.files[k] = read_glb((self.world / k).read_bytes())
        return self.files[k]

    def solid(self, t):
        k = f"tiles/{t}/buildings_col.bin"
        if k not in self.files:
            self.files[k] = read_solid((self.world / k).read_bytes())
        return self.files[k]

    def ground(self, x, z):
        out = np.full(len(x), np.nan)
        for t in {square(a, b) for a, b in zip(x[::50], z[::50])}:
            h = height_file(self.world, t)
            if h is None:
                continue
            i, j = map(int, t.split("_"))
            u, v = (x - i * 500) / 2, (z - j * 500) / 2
            m = (u >= 0) & (v >= 0) & (u <= 250) & (v <= 250)
            out[m] = ndi.map_coordinates(h, [v[m], u[m]], order=1)
        return out

    def belongs(self, T):
        """Whether a piece of asphalt is part of one of the job's decks: near its line, at its height."""
        q = np.concatenate([T.mean(1), T.reshape(-1, 3)])[:: max(1, len(T) // 300)]
        d = np.full(len(q), 99.0)
        for l in self.lines:
            k = np.hypot(q[:, None, 0] - l[None, :, 0], q[:, None, 2] - l[None, :, 2])
            w = k.argmin(1)
            d = np.minimum(d, np.abs(q[:, 1] - l[w, 1]) + np.maximum(0, k.min(1) - 12))
        return np.median(d) < 1.6

    def run(self):
        G, rep = self.G, self.report
        sheets, self.scraps = [], []
        for t in self.squares:
            for p in self.glb(t)[1]:
                kind = p["node"]["extras"]["kind"]
                p["kind"], p["gone"] = kind, p.get("gone", np.zeros(len(p["tri"]), bool))
                if not kind.startswith(("road_", "drive_")) or not len(p["tri"]):
                    continue
                P = p["at"]["POSITION"][0].astype(float)
                c = pieces(P, p["tri"])
                p["piece"] = np.full(len(p["tri"]), -1)
                for q in np.unique(c):
                    m = c == q
                    T = P[p["tri"][m]]
                    mid = T.mean((0, 1))
                    if not (G.x0 < mid[0] < G.x0 + G.nx * CELL and G.z0 < mid[2] < G.z0 + G.nz * CELL):
                        continue
                    if area(T).sum() < SCRAP:
                        self.scraps.append((T, p, m, t))
                        continue
                    if not self.belongs(T):
                        continue
                    p["piece"][m] = len(sheets)
                    sheets.append({"T": T, "area": area(T).sum(), "tile": t})
        for s in sheets:
            s["old"] = G.paint(s["T"])
        cover = np.any([np.isfinite(s["old"]) for s in sheets], axis=0)
        plates = []
        for T, p, m, t in self.scraps:
            j, i = G.cell(T[:, :, 0].mean(1), T[:, :, 2].mean(1))
            if self.belongs(T):
                if cover[j, i].mean() > 0.5:
                    plates.append((T, p, m))
                else:  # the corner of a deck that a square's edge cut off
                    p["piece"][m] = len(sheets)
                    sheets.append({"T": T, "area": area(T).sum(), "tile": t, "old": G.paint(T)})
        self.scraps = plates
        # a ramp that turns round below the bridge stays as it is, and what runs on into it keeps its height there
        top = np.fmax.reduce([s["old"] for s in sheets])
        even = self.job.get("level", True)
        away = [k for k, s in enumerate(sheets) if np.nanmax(top - s["old"]) > 2.5] if even else []
        held = np.zeros((G.nz, G.nx), bool)
        for k in away:
            y, d = spread(sheets[k]["old"])
            for q, s in enumerate(sheets):
                if q not in away:
                    held |= (d < 4) & (np.abs(np.nan_to_num(s["old"], nan=99) - y) < 0.4)
        rep["left as they are"] = [[sheets[k]["tile"], round(float(sheets[k]["area"]))] for k in away]
        new = np.cumsum([k not in away for k in range(len(sheets))]) - 1
        for t in self.squares:
            for p in self.glb(t)[1]:
                if "piece" in p:
                    q = p["piece"]
                    p["piece"] = np.where((q >= 0) & ~np.isin(q, away), new[q], -1)
        sheets = [s for k, s in enumerate(sheets) if k not in away]
        order = sorted(range(len(sheets)), key=lambda k: -sheets[k]["area"])
        for rank, k in enumerate(order):
            sheets[k]["rank"] = rank
        total, count = np.zeros((G.nz, G.nx)), np.zeros((G.nz, G.nx), int)
        sx, sz, sn = np.zeros((G.nz, G.nx)), np.zeros((G.nz, G.nx)), np.zeros((G.nz, G.nx), int)
        low, high = np.full((G.nz, G.nx), np.inf), np.full((G.nz, G.nx), -np.inf)
        for s in sheets:
            y = s["old"]
            m = np.isfinite(y)
            total[m] += y[m]
            count += m
            low, high = np.fmin(low, y), np.fmax(high, y)
            gz, gx = np.gradient(y, CELL)
            g = np.isfinite(gx) & np.isfinite(gz)
            sx[g] += gx[g]
            sz[g] += gz[g]
            sn += g
        here = count > 0
        apart = np.where(here, high - low, 0)
        assert not even or apart.max() < 2.5, f"{self.job['name']}: one deck runs over another, {apart.max():.1f} m"
        loose = []
        for T, p, m in self.scraps:  # only those on these decks
            q = T.mean(1)
            j, i = G.cell(q[:, 0], q[:, 2])
            if np.median(np.min([np.where(np.isfinite(s["old"][j, i]), np.abs(s["old"][j, i] - q[:, 1]), 99) for s in sheets], axis=0)) < 0.6:
                p["gone"][m] = True
                loose.append(T)
        self.scraps = loose
        mean = np.where(here, total / np.maximum(count, 1), np.nan)
        # direction of the road at each cell: that of the nearest mapped line
        j, i = np.nonzero(here)
        x, z = G.middle(j, i)
        pts, dirs = [], []
        for many in self.roads.values():
            for r, l in many:
                s = np.arange(0, l.length, 2.0)
                if not len(s):
                    continue
                q = np.array([l.interpolate(v).coords[0] for v in s])
                e = np.array([l.interpolate(min(v + 2, l.length)).coords[0] for v in s]) - np.array([l.interpolate(max(v - 2, 0)).coords[0] for v in s])
                pts.append(q), dirs.append(e / np.hypot(*e.T)[:, None])
        from scipy.spatial import cKDTree
        k = cKDTree(np.concatenate(pts)).query(np.stack([x, z], 1), k=4)[1]
        e = np.concatenate(dirs)[k]
        e *= np.sign((e * e[:, :1]).sum(-1, keepdims=True)) + 1e-9
        e = e.sum(1)
        e /= np.hypot(*e.T)[:, None]
        ux, uz = np.zeros_like(mean), np.zeros_like(mean)
        ux[j, i], uz[j, i] = e.T
        ground = np.full_like(mean, np.nan)
        ground[j, i] = self.ground(x, z)
        fixed = here & (np.nan_to_num(mean - ground, nan=9) < 0.3) | here & held
        # the fall across as measured, without the seams between decks: smoothed, never more than 4 %
        w = ndi.gaussian_filter((sn > 0).astype(float), 6) + 1e-6
        slope = [np.clip(ndi.gaussian_filter(np.where(sn > 0, np.clip(a / np.maximum(sn, 1), -0.1, 0.1), 0), 6) / w, -0.1, 0.1) for a in (sx, sz)]
        across = np.clip(slope[0] * -uz + slope[1] * ux, -0.04, 0.04)
        along = slope[0] * ux + slope[1] * uz
        slope = [across * -uz + along * ux, across * ux + along * uz]
        F = level(mean, slope, ux, uz, fixed) if even else np.where(here, high, np.nan)
        if even:
            F = np.where(here & (F < ground + 0.03), np.maximum(F, np.minimum(ground + 0.03, high)), F)
        Fs, _ = spread(F)
        worst = np.nan_to_num(np.maximum(F - low, high - F))
        for _ in range(4):
            j, i = np.unravel_index(worst.argmax(), worst.shape)
            rep.setdefault("moved most at", []).append([round(float(v), 2) for v in (*G.middle(j, i), low[j, i], high[j, i], F[j, i], ground[j, i])])
            worst[max(0, j - 80) : j + 80, max(0, i - 80) : i + 80] = 0
        rep |= {"sheets": len(sheets), "plates taken away": len(self.scraps), "apart before": round(float(apart.max()), 2), "raised at most": round(float(np.nanmax(F - low)), 2), "lowered at most": round(float(np.nanmax(high - F)), 2)}
        for s in sheets:
            m = np.isfinite(s["old"])
            o, d = spread(s["old"])
            s["near"], s["far"] = o, d
            s["by"], _ = spread(np.where(m, F - s["old"], np.nan))
            s["inside"] = ndi.distance_transform_edt(m) * CELL
        self.F, self.Fs, self.sheets, self.here = F, Fs, sheets, here
        whole = ndi.binary_closing(np.pad(here, 8), iterations=2)[8:-8, 8:-8]
        self.patches(whole & ~here)
        self.inner = ndi.distance_transform_edt(whole) * CELL
        lines = [q for q in middle(self.roads, self.job["between"])] if self.job.get("between") else []
        if even:
            for t in self.squares:
                self.drawn(t)
                self.hard(t)
            self.houses()
        else:  # the decks stay as they are
            for s in sheets:
                s["by"][:] = 0
            self.fill = np.zeros((0, 3, 3))
            for k in ("moved most at", "holes closed, m2", "plates taken away", "raised at most", "lowered at most", "left as they are"):
                rep.pop(k)
        self.fill = np.concatenate([self.fill, self.lips()])
        self.lay()
        self.walls(lines)

    def lips(self):
        """A deck ends some centimetres over the road that goes on from it, which knocks a car at every bridge head: a short slope down to it."""
        out, n = [], 0
        for r, l in (v for many in self.roads.values() for v in many):
            at = np.arange(0, l.length, 0.25)
            if len(at) < 8:
                continue
            p = np.array([l.interpolate(v).coords[0] for v in at])
            j, i = self.G.cell(*p.T)
            on = self.here[j, i] & self.inside(np.stack([p[:, 0], p[:, 0], p[:, 1]], 1))
            for k in np.flatnonzero(on[1:] != on[:-1]):
                sign = 1 if on[k] else -1  # +1: the deck ends in the direction of the line
                a, b = max(0, k - 8), min(len(p) - 1, k + 8)
                d = (p[b] - p[a]) * sign
                d /= np.hypot(*d)
                side = np.array([-d[1], d[0]])
                rows = []
                for o in np.linspace(-1, 1, 11) * (r["width"] / 2 + 0.2):
                    q = p[k] + side * o + d * np.arange(-5, 5, 0.1)[:, None]
                    jj, ii = self.G.cell(*q.T)
                    m = self.here[jj, ii]
                    if not m.any() or m[-1]:
                        rows.append(None)
                        continue
                    e = q[np.flatnonzero(m)[-1]] - d * 0.35  # begins on the deck
                    y = float(self.G.at(self.Fs, e[:1], e[1:]).item())
                    s = np.linspace(0, 1, 7)
                    g0 = float(self.ground(*(e + d)[:, None]).item())
                    h = y - g0
                    if not 0.02 < h < 0.3:
                        rows.append(None)
                        continue
                    c = e + d * (s * max(4.0, h / 0.025))[:, None]
                    g = self.ground(*c.T)
                    rows.append(np.stack([c[:, 0], np.maximum(g + 0.012, y + 0.004 - h * s) if np.isfinite(g).all() else y - h * s, c[:, 1]], 1))
                n += any(v is not None for v in rows)
                for u, v in zip(rows[:-1], rows[1:]):
                    if u is None or v is None:
                        continue
                    for a_ in range(6):
                        out += [np.array([u[a_], v[a_], u[a_ + 1]]), np.array([u[a_ + 1], v[a_], v[a_ + 1]])]
        T = np.array(out) if out else np.zeros((0, 3, 3))
        if len(T):
            f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])[:, 1] < 0
            T[f] = T[f][:, ::-1]
        self.report["slopes at deck ends"] = n
        return T

    def patches(self, gaps):
        """Closes the small holes between the decks, drawn and solid."""
        names, n = ndi.label(gaps, np.ones((3, 3)))
        size = np.bincount(names.ravel(), minlength=n + 1) * CELL**2
        gaps = gaps & (size[names] < 4)
        quads = []
        for j in np.flatnonzero(gaps.any(1)):
            e = np.flatnonzero(np.diff(np.r_[0, gaps[j].astype(int), 0]))
            for a, b in zip(e[::2], e[1::2]):  # one cell further on both sides, a little lower than the decks
                x, z = self.G.x0 + np.array([a - 1, b + 1]) * CELL, self.G.z0 + np.array([j - 0.5, j + 1.5]) * CELL
                c = np.array([[x[0], z[0]], [x[0], z[1]], [x[1], z[0]], [x[1], z[1]]])
                y = self.G.at(self.Fs, c[:, 0], c[:, 1]) - 0.015
                v = np.stack([c[:, 0], y, c[:, 1]], 1)
                quads += [v[[0, 1, 2]], v[[2, 1, 3]]]
        self.report["holes closed, m2"] = round(float(gaps.sum() * CELL**2), 1)
        self.fill = np.array(quads) if quads else np.zeros((0, 3, 3))

    def add(self, t, kind, P, N, U):
        """New triangles (corner by corner) in a square's picture."""
        g, parts = self.glb(t)
        self.changed.add(f"bridges/{t}/bridges.glb")
        if not any(k["name"] == kind for k in g["materials"]):
            g["materials"].append({"name": kind, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.95}})
        like = parts[0]["at"]
        nb = np.zeros((len(P), like["NORMAL"][0].shape[1]), np.int8)
        nb[:, :3] = np.round(N * 127)
        dirt = np.zeros((len(P), like["TEXCOORD_1"][0].shape[1]), np.uint8)
        dirt[:, :2] = (64, 255)
        at = {"POSITION": np.round(P, 3).astype("<f4"), "NORMAL": nb, "TEXCOORD_0": U.astype("<f4"), "TEXCOORD_1": dirt}
        parts.append({"node": {"name": f"{kind}_middle", "extras": {"kind": kind}}, "kind": kind, "material": next(i for i, k in enumerate(g["materials"]) if k["name"] == kind),
                      "at": {k: (v, like[k][1]) for k, v in at.items()}, "tri": np.arange(len(P)).reshape(-1, 3), "gone": np.zeros(len(P) // 3, bool)})

    def lay(self):
        names = np.array([square(a[0], a[2]) for a in self.fill.mean(1)])
        for t in np.unique(names):
            Q = self.fill[names == t]
            P = Q.reshape(-1, 3)
            self.add(t, "road_asphalt", P, np.tile([0, 1.0, 0], (len(P), 1)), P[:, [0, 2]])
            V, T = self.solid(t)
            self.files[f"tiles/{t}/buildings_col.bin"] = (np.vstack([V, P.astype("<f4")]), np.vstack([T, len(V) + np.arange(len(P)).reshape(-1, 3)]))
            self.changed.add(f"tiles/{t}/buildings_col.bin")

    # -------------------------------------------------------- moving
    def shift(self, P, own=None):
        """Metres up for points (n, 3): those of the deck they belong to."""
        G = self.G
        x, y, z = P.T
        j, i = G.cell(x, z)
        if own is not None:
            by = np.zeros(len(P))
            for k in np.unique(own):
                m = own == k
                by[m] = G.at(self.sheets[k]["by"], x[m], z[m])
            return by
        best, by, far = np.full(len(P), np.inf), np.zeros(len(P)), np.full(len(P), 99.0)
        for s in self.sheets:
            d = s["far"][j, i]
            m = d < 14
            if not m.any():
                continue
            dy = y[m] - s["near"][j[m], i[m]]
            cost = d[m] * 3 + 0.1 * np.abs(dy) + np.maximum(0, dy - 1.3) + np.maximum(0, -1.5 - dy) * 0.3
            cost = np.where((d[m] < 0.8) & (np.abs(dy) < 0.06), d[m] * 0.05 - 1, cost)
            up = cost < best[m]
            w = np.flatnonzero(m)[up]
            best[w], far[w] = cost[up], d[w]
            by[w] = G.at(s["by"], x[w], z[w]) * np.clip((dy[up] + 4.0) / 1.4, 0, 1) * (dy[up] < 6)
        return by * np.clip((14 - far) / 10, 0, 1)

    def inside(self, P):
        inn = (P[:, 0] > self.G.x0) & (P[:, 0] < self.G.x0 + self.G.nx * CELL) & (P[:, 2] > self.G.z0) & (P[:, 2] < self.G.z0 + self.G.nz * CELL)
        return inn

    def over(self, c, least):
        """Which of these places (n, 3) lie over the inner part of the carriageway."""
        j, i = self.G.cell(c[:, 0], c[:, 2])
        dy = c[:, 1] - self.Fs[j, i]
        return self.inside(c) & (self.inner[j, i] > 0.7) & (dy > least) & (dy < 14)

    def press(self, V, which, above, to):
        """Corners inside the carriageway that end higher than `above` over it go to `to`."""
        c = V[which].astype(float)
        j, i = self.G.cell(c[:, 0], c[:, 2])
        dy = c[:, 1] - self.Fs[j, i]
        m = self.inside(c) & (self.inner[j, i] > 0.7) & (dy > above) & (dy < 14)
        V[which[m], 1] = self.G.at(self.Fs, c[m, 0], c[m, 2]) + to

    def drawn(self, t):
        for p in self.glb(t)[1]:
            if not len(p["tri"]):
                continue
            V = p["at"]["POSITION"][0]
            P = V.astype(float)
            kind = p["kind"]
            near = self.inside(P)
            if not near.any():
                continue
            by = np.zeros(len(P))
            if "piece" in p:
                own = np.full(len(P), -1)
                own[p["tri"].ravel()] = np.repeat(p["piece"], 3)
                m = own >= 0
                by[m] = self.shift(P[m], own[m])
                j, i = self.G.cell(P[:, 0], P[:, 2])
                for k in np.unique(own[m]):  # under a wider deck: a little lower, so that the two do not flicker
                    hid = np.zeros(self.F.shape, bool)
                    for s in self.sheets:
                        if s["rank"] < self.sheets[k]["rank"]:
                            hid |= s["inside"] > 0
                    q = own == k
                    by[q] -= SINK * hid[j[q], i[q]]
            else:
                by[near] = self.shift(P[near])
            if not by.any() and not p["gone"].any():
                p.pop("piece", None)
                continue
            self.changed.add(f"bridges/{t}/bridges.glb")
            V[:, 1] = np.round(P[:, 1] + by, 3)
            c = V[p["tri"]].astype(float).mean(1)
            if kind.startswith("mark"):
                p["gone"] |= self.crossed(P[p["tri"]].mean(1), c)
            elif not kind.startswith(FLAT) and kind != "soffit":
                hit = self.over(c, 0.05)
                q = pieces(P, p["tri"])
                small = {int(k) for k in np.unique(q[hit]) if np.ptp(P[p["tri"][q == k]].reshape(-1, 3)[:, [0, 2]], axis=0).max() < 3}
                p["gone"] |= hit | np.isin(q, list(small))
            if not kind.startswith(FLAT):  # tops of piers and what else is left ends below the asphalt
                self.press(V, np.unique(p["tri"][~p["gone"]]), -0.06, -0.06)
            self.report["drawn triangles taken away"] = self.report.get("drawn triangles taken away", 0) + int(p["gone"].sum())
            p["tri"], p["gone"] = p["tri"][~p["gone"]], p["gone"][~p["gone"]]
            p.pop("piece", None)

    def crossed(self, old, new):
        """Marks that lie on a deck where another one covers it, and edge lines that run on through the neighbour's lanes."""
        j, i = self.G.cell(old[:, 0], old[:, 2])
        out = np.zeros(len(old), bool)
        own, best = np.full(len(old), -1), np.full(len(old), 0.06)
        for k, s in enumerate(self.sheets):
            d = np.where(s["far"][j, i] < 0.6, np.abs(old[:, 1] - s["near"][j, i]), 9)
            m = d < best
            own[m], best[m] = k, d[m]
        for k in np.unique(own[own >= 0]):
            m = own == k
            edge = self.sheets[k]["inside"][j[m], i[m]] < 0.9
            for o, s in enumerate(self.sheets):
                if o == k:
                    continue
                deep = s["inside"][j[m], i[m]]
                out[np.flatnonzero(m)[(deep > 0.9) & (edge | (s["rank"] < self.sheets[k]["rank"]))]] = True
        return out

    def hard(self, t):
        P, T = self.solid(t)
        near = self.inside(P)
        if not near.any():
            return
        Q = P.astype(float)
        j, i = self.G.cell(Q[:, 0], Q[:, 2])
        d, (a, b) = ndi.distance_transform_edt(~self.here, return_indices=True) if not hasattr(self, "_d") else self._d
        self._d = (d, (a, b))
        y = Q[:, 1] - self.Fs[j, i]
        near &= (d[j, i] * CELL < 6) & (y > -5) & (y < 4)
        by = np.zeros(len(P))
        by[near] = self.shift(Q[near])
        C0 = Q[T].mean(1)
        n = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
        flat = np.abs(n[:, 1]) > 0.95 * np.linalg.norm(n, axis=1)
        gone = np.zeros(len(T), bool)
        if self.scraps:  # the solid copy of the plates
            S = np.concatenate(self.scraps)
            key = lambda A: set(map(tuple, np.round(A * 100).astype(int)))
            c = key(S.mean(1))
            gone |= flat & np.array([bool({(u + a, v + b, w + e) for a in (-1, 0, 1) for b in (-6, -5, -4, -3, -2, -1, 0, 1) for e in (-1, 0, 1)} & c) if f and h else False for (u, v, w), f, h in zip(np.round(C0 * 100).astype(int), flat, self.over(C0, -1.6))])
        P[:, 1] = Q[:, 1] + by
        c = P[T].astype(float).mean(1)
        gone |= self.over(c, 0.05) & ~(flat & (c[:, 1] - self.Fs[self.G.cell(c[:, 0], c[:, 2])] < 0.12))
        self.press(P, np.unique(T[~gone]), 0.025, 0.0)
        self.report["solid triangles taken away"] = self.report.get("solid triangles taken away", 0) + int(gone.sum())
        if by.any() or gone.any():
            self.files[f"tiles/{t}/buildings_col.bin"] = (P, T[~gone])
            self.changed.add(f"tiles/{t}/buildings_col.bin")

    # -------------------------------------------------------- the rail in the middle
    def walls(self, lines):
        metres = 0.0
        for q in lines:
            j, i = self.G.cell(q[:, 0], q[:, 1])
            y = np.where(self.inner[j, i] > 0, self.G.at(self.Fs, q[:, 0], q[:, 1]), np.nan)
            g = self.ground(q[:, 0], q[:, 1]) + 0.04
            y = np.where(np.isfinite(y), y, g)
            y = ndi.gaussian_filter1d(y, 1.5, mode="nearest")
            metres += len(q)
            pos, nrm, uv, posts, solids = rail(q, y)
            tile = np.array([square(a[0], a[2]) for a in pos.mean(1)])
            for t in np.unique(tile):
                if not (self.world / "bridges" / t / "bridges.glb").exists():
                    self.report.setdefault("rail not drawn", []).append(t)
                    continue
                m = tile == t
                self.add(t, "galvanised", pos[m].reshape(-1, 3), nrm[m].reshape(-1, 3), uv[m].reshape(-1, 2))
            for x, z, h, turn in posts:
                self.side(square(x, z))["rail"] += [round(x, 2), round(h, 2), round(z, 2), round(turn, 3)]
            for foot, n in solids:
                for t, line in runs(foot, n):
                    self.side(t).setdefault("guard", []).append(line)
        self.report["metres of rail in the middle"] = round(metres)

    def side(self, t):
        k = f"roadside/{t}.json"
        if k not in self.files:
            f = self.world / k
            self.files[k] = json.loads(f.read_text()) if f.exists() else {"v": 1, "faces": [], "guard": [], "rail": [], "delin": [], "signs": [], "displays": [], "arrows": []}
        return self.files[k]

    # -------------------------------------------------------- what came up through the deck
    def houses(self):
        """Windows and sills of a house below that stand over the carriageway, and the passage that hides its walls."""
        for t in self.squares:
            k, h = f"houses/{t}/instances.bin", f"houses/{t}/index.json"
            if not (self.world / k).exists():
                continue
            raw, head = self.files.get(k) or (self.world / k).read_bytes(), self.files.get(h) or json.loads((self.world / h).read_text())
            size, keep = head["recordBytes"], []
            at = np.frombuffer(raw, "<f4").reshape(-1, size // 4)[:, :3].astype(float)
            hit = self.over(at, -0.3) & (self.F[self.G.cell(at[:, 0], at[:, 2])] > self.ground(at[:, 0], at[:, 2]) + 3)
            if not hit.any():
                continue
            for c in head["chunks"].values():
                parts = []
                for name, start, count in c["parts"]:
                    stay = [i for i in range(start, start + count) if not hit[i]]
                    if stay:
                        parts.append([name, len(keep), len(stay)])
                        keep += stay
                c["parts"] = parts
            head["instances"], head["files"]["instances.bin"] = len(keep), len(keep) * size
            self.files[k], self.files[h] = b"".join(raw[i * size : (i + 1) * size] for i in keep), head
            self.report["windows taken away"] = self.report.get("windows taken away", 0) + int(hit.sum())
        for c in self.job.get("cut", []):
            k = f"bridges/{c['square']}/edit.json"
            e = self.files.setdefault(k, json.loads((self.world / k).read_text()))
            e["carve"] = [q for q in e["carve"] if q.get("structure") != c["box"]["structure"]] + [c["box"]]

    def deck_lines(self, crossings):
        """The heights of the deck lines (lamps stand on them)."""
        out = []
        for u in crossings["upperLines"]:
            P = np.array(u["line"], float)
            m = self.inside(P)
            if not m.any():
                continue
            by = np.zeros(len(P))
            by[m] = self.shift(P[m])
            if np.abs(by).max() > 0.02:
                out.append({**u, "line": [[p[0], round(p[1] + float(d), 2), p[2]] for p, d in zip(u["line"], by)]})
        return out


# ------------------------------------------------------------ the addition
def write(world, out, files, touched, lines, tubes=()):
    old = json.loads((world / "manifest.json").read_text())
    changed = {}
    for k, v in files.items():
        if k.endswith((".glb", ".bin")) and k not in touched and not isinstance(v, bytes):
            continue
        if k.endswith(".glb"):
            changed[k] = write_glb(*v)
        elif k.endswith(("buildings_col.bin", "collision.bin")):
            changed[k] = write_solid(*v)
        else:
            changed[k] = v if isinstance(v, bytes) else v.tobytes() if isinstance(v, np.ndarray) else json.dumps(v, ensure_ascii=False, separators=(",", ":")).encode()
    changed = {k: b for k, b in changed.items() if not (world / k).exists() or (world / k).read_bytes() != b}
    mine = sorted({k.split("/")[1] for k in changed if not k.startswith("roadside/")})
    copied = {}
    for t in mine:  # a square is taken whole
        for part in ("tiles", "houses", "roads", "bridges"):
            for f in sorted((world / part / t).iterdir()) if (world / part / t).exists() else ():
                copied.setdefault(f"{part}/{t}/{f.name}", f)
        if (world / "barriers" / f"{t}.json").exists():
            copied[f"barriers/{t}.json"] = world / "barriers" / f"{t}.json"
    for k in {**copied, **changed}:
        (out / k).parent.mkdir(parents=True, exist_ok=True)
        (out / k).write_bytes(changed[k] if k in changed else copied[k].read_bytes())
    (out / "houses" / "kit").mkdir(parents=True)
    for f in (world / "houses" / "kit").iterdir():
        (out / "houses" / "kit" / f.name).write_bytes(f.read_bytes())
    (out / "bridges" / "crossings.json").write_text(json.dumps({"crossings": [], "tubes": list(tubes), "upperLines": lines}, ensure_ascii=False))
    size = lambda part: sum(f.stat().st_size for f in (out / part).rglob("*") if f.is_file())
    m = {k: v for k, v in old.items() if k not in ("far", "mixed", "landmarks", "barriers", "graffiti", "weeds", "structures", "roadside")}
    m["tiles"] = [{**t, "files": {n: (out / "tiles" / t["id"] / n).stat().st_size for n in t["files"]}} for t in old["tiles"] if t["id"] in mine]
    for part in ("houses", "roads"):
        m[part] = {**old[part], "tiles": [t for t in old[part]["tiles"] if t in mine]}
    m["bridges"] = {**old["bridges"], "path": "bridges", "tiles": [t for t in old["bridges"]["tiles"] if t["id"] in mine], "bytes": size("bridges")}
    for part in ("barriers", "roadside"):
        if (out / part).exists():
            m[part] = {**old[part], "path": part, "tiles": sorted(f.stem for f in (out / part).glob("*.json")), "bytes": size(part)}
    (out / "manifest.json").write_text(json.dumps(m, ensure_ascii=False))
    rows = ["file\tbytes\tmd5\tmd5 of the file it replaces"]
    for k, b in sorted(changed.items()):
        rows.append(f"{k}\t{len(b)}\t{md5(b)}\t{md5((world / k).read_bytes()) if (world / k).exists() else '-'}")
    (out / "FILES.txt").write_text("\n".join(rows) + "\n")
    return mine, len(changed)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--job", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--only", help="names of bridges, with commas")
    a = ap.parse_args()
    if a.out.exists() and any(a.out.iterdir()):
        raise SystemExit(f"{a.out} is not empty")
    a.out.mkdir(parents=True, exist_ok=True)
    files, changed, report, lines = {}, set(), {}, []
    crossings = json.loads((a.world / "bridges" / "crossings.json").read_text())
    for job in json.loads(a.job.read_text())["bridges"]:
        if a.only and job["name"] not in a.only.split(","):
            continue
        b = Bridge(a.world, job, files, changed, report.setdefault(job["name"], {}))
        b.run()
        lines += b.deck_lines(crossings)
        print(job["name"], report[job["name"]], flush=True)
    mine, n = write(a.world, a.out, files, changed, lines)
    (a.out / "report.json").write_text(json.dumps(report, indent=1))
    print(len(mine), "squares,", n, "files changed:", *mine)


if __name__ == "__main__":
    main()

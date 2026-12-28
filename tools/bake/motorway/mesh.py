"""Motorway corridors, step 2b: what is built along the chains, as triangles per square (kinds of src/world/bridges.ts and streets.ts)."""
import json
import struct
from collections import defaultdict

import mapbox_earcut as earcut
import numpy as np
import shapely

TILE = 500


# metres over the border to a finished square, and how far under its paving. A triangle belongs to the square of its middle: across a
# carriageway that meets the border at an angle the gap reaches 10 m into the finished square. Only the gaps are filled: further in, both
# surfaces can lie 10 cm apart, and the end of the strip would be a step
OVER, UNDER = 14.0, 0.012


class Floor:
    """The solid surfaces of finished squares."""

    def __init__(self, world):
        self.world, self.squares = world, {}

    def square(self, t):
        if t not in self.squares:
            f, tri = self.world / "tiles" / t / "buildings_col.bin", np.zeros((0, 3, 3))
            if f.exists():
                b = f.read_bytes()
                nv, nt = struct.unpack("<II", b[:8])
                tri = np.frombuffer(b, "<f4", nv * 3, 8).reshape(-1, 3)[np.frombuffer(b, "<u4", nt * 3, 8 + nv * 12)].reshape(-1, 3, 3).astype(float)
                n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
                tri = tri[np.abs(n[:, 1]) > 0.7 * np.linalg.norm(n, axis=1).clip(1e-9)]  # walls and rails are no floor
            self.squares[t] = tri, shapely.STRtree(shapely.polygons(tri[:, :, [0, 2]]))
        return self.squares[t]

    def height(self, q, y, reach=0.4):
        """The highest such surface at points (n, 2) that lies at most `reach` above or below the heights y; nan where none does."""
        out = np.full(len(q), np.nan)
        c = np.floor(q / TILE).astype(int)
        for a in np.unique(np.concatenate([c + d for d in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))]), axis=0):
            tri, tree = self.square(f"{a[0]}_{a[1]}")
            if not len(tri):
                continue
            i, k = tree.query(shapely.points(q), "intersects")
            n = np.cross(tri[k, 1] - tri[k, 0], tri[k, 2] - tri[k, 0])
            h = tri[k, 0, 1] - ((q[i, 0] - tri[k, 0, 0]) * n[:, 0] + (q[i, 1] - tri[k, 0, 2]) * n[:, 2]) / n[:, 1]
            m = np.abs(h - y[i]) < reach
            np.fmax.at(out, i[m], h[m])
        return out

    def near(self, q, y, far):
        """Which points (n, 2) have such a surface within `far` metres, at most 1 m above or below the heights y."""
        out = np.zeros(len(q), bool)
        c = np.floor(q / TILE).astype(int)
        for a in np.unique(np.concatenate([c + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]), axis=0):
            tri, tree = self.square(f"{a[0]}_{a[1]}")
            if len(tri):
                i, k = tree.query(shapely.points(q), "dwithin", distance=far)
                out[i[np.abs(tri[k, :, 1].mean(1) - y[i]) < 1]] = True
        return out

    def ground(self, q, y):
        """The ground of finished squares at points (n, 2); y where there is none."""
        out, c = y.copy(), np.floor(q / TILE).astype(int)
        for a in np.unique(c, axis=0):
            f = self.world / "tiles" / f"{a[0]}_{a[1]}" / "height.bin"
            if f.exists():
                h, m = np.fromfile(f, "<f4").reshape(251, 251), (c == a).all(1)
                u = ((q[m] - a * TILE) / 2).clip(0, 249.999)
                (i, j), (x, z) = np.floor(u).astype(int).T, (u % 1).T
                out[m] = (h[j, i] * (1 - x) + h[j, i + 1] * x) * (1 - z) + (h[j + 1, i] * (1 - x) + h[j + 1, i + 1] * x) * z
        return out


class Soup:
    """Triangles by (square, kind) and the solid ones by square."""

    def __init__(self, tiles, beside=(), world=None):
        """`beside`: finished squares around. Their paving is cut in triangles at other places than ours, so that at the border holes would stay
        where neither side has one: ours reach over it, a little lower than the paving that lies there. `world`: where these squares are."""
        self.tiles, self.beside, self.floor = set(tiles), set(beside), Floor(world) if world else None
        self.d, self.col = defaultdict(list), defaultdict(list)

    def add(self, kind, pos, uv=None, mask=None, solid=True, up=False, draw=True):
        """pos (n,3,3); faces look where their corners turn, `up` turns them all upwards. mask = (dirt, opacity)"""
        pos = np.asarray(pos, float)
        if not len(pos):
            return
        nrm = np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0])
        ln = np.linalg.norm(nrm, axis=1)
        keep = ln > 1e-6
        pos, nrm = pos[keep], nrm[keep] / ln[keep][:, None]
        uv = np.zeros((len(pos), 3, 2)) if uv is None else np.asarray(uv, float)[keep]
        mask = np.broadcast_to(np.array([0.0, 1.0]), (len(pos), 3, 2)) if mask is None else np.asarray(mask, float)[keep]
        if up:
            f = nrm[:, 1] < 0
            pos, uv, mask, nrm = pos.copy(), uv.copy(), mask.copy(), nrm.copy()
            for a in (pos, uv, mask):
                a[f] = a[f][:, ::-1]
            nrm[f] *= -1
        c = np.floor(pos.mean(1)[:, [0, 2]] / TILE).astype(int)
        for k in np.unique(c, axis=0):
            t = f"{k[0]}_{k[1]}"
            m = (c == k).all(1)
            if t not in self.tiles:
                if t in self.beside and kind.startswith(("road_", "mark_")):
                    self.over(kind, np.concatenate([pos[m], np.repeat(nrm[m][:, None], 3, 1), uv[m], mask[m]], 2), draw, solid)
                continue
            if draw:
                self.d[t, kind].append(np.concatenate([pos[m], np.repeat(nrm[m][:, None], 3, 1), uv[m], mask[m]], 2))
            if solid:
                self.col[t].append(pos[m])

    def over(self, kind, v, draw, solid):
        if self.floor:
            p = v[:, :, :3]
            mid = p.mean(1)
            q = (mid[:, None] + (np.concatenate([p, (p + p[:, [1, 2, 0]]) / 2, mid[:, None]], 1) - mid[:, None]) * 0.95).reshape(-1, 3)
            open_ = np.isnan(self.floor.height(q[:, [0, 2]], q[:, 1])).reshape(-1, 7).any(1)
            v, mid = v[open_], mid[open_]
            # a street of the old city is the ground itself: down to it, else the end of the strip is a step
            bare = np.flatnonzero(~self.floor.near(mid[:, [0, 2]], mid[:, 1], 8)) if len(v) else []
            if len(bare):
                v, w = v.copy(), v[bare].reshape(-1, v.shape[2])
                own = shapely.union_all([shapely.box(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE) for i, j in {
                    (int(x) + a, int(z) + b) for x, z in np.unique(np.floor(mid[:, [0, 2]] / TILE), axis=0) for a in (-1, 0, 1) for b in (-1, 0, 1)} if f"{i}_{j}" in self.tiles])
                f = np.minimum(shapely.distance(shapely.points(w[:, [0, 2]]), own) / 6, 1)
                w[:, 1] = w[:, 1] * (1 - f) + (self.floor.ground(w[:, [0, 2]], w[:, 1]) + UNDER) * f
                v[bare] = w.reshape(-1, 3, v.shape[2])
                v = np.delete(v, bare[(f.reshape(-1, 3) >= 1).all(1)], 0)
            if not len(v):
                return
        v = v.copy()
        v[:, :, 1] -= UNDER
        mid, left = v[:, :, [0, 2]].mean(1), np.ones(len(v), bool)
        for d in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            c = np.floor((mid + np.array(d) * OVER) / TILE).astype(int)
            for k in np.unique(c[left], axis=0):
                t = f"{k[0]}_{k[1]}"
                if t in self.tiles:
                    m = left & (c == k).all(1)
                    left &= ~m
                    if draw:
                        self.d[t, kind].append(v[m])
                    if solid:
                        self.col[t].append(v[m][:, :, :3])

    def quads(self, kind, a, b, ok=None, u=(0, 1), s=None, both=False, **k):
        """Between two lines of points (n, 3): a to the left of b in the direction of the line = seen from above."""
        i = np.arange(len(a) - 1) if ok is None else np.flatnonzero(ok[:-1] & ok[1:])
        if not len(i):
            return
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))]) if s is None else s
        j = i + 1
        P = np.concatenate([np.stack([a[i], b[i], a[j]], 1), np.stack([a[j], b[i], b[j]], 1)])
        U = lambda v, w: np.stack([np.full(len(v), float(w)), s[v]], 1)
        T = np.concatenate([np.stack([U(i, u[0]), U(i, u[1]), U(j, u[0])], 1), np.stack([U(j, u[0]), U(i, u[1]), U(j, u[1])], 1)])
        self.add(kind, P, T, **k)
        if both:
            self.add(kind, P[:, ::-1], T[:, ::-1], **(k | {"solid": False}))

    def box(self, kind, at, d, half, y0, y1, solid=True):
        """Upright box: middle (x, z), direction, half (along, across)."""
        d = np.asarray(d, float) / np.hypot(*d)
        n = np.array([-d[1], d[0]])
        c = [np.asarray(at) + d * half[0] * a + n * half[1] * b for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
        lo, hi = ([np.array([q[0], y, q[1]]) for q in c] for y in (y0, y1))
        f = []
        for k in range(4):
            l = (k + 1) % 4
            f += [(lo[k], lo[l], hi[k]), (hi[k], lo[l], hi[l])]
        f += [(hi[0], hi[1], hi[2]), (hi[0], hi[2], hi[3])]
        f = np.array(f)
        out = f.mean(1) - np.array([at[0], (y0 + y1) / 2, at[1]])
        nn = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
        flip = (nn * out).sum(1) < 0
        f[flip] = f[flip][:, ::-1]
        ln = np.linalg.norm(f[:, 1] - f[:, 0], axis=1)
        self.add(kind, f, np.stack([f[:, :, 1], f[:, :, 0] + f[:, :, 2]], 2), solid=solid)
        return ln

    def drum(self, kind, at, r, y0, y1, sides=8, solid=True):
        a = np.arange(sides + 1) * 2 * np.pi / sides
        c = np.stack([at[0] + r * np.cos(a), at[1] + r * np.sin(a)], 1)
        lo, hi = (np.stack([c[:, 0], np.full(len(c), y), c[:, 1]], 1) for y in (y0, y1))
        f = np.concatenate([np.stack([lo[:-1], hi[:-1], lo[1:]], 1), np.stack([lo[1:], hi[:-1], hi[1:]], 1)])
        self.add(kind, f, np.stack([f[:, :, 1], np.tile(np.concatenate([a[:-1], a[1:]])[:, None] * r, (1, 3))], 2), solid=solid)

    def save(self, path, t):
        """The square's triangles as a layer file for merge.py: `draw:<kind>` (n, 3, 10) and `solid` (n, 3, 3)."""
        out = {f"draw:{k}": np.concatenate(l).astype("<f4") for (q, k), l in self.d.items() if q == t}
        if self.col.get(t):
            out["solid"] = np.concatenate(self.col[t]).astype("<f8")
        path.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(path, **out)

    def load(self, path, t):
        with np.load(path) as z:
            for k in z.files:
                (self.col[t] if k == "solid" else self.d[t, k[5:]]).append(z[k].astype(float))

    def triangles(self, t):
        return {k: sum(len(a) for a in l) for (q, k), l in self.d.items() if q == t}

    def solids(self, t):
        p = np.concatenate(self.col[t]).reshape(-1, 3) if self.col.get(t) else np.zeros((0, 3))
        if not len(p):
            return struct.pack("<II", 0, 0), 0
        _, first, inv = np.unique(np.round(p * 500).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        idx = inv.reshape(-1, 3)
        idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
        return struct.pack("<II", len(first), len(idx)) + p[first].astype("<f4").tobytes() + idx.astype("<u4").tobytes(), len(idx)

    def write_glb(self, path, t, credit):
        g = {"asset": {"version": "2.0", "generator": "motorway/corridor.py"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0,
             "scenes": [{"nodes": [], "extras": {"credit": credit}}], "nodes": [], "meshes": [], "materials": [], "accessors": [], "bufferViews": [], "buffers": []}
        blob = bytearray()

        def acc(a, ctype, kind, target, norm=False, mm=None):
            blob.extend(b"\0" * (-len(blob) % 4))
            bv = {"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, "target": target}
            if a.ndim == 2:
                bv["byteStride"] = a.dtype.itemsize * a.shape[1]
            g["bufferViews"].append(bv)
            blob.extend(a.tobytes())
            q = {"bufferView": len(g["bufferViews"]) - 1, "componentType": ctype, "count": len(a), "type": kind} | ({"normalized": True} if norm else {})
            if mm:
                q |= {"min": mm[0], "max": mm[1]}
            g["accessors"].append(q)
            return len(g["accessors"]) - 1

        for (q, kind), l in sorted(self.d.items()):
            if q != t:
                continue
            v = np.concatenate(l).reshape(-1, 10)
            key = np.round(v / [.002, .002, .002, .05, .05, .05, .005, .005, .02, .02]).astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            tri = inv.reshape(-1, 3)
            tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
            v = v[first]
            p = np.round(v[:, :3], 3).astype("<f4")
            nb, mb = np.zeros((len(v), 4), np.int8), np.zeros((len(v), 4), np.uint8)
            nb[:, :3] = np.round(v[:, 3:6] * 127)
            mb[:, :2] = np.round(np.clip(v[:, 8:10], 0, 1) * 255)
            g["materials"].append({"name": kind})
            at = {"POSITION": acc(p, 5126, "VEC3", 34962, mm=(p.min(0).tolist(), p.max(0).tolist())), "NORMAL": acc(nb, 5120, "VEC3", 34962, True),
                  "TEXCOORD_0": acc(v[:, 6:8].astype("<f4"), 5126, "VEC2", 34962), "TEXCOORD_1": acc(mb, 5121, "VEC2", 34962, True)}
            big = len(v) > 65535
            i = tri.ravel().astype("<u4" if big else "<u2")
            g["meshes"].append({"name": kind, "primitives": [{"attributes": at, "indices": acc(i, 5125 if big else 5123, "SCALAR", 34963), "material": len(g["materials"]) - 1}]})
            g["nodes"].append({"name": kind, "mesh": len(g["meshes"]) - 1, "extras": {"kind": kind}})
            g["scenes"][0]["nodes"].append(len(g["nodes"]) - 1)
        blob.extend(b"\0" * (-len(blob) % 4))
        g["buffers"] = [{"byteLength": len(blob)}]
        js = json.dumps(g, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(js) + len(blob), len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


def thin(c, plan=0.03, high=0.004, wide=0.05, longest=5):
    """Stations a chain needs so that its ribbon keeps within these tolerances; at most `longest` steps apart."""
    X = np.column_stack([c.p / plan, c.h / high, c.wl / wide, c.wr / wide])
    keep = {0, len(c.s) - 1}
    stack = [(0, len(c.s) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        f = (np.arange(a + 1, b) - a)[:, None] / (b - a)
        e = np.abs(X[a + 1:b] - X[a] * (1 - f) - X[b] * f).max(1)
        k = a + 1 + int(np.argmax(e))
        if e.max() > 1 or b - a > longest:
            k = k if e.max() > 1 else (a + b) // 2
            keep.add(k)
            stack += [(a, k), (k, b)]
    return np.array(sorted(keep))


def cap(poly):
    """Triangles (n, 3, 2) of a polygon."""
    out = []
    for p in shapely.get_parts(poly):
        if p.geom_type != "Polygon" or p.area < 0.01:
            continue
        rings = [np.asarray(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
        v = np.concatenate(rings)
        out.append(v[np.asarray(earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32))).reshape(-1, 3)])
    return np.concatenate(out) if out else np.zeros((0, 3, 2))

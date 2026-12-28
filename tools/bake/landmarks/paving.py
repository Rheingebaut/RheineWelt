"""Lays the paving of a square into the street files of a finished world (roads/<tile>/roads.glb and terrain_hide.bin), so that it gets
the street material: real setts, wet in rain, white in snow. A landmark asks for it in its manifest:

  "paving": {"area": [[x, z], ...], "holes": [ring, ...], "kind": "path_sett",
             "scallops": {"kind": "gutter_sett", "from": [x, z], "along": [ux, uz], "arc": 1.2, "rise": 0.3, "chains": 1.25, "band": 0.1, "dirt": 0.5}}

Everything lies flat on the triangles of the 2 m height grid. Bands of another kind lie in the same plane: the street shader draws the kind of
higher order in front (LOOKS in src/world/streets.ts), so there is no step and no flicker. What the streets have there already stays."""
import json
import struct

import mapbox_earcut as earcut
import numpy as np
from shapely import prepare
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

LIFT = .018  # as the paths of roads_geom.py
CELL = 2.0


def split(b):
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), bytearray(b[28 + n:])


def join(d, body):
    body += b"\0" * (-len(body) % 4)
    d["buffers"][0]["byteLength"] = len(body)
    js = json.dumps(d, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    return struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(body)) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(body), b"BIN\0") + bytes(body)


def covered(d, body, area):
    """What the street surfaces already cover of the area."""
    x0, z0, x1, z1 = area.bounds
    out = []
    for m in d["meshes"]:
        p = m["primitives"][0]
        A, I = d["accessors"][p["attributes"]["POSITION"]], d["accessors"][p["indices"]]
        P = np.frombuffer(bytes(body), "<f4", A["count"] * 3, d["bufferViews"][A["bufferView"]]["byteOffset"]).reshape(-1, 3)
        i = np.frombuffer(bytes(body), {5123: "<u2", 5125: "<u4"}[I["componentType"]], I["count"], d["bufferViews"][I["bufferView"]]["byteOffset"]).reshape(-1, 3)
        T = P[i][:, :, [0, 2]].astype(float)
        near = (T[..., 0].max(1) > x0) & (T[..., 0].min(1) < x1) & (T[..., 1].max(1) > z0) & (T[..., 1].min(1) < z1)
        out += [q for t in T[near] if (q := Polygon(t)).area > 1e-6]
    return unary_union([q.buffer(.004, join_style=2) for q in out]) if out else Polygon()


def halves(x0, z0, x1, z1):
    """The triangles of the height grid that a box touches."""
    for j in range(int(z0 // CELL), int(z1 // CELL) + 1):
        for i in range(int(x0 // CELL), int(x1 // CELL) + 1):
            a, b, c, e = [(CELL * (i + u), CELL * (j + v)) for u, v in ((0, 0), (1, 0), (0, 1), (1, 1))]
            yield i, j, 0, Polygon((a, b, c))
            yield i, j, 1, Polygon((b, e, c))


def triangles(g):
    out = []
    for p in g.geoms if hasattr(g, "geoms") else [g]:
        if p.geom_type != "Polygon" or p.area < 1e-5:
            continue
        rings = [np.array(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
        V = np.vstack(rings)
        out.append(V[earcut.triangulate_float64(V, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)])
    return out


def scallops(s, area):
    """Chains of flat arcs along one direction, all bulging to its left as seen from above; each arc as a list of four-cornered pieces."""
    u = np.array(s["along"], float)
    u /= np.hypot(*u)
    v, o, h, r = np.array([u[1], -u[0]]), np.array(s["from"], float), s["arc"] / 2, s["rise"]
    R, k = (h * h + r * r) / (2 * r), np.linspace(-h, h, 8)
    top = np.sqrt(R * R - k * k)
    X, Y, out = k, top - (R - r), np.column_stack([k, top]) / R * s["band"] / 2
    A, B = np.column_stack([X, Y]) + out, np.column_stack([X, Y]) - out
    x0, z0, x1, z1 = area.bounds
    reach = int(np.hypot(x1 - x0, z1 - z0) / min(s["arc"], s["chains"])) + 2
    inner = area.buffer(-s["band"])
    prepare(inner)
    for chain in range(-reach, reach):
        for n in range(-reach, reach):
            c = o + u * n * s["arc"] + v * chain * s["chains"]
            if x0 < c[0] < x1 and z0 < c[1] < z1:
                a, b = (c + q[:, :1] * u + q[:, 1:] * v for q in (A, B))
                if inner.contains(LineString(a)):
                    yield from (np.array(q) for q in zip(a, b, b[1:], a[1:]))


def lay(glb, hide, height, x0, z0, want):
    """New contents of roads.glb and terrain_hide.bin of the tile whose corner is (x0, z0); height: its samples, 251 x 251."""
    H, n = np.asarray(height).reshape(251, 251), 250
    d, body = split(glb)
    area = Polygon(want["area"], want.get("holes", []))
    whole = area
    area = area.difference(covered(d, body, area))
    prepare(area)

    def y(P):
        u, v = (P[:, 0] - x0) / CELL, (P[:, 1] - z0) / CELL
        i, j = np.clip(u.astype(int), 0, n - 1), np.clip(v.astype(int), 0, n - 1)
        f, g = u - i, v - j
        a, b, c, e = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
        return np.where(f + g <= 1, a + f * (b - a) + g * (c - a), e + (1 - f) * (c - e) + (1 - g) * (b - e))

    base, bands, full = [], [], []
    for i, j, half, t in halves(*area.bounds):
        q = t.intersection(area)
        base += triangles(q)
        if whole.contains(t):
            full.append(((j - int(z0 // CELL)) * n + i - int(x0 // CELL)) * 2 + half)
    s = want.get("scallops")
    for q in scallops(s, area) if s else ():
        p = Polygon(q)
        for *_, t in halves(*p.bounds):
            bands += triangles(t.intersection(p))
    along = np.array(s["along"] if s else (1, 0), float)
    along /= np.hypot(*along)
    for kind, T, dirt in ((want["kind"], base, 0), (s and s["kind"], bands, s and s["dirt"])):
        if not T:
            continue
        T = np.concatenate(T)
        e, f = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
        area2 = e[:, 1] * f[:, 0] - e[:, 0] * f[:, 1]  # > 0: seen from above
        T = np.where((area2 < 0)[:, None, None], T[:, ::-1], T)[np.abs(area2) > 1e-6]
        # welded per height triangle only, so that each keeps its own slope
        P = T.reshape(-1, 2)
        P3 = np.column_stack([P[:, 0], y(P) + LIFT, P[:, 1]])
        V, I = np.unique(np.round(P3, 4), axis=0, return_inverse=True)
        I = I.reshape(-1)
        F = np.cross(P3[1::3] - P3[::3], P3[2::3] - P3[::3])
        N = np.zeros_like(V)
        np.add.at(N, I, np.repeat(F, 3, 0))
        N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
        uv = np.column_stack([(V[:, [0, 2]] - (x0, z0)) @ along, (V[:, [0, 2]] - (x0, z0)) @ (-along[1], along[0])])
        n8 = np.zeros((len(V), 4), "i1")
        n8[:, :3] = np.round(N * 127)
        mask = np.zeros((len(V), 4), "u1")
        mask[:, 0], mask[:, 1] = round(255 * dirt), 255
        at = len(d["accessors"])
        for arr, view, acc in ((V.astype("<f4"), {"byteStride": 12, "target": 34962}, {"componentType": 5126, "type": "VEC3", "min": V.min(0).tolist(), "max": V.max(0).tolist()}),
                               (n8, {"byteStride": 4, "target": 34962}, {"componentType": 5120, "type": "VEC3", "normalized": True}),
                               (uv.astype("<f4"), {"byteStride": 8, "target": 34962}, {"componentType": 5126, "type": "VEC2"}),
                               (mask, {"byteStride": 4, "target": 34962}, {"componentType": 5121, "type": "VEC2", "normalized": True}),
                               (I.astype("<u4"), {"target": 34963}, {"componentType": 5125, "type": "SCALAR"})):
            body += b"\0" * (-len(body) % 4)
            d["bufferViews"].append({"buffer": 0, "byteOffset": len(body), "byteLength": arr.nbytes, **view})
            d["accessors"].append({"bufferView": len(d["bufferViews"]) - 1, "count": len(arr), **acc})
            body += arr.tobytes()
        prim = {"attributes": {"POSITION": at, "NORMAL": at + 1, "TEXCOORD_0": at + 2, "TEXCOORD_1": at + 3}, "indices": at + 4}
        d["meshes"].append({"name": f"{kind}_square", "primitives": [prim]})
        d["nodes"].append({"name": f"{kind}_square", "mesh": len(d["meshes"]) - 1, "extras": {"kind": kind}})
        d["scenes"][0]["nodes"].append(len(d["nodes"]) - 1)
        print(f"  paving: {len(T)} triangles {kind}")
    bits = np.unpackbits(np.frombuffer(hide, "u1"), bitorder="little")
    bits[full] = 1
    return join(d, body), np.packbits(bits, bitorder="little").tobytes()

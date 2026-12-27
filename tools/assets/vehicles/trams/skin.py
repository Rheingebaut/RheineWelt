"""Shapes for tram bodies. A side of a body is drawn flat, (along, up), with all its windows, doors, stripes and joints as
outlines; it is cut into triangles there (constrained Delaunay) and then bent over the body's section and nose.
Frame of the game: metres, x right, y up, -z forwards, rail at y = 0. `along` = -z on the straight side, and goes on round the nose."""
import json, math, struct
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt


def lin(h):
    """'#rrggbb' as linear light."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)


class Geo:
    """Triangles by surface: paint, glass, lamp, tail, display, room."""
    def __init__(self):
        self.bags = {}

    def tri(self, surface, p, n, c, uv=None):
        self.bags.setdefault(surface, []).append((p, n, c if isinstance(c[0], tuple) else (c, c, c), uv or ((0, 0),) * 3))

    def quad(self, a, b, c, d, colour, surface="paint", out=None):
        """Corners in order; faces away from `out` if given, else by the right hand."""
        a, b, c, d = (np.array(q, float) for q in (a, b, c, d))
        n = np.cross(c - a, d - b)
        l = np.linalg.norm(n)
        if l < 1e-9: return
        n /= l
        if out is not None and np.dot((a + b + c + d) / 4 - np.array(out, float), n) < 0:
            a, b, c, d, n = a, d, c, b, -n
        k = lin(colour) if isinstance(colour, str) else colour
        self.tri(surface, (a, b, c), (n,) * 3, k)
        self.tri(surface, (a, c, d), (n,) * 3, k)

    def box(self, x0, y0, z0, x1, y1, z1, colour, surface="paint", bevel=0., skip=""):
        """`bevel` takes the upper edges off; `skip` leaves out faces: b(ottom) t(op) f(ront) r(ear)."""
        m = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        e, yb = bevel, y1 - bevel
        lo = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        hi = [(x0 + e, z0 + e), (x1 - e, z0 + e), (x1 - e, z1 - e), (x0 + e, z1 - e)]
        for i, name in enumerate("f_r_"):
            if name in skip and name != "_": continue
            (ax, az), (bx, bz), (cx, cz), (dx, dz) = lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]
            self.quad((ax, y0, az), (bx, y0, bz), (bx, yb, bz), (ax, yb, az), colour, surface, m)
            if e: self.quad((ax, yb, az), (bx, yb, bz), (cx, y1, cz), (dx, y1, dz), colour, surface, m)
        if "t" not in skip: self.quad(*[(x, y1, z) for x, z in hi], colour, surface, m)
        if "b" not in skip: self.quad(*[(x, y0, z) for x, z in lo], colour, surface, m)

    def tube(self, pts, r, colour, sides=6, surface="paint"):
        """A round bar along points."""
        pts = [np.array(p, float) for p in pts]
        k, rings = lin(colour), []
        for i, p in enumerate(pts):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
            d /= np.linalg.norm(d)
            u = np.cross((0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0), d); u /= np.linalg.norm(u)
            w = np.cross(d, u)
            rings.append([(p + r * (math.cos(t) * u + math.sin(t) * w), math.cos(t) * u + math.sin(t) * w) for t in (2 * math.pi * j / sides for j in range(sides))])
        for a, b in zip(rings, rings[1:]):
            for j in range(sides):
                q = [a[j], a[(j + 1) % sides], b[(j + 1) % sides], b[j]]
                for t in ((0, 1, 2), (0, 2, 3)): self.tri(surface, [q[i][0] for i in t], [q[i][1] for i in t], k)

    def drum(self, x, y, z, r, thick, rim, face, sides=16, axis="x", surface="paint", faces=(-1, 1)):
        """A wheel (axis x) or a round lamp (axis z)."""
        def at(t, s, k=1):
            c, d = math.cos(t) * r * k, math.sin(t) * r * k
            return np.array((x + s * thick / 2, y + d, z + c) if axis == "x" else (x + c, y + d, z + s * thick / 2))
        m = np.array((x, y, z), float)
        for i in range(sides):
            t0, t1 = 2 * math.pi * i / sides, 2 * math.pi * (i + 1) / sides
            q = [at(t0, -1), at(t1, -1), at(t1, 1), at(t0, 1)]
            nn = [at(t, 0) - m for t in (t0, t1, t1, t0)]; nn = [v / np.linalg.norm(v) for v in nn]
            if rim:
                order = (0, 1, 2, 3) if axis == "x" else (0, 3, 2, 1)
                for t in ((0, 1, 2), (0, 2, 3)): self.tri("paint", [q[order[j]] for j in t], [nn[order[j]] for j in t], lin(rim))
            for s in faces:
                n = np.array((s, 0, 0) if axis == "x" else (0, 0, s), float)
                p = [at(t0, s), at(t1, s), at(0, s, 0)]
                if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), n) < 0: p = [p[1], p[0], p[2]]
                self.tri(surface, p, (n,) * 3, lin(face))

    def count(self): return {s: len(b) for s, b in self.bags.items()}

    def arrays(self, surface):
        """Points used by several triangles only once."""
        seen, pos, nor, col, uvs, idx = {}, [], [], [], [], []
        for p, n, c, uv in self.bags[surface]:
            for i in range(3):
                key = tuple(np.round(p[i], 4)) + tuple(np.round(n[i], 2)) + tuple(round(v, 4) for v in c[i]) + tuple(np.round(uv[i], 4))
                j = seen.get(key)
                if j is None:
                    j = seen[key] = len(pos)
                    pos.append(p[i]); nor.append(n[i]); col.append(c[i]); uvs.append(uv[i])
                idx.append(j)
        return np.array(pos, np.float32), np.array(nor, np.float32), np.array(col, np.float32), np.array(uvs, np.float32), np.array(idx)


# ---- outlines on the flat side, each a closed list of (along, up)
def rect(a0, y0, a1, y1, r=0., seg=4):
    if r <= 0 or seg < 1: return [(a0, y0), (a1, y0), (a1, y1), (a0, y1)]
    r = min(r, (a1 - a0) / 2 - 1e-3, (y1 - y0) / 2 - 1e-3)
    out = []
    for (cx, cy), t0 in zip(((a1 - r, y0 + r), (a1 - r, y1 - r), (a0 + r, y1 - r), (a0 + r, y0 + r)), (-90, 0, 90, 180)):
        out += [(cx + r * math.cos(math.radians(t0 + 90 * i / seg)), cy + r * math.sin(math.radians(t0 + 90 * i / seg))) for i in range(seg + 1)]
    return out


def disc(a, y, r, n=14): return [(a + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def inside(poly, x, y):
    hit = False
    for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax: hit = not hit
    return hit


class Side:
    """One side of a body. `at(a, v)` gives the place in space; `base(a, v)` the colour where nothing is drawn."""
    def __init__(self, at, a0, a1, v0, v1, base):
        self.at, self.span, self.base = at, (a0, v0, a1, v1), base
        self.items, self.lines = [], []

    def add(self, poly, colour=None, surface="paint", depth=0., wall="#15171a"):
        """Later ones lie over earlier ones. colour None = the colour of the body; depth in metres into the body,
        or a function of (along, up) for a piece that swells out."""
        a0, v0, a1, v1 = self.span
        self.items.append(([(min(a1, max(a0, x)), min(v1, max(v0, y))) for x, y in poly], colour, surface, depth, wall))

    def cut(self, *pts): self.lines.append(pts)

    def build(self, g):
        a0, v0, a1, v1 = self.span
        pts, edges = [], []
        def chain(q, closed):
            i = len(pts); pts.extend(Vector(p) for p in q)
            edges.extend((i + k, i + k + 1) for k in range(len(q) - 1))
            if closed: edges.append((i + len(q) - 1, i))
        chain([(a0, v0), (a1, v0), (a1, v1), (a0, v1)], True)
        for q in self.lines: chain(q, False)
        for it in self.items: chain(it[0], True)
        vs, _, faces, *_ = delaunay_2d_cdt(pts, edges, [], 0, 1e-5)
        boxes = [(min(p[0] for p in it[0]), min(p[1] for p in it[0]), max(p[0] for p in it[0]), max(p[1] for p in it[0])) for it in self.items]
        what = []
        for f in faces:
            x, y = sum(vs[i].x for i in f) / 3, sum(vs[i].y for i in f) / 3
            hit = None
            for it, b in zip(reversed(self.items), reversed(boxes)):
                if b[0] <= x <= b[2] and b[1] <= y <= b[3] and inside(it[0], x, y): hit = it; break
            colour, surface, depth, wall = hit[1:] if hit else (None, "paint", 0., None)
            what.append((lin(colour or self.base(x, y)), surface, depth, wall))
        cache = {}
        def point(i):
            if i not in cache:
                a, v = vs[i].x, vs[i].y
                e = 2e-3
                (al, ar), (vl, vr) = (max(a0, a - e), min(a1, a + e)), (max(v0, v - e), min(v1 - 1e-4, v + e))
                n = np.cross(self.at(ar, min(v, v1 - 1e-3)) - self.at(al, min(v, v1 - 1e-3)), self.at(min(a, a1 - 1e-3), vr) - self.at(min(a, a1 - 1e-3), vl))
                l = np.linalg.norm(n)
                p = self.at(a, v)
                n = n / l if l > 1e-12 else np.array((0., 1., 0.))
                if np.dot(n, p - np.array((0, 1.7, p[2] + (2 if a > self.nose else 0)))) < 0: n = -n
                cache[i] = (p, n)
            return cache[i]
        def set_(i, d):
            """Place and normal at a depth."""
            p, n = point(i)
            if not callable(d): return p - n * d, n
            a, v, e = vs[i].x, vs[i].y, 4e-3
            def q(x, y):
                x, y = min(a1, max(a0, x)), min(v1, max(v0, y))
                return self.at(x, y) - n * d(x, y)
            m = np.cross(q(a + e, v) - q(a - e, v), q(a, v + e) - q(a, v - e))
            l = np.linalg.norm(m)
            if l < 1e-12: return p - n * d(a, v), n
            m /= l
            return p - n * d(a, v), m if np.dot(m, n) > 0 else -m
        near = {}
        for f, w in zip(faces, what):
            q = [set_(i, w[2]) for i in f]
            p, n = [c[0] for c in q], [c[1] for c in q]
            m = np.cross(p[1] - p[0], p[2] - p[0])
            if np.linalg.norm(m) < 1e-9: continue
            if np.dot(m, sum(n)) < 0: p, n = p[::-1], n[::-1]
            g.tri(w[1], p, n, w[0])
            for i, j in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): near.setdefault((min(i, j), max(i, j)), []).append(w)
        # where one piece lies deeper than its neighbour, the edge between them
        for (i, j), (one, *other) in near.items():
            if not other or one[2] == other[0][2]: continue
            q = [set_(i, one[2])[0], set_(j, one[2])[0], set_(j, other[0][2])[0], set_(i, other[0][2])[0]]
            if max(np.linalg.norm(q[0] - q[3]), np.linalg.norm(q[1] - q[2])) > 1e-4: g.quad(*q, one[3] or other[0][3] or "#15171a")
    nose = math.inf


def write_glb(path, nodes, extras):
    """nodes: name -> Geo. One mesh per node, one primitive per surface, the materials named after the surfaces; colours as linear light."""
    blob, views, acc, meshes, out, mats = bytearray(), [], [], [], [], []
    def put(a, kind, comp, norm=False, target=34962, stride=None):
        while len(blob) % 4: blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, "target": target, **({"byteStride": stride} if stride else {})})
        blob.extend(a.tobytes())
        e = {"bufferView": len(views) - 1, "componentType": comp, "count": len(a) if a.ndim > 1 else a.size, "type": kind}
        if norm: e["normalized"] = True
        if kind == "VEC3" and comp == 5126: e["min"], e["max"] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(e); return len(acc) - 1
    for name, g in nodes.items():
        prims = []
        for s in g.bags:
            p, n, c, uv, i = g.arrays(s)
            if s not in mats: mats.append(s)
            c4 = np.ones((len(c), 4), np.float32); c4[:, :3] = c
            at = {"POSITION": put(p, "VEC3", 5126), "NORMAL": put(np.concatenate((np.round(n * 127), np.zeros((len(n), 1))), 1).astype(np.int8), "VEC3", 5120, True, stride=4), "COLOR_0": put(np.round(np.clip(c4, 0, 1) * 65535).astype(np.uint16), "VEC4", 5123, True)}
            if s == "display": at["TEXCOORD_0"] = put(uv, "VEC2", 5126)
            prims.append({"attributes": at, "indices": put(i.astype(np.uint16 if len(p) < 65536 else np.uint32), "SCALAR", 5123 if len(p) < 65536 else 5125, target=34963), "material": mats.index(s)})
        meshes.append({"name": name, "primitives": prims}); out.append({"name": name, "mesh": len(meshes) - 1})
    doc = {"asset": {"version": "2.0", "generator": "tools/assets/vehicles/trams", "extras": extras}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": list(range(len(out)))}], "nodes": out, "meshes": meshes,
           "materials": [{"name": m} for m in mats], "buffers": [{"byteLength": len(blob)}], "bufferViews": views, "accessors": acc}
    while len(blob) % 4: blob.append(0)
    doc["buffers"][0]["byteLength"] = len(blob)
    j = json.dumps(doc, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(blob), 0x004E4942) + blob)

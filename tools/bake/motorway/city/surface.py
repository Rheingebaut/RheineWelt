"""The road surface a finished world has already, by way: what the renewal of a city motorway holds on to (docs/dev/motorway.md, "Motorways inside the city").

A place in the city can have several floors: the hill over a tunnel, the tunnel's floor, the deck above. `bridges/crossings.json` says at which height a
way runs where it is not on the ground; elsewhere it runs on `height.bin`. The solids then give the height a wheel feels there.
"""
import json
import struct

import numpy as np
import shapely

T = 500
ROAD = 0.02  # a street without a solid of its own is drawn this much over the ground


def solid(path):
    """Triangles (n, 3, 3) of a `buildings_col.bin`."""
    if not path.exists():
        return np.zeros((0, 3, 3))
    b = path.read_bytes()
    nv, nt = struct.unpack_from("<II", b)
    v = np.frombuffer(b, "<f4", nv * 3, 8).reshape(-1, 3).astype(float)
    return v[np.frombuffer(b, "<u4", nt * 3, 8 + nv * 12).reshape(-1, 3)]


class Surface:
    def __init__(self, world, steep=0.7):
        self.steep = steep  # a solid counts as a floor when its normal points up at least this much; 0.05 takes steep grass over a tunnel too
        self.world, self.grids, self.trees = world, {}, {}
        c = json.loads((world / "bridges" / "crossings.json").read_text())
        self.levels = {}
        for e in c["tubes"]:
            self.levels.setdefault(e["way"], []).append(np.array(e["line"], float))
        for e in c["upperLines"]:
            for w in e["ways"]:
                self.levels.setdefault(w, []).append(np.array(e["line"], float))

    def grid(self, t):
        if t not in self.grids:
            f = self.world / "tiles" / t / "height.bin"
            self.grids[t] = np.fromfile(f, "<f4").reshape(251, 251) if f.exists() else None
        return self.grids[t]

    def ground(self, q):
        """Height of the terrain grid, on the two triangles of each cell; NaN where the world has no square."""
        q = np.asarray(q, float)
        out = np.full(len(q), np.nan)
        cell = np.floor(q / T).astype(int)
        for i, j in {(int(a), int(b)) for a, b in cell}:
            h = self.grid(f"{i}_{j}")
            if h is None:
                continue
            m = (cell[:, 0] == i) & (cell[:, 1] == j)
            p = (q[m] - [i * T, j * T]) / 2
            a, b = (np.clip(np.floor(p[:, k]).astype(int), 0, 249) for k in (0, 1))
            u, v = p[:, 0] - a, p[:, 1] - b
            c, r, d, s = h[b, a], h[b, a + 1], h[b + 1, a], h[b + 1, a + 1]
            out[m] = np.where(u + v <= 1, c + (r - c) * u + (d - c) * v, s + (d - s) * (1 - u) + (r - s) * (1 - v))
        return out

    def tree(self, t):
        if t not in self.trees:
            V = solid(self.world / "tiles" / t / "buildings_col.bin")
            n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
            V = V[np.abs(n[:, 1]) > self.steep * np.maximum(np.linalg.norm(n, axis=1), 1e-12)]  # what one can drive on
            self.trees[t] = V, shapely.STRtree(shapely.polygons(V[:, :, [0, 2]]) if len(V) else [])
        return self.trees[t]

    def floors(self, q):
        """[(index of the point, height)] of every solid floor or ceiling at points; a triangle belongs to the square of its middle, so neighbours count too."""
        q = np.asarray(q, float)
        P = shapely.points(q)
        cell = np.floor(q / T).astype(int)
        at, high = [], []
        for t in sorted({f"{i + a}_{j + b}" for i, j in {(int(a), int(b)) for a, b in cell} for a in (-1, 0, 1) for b in (-1, 0, 1)}):
            V, tree = self.tree(t)
            if not len(V):
                continue
            k, n = tree.query(P, "intersects")
            a, u, v = V[n, 0], V[n, 1] - V[n, 0], V[n, 2] - V[n, 0]
            d = u[:, 0] * v[:, 2] - v[:, 0] * u[:, 2]
            x, z = q[k, 0] - a[:, 0], q[k, 1] - a[:, 2]
            at.append(k)
            high.append(a[:, 1] + (x * v[:, 2] - v[:, 0] * z) / d * u[:, 1] + (u[:, 0] * z - x * u[:, 2]) / d * v[:, 1])
        return (np.concatenate(at), np.concatenate(high)) if at else (np.zeros(0, int), np.zeros(0))

    def expected(self, way, q):
        """About how high a way runs at points."""
        y = self.ground(q) + ROAD
        near = np.full(len(q), 9.0)
        for line in self.levels.get(way, ()):
            d = np.hypot(q[:, None, 0] - line[None, :, 0], q[:, None, 1] - line[None, :, 2])
            k = d.argmin(1)
            m = d[np.arange(len(q)), k] < near
            y[m], near[m] = line[k[m], 1], d[np.arange(len(q)), k][m]
        return y

    def on(self, way, q, reach=0.7):
        """Height of the road of a way at points: the highest solid within `reach` of where it should run, else the ground."""
        q = np.asarray(q, float)
        y = self.expected(way, q)
        k, h = self.floors(q)
        ok = np.abs(h - y[k]) < reach
        out = np.full(len(q), -np.inf)
        np.maximum.at(out, k[ok], h[ok])
        return np.where(np.isfinite(out), out, y)

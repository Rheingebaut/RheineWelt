# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2", "rasterio>=1.4", "mapbox-earcut>=1", "matplotlib>=3.9", "pillow", "lxml", "pyproj"]
# ///
"""One closed shell round the road tunnels of an area, instead of walls and ceilings tube by tube (tubes.py).

Tube by tube, every fork and crossing keeps wedges one can look through, shards of wall and ceilings with corners missing. Here the
tubes that lie on one level are one outline: narrow wedges between them are closed, its edge is the wall, its area the ceiling, and both
use the same points, so nothing is open except the mouths. Those get a portal with a thickness, the ramps before them side walls that
end in an even slope. Floors stay as they are; closed wedges get one. Earth that sticks through the foot of a wall is dug away and
comes back as a lid at its old height.

    uv run tools/bake/full_area/tunnel_shell.py --world <world> --out <new folder> [--box x0,z0,x1,z1]

The world is only read. Writes what changes in the world's paths (bridges.glb, edit.json, buildings_col.bin, height.bin, manifest.json)
and FILES.txt (file, bytes, md5, md5 of the file it replaces). Run it once on a world, then under_lids.py on the joined copy.
"""
import argparse
import hashlib
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, median_filter
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Polygon, box

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import decks
import drive_check as dc
import roads_common as rc
import tubes as rt
import tunnel_room

CLOSE = 0.5  # wedges narrower than twice this are closed; two tubes side by side keep the wall between them
HALLS = [((-7366, -7253, -7308, -7196), 1.5)]  # crossings where the shards between the lanes go as well: box, half width of what goes
GAP = 2.0  # metres between floors that are two levels
EVEN = 0.7  # the same for two tubes that only lie side by side
CELL = 3.0  # squares the ceiling is cut into
FALL = 0.7  # how steeply a ramp's side wall may come down
THICK = 0.4  # of a portal and a ramp's side wall
SLIT = 2.2  # a mouth narrower than this becomes wall
TAPER = 10.0  # over which a tube gets as wide as the one it runs into
FOOT = 0.12  # how far a wall goes below its floor: deeper it shows in the ceiling of the tube below
LAP = 0.012  # wall pieces overlap by this: end to end they show pin holes
EDGE = 0.45  # half of how far two roads that part in height may lie over each other and still get one wall
LAMP = 12.0
HIGH = 5.0  # no ceiling higher over its floor
UP = ("concrete_light", "concrete", "soffit", "tunnel_lamp")
LIDS = ("drive_asphalt", "pave_slabs", "path_gravel", "verge_grass", "ballast", "path_paving")


def area(g):
    """Only the polygons of a shape: lines and points that a cut leaves over have no edge to build on."""
    return shapely.union_all([q for q in shapely.get_parts(g) if q.geom_type in ("Polygon", "MultiPolygon")] or [Polygon()])


def closing(g):
    shut = lambda r: g.buffer(r, join_style="mitre", mitre_limit=3).buffer(-r, join_style="mitre", mitre_limit=3)
    g = shapely.set_precision(g, 0.001)
    out = g.union(shut(CLOSE))  # with g itself: the buffer now and then comes back with a part missing
    for b, r in HALLS:
        if g.intersects(box(*b)):
            out = out.union(shut(r).intersection(box(*b)))
    return area(out)


def parts(g):
    return [q for q in shapely.get_parts(shapely.make_valid(g)) if q.geom_type == "Polygon" and q.area > 0.004]


def cut_up(g):
    """Triangles (n, 3, 2) of a polygon."""
    out = []
    for q in parts(g):
        rings = [np.array(k.coords)[:-1, :2] for k in (q.exterior, *q.interiors)]
        v = np.concatenate(rings)
        out.append(v[np.asarray(earcut.triangulate_float64(v, np.cumsum([len(k) for k in rings]).astype(np.uint32))).reshape(-1, 3)])
    return np.concatenate(out) if out else np.zeros((0, 3, 2))


class Tubes:
    """The tubes near the box and the open ramps before their mouths, as samples and as pieces a metre long."""

    def __init__(self, world, frame):
        self.w = w = dc.Solid(world)
        self.soffits, self.pairs = {}, {}
        all_, _ = tunnel_room.load(world)
        near = box(*frame).buffer(80)
        self.list = [t for t in all_ if len(t.s) > 1 and LineString(t.p).intersects(near)]
        inside = box(*frame)
        for t in self.list:
            t.own = LineString(t.p).intersects(inside)
            t.stub = False
            room = self.ceiling(t)
            ok = np.isfinite(room)
            c = np.minimum(np.interp(t.s, t.s[ok], room[ok]) if ok.any() else np.full(len(t.s), 4.6), HIGH)
            # an old ceiling a raised floor came up to: it goes up as far as what lies over it allows
            room_ = np.minimum(tunnel_room.NEED, t.top - tunnel_room.SLAB - t.y)
            c = np.where(ok & (c < tunnel_room.NEED), np.maximum(c, room_), c)
            for a, e in rt.runs(~ok):  # no ceiling in the middle of a tunnel: it gets one, below what lies over it
                if a > 0 and e < len(ok):
                    over = dc.surfaces(w.near(LineString(t.p[a:e]), 3) if e - a > 1 else w.near(LineString(t.p[a - 1:e + 1]), 3), t.p[a:e])
                    c[a:e] = [min([v, *[u - y - 0.12 for u in q if 2.8 < u - y]]) for v, y, q in zip(c[a:e], t.y[a:e], over)]
                    ok[a:e] = True
            c = np.clip(np.minimum(gaussian_filter1d(c, 3, mode="nearest"), c + 0.1), 2.6, None)
            for a, e in rt.runs(~ok):
                if e - a < 3 and ok.any():
                    ok[a:e] = True
            t.closed, t.h = ok, t.y + c
        self.streets, outside = [], defaultdict(list)
        ids = {t.id for t in all_}
        for f in w.names(np.concatenate([t.p for t in self.list]), 60):
            for r in json.loads((world / "tiles" / f / "data.json").read_text())["roads"]:
                l = np.reshape(r["line"], (-1, 2)).astype(float)
                if r["id"] in ids or r.get("tunnel") or decks.family(r) != "car" or len(l) < 2:
                    continue
                self.streets.append((r, LineString(l)))
                outside[rt.key(l[0])].append((r, l))
                outside[rt.key(l[-1])].append((r, l[::-1]))
        tree = cKDTree(np.concatenate([t.p for t in self.list]))
        ys, own = np.concatenate([t.y for t in self.list]), np.concatenate([np.full(len(t.s), k) for k, t in enumerate(self.list)])
        self.ends = []  # beyond them the road goes on in the open
        for k, t in list(enumerate(self.list)):
            for i, j in ((0, 1), (-1, -2)):
                near_ = [n for n in tree.query_ball_point(t.p[i], 2.5) if own[n] != k and abs(ys[n] - t.y[i]) < 1.3]
                if near_ or not t.own:
                    continue
                d = t.p[i] - t.p[j]
                d = d / np.hypot(*d)
                at = min(outside, key=lambda q: np.hypot(q[0] - t.p[i][0], q[1] - t.p[i][1]))
                if np.hypot(at[0] - t.p[i][0], at[1] - t.p[i][1]) > 1.5:
                    print("no road goes on, closed by a wall:", t.id, t.p[i].round(1).tolist())
                    continue
                c = rt.onward(at, d, outside)
                L = LineString(c).length
                if L > rt.STUB:
                    u = tunnel_room.T()
                    u.id, u.stub, u.own, u.half, u.e = t.id + "+", True, True, t.half, {"name": None}
                    u.s = np.arange(0, rt.STUB + 0.5, 1.0)
                    u.p = np.array([LineString(c).interpolate(v).coords[0] for v in u.s])
                    e = np.gradient(u.p, axis=0)
                    e /= np.hypot(*e.T)[:, None]
                    u.n = np.stack([-e[:, 1], e[:, 0]], 1)
                    g = w.ground(u.p)
                    top = dc.surfaces(w.near(LineString(u.p), 4), u.p)
                    u.y = np.array([max([g[m], *[v for v in q if v < g[m] + 0.5]]) for m, q in enumerate(top)])
                    u.closed, u.h, u.roof = np.zeros(len(u.s), bool), u.y + 4.3, np.full(len(u.s), np.nan)
                    self.list.append(u)
                    p, d = u.p[-1], e[-1]
                else:
                    p = t.p[i]
                n = np.array([-d[1], d[0]]) * (t.half + 1.5)
                self.ends.append(Polygon([p - n - d * 0.1, p + n - d * 0.1, p + n + d * 3, p - n + d * 3]))
        for t in self.list:
            t.wide = np.full(len(t.s), float(t.half))
            for i in (0, -1):
                for u in self.list:
                    d = np.hypot(*(u.p - t.p[i]).T)
                    if u is not t and u.half > t.half and d.min() < 1.5 and abs(u.y[d.argmin()] - t.y[i]) < 1.3:
                        t.wide = np.maximum(t.wide, u.half - (u.half - t.half) * np.abs(t.s - t.s[i]) / TAPER)
        q, q0, q1, y, c, o, at = [], [], [], [], [], [], []
        for k, t in enumerate(self.list):
            a, b = t.p - t.n * t.wide[:, None], t.p + t.n * t.wide[:, None]
            a0, b0 = (t.p + t.n * v * (t.half - 0.5) for v in (-1, 1))  # the road is drawn half a metre narrower than the tube
            for i in range(len(t.s) - 1):
                g = Polygon([a[i], b[i], b[i + 1], a[i + 1]])
                g = g if g.is_valid else g.convex_hull
                g0 = Polygon([a0[i], b0[i], b0[i + 1], a0[i + 1]])
                g1 = Polygon([t.p[j] + t.n[j] * v * t.half for j, v in ((i, -1), (i, 1), (i + 1, 1), (i + 1, -1))])
                q1.append(g1 if g1.is_valid else g1.convex_hull)
                q0.append(g0 if g0.is_valid else g0.convex_hull)  # what has a floor already
                q.append(g); y.append((t.y[i] + t.y[i + 1]) / 2); c.append(t.closed[i] and t.closed[i + 1]); o.append(t.own and (t.stub or inside.contains(g.centroid))); at.append(k)
        self.floor, self.tube = np.array(q0, object), np.array(q1, object)
        self.q, self.y, self.closed, self.own, self.at = np.array(q, object), np.array(y), np.array(c), np.array(o), np.array(at)
        self.tree, self.trees = STRtree(self.q), [cKDTree(t.p) for t in self.list]
        self.open_end = shapely.union_all(self.ends or [Polygon()])
        shapely.prepare(self.open_end)

    def ceiling(self, t):
        """Free height over the middle of the lane as it is drawn, not a number where there is no ceiling."""
        q = np.concatenate([t.p + t.n * v for v in (-t.half / 2, 0.0, t.half / 2)])
        y = np.tile(t.y, 3)
        out = np.full(len(q), np.nan)
        for name in self.w.names(t.p, 12):
            if name not in self.soffits:
                f = self.w.w / "bridges" / name / "bridges.glb"
                self.soffits[name] = np.concatenate([P for kind, P, *_ in decks.read_nodes(f) if kind == "soffit"] or [np.zeros((0, 3, 3))]) if f.exists() else np.zeros((0, 3, 3))
            P = self.soffits[name]
            if not len(P):
                continue
            I, J = STRtree(shapely.polygons(P[:, :, [0, 2]])).query(shapely.points(q), "intersects")
            for i, j in zip(I, J):
                A = np.c_[P[j][:, [0, 2]], np.ones(3)]
                if abs(np.linalg.det(A)) < 1e-6:
                    continue
                v = np.append(q[i], 1) @ np.linalg.solve(A, P[j][:, 1]) - y[i]
                if 2.2 < v < 9:
                    out[i] = np.fmin(out[i], v)
        out = out.reshape(3, -1)
        return np.where(np.isfinite(out[1]), np.nanmin(np.where(np.isfinite(out), out, np.inf), 0), np.nan)

    def levels(self, g, r=3.0):
        """The pieces round a place, sorted into levels from below."""
        k = self.tree.query(g.buffer(r), "intersects")
        if not len(k):
            return []
        # one level: pieces of one tube, tubes that run into each other, and tubes side by side with even floors
        up = list(range(len(k)))

        def root(i):
            while up[i] != i:
                i = up[i]
            return i
        for i in range(len(k)):
            for j in range(i):
                p, q = int(k[i]), int(k[j])
                d = abs(self.y[p] - self.y[q])
                if d > GAP or root(i) == root(j):
                    continue
                if self.at[p] == self.at[q] and abs(p - q) < 9 or self.beside(p, q) == 2 or (d < EVEN and self.beside(p, q)):
                    up[root(i)] = root(j)
        groups = defaultdict(list)
        for i in range(len(k)):
            groups[root(i)].append(k[i])
        return sorted((np.array(v) for v in groups.values()), key=lambda v: self.y[v].mean())

    def beside(self, p, q):
        """2 = the two pieces lie over each other in plan, 1 = close beside, 0 = apart."""
        key = (p, q)
        if key not in self.pairs:
            self.pairs[key] = 2 if self.q[p].intersection(self.q[q]).area > 0.25 else int(self.q[p].distance(self.q[q]) < 2 * CLOSE)
        return self.pairs[key]

    def heights(self, xz, level, what):
        """Floor ("y") or ceiling ("h") of one level: the tubes there run into each other evenly."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        mean = self.y[level].mean()
        up, down = np.zeros(len(xz)), np.zeros(len(xz))
        for k in np.unique(self.at[level]):
            t = self.list[k]
            _, i = self.trees[k].query(xz)
            d = xz - t.p[i]
            tan = np.stack([t.n[i][:, 1], -t.n[i][:, 0]], 1)
            f = (d * tan).sum(1)
            side = np.abs((d * t.n[i]).sum(1))
            v = np.interp(t.s[i] + f, t.s, getattr(t, what))
            past = np.maximum(np.maximum(-(t.s[i] + f), t.s[i] + f - t.s[-1]), 0)
            m = np.clip(t.wide[i] + 1.7 - side, 0.02, None) ** 2 * np.clip(1 - past / 4, 0.001, 1) * (np.abs(t.y[i] - mean) < 2.6)
            up += m * v
            down += m
        return np.where(down > 0, up / np.maximum(down, 1e-12), getattr(self.list[self.at[level[0]]], what).mean())

    def along(self, xz, level):
        """Station along the nearest tube, for the pattern on the walls."""
        best, s = np.full(len(xz), np.inf), np.zeros(len(xz))
        for k in np.unique(self.at[level]):
            d, i = self.trees[k].query(xz)
            t = self.list[k]
            f = ((xz - t.p[i]) * np.stack([t.n[i][:, 1], -t.n[i][:, 0]], 1)).sum(1)
            m = d < best
            best[m], s[m] = d[m], (t.s[i] + f)[m]
        return s


class Old:
    """The ground before it was dug out, and the ground now."""

    def __init__(self, w):
        self.w, self.now, self.drop = w, {}, {}

    def tile(self, t):
        if t not in self.now:
            self.now[t] = self.w.tile(t)[1].copy()
            d = self.w.lowered(t).astype(float)
            self.drop[t] = d.copy()
        return self.now[t], self.drop[t]

    def node(self, x, z):
        """[now, before] at a point of the 2 m grid."""
        t = f"{int(x // 500)}_{int(z // 500)}"
        if t not in self.w.tiles:
            return np.nan, np.nan
        h, d = self.tile(t)
        j, i = int((z % 500) // 2), int((x % 500) // 2)
        return float(h[j, i]), float(h[j, i] + d[j, i])

    def at(self, q):
        out = []
        for x, z in np.asarray(q, float).reshape(-1, 2):
            i, k = np.floor(x / 2) * 2, np.floor(z / 2) * 2
            u, v = (x - i) / 2, (z - k) / 2
            c = [self.node(i + a, k + b)[1] for a, b in ((0, 0), (2, 0), (0, 2), (2, 2))]
            out.append(c[0] * (1 - u) * (1 - v) + c[1] * u * (1 - v) + c[2] * (1 - u) * v + c[3] * u * v)
        return np.array(out)

    def dig(self, x, z, to):
        """Lowers a grid point in every square it belongs to."""
        for a in {int(x // 500), int((x - 0.1) // 500)}:
            for b in {int(z // 500), int((z - 0.1) // 500)}:
                t = f"{a}_{b}"
                if t in self.w.tiles:
                    h, d = self.tile(t)
                    j, i = int(round((z - b * 500) / 2)), int(round((x - a * 500) / 2))
                    if h[j, i] > to:
                        d[j, i] += h[j, i] - to
                        h[j, i] = to


def upright(S, kind, a, b, ya, yb, za, zb, facing, u, mask=0.4):
    """A standing face between two points (x, z): feet ya, yb, heads za, zb, looking to `facing`."""
    P = np.array([[a[0], ya, a[1]], [b[0], yb, b[1]], [b[0], zb, b[1]], [a[0], za, a[1]]])
    uv = np.array([[0, u[0]], [0, u[1]], [zb - yb, u[1]], [za - ya, u[0]]])
    i = np.array([[0, 1, 2], [0, 2, 3]])
    n = np.broadcast_to(np.array([facing[0], 0, facing[1]]), (2, 3, 3)).copy()
    S._put(kind, P[i], n, uv[i], np.zeros((2, 3, 2)) + [mask, 1], True)


def level_faces(S, kind, tri, y, up, mask, solid=True):
    if not len(tri):
        return
    P = np.stack([tri[..., 0], y.reshape(tri.shape[:2]), tri[..., 1]], -1)
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    n *= np.where((n[:, 1] > 0) == up, 1, -1)[:, None]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    S._put(kind, P, np.repeat(n[:, None], 3, 1), tri.copy(), np.zeros((len(P), 3, 2)) + [mask, 1], solid)


def chains(lines):
    """Short pieces put together to long lines."""
    if not lines:
        return []
    g = shapely.line_merge(shapely.union_all(shapely.set_precision(np.array(lines, object), 0.001)))
    return [np.array(l.coords) for l in shapely.get_parts(g) if l.length > 0.02]


def outward(m, d, inside):
    """Which side of a boundary piece lies outside."""
    n = np.array([-d[1], d[0]])
    return -n if inside.contains(shapely.Point(m + n * 0.06)) else n


def joints(S, T, made):
    """Between two squares: a wall where one has a room and the other has not; where the other has one, or two over each other, what is no opening."""
    for (a, b), here in made.items():
        for da, db in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            there = made.get((a + da, b + db), [])
            n = np.array([da, db], float)
            p, e = np.array([(a + (da > 0)) * CELL, b * CELL] if da else [a * CELL, (b + (db > 0)) * CELL]), np.array([0.0, 1.0] if da else [1.0, 0.0])
            for roofed, _, others, lev in here:
                # cut where an outline crosses, a little to either side as well: no gap beside it
                f = [np.linspace(0, CELL, 7)]
                for g, o in ((roofed, -0.02), (others, 0), (T.open_end, 0.1), *((g, o) for r2, o2, u2, _ in there for g, o in ((r2, 0.02), (o2, 0.1), (u2, 0.02)))):
                    x = shapely.get_coordinates(LineString([p + n * o, p + n * o + e * CELL]).intersection(g.boundary)) if not g.is_empty else np.zeros((0, 2))
                    f.append(np.clip((x - p) @ e, 0, CELL))
                f = np.unique(np.concatenate(f).round(3))
                q = p + e * f[:, None]
                m = (q[1:] + q[:-1]) / 2
                room = shapely.contains_xy(roofed, *(m - n * 0.02).T) & ~shapely.contains_xy(others, *m.T) & ~shapely.contains_xy(T.open_end, *(m + n * 0.1).T)
                if not room.any():
                    continue
                y, h = T.heights(q, lev, "y"), T.heights(q, lev, "h")
                holes = [[] for _ in m]
                for roofed2, open2, others2, lev2 in there:
                    y2, h2 = T.heights(q, lev2, "y"), T.heights(q, lev2, "h")
                    even = np.abs(y2[1:] + y2[:-1] - y[1:] - y[:-1]) / 2 < 1.6
                    room &= ~(even & (shapely.contains_xy(open2, *(m + n * 0.1).T) | shapely.contains_xy(others2, *(m + n * 0.02).T)))
                    for i in np.flatnonzero(even & shapely.contains_xy(roofed2, *(m + n * 0.02).T)):
                        holes[i].append((y2[i], y2[i + 1], h2[i], h2[i + 1]))
                for i in np.flatnonzero(room):
                    foot, kind = (y[i] - FOOT, y[i + 1] - FOOT), "concrete_light"
                    top = (h[i] + 0.1, h[i + 1] + 0.1)
                    for ya, yb, ha, hb in sorted(holes[i]):
                        if max(ya - foot[0], yb - foot[1]) > (FOOT + 0.03 if kind == "concrete_light" else 0.03):  # a floor that is higher: the step
                            upright(S, "concrete_light", q[i], q[i + 1], *foot, max(ya, foot[0]), max(yb, foot[1]), -n, (f[i], f[i + 1]))
                        foot, kind = (max(foot[0], ha - 0.01), max(foot[1], hb - 0.01)), "soffit"  # a ceiling that is lower: its edge
                    if max(top[0] - foot[0], top[1] - foot[1]) > (0.14 if holes[i] else 0):
                        upright(S, kind, q[i], q[i + 1], *foot, max(top[0], foot[0]), max(top[1], foot[1]), -n, (f[i], f[i + 1]), 0.3 if kind == "soffit" else 0.4)


def sides(S, T):
    """The side of a road that lies higher than the one beside it in the same room."""
    for k in np.flatnonzero(T.own & T.closed):
        near = T.tree.query(T.q[k].buffer(1.2), "intersects")
        other = near[(T.at[near] != T.at[k]) & T.closed[near] & (T.y[near] < T.y[k] - 0.1) & (T.y[near] > T.y[k] - 3)]
        if not len(other):
            continue
        t = T.list[T.at[k]]
        i = k - int(np.flatnonzero(T.at == T.at[k])[0])
        for side in (-1, 1):
            a, b = (t.p[j] + t.n[j] * side * (t.half - 0.5) for j in (i, i + 1))
            m = shapely.Point((a + b) / 2 + t.n[i] * side * 0.3)
            by = other[shapely.distance(T.q[other], m) < 1.2]
            if not len(by):
                continue
            low = T.y[by].min()
            over = shapely.contains(T.floor[by], m).any()  # above a lane: seen, but nothing to run into
            quad = np.array([[a[0], low - 0.15, a[1]], [b[0], low - 0.15, b[1]], [b[0], t.y[i + 1], b[1]], [a[0], t.y[i], a[1]]])
            S.face("concrete_light", quad, solid=not over, normal=(t.n[i][0] * side, 0, t.n[i][1] * side), mask=0.4)


def ceiling_cut(T, g, lev):
    """Triangles of a piece of ceiling with their heights; in small squares where it bends, or flat pieces would stand off the wall heads."""
    tri = cut_up(g)
    if not len(tri):
        return tri, np.zeros(0)
    h = T.heights(tri, lev, "h").reshape(-1, 3)
    mid = T.heights((tri + np.roll(tri, -1, 1)) / 2, lev, "h").reshape(-1, 3)
    if np.abs(mid - (h + np.roll(h, -1, 1)) / 2).max() < 0.05:
        return tri, h.ravel()
    x0, z0, x1, z1 = g.bounds
    f = CELL / 6
    x, z = (np.arange(np.floor(a / f + 1e-6) * f, b, f) for a, b in ((x0, x1), (z0, z1)))
    bits = [cut_up(q) for q in (area(g.intersection(box(i, j, i + f, j + f))) for i in x for j in z) if not q.is_empty]
    tri = np.concatenate([b for b in bits if len(b)] or [tri])
    return tri, T.heights(tri, lev, "h")


def shell(S, T, frame):
    """Walls, ceilings, lamps and floors of the closed wedges. Returns the mouth lines and the open outlines."""
    mouths = []
    own = shapely.union_all(T.q[T.own])
    x0, z0, x1, z1 = own.bounds
    gx, gz = (v.ravel() for v in np.meshgrid(np.arange(np.floor(x0 / CELL) * CELL, x1, CELL), np.arange(np.floor(z0 / CELL) * CELL, z1, CELL)))
    cells = shapely.box(gx, gz, gx + CELL, gz + CELL)
    cells = cells[shapely.distance(cells, own) < CLOSE + 0.1]
    lamps, wedge, made = [], [], {}
    for B in cells:
        levels = T.levels(B, 4.0)
        for order, lev in enumerate(levels):
            if not T.own[lev].any():
                continue
            C, O, U = (T.q[lev[m]] for m in (T.closed[lev], ~T.closed[lev], ~T.own[lev]))
            raw = shapely.union_all(T.q[lev])
            openp = closing(shapely.union_all(O)) if len(O) else Polygon()
            whole = closing(raw)
            roofed = area((closing(shapely.union_all(C)) if len(C) else Polygon()).difference(shapely.union_all(O) if len(O) else Polygon()))
            for low in levels[:order]:  # two roads that part in height, still edge over edge: one wall between them, along the lower one
                if T.y[lev].mean() - T.y[low].mean() < 4.2:
                    under = shapely.union_all(T.q[low])
                    if roofed.intersection(under).buffer(-EDGE).is_empty:
                        roofed = area(roofed.difference(under))
            others = shapely.union_all(U) if len(U) else Polygon()
            here = lev[shapely.distance(T.q[lev], B) < 1.2]
            means = [T.y[here[T.at[here] == k]].mean() for k in np.unique(T.at[here])]
            uneven = len(means) > 1 and np.ptp(means) > 0.15
            # beside the lowest road lies the ground; beside a higher one it would be a pit
            hole = whole.intersection(B).difference(shapely.union_all((T.floor if order or uneven else T.tube)[lev]).buffer(0.01))
            tri = cut_up(hole)
            if len(tri):
                level_faces(S, "road_asphalt", tri, T.heights(tri, lev, "y"), True, 0.0)
                wedge.append((hole, lev))
            shapely.prepare(roofed), shapely.prepare(openp), shapely.prepare(others)
            made.setdefault((round(B.bounds[0] / CELL), round(B.bounds[1] / CELL)), []).append((roofed, openp, others, lev))
            if roofed.is_empty:
                continue
            tri, h = ceiling_cut(T, area(roofed.intersection(B).difference(others)), lev)
            level_faces(S, "soffit", tri, h, False, 0.3)
            # a second skin over ceiling and wall heads: no light through the joints
            top = T.y[lev].mean() + 4.6
            rooms = [T.q[l] for l in levels if l is not lev and T.y[l].mean() < top + 0.6 and top < T.y[l].mean() + 5.6]  # there it would hang in the road beside it
            skin, h = ceiling_cut(T, area(roofed.buffer(0.35, join_style="mitre").intersection(B).difference(shapely.union_all([others, openp, T.open_end, *np.concatenate(rooms or [[]])]))), lev)
            level_faces(S, "soffit", skin, h + 0.11, False, 0.3, solid=False)
            edge = roofed.boundary.intersection(B)
            zone = openp.buffer(0.12)
            for l in shapely.get_parts(edge):
                if l.geom_type != "LineString" or l.length < 0.005:
                    continue
                c = np.array(l.segmentize(1.5).coords)
                y, h, s = T.heights(c, lev, "y"), T.heights(c, lev, "h"), T.along(c, lev)
                for i in range(len(c) - 1):
                    d = c[i + 1] - c[i]
                    L = np.hypot(*d)
                    if L < 0.004:
                        continue
                    m = (c[i] + c[i + 1]) / 2
                    n = outward(m, d / L, roofed)
                    beyond = shapely.Point(m + n * 0.25)
                    if zone.contains(beyond) or T.open_end.contains(beyond):
                        mouths.append((LineString(c[i:i + 2]), lev, n))
                        continue
                    if len(U) and others.distance(shapely.Point(m)) < 0.05:
                        continue
                    o = d / L * LAP
                    upright(S, "concrete_light", c[i] - o, c[i + 1] + o, y[i] - FOOT, y[i + 1] - FOOT, h[i] + 0.1, h[i + 1] + 0.1, -n, (s[i], s[i + 1] if abs(s[i + 1] - s[i]) > L / 2 else s[i] + L))
    joints(S, T, made)
    sides(S, T)
    slits = [LineString(c).buffer(0.02) for c in chains([l for l, _, _ in mouths]) if LineString(c).length < SLIT]
    slits = shapely.union_all(slits or [Polygon()])
    for l, lev, n in [m for m in mouths if slits.contains(m[0].centroid)]:
        c = np.array(l.coords)
        y, h, s = T.heights(c, lev, "y"), T.heights(c, lev, "h"), T.along(c, lev)
        for f in (-n, n):
            upright(S, "concrete_light", c[0], c[1], y[0] - FOOT, y[1] - FOOT, h[0] + 0.1, h[1] + 0.1, f, (s[0], s[0] + np.hypot(*(c[1] - c[0]))))
    mouths = [m for m in mouths if not slits.contains(m[0].centroid)]
    for t in T.list:
        if not t.own or t.stub:
            continue
        for a, c in rt.runs(t.closed):
            for v in np.arange(t.s[a] + 4, t.s[c - 1] - 1, LAMP):
                i = int(np.searchsorted(t.s, v))
                if any(np.hypot(*(t.p[i] - q)) < 4.5 and abs(y - t.y[i]) < GAP for q, y in lamps):
                    continue
                lamps.append((t.p[i], t.y[i]))
                lev = next((k for k in T.levels(shapely.Point(t.p[i]), 0.5) if t.y[i] - 0.7 < T.y[k].mean() < t.y[i] + 0.7), None)
                if lev is not None:
                    h = float(T.heights(t.p[i], lev, "h")[0])
                    S.box("tunnel_lamp", t.p[i], t.n[i], (0.35, 1.8), h - 0.14, h - 0.02, solid=False, mask=(0, 0))
    return mouths, wedge


def portals(S, T, old, mouths):
    """A beam with a thickness over every mouth, up to the ground above it."""
    done = []
    groups = defaultdict(list)
    for l, lev, n in mouths:
        groups[round(float(T.y[lev].mean()) / 3)].append((l, lev, n))
    for g in groups.values():
        tree = STRtree([l.centroid for l, _, _ in g])
        for c in chains([l for l, _, _ in g]):
            L = LineString(c)
            if L.length < 0.3:
                continue
            q = np.array(L.segmentize(1.0).coords)
            at = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
            k = int(tree.nearest(L.interpolate(0.5, normalized=True)))
            lev = g[k][1]
            h = T.heights(q, lev, "h")
            nn = []
            for i in range(len(q)):
                nn.append(g[int(tree.nearest(shapely.Point(q[i])))][2])
            nn = np.array(nn)
            ground = old.at(q - nn * 1.2)
            top = np.maximum(median_filter(ground, 5, mode="nearest") + 0.5, h + 0.6)
            top = np.max(top[None] - 0.12 * np.abs(at[:, None] - at[None]), 1)  # an even upper edge
            top = np.minimum(top, h + 7)
            for i in range(len(q) - 1):
                n = nn[i]
                a, b = q[i], q[i + 1]
                a1, b1 = a - n * THICK, b - n * THICK
                upright(S, "concrete", a, b, h[i], h[i + 1], top[i], top[i + 1], n, (at[i], at[i + 1]))
                upright(S, "concrete", a1, b1, max(h[i], ground[i] - 0.3), max(h[i + 1], ground[i + 1] - 0.3), top[i], top[i + 1], -n, (at[i], at[i + 1]))
                P = np.array([[a[0], top[i], a[1]], [b[0], top[i + 1], b[1]], [b1[0], top[i + 1], b1[1]], [a1[0], top[i], a1[1]]])
                S.face("concrete", P, solid=True, normal=(0, 1, 0), mask=0.2)
            done += [(q[0], top[0], h[0]), (q[-1], top[-1], h[-1])]
    return done


def ramps(S, T, old, heads):
    """Side walls of the open ramps: up to the ground beside them, an even slope to the end, none across a street."""
    k = np.flatnonzero(~T.closed & T.own)
    if not len(k):
        return []
    streets = shapely.union_all([l.buffer((r.get("width") or 5) / 2 - 0.3, cap_style="flat") for r, l in T.streets if not r.get("bridge") and rc.base(r) in rc.CAR])
    shapely.prepare(streets)
    left, out = set(k.tolist()), []
    while left:  # pieces that touch on one level
        seen, todo = set(), [left.pop()]
        while todo:
            i = todo.pop()
            seen.add(i)
            for j in T.tree.query(T.q[i].buffer(2 * CLOSE), "intersects"):
                if int(j) in left and abs(T.y[j] - T.y[i]) < 1.5:
                    left.discard(int(j))
                    todo.append(int(j))
        lev = np.array(sorted(seen))
        near = np.unique(np.concatenate([T.tree.query(T.q[i].buffer(4), "intersects") for i in seen]))
        near = near[np.abs(T.y[near] - T.y[lev].mean()) < 2.5]
        shut = near[T.closed[near]]
        roofed = closing(shapely.union_all(T.q[shut])) if len(shut) else Polygon()
        Q = area(closing(shapely.union_all(T.q[lev])).difference(roofed))
        out.append((Q, near))
        for P in parts(Q):
            for ring in (P.exterior, *P.interiors):
                c = np.array(ring.segmentize(0.5).coords)
                m, d = (c[1:] + c[:-1]) / 2, np.diff(c, axis=0)
                ln = np.hypot(*d.T)
                ok = ln > 1e-3
                m, d, ln, a, b = m[ok], d[ok] / ln[ok][:, None], ln[ok], c[:-1][ok], c[1:][ok]
                n = np.array([outward(p, e, P) for p, e in zip(m, d)])
                far = m + n * 0.3
                free = ~(shapely.contains_xy(roofed, *far.T) | shapely.contains_xy(T.open_end, *far.T) | shapely.contains_xy(streets, *(m + n * 0.5).T))
                if not free.any():
                    continue
                if not free.all():  # begin right after a gap
                    r = int(np.flatnonzero(~free)[0])
                    m, d, ln, a, b, n, free = (np.roll(v, -r, 0) for v in (m, d, ln, a, b, n, free))
                y = T.heights(m, near, "y")
                for i, j in rt.runs(free):
                    if ln[i:j].sum() < 0.3:  # a rest between two mouths: it would stand in the lane as a post
                        continue
                    s = np.cumsum(ln[i:j]) - ln[i:j] / 2
                    ground = np.minimum(old.at(m[i:j] + n[i:j] * 0.9), old.at(m[i:j] + n[i:j] * 2.0) + 0.5)
                    want = np.where(ground - y[i:j] > 0.5, median_filter(ground, 7, mode="nearest") + 0.6, -99.0)
                    for p, top, h in heads:
                        e = np.hypot(*(m[i:j] - p).T)
                        if e.min() < 1.0 and abs(h - y[i:j][e.argmin()]) < 8:
                            want[e.argmin()] = max(want[e.argmin()], top)
                    if want.max() < 0:
                        continue
                    if j - i > 6:
                        want = np.where(want > 0, gaussian_filter1d(np.where(want > 0, want, y[i:j]), 3, mode="nearest").clip(None, want + 1.0), want)
                    top = np.max(want[None] - FALL * np.abs(s[:, None] - s[None]), 1)
                    e = np.r_[top[0], (top[1:] + top[:-1]) / 2, top[-1]]
                    f = np.r_[y[i], (y[i + 1:j] + y[i:j - 1]) / 2, y[j - 1]]
                    e = np.maximum(e, f + 0.12)  # runs out as a kerb
                    u = np.r_[0, np.cumsum(ln[i:j])]
                    for k_ in range(j - i):
                        A, B, N = a[i + k_], b[i + k_], n[i + k_]
                        A1, B1 = A + N * THICK, B + N * THICK
                        upright(S, "concrete_light", A, B, f[k_] - 0.35, f[k_ + 1] - 0.35, e[k_], e[k_ + 1], -N, (u[k_], u[k_ + 1]))
                        upright(S, "concrete_light", A1, B1, f[k_] - 0.35, f[k_ + 1] - 0.35, e[k_], e[k_ + 1], N, (u[k_], u[k_ + 1]))
                        S.face("concrete_light", [[A[0], e[k_], A[1]], [B[0], e[k_ + 1], B[1]], [B1[0], e[k_ + 1], B1[1]], [A1[0], e[k_], A1[1]]], solid=True, normal=(0, 1, 0), mask=0.2)
                    for z in (i, j - 1):  # the ends are closed
                        A, e_, f_ = (a[i], e[0], f[0]) if z == i else (b[j - 1], e[-1], f[-1])
                        upright(S, "concrete_light", A, A + n[z] * THICK, f_ - 0.35, f_ - 0.35, e_, e_, -d[z] if z == i else d[z], (0, THICK))
    return out


def old_parts(T, kind, P):
    """Which drawn triangles are the walls, ceilings, lamps and portals that are built anew."""
    lo, hi, c = P[..., 1].min(1), P[..., 1].max(1), P.mean(1)
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    ny = np.abs(n[:, 1]) / np.maximum(np.linalg.norm(n, axis=1), 1e-9)
    gone = np.zeros(len(P), bool)
    reach = 0.5 if kind != "concrete" else 0.7
    I, J = T.tree.query(shapely.points(c[:, 0], c[:, 2]), "dwithin", distance=reach)
    mid = shapely.centroid(T.q)
    best = {}  # of the pieces round it on its level the nearest one decides
    for i, j in zip(I, J):
        if T.y[j] - 0.95 < c[i][1] < T.y[j] + 14:
            # a wall belongs to the tube at whose floor it starts, however high it goes
            e = (not T.y[j] - 0.95 < lo[i] < T.y[j] + 1.5 if kind == "concrete_light" else c[i][1] > T.y[j] + 9, shapely.distance(mid[j], shapely.Point(c[i][0], c[i][2])))
            if i not in best or e < best[i][0]:
                best[i] = (e, j)
    if kind == "concrete":  # a portal belongs to the tube at whose ceiling it starts
        best = {}
        for i, j in zip(I, J):
            t = T.list[T.at[j]]
            e = lo[i] - t.h[np.hypot(*(t.p - c[i][[0, 2]]).T).argmin()]
            if -0.7 < e < 8 and (i not in best or e < best[i][0]):
                best[i] = (e, j)
    I, J = (np.array(v, int) for v in ([*best], [b[1] for b in best.values()]))
    for i, j in zip(I, J):
        if not T.own[j]:
            continue
        t = T.list[T.at[j]]
        y = T.y[j]
        h = t.h[np.hypot(*(t.p - c[i][[0, 2]]).T).argmin()]
        if kind == "soffit":
            gone[i] = y + 0.5 < c[i][1] < y + 9 and (T.closed[j] or c[i][1] < h + 0.7)
        elif kind == "tunnel_lamp":
            gone[i] = y + 0.5 < c[i][1] < y + 9
        elif kind == "concrete_light":  # a wall: from below the floor to the ceiling; before a mouth up to the bank
            gone[i] = ny[i] < 0.2 and y - 0.9 < lo[i] < (h + 0.3 if T.closed[j] else y + 1.5) and hi[i] < y + 16  # some went up through the tube above
        else:
            gone[i] = ny[i] < 0.2 and h - 0.7 < lo[i] and hi[i] < h + 14
    return gone


def in_room(T, tri):
    """Old solids that hang in a room built anew, seen or not: a floor that rose has come up to them."""
    c = tri.mean(1)
    hangs = np.zeros(len(tri), bool)
    I, J = T.tree.query(shapely.points(c[:, 0], c[:, 2]), "intersects")
    for i, j in zip(I, J):
        if T.own[j] and T.closed[j] and T.y[j] + 0.6 < c[i][1] < T.y[j] + 6:
            t = T.list[T.at[j]]
            d = c[i][[0, 2]] - t.p
            k = np.hypot(*d.T).argmin()
            hangs[i] |= abs(d[k] @ t.n[k]) < t.half - 0.3 and t.y[k] + 0.6 < c[i][1] < t.h[k] - 0.2
    return hangs


def poking(T, old, outlines):
    """Digs the earth away that stands in a tube or a ramp. Returns the triangles of its lid."""
    own = shapely.union_all(T.q[T.own]).buffer(CLOSE)
    shapely.prepare(own)
    x0, z0, x1, z1 = own.bounds
    gx, gz = (v.ravel() for v in np.meshgrid(np.arange(np.floor(x0 / 2) * 2, x1, 2.0), np.arange(np.floor(z0 / 2) * 2, z1, 2.0)))
    m = shapely.intersects(own, shapely.box(gx, gz, gx + 2, gz + 2))
    todo, plan = [], {}
    for x, z in zip(gx[m], gz[m]):
        c = np.array([[x, z], [x + 2, z], [x, z + 2], [x + 2, z + 2]])
        levels = T.levels(box(x, z, x + 2, z + 2), 3.0)
        lev = next((l for l in levels if T.own[l].any()), None)
        if lev is None or lev is not levels[0]:
            continue
        area = closing(shapely.union_all(T.q[lev]))
        for tri in ((0, 2, 1), (1, 2, 3)):
            h = np.array([old.node(*c[k])[0] for k in tri])
            part = area.intersection(Polygon(c[list(tri)]))
            if part.area < 0.01 or not np.isfinite(h).all():
                continue
            v = np.concatenate([np.array(p.exterior.coords) for p in parts(part)] or [np.zeros((0, 2))])
            if not len(v):
                continue
            K = np.linalg.solve(np.c_[c[list(tri)], np.ones(3)], h)
            if (np.c_[v, np.ones(len(v))] @ K - T.heights(v, lev, "y")).max() < -0.02:
                continue
            to = T.heights(c[list(tri)], lev, "y") - 0.08
            for k, a, b in zip(tri, h, to):
                if a > b + 0.005:
                    p = tuple(c[k].tolist())
                    plan[p] = min(plan.get(p, 1e9), float(b))
    was = {}
    for (x, z) in plan:
        for a in (-2, 0, 2):
            for b in (-2, 0, 2):
                was[x + a, z + b] = old.node(x + a, z + b)
    for (x, z), y in plan.items():
        old.dig(x, z, y)
    ditch = shapely.union_all([q.buffer(0.1, join_style="mitre") for q, _ in outlines] or [Polygon()])
    shapely.prepare(ditch)
    lid = []
    for x, z in {(x + a, z + b) for x, z in plan for a in (-2, 0) for b in (-2, 0)}:
        c = np.array([[x, z], [x + 2, z], [x, z + 2], [x + 2, z + 2]])
        for tri in ((0, 2, 1), (1, 2, 3)):
            v = [was[tuple(c[k].tolist())] for k in tri]
            if not any(tuple(c[k].tolist()) in plan for k in tri) or any(b - a > 0.02 for a, b in v):
                continue  # there is a lid over it already
            f, h = c[list(tri)], np.array([b for _, b in v])
            if not np.isfinite(h).all():
                continue
            K = np.linalg.solve(np.c_[f, np.ones(3)], h)
            for q in cut_up(Polygon(f).difference(ditch)):
                lid.append(np.stack([q[:, 0], np.c_[q, np.ones(3)] @ K, q[:, 1]], 1))
    return plan, lid


def trimmed(T, P):
    """Paving and grass that stick out of a floor. Returns which triangles go and what stays of them outside the tubes."""
    gone, rest = np.zeros(len(P), bool), []
    flat = shapely.make_valid(shapely.polygons(P[:, :, [0, 2]]))
    for i in np.unique(T.tree.query(flat, "intersects")[0]):
        if flat[i].area < 1e-4:
            continue
        for lev in T.levels(flat[i], 0.5):
            if not T.own[lev].any():
                continue
            floor = shapely.union_all(T.q[lev[T.own[lev]]])
            part = flat[i].intersection(floor)
            if part.area < 0.005:
                continue
            K = np.linalg.solve(np.c_[P[i][:, [0, 2]], np.ones(3)], P[i][:, 1])
            v = np.concatenate([np.array(q.exterior.coords) for q in parts(part)] or [np.zeros((0, 2))])
            if not len(v):
                continue
            d = np.c_[v, np.ones(len(v))] @ K - T.heights(v, lev, "y")
            if d.max() > -0.03 and d.mean() < 2.2 and d.min() > -1.5:
                gone[i] = True
                q = cut_up(flat[i].difference(floor))
                rest += [np.stack([w[:, 0], np.c_[w, np.ones(3)] @ K, w[:, 1]], 1) for w in q]
                break
    return gone, rest


def ground_kind(world, cache, x, z):
    return rt.COVER_KIND.get(rt.ground_class(argparse.Namespace(a=argparse.Namespace(world=world)), cache, x, z), "drive_asphalt")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--world", type=Path, required=True)
    a.add_argument("--out", type=Path, required=True)
    a.add_argument("--box", default="-7450,-7900,-6840,-7000", help="what lies in it is built anew")
    a = a.parse_args()
    a.out.mkdir(parents=True, exist_ok=False)
    frame = [float(v) for v in a.box.split(",")]
    T = Tubes(a.world, frame)
    old = Old(T.w)
    print(f"{sum(t.own and not t.stub for t in T.list)} tubes, {sum(t.stub for t in T.list)} ramps before mouths, {len(T.q)} pieces")
    S = decks.Store()
    mouths, wedge = shell(S, T, frame)
    heads = portals(S, T, old, mouths)
    outlines = ramps(S, T, old, heads)
    gaps = shapely.union_all([Q.difference(shapely.union_all(T.q[lev]).buffer(0.05)) for Q, lev in outlines] or [Polygon()])  # islands between two ramps
    plan, lid = poking(T, old, outlines)
    cache = {}
    for t in lid:
        n = np.cross(t[1] - t[0], t[2] - t[0])
        n = n / max(np.linalg.norm(n), 1e-9) * (1 if n[1] > 0 else -1)
        S._put(ground_kind(a.world, cache, *t.mean(0)[[0, 2]]), t[None], np.broadcast_to(n, (1, 3, 3)).copy(), t[None][..., [0, 2]].copy(), np.zeros((1, 3, 2)) + [0, 1], True)
    print(f"{len(mouths)} pieces of mouth, {len(wedge)} of closed wedge, {len(plan)} points of the ground dug away, {len(lid)} new pieces of lid")
    new_col = np.concatenate(S.col)
    col_tile = np.array([f"{int(x // 500)}_{int(z // 500)}" for x, z in new_col.mean(1)[:, [0, 2]]])
    manifest = json.loads((a.world / "manifest.json").read_text())
    entry = {t["id"]: t for t in manifest["tiles"]}
    done, grown = [], 0

    def put(rel, data):
        was = (a.world / rel).read_bytes()
        (a.out / rel).parent.mkdir(parents=True, exist_ok=True)
        (a.out / rel).write_bytes(data)
        done.append(f"{rel}\t{len(data)}\t{hashlib.md5(data).hexdigest()}\t{hashlib.md5(was).hexdigest()}\n")
        return len(data) - len(was)

    shapely.prepare(gaps)
    for t in sorted(set(col_tile) | {k for k, h in old.now.items() if not np.array_equal(h, T.w.tile(k)[1])}):
        B = decks.Bag()
        for key, rows in S.bag.d.items():
            if key[0] == t:
                B.d[key] += rows
        gone, kept = [], []
        counts = defaultdict(int)
        f = a.world / "bridges" / t / "bridges.glb"
        for kind, P, N, uv, mk in decks.read_nodes(f):
            out = old_parts(T, kind, P) if kind in UP else np.zeros(len(P), bool)
            if kind in LIDS:
                cut, rest = trimmed(T, P)
                out |= cut
                for w in rest:
                    n_ = np.cross(w[1] - w[0], w[2] - w[0])
                    n_ = n_ / max(np.linalg.norm(n_), 1e-9) * (1 if n_[1] > 0 else -1)
                    B.add(kind, w[None], np.broadcast_to(n_, (1, 3, 3)).copy(), w[None][..., [0, 2]].copy(), np.zeros((1, 3, 2)) + [0, 1])
                    kept.append(w)
            if kind in LIDS and not gaps.is_empty:  # the island between two ramps that are one now
                c = P.mean(1)
                on = shapely.contains_xy(gaps, c[:, 0], c[:, 2])
                for i in np.flatnonzero(on):
                    lev = min((l for _, l in outlines), key=lambda l: shapely.distance(shapely.Point(c[i][0], c[i][2]), T.q[l]).min())
                    out[i] = 0.25 < c[i][1] - T.heights(c[i][[0, 2]], lev, "y")[0] < 9
            if out.any():
                gone.append(P[out])
                counts[kind] += int(out.sum())
            B.add(kind, P[~out], N[~out], uv[~out], mk[~out])
        tmp = a.out / f"{t}.glb"
        n = struct.unpack_from("<I", f.read_bytes(), 12)[0]
        extras = json.loads(f.read_bytes()[20:20 + n]).get("asset", {}).get("extras", {})
        B.write(tmp, t, extras)
        grown += put(f"bridges/{t}/bridges.glb", tmp.read_bytes())
        tmp.unlink()
        raw = (a.world / f"tiles/{t}/buildings_col.bin").read_bytes()
        nv, nt = struct.unpack_from("<2I", raw, 0)
        v = np.frombuffer(raw, "<f4", nv * 3, 8).reshape(-1, 3)
        ix = np.frombuffer(raw, "<u4", nt * 3, 8 + 12 * nv).reshape(-1, 3)
        keep = np.ones(nt, bool)
        if gone:  # the solid goes with what is seen
            g = np.concatenate(gone)
            tri = v[ix].astype(float)
            d, k = cKDTree(g.mean(1)).query(tri.mean(1))
            near = np.flatnonzero(d < 0.03)
            size = lambda q: np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)
            keep[near[np.abs(size(tri[near]) - size(g[k[near]])) < 0.05 + 0.02 * size(g[k[near]])]] = False
        keep &= ~in_room(T, v[ix].astype(float))
        q = np.concatenate([new_col[col_tile == t], np.reshape(kept, (-1, 3, 3))]).reshape(-1, 3).astype("<f4")
        ix2 = np.concatenate([ix[keep], np.arange(len(q)).reshape(-1, 3) + nv]).astype("<u4")
        put(f"tiles/{t}/buildings_col.bin", struct.pack("<2I", nv + len(q), len(ix2)) + v.tobytes() + q.tobytes() + ix2.tobytes())
        print(t, "taken away", dict(counts), "solid", int((~keep).sum()), "| new solid", int((col_tile == t).sum()))
        if t in old.now and not np.array_equal(old.now[t], T.w.tile(t)[1]):
            put(f"tiles/{t}/height.bin", old.now[t].astype("<f4").tobytes())
            entry[t]["minY"] = round(min(entry[t]["minY"], float(old.now[t].min())), 2)
            e = json.loads((a.world / f"bridges/{t}/edit.json").read_text())
            ox, oz = (int(v_) * 500 for v_ in t.split("_"))
            have = {(d_[0], d_[1]): d_[2] for d_ in e["settle"]["drops"]}
            for j, i in np.argwhere(old.now[t] < T.w.tile(t)[1] - 0.0005):
                have[ox + 2 * int(i), oz + 2 * int(j)] = round(float(old.drop[t][j, i]), 3)
            e["settle"]["drops"] = [[x, z, d_] for (x, z), d_ in have.items()]
            grown += put(f"bridges/{t}/edit.json", json.dumps(e, ensure_ascii=False, separators=(",", ":")).encode())
        for g_ in ("buildings_col.bin", "height.bin"):
            if (a.out / f"tiles/{t}/{g_}").exists():
                entry[t]["files"][g_] = (a.out / f"tiles/{t}/{g_}").stat().st_size
    manifest["bridges"]["bytes"] += grown
    put("manifest.json", json.dumps(manifest, indent=1, ensure_ascii=False).encode())
    (a.out / "FILES.txt").write_text("".join(sorted(done)))
    print(f"{len(done)} files")


if __name__ == "__main__":
    main()

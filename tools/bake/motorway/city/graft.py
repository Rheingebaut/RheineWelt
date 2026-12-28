# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut", "pillow"]
# ///
"""Lays the strip of a renewed motorway into the city's squares (docs/dev/motorway.md, "Motorways inside the city").

    uv run tools/bake/motorway/city/graft.py --world <city world> --part <part of renew.py with its layers> --out <addition> --name city-a46

Out of the old squares go, inside the strip and at the height of the road: carriageway, markings, kerbs, what stands on the paving, and in tunnels
walls and ceiling. In come the new carriageway, tunnels, rails and signs. The ground runs from the new verge into the old ground over BLEND metres, never
under a house or another street. Decks, houses, other streets and the hill over a tunnel stay. Never writes into the world.
"""
import argparse
import io
import json
import shutil
import struct
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE), str(HERE.parent / "structures"), str(HERE.parents[1] / "full_area")]
import mesh as me
import one_deck
from lines import Stretch, paving
from surface import T, Surface

FULL, BLEND = 5.0, 12.0  # metres beside the paving: up to here the new ground, from there on the old
SEAM = 24.0  # metres before a square that stays in which road and ground run into its height
TRENCH = 3.8  # metres beside the paving that a tunnel is dug wide: one step of the grid behind the wall, which stands 0.9 m beside it
TRACK = 2.0  # metres from the middle of a railway track to the edge of its bed
EDGE = 4.0  # metres beside a square that stays in which the old solid floor stays under the new one
CUTTING = 20.0  # metres beside a track that a road carried over it leaves open
SPARE = 1.5  # metres round houses and other streets where the ground stays
NO_EDIT = json.dumps({"carve": [], "hideRoads": [], "settle": {"minDrop": 1e9, "radius": 0, "keep": [], "drops": []}}, separators=(",", ":")).encode()
CLEAR = 4.7  # metres that stay free over a lane under an old deck
ROOM = 4.95  # over a tunnel's road everything old goes up to here: the new ceiling is at 4.87
FLAT = ("road_", "drive_", "mark_", "verge_", "gutter", "kerb", "pave_", "path_", "bank_")
smooth = lambda v: (lambda x: x * x * (3 - 2 * x))(np.clip(v, 0, 1))  # noqa: E731


def tracks(square):
    """The railway tracks of a square that lie on the ground, as lines."""
    return [shapely.LineString(np.reshape(r["line"], (-1, 2))) for r in square.get("rails", ()) if not r.get("bridge") and not r.get("tunnel") and len(r["line"]) > 3]


class Strip:
    """The renewed carriageways and slip roads: for a point the metres inside the nearest paving (outside: negative), its height there, tunnel or bridge."""

    def __init__(self, stretch):
        self.lines = [c for c in stretch.lines if c.kind in ("main", "link")]
        self.tree = shapely.STRtree([shapely.LineString(c.p).buffer(max(c.wl.max(), c.wr.max()) + 32) for c in self.lines])
        self.streets = [c for c in stretch.lines if c.kind == "road"]

    def street(self, q, y, beside):
        """Which points belong to another street: over its paving or so many metres beside it, at its height."""
        out = np.zeros(len(q), bool)
        for c in self.streets:
            box = np.concatenate([c.p.min(0) - 20, c.p.max(0) + 20])
            m = np.flatnonzero((q >= box[:2]).all(1) & (q <= box[2:]).all(1) & ~out)
            if len(m):
                s, _, off = c.local(q[m])
                out[m] = (off < 0.5) & (c.inside(q[m]) > -beside) & (np.abs(c.val("h", s) - y[m]) < 1.5)
        return out

    def portals(self, q, before, behind, wide):
        """Which points lie at a tunnel's mouth: up to so many metres before it on the open road, behind it in the hill, beside the paving."""
        out = np.zeros(len(q), bool)
        for c in self.lines:
            k = np.flatnonzero(np.diff(c.tunnel.astype(int)))
            if not len(k):
                continue
            s, _, off = c.local(q)
            d = np.abs(s[:, None] - (c.s[k] + c.s[k + 1])[None] / 2).min(1)
            out |= (off < 0.5) & (d < np.where(c.flag("tunnel", s), behind, before)) & (c.inside(q) > -wide)
        return out

    def by_mouth(self, q, reach=90.0):
        if not hasattr(self, "mouths"):
            m = [c.p[k] for c in self.lines for k in np.flatnonzero(np.diff(c.tunnel.astype(int)))]
            self.mouths = np.array(m) if m else np.zeros((0, 2))
        return (np.hypot(q[:, None, 0] - self.mouths[None, :, 0], q[:, None, 1] - self.mouths[None, :, 1]) < reach).any(1)

    def at(self, q, y=None):
        """`y` = heights of the points: then the road nearest in height counts among those whose strip the point lies in; without, the one on the ground
        before the one on a bridge above it."""
        q = np.asarray(q, float)
        best = {"in": np.full(len(q), -99.0), "y": np.full(len(q), np.nan), "tunnel": np.zeros(len(q), bool), "bridge": np.zeros(len(q), bool), "line": np.full(len(q), -1)}
        if not len(q):
            return best
        score = np.full(len(q), 1e9)
        a, b = self.tree.query(shapely.points(q), "intersects")
        for k in np.unique(b):
            c, i = self.lines[k], a[b == k]
            s, _, off = c.local(q[i])
            d = np.where(off < 0.5, c.inside(q[i]), -99.0)
            h = c.val("h", s)
            v = np.maximum(-d, 0) + (30.0 * c.flag("bridge", s) if y is None else 3 * np.maximum(np.abs(y[i] - h) - 1, 0))
            m = v < score[i]
            j = i[m]
            score[j] = v[m]
            best["in"][j], best["y"][j], best["line"][j] = d[m], h[m], k
            best["tunnel"][j], best["bridge"][j] = c.flag("tunnel", s)[m], c.flag("bridge", s)[m]
        return best


def stubs(strip, P):
    """Walls of the old mouths: connected pieces no higher than a lorry, on open ground within 6 m of the paving and 90 m of a tunnel."""
    if not len(P):
        return np.zeros(0, bool)
    n = one_deck.pieces(P.reshape(-1, 3), np.arange(len(P) * 3).reshape(-1, 3))
    mid = P.mean(1)
    e = strip.at(mid[:, [0, 2]], mid[:, 1])
    near = (e["in"] > -6) & ~e["tunnel"] & ~e["bridge"] & strip.by_mouth(mid[:, [0, 2]])
    up = P[:, :, 1].max(1) - e["y"]
    bad = np.zeros(n.max() + 1, bool)
    bad[n[~near | (up > 4.6)]] = True
    return ~bad[n]


def split(P, extra, need, size=0.8, rounds=7):
    """Halves the longest edge of the needed triangles until they are small. `extra`: (n, 3, k) values of the corners that go along."""
    for _ in range(rounds):
        e = np.linalg.norm(P[:, [1, 2, 0]] - P, axis=2)
        m = need & (e.max(1) > size)
        if not m.any():
            break
        k, i = e[m].argmax(1), np.arange(int(m.sum()))
        a, b, c = k, (k + 1) % 3, (k + 2) % 3
        out = []
        for V in (P, extra):
            U = V[m]
            mid = (U[i, a] + U[i, b]) / 2
            one, two = U.copy(), U.copy()
            one[i, b], two[i, a] = mid, mid
            out.append(np.concatenate([V[~m], one, two]))
        P, extra = out
        need = np.concatenate([need[~m], need[m], need[m]])
    return P, extra


def old_road(old, q):
    """Height of the road a square that stays has at points: the highest floor just over its ground, or the ground itself. A road of the city's own
    bake is a solid of its own, up to some decimetres over the ground, and new paving that runs to the ground would end in a step there."""
    g = old.ground(q)
    have = g + 0.03
    i, h = old.floors(q)
    ok = (h > g[i] - 0.1) & (h < g[i] + 0.7)
    np.maximum.at(have, i[ok], h[ok])
    return have


def buries(before, after, road, track):
    """Where raising the ground would bury a railway: on its bed, and in the cutting under a road that is carried over it."""
    return (after > before) & ((track < TRACK + 1) | ((track < CUTTING) & (road - before > 3)))


def lift(strip, P, extra):
    """Old concrete that hangs lower than CLEAR over a lane is raised to that height; what has no deck above it leaves. → triangles, their extra values, how many were touched."""
    if not len(P):
        return P, extra, 0
    mid = P.mean(1)
    size = np.linalg.norm(P - mid[:, None], axis=2).max(1)
    e = strip.at(mid[:, [0, 2]])
    low = (e["in"] > -size - 0.2) & ~e["tunnel"] & ~e["bridge"] & (P[:, :, 1].min(1) - e["y"] < CLEAR) & (P[:, :, 1].max(1) - e["y"] > 0.1)
    if not low.any():
        return P, extra, 0
    n = one_deck.pieces(P.reshape(-1, 3), np.arange(len(P) * 3).reshape(-1, 3))
    top = np.full(n.max() + 1, -1e9)
    np.maximum.at(top, n, P[:, :, 1].max(1))
    A, X = split(P[low], np.concatenate([extra[low], np.repeat(top[n[low]][:, None, None], 3, 1)], 2), np.ones(int(low.sum()), bool))
    q = A.reshape(-1, 3)
    v = strip.at(q[:, [0, 2]])
    up = q[:, 1] - v["y"]
    over = ((v["in"] > -0.25) & (up > -1.6) & (up < CLEAR) & ~v["tunnel"] & ~v["bridge"]).reshape(-1, 3)
    y = np.where(over, v["y"].reshape(-1, 3) + CLEAR, A[:, :, 1])
    road = v["y"].reshape(-1, 3).min(1)
    nn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0])
    upright = np.abs(nn[:, 1]) <= 0.7 * np.linalg.norm(nn, axis=1)
    # a wall that would only be raised at some of its corners would stand stretched across the lane: it leaves
    torn = upright & ~over.all(1) & (A[:, :, 1].max(1) - road < CLEAR)
    gone = over.any(1) & ((X[:, 0, -1] - road < CLEAR) | (over.all(1) & (np.ptp(A[:, :, 1], axis=1) > 0.3)) | torn)
    A[:, :, 1] = y
    return np.concatenate([P[~low], A[~gone]]), np.concatenate([extra[~low], X[~gone, :, :-1]]), int(over.any(1).sum())


def goes(strip, P, flat, kind=None):
    """Which old triangles (n, 3, 3) leave. `flat` = faces one can drive on or see from above."""
    mid = P.mean(1)
    e = strip.at(mid[:, [0, 2]], mid[:, 1])
    up = mid[:, 1] - e["y"]
    on = e["in"] > -0.05
    out = on & (np.abs(up) < 0.75) & (flat | (kind is not None))  # surface and paint
    out |= on & (up > 0.02) & (up < 4.4) & ~flat & (P[:, :, 1].max(1) - e["y"] < 4.45)  # what stands on the paving
    out |= on & e["bridge"] & (P[:, :, 1].max(1) - e["y"] > 0.15) & (up > -1.5) & (up < 2)  # the old parapet of a deck whose lanes reach further now
    low = strip.at(mid[:, [0, 2]])
    tube = low["tunnel"] | strip.portals(mid[:, [0, 2]], 8, 0, 1.25)
    out |= tube & (low["in"] > -1.25) & (mid[:, 1] - low["y"] > -1.2) & (mid[:, 1] - low["y"] < ROOM)  # the old tube and its mouth
    return out


class Graft:
    def __init__(self, world, part, out, name):
        self.world, self.part, self.out, self.name = world, part, out, name
        self.st = Stretch(part)
        self.strip, self.old = Strip(self.st), Surface(world)
        self.man, self.new = (json.loads((w / "manifest.json").read_text()) for w in (world, part))
        self.files, self.report = {}, defaultdict(Counter)
        self.moved, self.squares = {}, []

    def spared(self, t):
        """Ground that must not move: under houses and railway tracks and beside other streets, as distance in metres from the grid's points."""
        i, j = map(int, t.split("_"))
        gx, gz = np.meshgrid(i * T + np.arange(251) * 2.0, j * T + np.arange(251) * 2.0)
        q = np.stack([gx.ravel(), gz.ravel()], 1)
        cell = shapely.box(i * T - 20, j * T - 20, i * T + T + 20, j * T + T + 20)
        shapes = []
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                f = self.world / "tiles" / f"{i + a}_{j + b}" / "data.json"
                if not f.exists():
                    continue
                d = json.loads(f.read_text())
                for h in d["buildings"]:
                    ring = h.get("outline") or h.get("ring") or h.get("polygon") or h.get("footprint")
                    ring = ring[0] if ring and isinstance(ring[0], list) and isinstance(ring[0][0], (list, float, int)) and len(ring[0]) > 2 else ring
                    if ring:
                        g = shapely.Polygon(np.asarray(ring, float).reshape(-1, 2))
                        shapes.append(g if g.is_valid else g.buffer(0))
                shapes += [l.buffer(TRACK) for l in tracks(d)]
        for c in self.strip.streets:
            if not shapely.LineString(c.p).intersects(cell):
                continue
            free = ~(c.bridge | c.tunnel)
            for k in np.flatnonzero(free[:-1] & free[1:]):
                shapes.append(paving(c, c.s[k], c.s[k + 1], 1.0, 1.0))
        far = np.full(len(q), 99.0)
        near = np.flatnonzero(self.strip.at(q)["in"] > -31)
        if len(near) and shapes:
            (a, _), d = shapely.STRtree(shapes).query_nearest(shapely.points(q[near]), max_distance=20, return_distance=True)
            np.minimum.at(far, near[a], d)
        return q, far

    def seam(self, t, q):
        """How much of the new ground a point has beside squares that stay as they are: at their edge the ground keeps its height, or there would be a
        gap; the new paving follows it (`layers`). 0–1"""
        i, j = map(int, t.split("_"))
        u, v = q[:, 0] - i * T, q[:, 1] - j * T
        f = np.ones(len(q))
        for a, b, d in ((-1, 0, u), (1, 0, T - u), (0, -1, v), (0, 1, T - v)):
            n = f"{i + a}_{j + b}"
            if n not in self.squares and self.old.grid(n) is not None:
                f = np.minimum(f, smooth(d / SEAM))
        return f

    def lifted(self, t, q, y=None):
        """What is added to the height of new things near a square that stays, so that they meet it: paving (`y`: its heights) runs to the old road's
        height, what stands at its edge goes with it, what stands further off goes with the ground. (n,)"""
        f = self.seam(t, q)
        out, k = np.zeros(len(q)), np.flatnonzero(f < 1)
        if not len(k):
            return out
        e = self.strip.at(q[k])
        have = old_road(self.old, q[k])
        to = np.clip((have - (e["y"] if y is None else y[k])) * (1 - f[k]), -0.8, 0.8)
        if y is None:
            to = np.where(e["in"] > -1.5, to, self.height(t, q[k], self.moved))
        out[k] = np.where(e["bridge"] | e["tunnel"] | np.isnan(have), 0, np.nan_to_num(to))
        return out

    def track_distance(self, t, q):
        """Metres from each point to the nearest railway track on the ground, 99 where none is near."""
        i, j = map(int, t.split("_"))
        files = (self.world / "tiles" / f"{i + a}_{j + b}" / "data.json" for a in (-1, 0, 1) for b in (-1, 0, 1))
        lines = [l for f in files if f.exists() for l in tracks(json.loads(f.read_text()))]
        out = np.full(len(q), 99.0)
        if lines:
            (k, _), d = shapely.STRtree(lines).query_nearest(shapely.points(q), max_distance=CUTTING, return_distance=True, all_matches=False)
            out[k] = d
        return out

    def ground(self, t):
        """→ the grid of heights, and how much of the new ground each point has (0–1)."""
        q, free = self.spared(t)
        self.free[t] = free
        h0 = np.fromfile(self.world / "tiles" / t / "height.bin", "<f4").astype(float)
        h1 = np.fromfile(self.part / "tiles" / t / "height.bin", "<f4").astype(float)
        e = self.strip.at(q)
        away = np.maximum(-e["in"], 0)
        w = smooth(1 - (away - FULL) / (BLEND - FULL))
        w = np.where(e["in"] > -1.6, 1.0, np.minimum(w, smooth((free - SPARE) / 3)))
        w = np.where(e["bridge"], 0.0, w)
        # one step of the grid behind a portal the trench is as wide as the portal, or the slope down to it would stand before its face
        mouth = self.strip.portals(q, 0, 3.5, 9.0) & (free > 1)
        w = np.where(e["tunnel"], ((e["in"] > -TRENCH) | mouth).astype(float), w)
        ramp = self.strip.portals(q, 33, 0, 4.8) & ~e["tunnel"] & ~e["bridge"] & (free > 0)  # beside it stand the portal's wings
        h1 = np.where(ramp | (mouth & e["tunnel"]), np.minimum(h1, e["y"] - 0.1), h1)
        w = np.where(ramp, 1.0, w)
        h = h0 * (1 - w) + h1 * w
        f = np.where(e["tunnel"], 1.0, self.seam(t, q))
        self.moved[t] = ((h0 - h) * (1 - f)).astype("<f4").reshape(251, 251)
        h = h0 * (1 - f) + h * f
        h = np.where(buries(h0, h, e["y"], self.track_distance(t, q)), h0, h)
        return h.astype("<f4").reshape(251, 251), w.reshape(251, 251)

    def glb(self, name, t):
        f = self.world / name
        if not f.exists():
            return
        g, parts = one_deck.read_glb(f.read_bytes())
        gone = 0
        for p in parts:
            kind = g["materials"][p["material"]]["name"]
            self.cut(p)
            P = p["at"]["POSITION"][0][p["tri"]].astype(float)
            n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            flat = np.abs(n[:, 1]) > 0.7 * np.maximum(np.linalg.norm(n, axis=1), 1e-9)
            out = goes(self.strip, P, flat, kind if kind.startswith(FLAT) else None)
            if kind.startswith(("bank_", "verge_", "kerb", "gutter", "road_", "mark_", "drive_")):  # the new verge takes the place of the old one
                q, y = P.mean(1)[:, [0, 2]], P[:, :, 1].mean(1)
                e = self.strip.at(q)
                m = (e["in"] > -FULL) & ~e["bridge"] & ~e["tunnel"] & (y - e["y"] > -6) & (y - e["y"] < (6 if name.startswith("roads/") else 4.4)) & (self.weight(t, q) > 0.5) & ~out
                m[m] = ~self.strip.street(q[m], y[m], 2.5 if kind.startswith(("road_", "mark_")) else 0.5)
                out |= m
            if name.startswith("bridges/") and kind.startswith(("concrete", "soffit")):
                out |= stubs(self.strip, P)
            if name.startswith("roads/"):  # drawn on the ground, so no deck: up the bank beside the road it was draped over the rock
                e = self.strip.at(P.mean(1)[:, [0, 2]], P[:, :, 1].mean(1))
                up = P[:, :, 1].mean(1) - e["y"]
                out |= (e["in"] > -0.3) & ~e["tunnel"] & ~e["bridge"] & (up > -3) & (up < np.where(flat, 4.4, 9))
            if not kind.startswith(("concrete", "soffit")):  # nothing drawn hangs in the room over the lanes; old concrete there is raised
                low = self.strip.at(P.mean(1)[:, [0, 2]])
                up = P[:, :, 1].mean(1) - low["y"]
                out |= (low["in"] > -0.05) & ~low["bridge"] & (up > 0.02) & (up < CLEAR)
            p["tri"] = p["tri"][~out]
            if name.startswith("bridges/") and kind.startswith(("concrete", "soffit")):
                self.report[t]["raised"] += self.raise_part(p)
            gone += int(out.sum())
            self.report[t][f"old {kind.split('_')[0]}"] += int(out.sum())
        if gone:
            self.files[name] = (g, parts)

    @staticmethod
    def corners(p):
        """The triangles of a part (n, 3, 3) and the other values of their corners side by side."""
        V = [p["at"][k][0][p["tri"]].astype(float) for k in p["at"] if k != "POSITION"]
        P = p["at"]["POSITION"][0][p["tri"]].astype(float)
        return P, np.concatenate(V, 2) if V else np.zeros((len(P), 3, 0))

    @staticmethod
    def put(p, P, X):
        at, c = {}, 0
        for k, (a, head) in p["at"].items():
            if k == "POSITION":
                at[k] = (P.reshape(-1, 3).astype("<f4"), head)
                continue
            x = X[:, :, c:c + a.shape[1]].reshape(-1, a.shape[1])
            at[k] = ((np.rint(x) if a.dtype.kind in "iu" else x).astype(a.dtype), head)
            c += a.shape[1]
        p["at"], p["tri"] = at, np.arange(len(P) * 3).reshape(-1, 3)

    def cut(self, p):
        """Large old triangles over the edge of the new paving are cut small there: they leave or stay as a whole, and the edge would be ragged."""
        if not len(p["tri"]):
            return
        P, X = self.corners(p)
        done, changed = [], False
        for _ in range(14):  # only what still lies over the edge is halved again
            long = np.linalg.norm(P[:, [1, 2, 0]] - P, axis=2).max(1)
            mid = P.mean(1)
            size = np.linalg.norm(P - mid[:, None], axis=2).max(1)
            e = self.strip.at(mid[:, [0, 2]])
            over = (long > 0.6) & (np.abs(e["in"] + 0.05) < size) & (P[:, :, 1].min(1) - e["y"] < CLEAR) & (P[:, :, 1].max(1) - e["y"] > -1.5)
            done.append((P[~over], X[~over]))
            if not over.any():
                break
            P, X = split(P[over], X[over], np.ones(int(over.sum()), bool), 0.6, 1)
            changed = True
        else:
            done.append((P, X))
        if changed:
            self.put(p, *(np.concatenate(v) for v in zip(*done)))

    def raise_part(self, p):
        P, X = self.corners(p)
        P, X, n = lift(self.strip, P, X)
        if n:
            self.put(p, P, X)
        return n

    def weight(self, t, q):
        i, j = map(int, t.split("_"))
        k = np.clip(np.rint((q - [i * T, j * T]) / 2).astype(int), 0, 250)
        return self.w[t][k[:, 1], k[:, 0]]

    def solids(self, name, t, extra=None):
        f = self.world / name
        P, tri = one_deck.read_solid(f.read_bytes()) if f.exists() else (np.zeros((0, 3), "<f4"), np.zeros((0, 3), np.int64))
        V = P[tri].astype(float)
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
        flat = np.abs(n[:, 1]) > 0.7 * np.maximum(np.linalg.norm(n, axis=1), 1e-9)
        out = goes(self.strip, V, flat) | (stubs(self.strip, V) if name.endswith("buildings_col.bin") else False) if len(V) else np.zeros(0, bool)
        # at the edge of a square that stays the old floor stays as it is: the new triangles there may belong to that square, and a hole would open
        edge = flat & (self.seam(t, V.mean(1)[:, [0, 2]]) < smooth(EDGE / SEAM)) if len(V) else out
        keep, floor = V[~out & ~edge], V[edge]
        self.report[t]["old solids gone"] += len(V) - len(keep)
        if name.endswith("buildings_col.bin"):
            keep, _, n = lift(self.strip, keep, np.zeros((len(keep), 3, 0)))
            self.report[t]["raised solids"] += n
        keep = np.concatenate([keep, floor]) if len(floor) else keep
        if extra is None and len(keep) == len(V) and not self.report[t]["raised solids"]:
            return
        s = me.Soup([t])
        s.col[t] = [keep] + ([extra] if extra is not None else [])
        raw, self.report[t]["solids"] = s.solids(t)
        self.files[name] = one_deck.read_solid(raw)

    def layers(self, t):
        """The new triangles of the strip: {kind: (n, 3, 10)} and the solid ones."""
        draw, solid = defaultdict(list), []
        for f in sorted((self.part / "parts" / t).glob("*.npz")):
            with np.load(f) as z:
                for k in z.files:
                    V = z[k]
                    if f.stem == "carriageway":  # streets, banks and bridges of the bake stay out: only what lies on the renewed paving
                        mid = V[:, :, :3].mean(1)
                        e = self.strip.at(mid[:, [0, 2]], mid[:, 1])
                        y = e["y"].copy()  # with the slope across the road: a street that joins lies a little higher
                        for n in np.unique(e["line"][e["line"] >= 0]):
                            m = e["line"] == n
                            y[m] = self.st.y(self.strip.lines[n], mid[m][:, [0, 2]])
                        near = np.where(self.seam(t, mid[:, [0, 2]]) < 1, 0.6, 0.06)  # beside a square that stays the bake runs it to the height there
                        V = V[(e["in"] > -0.1) & (np.abs(mid[:, 1] - y) < near)]
                        if k.startswith("draw:mark_") and len(V):  # no stroke of a hatching reaches over the grass between two roads
                            c = np.concatenate([V[:, :, :3], (V[:, :, :3] + V[:, [1, 2, 0], :3]) / 2], 1)
                            V = V[(self.strip.at(c.reshape(-1, 3)[:, [0, 2]], c.reshape(-1, 3)[:, 1])["in"].reshape(-1, 6) > -0.3).all(1)]
                        if k.startswith("draw:") and not k[5:].startswith(("road_motorway", "mark_")):
                            continue
                    if len(V):
                        V = V.astype(float)
                        p = V[:, :, :3].reshape(-1, 3)
                        V[:, :, 1] += self.lifted(t, p[:, [0, 2]], p[:, 1] if f.stem == "carriageway" else None).reshape(-1, 3)
                    if len(V):
                        (solid.append(V.astype(float)) if k == "solid" else draw[k[5:]].append(V.astype(float)))
        return {k: np.concatenate(v) for k, v in draw.items()}, np.concatenate(solid) if solid else np.zeros((0, 3, 3))

    def opened(self, t, solid):
        """Cells of the grid over a tunnel that had a hill or its lid and have nothing now: the old lid was thin there and left with the old ceiling. (250, 250)"""
        i, j = map(int, t.split("_"))
        gone = np.zeros((250, 250), bool)
        f = self.world / "tiles" / t / "buildings_col.bin"
        P, tri = one_deck.read_solid(f.read_bytes()) if f.exists() else (np.zeros((0, 3), "<f4"), np.zeros((0, 3), np.int64))
        V = P[tri].astype(float)
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
        flat = np.abs(n[:, 1]) > 0.7 * np.maximum(np.linalg.norm(n, axis=1), 1e-9)
        left = np.concatenate([V[~goes(self.strip, V, flat)], solid]) if len(V) else solid
        n = np.abs(np.cross(left[:, 1] - left[:, 0], left[:, 2] - left[:, 0])[:, 1])
        left = left[n > 1e-6]
        tree = shapely.STRtree(shapely.polygons(left[:, :, [0, 2]])) if len(left) else None
        for u, v in ((a, b) for a in (0.1, 0.3, 0.5, 0.7, 0.9) for b in (0.1, 0.3, 0.5, 0.7, 0.9)):  # a slot may be half a metre wide
            q = np.stack(np.meshgrid(i * T + (np.arange(250) + u) * 2, j * T + (np.arange(250) + v) * 2), -1).reshape(-1, 2)
            e = self.strip.at(q)
            k = np.flatnonzero(e["tunnel"] & (e["in"] > -TRENCH - 4))
            if not len(k):
                continue
            had = self.old.ground(q[k])
            a, h = self.old.floors(q[k])
            np.maximum.at(had, a, h)
            has = self.height(t, q[k])
            if tree is not None:
                a, b = tree.query(shapely.points(q[k]), "intersects")
                np.maximum.at(has, a, left[b][:, :, 1].min(1))  # its lowest corner: a slope that reaches down is no lid
            open_ = (had > e["y"][k] + 4) & (has < e["y"][k] + 4)
            gone.ravel()[k[open_]] = True
        return gone

    def lid(self, t, solid):
        """The hill over what a tunnel's trench is wider now, at the height the ground had: (n, 3, 3), from the old lid to the old ground."""
        i, j = map(int, t.split("_"))
        q = np.stack(np.meshgrid(i * T + np.arange(251) * 2.0, j * T + np.arange(251) * 2.0), -1).reshape(-1, 2)
        e = self.strip.at(q)
        h0 = np.fromfile(self.world / "tiles" / t / "height.bin", "<f4").astype(float)
        dug = e["tunnel"] & (h0 > e["y"] + 2) & (self.h[t].ravel() < h0 - 1)
        gone = self.opened(t, solid) if e["tunnel"].any() else np.zeros((250, 250), bool)
        if not dug.any() and not gone.any():
            return np.zeros((0, 3, 3))
        near = np.flatnonzero(e["in"] > -TRENCH - 4)
        k, h = self.old.floors(q[near])
        roof = np.full(len(q), -np.inf)
        m = (h > e["y"][near[k]] + 4.9) & (h < e["y"][near[k]] + 16)
        np.maximum.at(roof, near[k[m]], h[m])
        top = np.where(h0 > e["y"] + 2, h0, np.where(np.isfinite(roof), roof, np.nan))
        top = np.where(e["in"] > -1.5, np.maximum(top, e["y"] + 5), top)
        # an open slip road beside the tunnel: the lid runs on to its verge at the height the ground had, and under its paving
        side = ~e["tunnel"] & ~self.strip.portals(q, 33, 0, 9.0)
        top = np.where(~side, top, np.where(e["in"] > -0.5, np.minimum(h0, e["y"] - 0.05), h0))
        four = lambda a: np.stack([a.reshape(251, 251)[c] for c in (np.s_[:-1, :-1], np.s_[:-1, 1:], np.s_[1:, :-1], np.s_[1:, 1:])], -1)  # noqa: E731
        inside = (four(e["tunnel"]) | (four(e["in"]) < -9)).all(-1)
        y, ok = four(top), (four(dug).any(-1) | gone) & (inside | four(e["tunnel"]).any(-1))
        y, x, z = y[ok], four(q[:, 0])[ok], four(q[:, 1])[ok]
        floor = four(e["y"])[ok] + 5.6
        some = np.isfinite(y).any(1)
        mean = np.where(some, np.nan_to_num(y).sum(1) / np.maximum(np.isfinite(y).sum(1), 1), np.nanmax(np.where(np.isfinite(floor), floor, -1e9), 1))
        y = np.where(np.isnan(y), mean[:, None], y)
        P = np.stack([x, y, z], -1)
        P, edge = np.concatenate([P[:, [0, 2, 1]], P[:, [1, 2, 3]]]), np.tile(~inside[ok], 2)
        A = split(P[edge], np.zeros((int(edge.sum()), 3, 0)), np.ones(int(edge.sum()), bool), 0.4, 9)[0] if edge.any() else P[edge]
        c = A.mean(1)
        e = self.strip.at(c[:, [0, 2]])
        beside = ~e["bridge"] & (e["in"] < -0.1) & (e["in"] > -9) & ~self.strip.portals(c[:, [0, 2]], 33, 0, 4.0) & (c[:, 1] > self.height(t, c[:, [0, 2]]) + 0.1)
        L = np.concatenate([P[~edge], A[e["tunnel"] | beside]])  # at a portal cut along its face
        e = self.strip.at(L.mean(1)[:, [0, 2]])
        return L[(e["in"] < -0.1) | (L[:, :, 1].min(1) > e["y"] + CLEAR)]  # never in the room over the lanes

    def add_glb(self, t, draw):
        """The new triangles join the square's bridges.glb."""
        s = me.Soup([t])
        for k, v in draw.items():
            s.d[t, k].append(v)
        tmp = self.out / "new.glb"
        s.write_glb(tmp, t, self.st.credit)
        g1, p1 = one_deck.read_glb(tmp.read_bytes())
        tmp.unlink()
        name = f"bridges/{t}/bridges.glb"
        if name not in self.files:
            f = self.world / name
            self.files[name] = one_deck.read_glb(f.read_bytes()) if f.exists() else (g1 | {"materials": []}, [])
        g, parts = self.files[name]
        have = {m["name"]: n for n, m in enumerate(g["materials"])}
        for p in p1:
            kind = g1["materials"][p["material"]]["name"]
            if kind not in have:
                have[kind] = len(g["materials"])
                g["materials"].append({"name": kind})
            parts.append({**p, "material": have[kind], "node": {**p["node"], "name": f"{kind}_motorway"}})
            self.report[t]["new drawn"] += len(p["tri"])

    def plants(self, t):
        i, j = map(int, t.split("_"))
        for name, size in (("trees.bin", 16), ("shrubs.bin", 8)):
            f = self.world / "tiles" / t / name
            if not f.exists():
                continue
            b = f.read_bytes()
            a = np.frombuffer(b, np.uint8, offset=4).reshape(-1, size).copy()
            xz = a[:, :4].copy().view("<u2").reshape(-1, 2) / 100 + [i * T, j * T]
            e = self.strip.at(xz)
            g0 = self.old.ground(xz)
            low = np.abs(g0 - e["y"]) < 9
            # in a tunnel the grid is its floor: low green beside it would stand on the road, trees on the hill have their own height
            under = a[:, 4:8].copy().view("<f4").reshape(-1) < e["y"] + 4 if size == 16 else True
            keep = ~(np.where(e["tunnel"], under & (e["in"] > -4.5), (e["in"] > (-4.5 if size == 16 else -2.6)) & low))
            if size == 16:  # the ground under a trunk may have moved
                w = (self.weight(t, xz) > 0) & ~((e["tunnel"]) & (e["in"] > -6))
                y = a[:, 4:8].copy().view("<f4").reshape(-1)
                y[w] += (self.height(t, xz) - g0)[w].astype("<f4")
                a[:, 4:8] = y.astype("<f4").reshape(-1, 1).view(np.uint8)
            self.report[t][name] = -int((~keep).sum())
            self.files[f"tiles/{t}/{name}"] = struct.pack("<I", int(keep.sum())) + a[keep].tobytes()

    def height(self, t, q, of=None):
        i, j = map(int, t.split("_"))
        q = np.clip(q, [i * T, j * T], [i * T + T - 1e-6, j * T + T - 1e-6])
        s = Surface.__new__(Surface)
        s.grids = {t: (of or self.h)[t]}
        s.grid = lambda n: s.grids.get(n)
        return s.ground(q)

    def pictures(self, t):
        w = np.asarray(Image.fromarray((self.w[t] * 255).astype(np.uint8)).resize((1024, 1024), Image.BILINEAR), float) / 255
        old, new = (self.world / "tiles" / t, self.part / "tiles" / t)
        a, b = (np.asarray(Image.open(d / "surface.png")) for d in (old, new))
        o = io.BytesIO()
        c = np.where(w > 0.5, b, a)
        rock = self.rock(t) & np.isin(c, (1, 2))
        c[rock] = 5  # the bank beside the road was painted as asphalt: rough grass
        Image.fromarray(c.astype(np.uint8)).save(o, "PNG", optimize=True)
        self.files[f"tiles/{t}/surface.png"] = o.getvalue()
        for name, q in (("ground.webp", 82), ("ground_far.webp", 70)):
            a = Image.open(old / name).convert("RGB")
            b = Image.open(new / name).convert("RGB").resize(a.size, Image.BICUBIC)
            m = Image.fromarray((w * 255).astype(np.uint8)).resize(a.size, Image.BILINEAR)
            o = io.BytesIO()
            c = Image.composite(b, a, m)
            grass = Image.blend(c, Image.new("RGB", c.size, (103, 109, 72)), 0.75)
            Image.composite(grass, c, Image.fromarray((rock * 255).astype(np.uint8)).resize(a.size, Image.BILINEAR)).save(o, "WEBP", quality=q, method=6)
            self.files[f"tiles/{t}/{name}"] = o.getvalue()

    def rock(self, t):
        """Steep ground beside the strip that belongs to no street and no house, as pixels of the surface picture."""
        i, j = map(int, t.split("_"))
        gz, gx = np.gradient(self.h[t].astype(float), 2.0)
        q = np.stack(np.meshgrid(i * T + np.arange(251) * 2.0, j * T + np.arange(251) * 2.0), -1).reshape(-1, 2)
        e = self.strip.at(q)
        m = (np.hypot(gx, gz).ravel() > 0.35) & (e["in"] < -0.5) & (e["in"] > -30) & ~e["bridge"] & (self.free[t] > 1.0) & (np.abs(self.h[t].ravel() - e["y"]) < 14)
        return np.asarray(Image.fromarray((m.reshape(251, 251) * 255).astype(np.uint8)).resize((1024, 1024), Image.BILINEAR)) > 127

    def shown(self, t):
        """Ground that was left out of the picture under the old street and its banks is seen again beside the new paving."""
        name = f"roads/{t}/terrain_hide.bin"
        f = self.world / name
        if not f.exists():
            return
        bits = np.unpackbits(np.frombuffer(f.read_bytes(), np.uint8), bitorder="little")
        i, j = map(int, t.split("_"))
        q = np.stack(np.meshgrid(i * T + np.arange(251) * 2.0, j * T + np.arange(251) * 2.0), -1).reshape(-1, 2)
        w = np.where(self.strip.at(q)["tunnel"].reshape(251, 251), 0, self.w[t])
        cell = np.minimum(np.minimum(w[:-1, :-1], w[1:, :-1]), np.minimum(w[:-1, 1:], w[1:, 1:])) > 0.5
        bits[:125000][np.repeat(cell.ravel(), 2)] = 0
        self.files[name] = np.packbits(bits, bitorder="little").tobytes()

    def run(self):
        squares = self.squares = [t["id"] for t in self.new["tiles"]]
        self.h, self.w, self.free = {}, {}, {}
        for t in squares:
            self.h[t], self.w[t] = self.ground(t)
        for t in squares:
            if not self.w[t].any() and not any((self.part / "parts" / t).glob("*.npz")):
                continue
            for n in ("roads.glb", "markings.glb"):
                self.glb(f"roads/{t}/{n}", t)
            self.glb(f"bridges/{t}/bridges.glb", t)
            draw, solid = self.layers(t)
            lid = self.lid(t, solid)
            if len(lid):
                s = me.Soup([t])
                s.add("bank_grass", lid, lid[..., [0, 2]], up=True)
                for (_, k), v in s.d.items():
                    draw[k] = np.concatenate([draw[k], *v]) if k in draw else np.concatenate(v)
                solid = np.concatenate([solid, *s.col[t]])
                self.report[t]["hill closed"] += len(lid)
            if draw:
                self.add_glb(t, draw)
            self.solids(f"tiles/{t}/buildings_col.bin", t, solid if len(solid) else None)
            if (self.world / f"roads/{t}/collision.bin").exists():
                self.solids(f"roads/{t}/collision.bin", t)
            self.files[f"tiles/{t}/height.bin"] = self.h[t].tobytes()
            self.plants(t)
            self.pictures(t)
            self.shown(t)
            for layer in ("roadside", "structures"):
                f = self.part / layer / f"{t}.json"
                if f.exists():
                    b = f.read_bytes()
                    j = json.loads(b)
                    if j.get("guard") and self.moved[t].any():  # the solid of a rail goes with the rail
                        for g in j["guard"]:
                            a = np.array(g[2:], float).reshape(-1, 5)
                            a[:, 1] += self.lifted(t, np.clip(a[:, [0, 2]], [int(t.split("_")[0]) * T, int(t.split("_")[1]) * T], None))
                            g[2:] = a.round(3).ravel().tolist()
                        b = json.dumps(j, ensure_ascii=False, separators=(",", ":")).encode()
                    self.files[f"{layer}/{t}.json"] = b.replace(f"signs-{self.part.name}-".encode(), f"signs-{self.name}-".encode())
            print(t, dict(self.report[t]), flush=True)
        for f in sorted((self.part / "roadside").glob("signs-*")):
            self.files[f"roadside/{f.name.replace(self.part.name, self.name, 1)}"] = f.read_bytes()
        self.write()

    def heights_told(self):
        """Lanes in tunnels and on decks are told by height in crossings.json: the entries of the renewed ways at their new height. → tubes, upper lines"""
        have = json.loads((self.world / "bridges" / "crossings.json").read_text())
        ways = {w["id"] for l in json.loads((self.part / "alignment.json").read_text())["lines"] if l["kind"] in ("main", "link") for w in l["ways"]}
        out = []
        for key, lower in (("tubes", True), ("upperLines", False)):
            new = []
            for u in have[key]:
                if not ways & set(u.get("ways") or [u.get("way")]):
                    continue
                p = np.array(u["line"], float)
                e = self.strip.at(p[:, [0, 2]], p[:, 1])
                m = (e["in"] > -0.5) & (np.abs(e["y"] - p[:, 1]) < 1.5) & (e["tunnel"] if lower else ~e["tunnel"])
                if (np.abs(e["y"] - p[:, 1])[m] > 0.02).any():
                    new.append({**u, "line": [[q[0], round(float(y), 2), q[2]] if k else q for q, y, k in zip(u["line"], e["y"], m)]})
            out.append(new)
        print("heights told anew: tubes", len(out[0]), "decks", len(out[1]))
        return out

    def write(self):
        keep = lambda k: k.split("/")[1].split(".")[0] in self.w
        tubes, upper = self.heights_told()
        self.files.update(missing_edits(self.world, self.files))
        mine, n = one_deck.write(self.world, self.out, self.files, {k for k in self.files if keep(k)}, upper, tubes)
        m = json.loads((self.out / "manifest.json").read_text())
        for layer in ("roadside", "structures"):
            if (self.out / layer).exists():
                e = self.new.get(layer) or json.loads((self.part / "layers" / f"{layer}.json").read_text()).get(layer) or {}
                m[layer] = {**(self.man.get(layer) or {}), **e, "path": layer, "tiles": sorted(f.stem for f in (self.out / layer).glob("*_*.json") if f.stem in self.w), "bytes": sum(f.stat().st_size for f in (self.out / layer).iterdir())}
        if self.new.get("motorwayBuild"):
            m["motorwayBuild"] = self.new["motorwayBuild"]
        (self.out / "manifest.json").write_text(json.dumps(m, ensure_ascii=False))
        shutil.copyfile(self.part / "alignment.json", self.out / "alignment.json")
        if (self.part / "roadside-lines.json").exists():
            shutil.copyfile(self.part / "roadside-lines.json", self.out / "roadside-lines.json")
        print(len(mine), "squares,", n, "files changed")


def missing_edits(world, files):
    """The game asks for an edit file beside every bridge model: a square that gets its first model gets one that changes nothing."""
    names = (f"bridges/{k.split('/')[1]}/edit.json" for k in files if k.startswith("bridges/") and k.endswith("/bridges.glb"))
    return {n: NO_EDIT for n in names if not (world / n).exists()}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    for k in ("--world", "--part", "--out"):
        ap.add_argument(k, type=Path, required=True)
    ap.add_argument("--name", required=True, help="of the package, for its sign pictures: no two packages in a world may have the same")
    a = ap.parse_args()
    if a.out.exists() and any(a.out.iterdir()):
        raise SystemExit(f"{a.out} is not empty")
    a.out.mkdir(parents=True, exist_ok=True)
    Graft(a.world, a.part, a.out, a.name).run()

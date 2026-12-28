# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut", "pillow"]
# ///
"""Measures a renewed motorway in the finished world, from the written files: every lane of every carriageway and slip road, metre by metre.

    uv run tools/bake/motorway/city/check.py --world <joined world> --alignment <alignment.json> --squares <a,b,…>

For each lane: a floor within 30 cm of the alignment, no step over 3 cm between two metres beyond the slope of the road, nothing solid from
0.3 to 4.2 m over it, no terrain above it; with --before also: no new hole in the hill over a tunnel, and every railway track on the ground lies as high over it as before. Prints how many metres were measured, and every fault with its place. Exit code 1 with a fault.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
import shapely

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE), str(HERE.parent / "structures")]
from lines import line_of
from graft import tracks
from surface import T, Surface, solid


class All(Surface):
    """Upright faces count too: a wall across a lane is no floor."""

    def upright(self, t):
        V = solid(self.world / "tiles" / t / "buildings_col.bin")
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
        return V[np.abs(n[:, 1]) <= 0.7 * np.maximum(np.linalg.norm(n, axis=1), 1e-12)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--alignment", type=Path, required=True)
    ap.add_argument("--squares", required=True)
    ap.add_argument("--before", type=Path, help="the world before: the hill over the tunnels must be as closed as there")
    a = ap.parse_args()
    here, S, faults, metres = set(a.squares.strip().split(",")), All(a.world), {}, 0
    lines = [line_of(l) for l in json.loads(a.alignment.read_text())["lines"] if l["kind"] in ("main", "link")]
    raw = {l["id"]: l for l in json.loads(a.alignment.read_text())["lines"]}
    walls, wt = {}, {}
    for t in here:
        V = S.upright(t)
        walls[t] = V
        e = np.stack([V, V[:, [1, 2, 0]]], 2)[:, :, :, [0, 2]] if len(V) else np.zeros((0, 3, 2, 2))
        long = np.hypot(*(e[:, :, 0] - e[:, :, 1]).transpose(2, 0, 1)).argmax(1) if len(V) else []
        wt[t] = shapely.STRtree(shapely.linestrings(e[np.arange(len(V)), long]) if len(V) else [])

    def fault(what, c, s, q, v):
        k = (what, c.i, int(s // 25))
        if k not in faults or abs(v) > abs(faults[k][0]):
            faults[k] = (round(float(v), 2), what, f"line {c.i} {c.kind} at {s:.0f} m", q.round().astype(int).tolist())

    for c in lines:
        s = np.arange(1.0, c.L - 1, 1.0)
        P, N = (np.stack([np.interp(s, c.s, v[:, k]) for k in (0, 1)], 1) for v in (c.p, c.n))
        y, left = c.val("h", s), np.interp(s, c.s, raw[c.i]["laneLeft"])
        n, w = c.lanes[np.clip(np.rint(s / c.ds).astype(int), 0, len(c.s) - 1)], np.interp(s, c.s, c.lw)
        for lane in range(int(n.max())):
            q = P + N * (-left + (lane + 0.5) * w)[:, None]
            m = np.array([f"{int(x // T)}_{int(z // T)}" in here for x, z in q], bool) & (n > lane)
            if m.sum() < 3:
                continue
            k = np.flatnonzero(m)
            metres += len(k)
            g = S.ground(q[k])
            i, h = S.floors(q[k])
            floor = np.where(c.flag("bridge", s[k]) | c.flag("tunnel", s[k]), -np.inf, np.where(np.isfinite(g), g, -np.inf))
            ok = np.abs(h - y[k][i]) < 0.3
            np.maximum.at(floor, i[ok], h[ok])
            miss = ~np.isfinite(floor) | (np.abs(floor - y[k]) > 0.3)
            for j in np.flatnonzero(miss):
                fault("no floor" if not np.isfinite(floor[j]) or floor[j] < y[k][j] else "ground over the road", c, s[k[j]], q[k[j]], (floor[j] - y[k][j]) if np.isfinite(floor[j]) else 9)
            d = np.diff(floor - y[k])
            for j in np.flatnonzero((np.diff(k) == 1) & ~miss[1:] & ~miss[:-1] & (np.abs(d) > 0.03)):
                fault("step", c, s[k[j]], q[k[j]], d[j])
            up = h - y[k][i]
            for j in np.flatnonzero((up > 0.3) & (up < 4.2)):
                fault("low", c, s[k[i[j]]], q[k[i[j]]], up[j])
            for t in here:
                V = walls[t]
                if not len(V):
                    continue
                a0, b0 = wt[t].query(shapely.points(q[k]), "dwithin", distance=0.4)
                for u, b in zip(a0, b0):
                    lo, hi = V[b][:, 1].min() - y[k][u], V[b][:, 1].max() - y[k][u]
                    if hi > 0.3 and lo < 4.2:
                        fault("wall", c, s[k[u]], q[k[u]], hi)
    old, hill = (Surface(a.before, 0.05), Surface(a.world, 0.05)) if a.before else (None, None)  # the grass of a hill may be steep
    for c in lines if old else ():
        k = np.flatnonzero(c.tunnel)
        for o in np.arange(-7, 7.1, 1) if len(k) else ():
            q = c.p[k] + c.n[k] * np.where(o < 0, o - c.wl[k], o + c.wr[k])[:, None]
            top = []
            for w in (old, hill):
                g = np.nan_to_num(w.ground(q), nan=-99.0)
                i, h = w.floors(q)
                np.maximum.at(g, i, h)
                top.append(g)
            for j in np.flatnonzero((top[0] > c.h[k] + 4) & (top[1] < top[0] - 1)):
                fault("hill open", c, c.s[k[j]], q[j], top[1][j] - top[0][j])
    for t in sorted(here) if old else ():
        for l in tracks(json.loads((a.before / "tiles" / t / "data.json").read_text())):
            q = shapely.get_coordinates(shapely.line_interpolate_point(l, np.arange(0, l.length, 2.0)))
            was, now = old.ground(q), hill.ground(q)
            d = now - was
            i, h = hill.floors(q)
            carried = i[np.abs(h - was[i]) < 0.15]
            d[carried] = np.maximum(d[carried], 0)  # the lid of a tunnel or a deck carries it; ground that rises buries it all the same
            for j in np.flatnonzero(np.abs(d) > 0.1):
                k = ("track", t, tuple((q[j] // 25).tolist()))
                if k not in faults or abs(d[j]) > abs(faults[k][0]):
                    faults[k] = (round(float(d[j]), 2), "track", f"a railway track in {t}", q[j].round().astype(int).tolist())
    print(metres, "metres of lanes measured,", len(faults), "places with faults (of 25 m)")
    kinds = {}
    for v in faults.values():
        kinds.setdefault(v[1], []).append(v)
    for what, l in kinds.items():
        l.sort(key=lambda v: -abs(v[0]))
        print(f"{what}: {len(l)}", *l[:25], sep="\n    ")
    sys.exit(bool(faults))


if __name__ == "__main__":
    main()

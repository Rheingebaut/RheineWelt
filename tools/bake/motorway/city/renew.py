# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "rasterio", "mapbox-earcut", "pillow"]
# ///
"""Bakes the motorways of squares the city has already anew, on the heights their road has today (docs/dev/motorway.md, "Motorways inside the city").

    uv run tools/bake/motorway/city/renew.py --strip <strip.pkl> --world <city world> --squares <a,b,…> --out <part> [--pin <alignment.json of the parts it goes on from> …]
    … --solve-only <file.json>      lines and heights alone, with how far they lie from the road of today

The result is a part like those of corridor.py, but only its strip along the motorways is meant: graft.py lays that into the old squares.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from scipy import sparse as sp
from scipy.sparse import linalg as spl

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]
import chains as ch
import corridor
from surface import Surface


def calm(y, ds, wave=90.0, rough=0.06):
    """The course of a road without its faults: → heights and trust 0–1. A step or a hump at a bridge's end is what does not fit a smooth line."""
    n, known = len(y), np.isfinite(y)
    if not known.any():
        raise SystemExit("a road lies wholly outside the world")
    y = np.interp(np.arange(n), np.flatnonzero(known), y[known])
    if n < 5:
        return y, known.astype(float)
    D = sp.diags([1.0, -2.0, 1.0], [0, 1, 2], (n - 2, n)) * ((wave / 6.283) ** 2 / ds ** 2)
    w = np.where(known, 1.0, 1e-3)
    for _ in range(12):
        z = spl.spsolve((sp.diags(w) + D.T @ D).tocsc(), w * y)
        r = np.abs(y - z)
        w = np.where(known, np.clip(1 - (r / (6 * max(rough, float(np.median(r[known]))))) ** 2, 0.03, 1) ** 2, 1e-3)
    return y, w


class Kept(corridor.Ground):
    """The terrain of the squares as they are: no terrain model."""

    def __init__(self, surface, have):
        super().__init__([], surface.world, have)
        self.surface = surface

    def state(self, q):
        q = np.asarray(q, float)
        h = self.surface.ground(q.reshape(-1, 2))
        if np.isnan(h).any():
            h = np.where(np.isnan(h), np.nanmedian(h) if np.isfinite(h).any() else 0.0, h)
        return h.reshape(q.shape[:-1])


class Renewal(corridor.Corridor):
    def __init__(self, a):
        self.surface = Surface(a.world)
        super().__init__(a)
        paved = self.ground.paved
        self.ground = Kept(self.surface, self.have)
        self.ground.paved = paved

    def today(self, c):
        """Height of a chain's road today, station by station, by the ways it is made of."""
        y = np.zeros(len(c.s))
        for k in np.unique(c.way):
            m = np.flatnonzero(c.way == k)
            three = [self.surface.on(f"w{c.ways[k][0]}", c.p[m] + c.n[m] * o) for o in (-1.5, 0.0, 1.5)]
            y[m] = np.median(three, 0)
        return y

    def heights(self):
        self.then, self.lost = {}, 0

        def old(c):
            y = self.today(c)
            if not np.isfinite(y).any():  # another road, beyond the edge of the world
                y = np.zeros(len(y))
            self.lost += int((~np.isfinite(y)).sum())
            self.then[c.i] = y, w = calm(y, c.ds)
            return y, w

        # what crosses overhead stays as it is, so no headroom is asked for
        self.push = ch.solve(self.chains, self.ties, [], self.near_ground, self.seams(), self.log, self.corners() + self.pinned(), old)
        self.log(f"  {self.lost} stations beyond the edge of the world")
        for c in self.chains:
            if c.kind in ("main", "link"):
                d = c.h - self.then[c.i][0]
                far = np.flatnonzero(np.abs(d) > 0.15)
                self.log(f"  line {c.i} {c.kind} {c.ways[0][1].get('ref', '-')} {c.L:.0f} m: {np.abs(d).max():.2f} m at most from today's road, {np.sqrt((d * d).mean()) * 100:.1f} cm in the mean"
                         + (f", {len(far)} stations over 15 cm, first {c.p[far[0]].round().tolist()}" if len(far) else ""))

    def lids(self, soup):
        """The hill over a tunnel is there already."""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--strip", type=Path, required=True)
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--squares", required=True)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--pin", type=Path, action="append", default=[])
    ap.add_argument("--solve-only", type=Path)
    a = ap.parse_args()
    a.renew = a.squares.split(",")
    a.tiles, a.dgm = a.squares, []
    a.box = a.stretches = a.stretch = a.net = a.align = a.more = a.name = None
    a.without, a.inputs = "roadside,structures", [a.strip, a.world]
    r = Renewal(a)
    if a.solve_only:
        r.prepare_areas()
        r.roads()
        a.solve_only.write_text(json.dumps([{"i": c.i, "kind": c.kind, "ref": c.ways[0][1].get("ref"), "ways": [w[0] for w in c.ways], "s": c.s.round(1).tolist(), "p": c.p.round(2).tolist(),
                                             "h": c.h.round(3).tolist(), "old": r.then[c.i][0].round(3).tolist(), "trust": r.then[c.i][1].round(2).tolist()} for c in r.chains if c.kind in ("main", "link")]))
    else:
        r.bake()


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut", "pillow"]
# ///
"""What leaves the strip of a renewed motorway and what stays: uv run tools/bake/motorway/city/test_graft.py

A straight road 10 m wide along x at height 40; from x = 100 on it runs in a tunnel. A bridge of the same solution crosses it at x = 50, height 47."""
import sys
from pathlib import Path

import numpy as np
import shapely

sys.path.insert(0, str(Path(__file__).resolve().parent))
import graft


class Line:
    def __init__(self, p, h, half, tunnel=None, bridge=False):
        self.kind, self.p = "main", np.array(p, float)
        self.g, self.h, self.half = shapely.LineString(self.p), h, half
        self.wl = self.wr = np.array([half])
        self.tunnel = np.array([tunnel is not None and x >= tunnel for x in self.p[:, 0]])
        self.t0, self.on_bridge = tunnel, bridge
        self.s = shapely.line_locate_point(self.g, shapely.points(self.p))

    def local(self, q):
        pts = shapely.points(q)
        s = shapely.line_locate_point(self.g, pts)
        return s, None, np.zeros(len(q))

    def inside(self, q):
        return self.half - shapely.distance(self.g, shapely.points(q))

    def val(self, _, s):
        return np.full(len(s), float(self.h))

    def flag(self, what, s):
        return np.full(len(s), self.on_bridge) if what == "bridge" else (s >= self.t0 if self.t0 is not None else np.zeros(len(s), bool))


class Stretch:
    lines = [Line([(50, -60), (50, 60)], 47, 4, bridge=True), Line([(0, 0), (99, 0), (100, 0), (200, 0)], 40, 5, tunnel=100)]


strip = graft.Strip(Stretch)
quad = lambda a, b, c, d: np.array([(a, b, c), (c, b, d)], float)  # noqa: E731
flat = lambda x, z, y, r=1: quad((x - r, y, z - r), (x - r, y, z + r), (x + r, y, z - r), (x + r, y, z + r))  # noqa: E731
wall = lambda x, y0, y1, z=0, r=1: quad((x, y0, z - r), (x, y0, z + r), (x, y1, z - r), (x, y1, z + r))  # noqa: E731
gone = lambda P, up: graft.goes(strip, P, np.full(len(P), up))  # noqa: E731

e = strip.at(np.array([[50.0, 0.0]]))
assert e["y"][0] == 40 and not e["bridge"][0], "under a bridge the road on the ground counts"
assert strip.at(np.array([[50.0, 0.0]]), np.array([46.8]))["y"][0] == 47, "with a height the deck is found"
assert gone(flat(20, 0, 40.1), True).all(), "the old surface leaves"
assert not gone(flat(20, 0, 46), True).any(), "a deck above stays"
assert not gone(flat(20, 9, 40.1), True).any(), "what lies beside the paving stays"
assert gone(wall(20, 40, 41), False).all(), "what stands on the lanes leaves"
assert gone(wall(50, 46.5, 48, 20), False).all(), "the old parapet leaves the lanes of the wider deck"
assert gone(flat(150, 0, 44.6), True).all() and not gone(flat(150, 0, 46), True).any(), "the old ceiling leaves, the hill stays"

at_mouth = strip.portals(np.array([[95.0, 0], [85, 0], [101, 8], [110, 0]]), 8, 3.5, 9)
assert at_mouth.tolist() == [True, False, True, False], "before and behind the portal, not further"

none = lambda P: np.zeros((len(P), 3, 0))  # noqa: E731
beam = np.concatenate([wall(20, 42, 47, r=8), flat(20, 0, 47, 8)])  # hangs 2 m over the lanes and carries a deck
P, _, n = graft.lift(strip, beam, none(beam))
q = P.reshape(-1, 3)
assert n and q[np.abs(q[:, 2]) < 5][:, 1].min() >= 40 + graft.CLEAR - 1e-6, "nothing hangs lower than CLEAR over a lane"
assert abs(q[np.abs(q[:, 2]) > 7.5][:, 1].min() - 42) < 1e-6 and q[:, 1].max() == 47, "beside the road and at the deck it stays as it was"
low = wall(20, 41, 43, r=8)  # no deck above it
q = graft.lift(strip, low, none(low))[0].reshape(-1, 3, 3)
assert not (np.abs(q[:, :, 2]) < 5).any(), "a loose piece leaves the lanes"
stub = wall(20, 37, 42.5, r=1)  # from under the road to over it, on a piece that reaches higher elsewhere
tall = np.concatenate([stub, wall(20, 42, 47, r=8)])
q = graft.lift(strip, tall, none(tall))[0].reshape(-1, 3, 3)
assert not ((q[:, :, 1].min(1) < 39) & (q[:, :, 1].max(1) > 41)).any(), "no wall is stretched across a lane"
b = graft.buries(np.array([42.0, 42, 42, 49]), np.array([50.0, 50, 41, 50]), np.full(4, 50.0), np.array([1.0, 12, 1, 12]))
assert b.tolist() == [True, True, False, False], "the ground does not rise over a track or into its cutting"
floor = type("Old", (), {"ground": lambda self, q: np.full(len(q), 40.0), "floors": lambda self, q: (np.array([0, 0, 1]), np.array([40.35, 46.0, 39.0]))})()
assert np.allclose(graft.old_road(floor, np.zeros((2, 2))), [40.35, 40.03]), "the old road is its own solid, not a deck above nor a floor below"
A, X = graft.split(beam, beam.copy(), np.ones(len(beam), bool))
assert np.allclose(A, X), "values of the corners go along when a triangle is halved"
area = lambda P: np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1).sum() / 2  # noqa: E731
assert abs(area(A) - area(beam)) < 1e-6, "halving changes no area"
g = graft.Graft.__new__(graft.Graft)
g.strip = strip
big = quad((0, 40, -30), (0, 40, 30), (60, 40, -30), (60, 40, 30))
part = {"at": {"POSITION": (big.reshape(-1, 3).astype("<f4"), {})}, "tri": np.arange(6).reshape(2, 3)}
g.cut(part)
P = part["at"]["POSITION"][0][part["tri"]].astype(float)
d = np.abs(P[:, :, 2]) - 5
across = (d.min(1) < -0.7) & (d.max(1) > 0.7)
assert not across.any() and abs(area(P) - 3600) < 0.1, "an old surface is cut along the edge of the paving"
assert len(P) < 3000, f"and only there: {len(P)} triangles"
g.squares, g.old = ["0_0", "1_0"], type("Old", (), {"grid": lambda self, n: None if n == "0_-1" else True})()
f = g.seam("0_0", np.array([[0.0, 250], [12, 250], [30, 250], [500, 250], [250, 0], [250, 500]]))
assert f[0] == 0 and 0 < f[1] < 1 and f[2] == 1, "the ground keeps its height at the edge to a square that stays"
assert f[3] == 1 and f[4] == 1 and f[5] == 0, "but not to a renewed one, nor where the world ends"
g.strip = strip
g.old = type("Old", (), {"grid": lambda self, n: True, "ground": lambda self, q: np.full(len(q), 40.3), "floors": lambda self, q: (np.zeros(0, int), np.zeros(0))})()
g.moved = {"0_0": np.zeros((251, 251))}
g.seam = lambda t, q: np.array([0.0, 0.5, 1.0])  # at the edge, on the way, inside
q = np.array([[10.0, 0], [20, 0], [30, 0]])
for y in (40.1, 40.25):  # also where the bake has raised the paving a little already
    up = y + g.lifted("0_0", q, np.full(3, y))
    assert np.allclose(up, [40.33, (y + 40.33) / 2, y]), "paving meets the old road at its height, once and not twice"
rail = g.lifted("0_0", np.array([[10.0, 5.1], [20, 5.1], [30, 5.1]]))
assert np.allclose(rail, [0.33, 0.165, 0]), "a rail at the edge goes with it"
import json  # noqa: E402
import tempfile  # noqa: E402
with tempfile.TemporaryDirectory() as d:
    g.world = graft.Path(d)
    (g.world / "tiles" / "0_0").mkdir(parents=True)
    rails = [{"line": [20, 12, 90, 12]}, {"line": [20, -14, 90, -14], "bridge": True}]
    (g.world / "tiles" / "0_0" / "data.json").write_text(json.dumps({"buildings": [], "rails": rails}))
    q, free = g.spared("0_0")
    (g.world / "bridges" / "0_0").mkdir(parents=True)
    (g.world / "bridges" / "0_0" / "edit.json").write_bytes(b"{}")
    edits = graft.missing_edits(g.world, {"bridges/0_0/bridges.glb": 0, "bridges/1_0/bridges.glb": 0, "tiles/2_0/height.bin": 0})
    assert list(edits) == ["bridges/1_0/edit.json"], "only a square that has a model and no edit file gets one"
at = lambda x, z: free[np.flatnonzero((q == (x, z)).all(1))[0]]  # noqa: E731
assert at(50, 12) == 0 and at(50, 10) == 0 and abs(at(50, 16) - 2) < 0.01 and at(150, 12) > 20, "the ground under a track does not move"
assert len(graft.tracks({"rails": rails})) == 1, "a track on a bridge does not hold the ground"
print("all good")

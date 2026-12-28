# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2"]
# ///
"""Rails by numbers: uv run tools/bake/motorway/roadside/test_rails.py"""
import numpy as np
import rails as ra


class Edge:
    """A paving whose edge is z = 0; the rail stands at z > 0."""
    id = 1
    kind = "link"


def run(x, z):
    k = len(x)
    p = np.stack([x, np.broadcast_to(z, k)], 1).astype(float)
    r = ra.Run(Edge, 1, p, np.zeros(k), np.tile([0.0, -1.0], (k, 1)), np.zeros(k, bool), [False, False], np.arange(k, dtype=float))
    r.gap = np.full(k, 99.0)
    return r


class Ways:
    room = staticmethod(lambda q, y, *a, **k: q[:, 1])


x = np.arange(0, 60.0)
a, b = run(x, 0.2), run(x + 61, 5.0)
b.open[0] = a.open[1] = True
swing = ra.smooth
ra.smooth = lambda v: 0 * np.asarray(v)  # no room to swing out
ra.joins(Ways, [a, b])
ra.smooth = swing
assert a.open[1] and b.open[0] and len(a.p) == 60, "two rails 5 m apart sideways are not joined across a car's way"
a, b = run(x, 0.2), run(x + 61, 0.2)
b.open[0] = a.open[1] = True
ra.joins(Ways, [a, b])
assert not a.open[1] and not b.open[0], "two rails in one line are joined"
r = run(x, 0.06 - 0.12 * np.exp(-((x - 30) / 8) ** 2))
ra.clear(Ways, r)
assert (r.p[:, 1] - ra.FACE).min() > -0.04, "the rail's front goes back off the paving"
assert abs(r.p[0, 1] - 0.06) < 1e-3, "and only where it stood on it"
print("all good")

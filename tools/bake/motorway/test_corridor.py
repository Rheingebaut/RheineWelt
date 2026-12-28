# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "rasterio", "mapbox-earcut", "pillow"]
# ///
"""The paving of an earlier part at the border of its squares: uv run tools/bake/motorway/test_corridor.py"""
import numpy as np

from corridor import past_end


class Line:
    """A straight road 9 m wide from (0, 0) to (30, 30), rising 1 in 100: a border at x = 30 cuts its end aslant."""
    ds, d = 1.0, np.array([1, 1]) / np.sqrt(2)
    s = np.arange(0, 43.0)
    h = 40 + s / 100

    def local(self, q):
        t = q @ self.d
        return np.clip(t, 0, self.s[-1]), q @ np.array([-self.d[1], self.d[0]]), np.maximum(np.maximum(t - self.s[-1], -t), 0)

    def val(self, name, s):
        return np.interp(s, self.s, self.h) if name == "h" else np.full(len(s), 4.5)


end = Line.d * 42
border = end + np.array([[0, 0], [0, 4.0], [0, -4.0], [0, 8.0]])  # on it: the middle, 2.8 m past the end, 2.8 m before it, beside the road
s, y = past_end(Line(), border, (False, True))
assert np.allclose(y[:3], [40.42, 40.42 + 0.0283, 40.42 - 0.0283], atol=1e-3), "all of the width has the height of the paving"
assert np.isnan(y[3]), "beside the road there is none"
assert np.isnan(past_end(Line(), border, (True, False))[1][1]), "an end inside a square is an end"
assert np.isnan(past_end(Line(), end + [[7, 7]], (False, True))[1][0]), "it does not go on for ever"
print("all good")

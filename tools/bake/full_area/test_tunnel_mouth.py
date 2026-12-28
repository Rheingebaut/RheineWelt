# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2"]
# ///
"""A small made-up tunnel whose floor dives under a street that sank into the cut: uv run tools/bake/full_area/test_tunnel_mouth.py"""
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np

import tunnel_mouth as t

JOB = {"name": "m", "box": [40, 60, 200, 140], "floors": {"w1": [0, 80]}, "before": {"w1": "w2"},
       "street": {"way": "w3", "half": 3.0, "from": [5, 38.0], "to": [75, 38.0], "firm": 36}, "bumps": [[60, 130, 2.5]]}


class Test(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        w = Path(self.dir.name)
        (w / "tiles/0_0").mkdir(parents=True)
        (w / "bridges").mkdir()
        self.x = 2.0 * np.arange(251)
        x, z = np.meshgrid(2.0 * np.arange(251), 2.0 * np.arange(251))
        h = np.full(x.shape, 38.0)
        cut = (np.abs(z - 100) < 7) & (x >= 0)
        floor = 30 - 4 * np.clip(1 - np.abs(x - 140) / 40, 0, 1)
        h[cut] = (floor - 0.1)[cut]
        h[(x == 60) & (z == 130)] += 0.3
        h[cut & (x < 72)] = 30.6 - 0.1  # the open road falls towards the mouth
        h[cut & (x >= 72) & (x < 100)] = (30 + 0.5 * (100 - x) / 28)[cut & (x >= 72) & (x < 100)]
        h[(z == 104) & (x > 70) & (x < 100)] = 31  # the bank rises into the lane
        h.astype("<f4").tofile(w / "tiles/0_0/height.bin")
        roads = [{"id": "w2", "line": [0, 100, 100, 100]}, {"id": "w3", "line": [140, 60, 140, 140]}]
        (w / "tiles/0_0/data.json").write_text(json.dumps({"roads": roads}))
        line = [[s, float(30 - 4 * max(0, 1 - abs(s - 140) / 40)), 100] for s in range(100, 301, 10)]
        (w / "bridges/crossings.json").write_text(json.dumps({"tubes": [{"way": "w1", "line": line}]}))
        self.m = t.Mouth(w, JOB, {}, set(), {})
        self.m.run()
        self.H = self.m.files["tiles/0_0/height.bin"]

    def tearDown(self):
        self.dir.cleanup()

    def test_floor_is_straight(self):
        self.assertTrue(np.allclose(self.H[50, 53:89], 29.91, atol=0.02))

    def test_street_has_its_height(self):
        self.assertAlmostEqual(float(self.m.at(self.m.T, np.array([140.0]), np.array([100.0]))[0]), 38, places=2)
        self.assertTrue(np.abs(self.m.T[:, 70:150] - 38).max() < 0.3)

    def test_open_road_meets_the_floor(self):
        road = self.H[48:53, 37:50]
        self.assertTrue(np.abs(road - np.interp(self.x[37:50], [72, 100], [30.5, 30])).max() < 0.05, road)

    def test_no_pit_farther_out(self):
        H = np.fromfile(self.m.world / "tiles/0_0/height.bin", "<f4").reshape(251, 251)
        self.assertTrue(np.array_equal(self.H[45:55, 20:35], H[45:55, 20:35]))
        self.assertTrue(np.abs(np.diff(self.H[50, 10:89])).max() < 0.1)

    def test_bump_is_gone(self):
        self.assertAlmostEqual(float(self.H[65, 30]), 38, places=2)

    def test_parts_move_with_the_floor(self):
        P = np.array([[140, 26, 100], [140, 38.5, 100], [140, 38.5, 130]], float)
        new, low, lid = self.m.move(P, kind="road_asphalt")
        self.assertAlmostEqual(new[0], 30, places=2)
        self.assertFalse(low[1] or low[2])

    def test_what_hangs_in_the_room(self):
        self.assertEqual(self.m.hanging(np.array([[140, 32, 100], [140, 34.6, 100], [140, 32, 110.0]])).tolist(), [True, False, False])


if __name__ == "__main__":
    unittest.main()

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2"]
# ///
"""uv run tools/bake/full_area/test_one_deck.py : one_deck.py by numbers, on made-up decks."""
import unittest

import numpy as np

import one_deck as o


class OneDeck(unittest.TestCase):
    def test_two_decks_a_metre_apart_become_one(self):
        G = o.Grid([0, 0, 200, 20])
        old = np.full((G.nz, G.nx), 40.0)
        old[20:] = 41.1  # the second deck, 1.1 m higher
        fixed = np.zeros(old.shape, bool)
        F = o.level(old, [0 * old, 0 * old], 0 * old + 1, 0 * old, fixed)
        self.assertTrue(np.isfinite(F).all())
        self.assertLess(np.abs(np.diff(F, axis=0)).max(), 0.03)  # before: 1.1
        self.assertLess(np.abs(np.diff(F, 2, axis=1)).max(), 0.01)
        self.assertLess(np.abs(F.mean() - 40.55), 0.05)

    def test_it_stays_where_it_meets_the_ground(self):
        old = np.tile(np.linspace(40, 45, 300), (20, 1))
        fixed = np.zeros(old.shape, bool)
        fixed[:, :8] = True
        F = o.level(old, [0 * old, 0 * old], 0 * old + 1, 0 * old, fixed)
        self.assertLess(np.abs(F - old)[:, :6].max(), 0.01)

    def test_a_rail_has_two_faces_and_low_ends(self):
        q = np.stack([np.arange(0, 100.0), 0.02 * np.arange(0, 100.0) ** 1.2], 1)
        pos, nrm, uv, posts, solids = o.rail(q, np.full(100, 45.0))
        self.assertTrue(np.isfinite(pos).all() and np.isfinite(nrm).all() and np.isfinite(uv).all())
        self.assertAlmostEqual(pos[..., 1].max(), 45.75, 2)
        self.assertLess(solids[0][0][0, 1], 44.2)  # its end lies in the road
        self.assertEqual(len(solids), 2)
        self.assertLess((solids[0][1] * solids[1][1]).sum(1).max(), -0.99)
        self.assertGreater(len(posts), 38)

    def test_the_solid_goes_on_over_the_edge_of_a_square(self):
        x = np.arange(480, 520.0)
        foot, n = np.stack([x, 0 * x + 45, 0 * x + 10], 1), np.tile([0, 1.0], (40, 1))
        a, b = list(o.runs(foot, n))
        self.assertEqual((a[0], b[0]), ("0_0", "1_0"))
        self.assertEqual((a[1][:2], b[1][:2]), ([1, 0], [0, 1]))
        self.assertEqual(a[1][-5:-2], b[1][2:5])
        self.assertEqual((len(a[1]) - 2) % 5, 0)

    def test_a_file_goes_round(self):
        P = np.array([[0, 0, 0], [1, 0, 0], [0, 0, 1], [9, 9, 9]], "<f4")
        head = {"componentType": 5126, "type": "VEC3"}
        g = {"asset": {"version": "2.0"}, "scenes": [{"nodes": []}], "materials": [{"name": "road_asphalt"}]}
        part = {"node": {"name": "a", "extras": {"kind": "road_asphalt"}}, "material": 0, "at": {"POSITION": (P, head)}, "tri": np.array([[0, 1, 2]])}
        g2, parts = o.read_glb(o.write_glb(g, [part]))
        self.assertEqual(len(parts), 1)
        self.assertTrue((parts[0]["at"]["POSITION"][0] == P[:3]).all())  # the corner nobody uses is gone


if __name__ == "__main__":
    unittest.main()

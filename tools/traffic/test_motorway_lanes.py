"""python3 tools/traffic/test_motorway_lanes.py: a gap in a motorway that a further part closes."""
import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

import motorway_lanes as M


def line(i, x0, x1, ways, lanes=2):
    n = round((x1 - x0) / 5)
    same = lambda v: [v] * (n + 1)  # noqa: E731
    return {"id": i, "kind": "main", "ref": "A 1", "length": float(x1 - x0), "step": 5.0, "x": [x0 + 5.0 * k for k in range(n + 1)], "z": same(0.0), "y": [40 + (x0 + 5 * k) / 100 for k in range(n + 1)],
            "left": same(4.0), "right": same(4.0), "laneLeft": same(3.75), "laneWidth": same(3.75), "lanes": same(lanes), "laneChanges": [], "limits": [{"from": 0.0, "to": float(x1 - x0), "limit": 100}],
            "ways": [{"id": w} for w in ways], "endsAtOldSquare": [True, True]}


class Gap(unittest.TestCase):
    def net(self, first, further):
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
            files = []
            for k, lines in enumerate((first, further)):
                (Path(d) / str(k)).mkdir()
                files.append(Path(d) / str(k) / "alignment.json")
                files[-1].write_text(json.dumps({"lines": lines, "laneJoins": [], "meets": []}))
            return M.condense(files[:1], files[1:])

    def test_the_lanes_run_through(self):
        net = self.net([line(0, 0, 1000, ["a", "b"]), line(1, 3000, 4000, ["d", "e"])], [line(0, 950, 3040, ["b", "c", "d"])])
        self.assertEqual([round(l["length"]) for l in net["lines"]], [1000, 1000, 2000])  # the overlap of 50 and 40 m is gone
        self.assertEqual(sorted((w[0], w[2], w[3], w[4], w[5]) for w in net["ways"]), [(0, 0, 2, 0, 0), (0, 1, 2, 0, 1), (2, 0, 1, 0, 0), (2, 1, 1, 0, 1)])
        self.assertEqual([l["open"] for l in net["lines"]], [[True, False], [False, True], [False, False]])
        x, y = net["lines"][2]["x"], net["lines"][2]["y"]
        self.assertEqual((x[0], sum(x), y[0], sum(y)), (100000, 300000, 5000, 7000))  # centimetres: from end to beginning, at its own height

    def test_a_piece_on_an_earlier_line_is_that_line(self):
        self.assertEqual(len(self.net([line(0, 0, 1000, ["a", "b"])], [line(0, 200, 800, ["b"])])["lines"]), 1)


if __name__ == "__main__":
    unittest.main()

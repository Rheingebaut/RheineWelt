"""python -m unittest tools/roofs/test_whole.py"""
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from whole import left_whole  # noqa: E402


class LeftWhole(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        part = np.array([-1, 0, 0, 1], "i4")
        np.savez(self.dir / "0_0.roof.npz", part=part)
        (self.dir / "0_0.roof.json").write_text(json.dumps({"of": "abc"}))
        self.said = {"version": 1, "squares": {"0_0": {"of": "abc", "marks": hashlib.sha256(part.tobytes()).hexdigest()[:16]}},
                     "houses": {"H1": {"square": "0_0", "reason": "open without its dormers"}}}

    def read(self, squares=("0_0",)):
        (self.dir / "list.json").write_text(json.dumps(self.said))
        return left_whole(self.dir / "list.json", self.dir, squares)

    def test_names_the_houses(self):
        self.assertEqual(self.read(), {"H1"})

    def test_stops_when_a_square_is_missing(self):
        with self.assertRaises(SystemExit):
            self.read(("0_0", "0_1"))

    def test_stops_at_other_marks_another_reading_or_version(self):
        for change in (lambda s: s["squares"]["0_0"].update(marks="x"), lambda s: s["squares"]["0_0"].update(of="x"), lambda s: s.update(version=2)):
            self.setUp()
            change(self.said)
            with self.assertRaises(SystemExit):
                self.read()


if __name__ == "__main__":
    unittest.main()

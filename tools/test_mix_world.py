"""python3 tools/test_mix_world.py : what mix_world.py keeps of the world around when the centre lacks it."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


def world(at, tiles, fences=(), decks=()):
    for part in ("tiles", "houses", "roads"):
        for t in tiles:
            (at / part / t).mkdir(parents=True)
    (at / "houses" / "kit").mkdir()
    m = {"version": 3, "origin": 0, "tileSize": 500, "step": 2, "samples": 251, "surfaceClasses": [], "tiles": [{"id": t} for t in tiles],
         "houses": {"path": "houses", "tiles": tiles}, "roads": {"path": "roads", "tiles": tiles}}
    if fences:
        (at / "barriers").mkdir()
        for t in fences:
            (at / "barriers" / f"{t}.json").write_text("{}")
        m["barriers"] = {"path": "barriers", "tiles": list(fences), "bytes": 2 * len(fences)}
    (at / "bridges").mkdir()
    m["bridges"] = {"path": "bridges", "tiles": [], "bytes": 0}
    (at / "bridges" / "crossings.json").write_text(json.dumps({"crossings": [], "tubes": [], "upperLines": [{"structure": s, "ways": [s], "line": [[0, y, 0]]} for s, y in decks]}))
    (at / "manifest.json").write_text(json.dumps(m))
    return at


class Mix(unittest.TestCase):
    def test_fences_and_decks(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            around = world(d / "around", ["0_0", "1_0"], ["0_0", "1_0"], [("a", 40), ("b", 41)])
            centre = world(d / "centre", ["0_0"], (), [("b", 42), ("c", 43)])
            subprocess.run([sys.executable, HERE / "mix_world.py", "--centre", centre, "--around", around, "--out", d / "out"], check=True, stdout=subprocess.DEVNULL)
            m = json.loads((d / "out" / "manifest.json").read_text())
            self.assertEqual(m["barriers"]["tiles"], ["0_0", "1_0"])  # a centre without fences took them all away
            self.assertTrue((d / "out" / "barriers" / "1_0.json").exists())
            decks = json.loads((d / "out" / "bridges" / "crossings.json").read_text())["upperLines"]
            self.assertEqual([(u["structure"], u["line"][0][1]) for u in decks], [("a", 40), ("b", 42), ("c", 43)])


if __name__ == "__main__":
    unittest.main()

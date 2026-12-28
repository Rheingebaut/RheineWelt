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

    def test_bridge_edits_in_one_file(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            around = world(d / "around", ["0_0", "1_0", "2_0"])
            centre = world(d / "centre", ["0_0"])
            for w, ids in ((around, ["0_0", "1_0", "2_0"]), (centre, ["0_0"])):
                m = json.loads((w / "manifest.json").read_text())
                m["bridges"]["tiles"] = [{"id": t} for t in ids]
                (w / "manifest.json").write_text(json.dumps(m))
                for t in ids:
                    (w / "bridges" / t).mkdir()
                    if t != "2_0":
                        (w / "bridges" / t / "edit.json").write_text(json.dumps({"from": w.name}))
            subprocess.run([sys.executable, HERE / "mix_world.py", "--centre", centre, "--link-as", d / "later", "--around", around, "--out", d / "out", "--bridge-edits"], check=True, stdout=subprocess.DEVNULL)
            self.assertEqual(json.loads((d / "out" / "manifest.json").read_text())["bridges"]["edits"], "edits.json")
            one = json.loads((d / "out" / "bridges" / "edits.json").read_text())["tiles"]
            self.assertEqual(one, {"0_0": {"from": "centre"}, "1_0": {"from": "around"}, "2_0": None})


if __name__ == "__main__":
    unittest.main()

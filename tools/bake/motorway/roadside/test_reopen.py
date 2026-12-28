# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut"]
# ///
"""Road ends at the border of a reopened square: uv run tools/bake/motorway/roadside/test_reopen.py"""
import json
import tempfile
from argparse import Namespace
from pathlib import Path

import reopen

with tempfile.TemporaryDirectory() as d:
    o = Namespace(stretch=Path(d) / "part", earlier=Path(d) / "earlier")
    road = lambda i, *line: {"id": i, "line": list(line)}  # noqa: E731
    for root, t, roads in ((o.stretch, "0_0", [road("w1", 500, 20.3, 400, 10), road("w2", 500, 90, 450, 90)]),
                           (o.earlier, "1_0", [road("w1", 600, 30, 500, 20.4), road("w2", 500, 95, 600, 95)])):
        (root / "tiles" / t).mkdir(parents=True)
        (root / "tiles" / t / "data.json").write_text(json.dumps({"roads": roads}))
    n = reopen.meet(o, "0_0", {"1_0", "0_1"})  # 0_1 is not in the folder
    lines = [r["line"] for r in json.loads((o.stretch / "tiles/0_0/data.json").read_text())["roads"]]
assert n == 1 and lines[0] == [500, 20.4, 400, 10], "ten centimetres are closed"
assert lines[1] == [500, 90, 450, 90], "five metres are another place"
print("all good")

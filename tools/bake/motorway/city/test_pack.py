"""What a package brings arrives in the joined world: python3 tools/bake/motorway/city/test_pack.py"""
import json
import tempfile
from pathlib import Path

import pack

with tempfile.TemporaryDirectory() as d:
    p, w = Path(d) / "package", Path(d) / "world"
    for t in ("0_0", "1_0", "2_0"):
        for root in (p, w):
            (root / "bridges" / t).mkdir(parents=True)
            (root / "bridges" / t / "bridges.glb").write_bytes(b"deck")
    (p / "manifest.json").write_text(json.dumps({"bridges": {"path": "bridges", "bytes": 4, "tiles": [{"id": "0_0", "model": True}, {"id": "1_0", "model": False}]}}))
    (p / "FILES.txt").write_text("file\tbytes\tmd5\tmd5 of the file it replaces\n" + "".join(f"bridges/{t}/bridges.glb\t4\t-\t-\n" for t in ("0_0", "1_0", "2_0")))
    assert pack.listed(p) == ["1_0", "2_0"], "squares that had no model before are named"
    m = json.loads((p / "manifest.json").read_text())["bridges"]
    assert sorted(t["id"] for t in m["tiles"] if t["model"]) == ["0_0", "1_0", "2_0"] and len(m["tiles"]) == 3 and m["bytes"] == 12
    assert pack.listed(p) == [], "once is enough"
    assert pack.arrived(p, w) == []
    (w / "bridges/2_0/bridges.glb").unlink()
    assert pack.arrived(p, w) == ["bridges/2_0/bridges.glb"], "a model that is left behind is found"
print("all good")

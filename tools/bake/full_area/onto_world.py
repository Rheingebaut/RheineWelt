# /// script
# requires-python = ">=3.12,<3.13"
# ///
"""Fits an addition (tunnel_shell.py) that was built on one world onto a newer one, if that one still holds the same files underneath.

    uv run tools/bake/full_area/onto_world.py --add <addition> --world <newer world> --out <new folder>

Copies the files, lays the moved tunnel lines into the newer world's crossings.json, takes manifest.json from the newer world with the sizes of the changed files, and writes FILES.txt (file, bytes, md5,
md5 of the file it replaces). Stops when a file it replaces is not the one
the addition's own FILES.txt names (fourth column). The worlds are only read.
"""
import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

md5 = lambda p: hashlib.md5(p.read_bytes()).hexdigest()

a = argparse.ArgumentParser()
for name in ("add", "world", "out"):
    a.add_argument(f"--{name}", type=Path, required=True)
a = a.parse_args()
files = sorted(str(p.relative_to(a.add)) for p in a.add.rglob("*") if p.is_file() and p.name not in ("FILES.txt", "manifest.json", "crossings.json"))
base = {r[0]: r[3] for r in (l.split("\t") for l in (a.add / "FILES.txt").read_text().splitlines())}
other = [f for f in files if base.get(f) != md5(a.world / f)]
if other:
    sys.exit(f"these files changed since the addition was built, nothing written: {other}")
a.out.mkdir(parents=True, exist_ok=False)
manifest, built = (json.loads((w / "manifest.json").read_text()) for w in (a.world, a.add))
entry, new = ({t["id"]: t for t in m["tiles"]} for m in (manifest, built))
rows = []
for f in files:
    (a.out / f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(a.add / f, a.out / f)
    part, tile, *name = f.split("/")
    name = name[0] if name else ""
    size = (a.out / f).stat().st_size
    if part == "tiles":
        entry[tile]["minY"] = min(entry[tile]["minY"], new[tile]["minY"])
        if name in entry[tile]["files"]:
            entry[tile]["files"][name] = size
    else:
        manifest["bridges"]["bytes"] += size - (a.world / f).stat().st_size
    rows.append((f, a.out / f))
cross = "bridges/crossings.json"  # the newer world may know more tunnels: only the lines this addition moved go over
if (a.add / cross).exists():
    now = json.loads((a.world / cross).read_text())
    line = {t["way"]: t["line"] for t in json.loads((a.add / cross).read_text())["tubes"]}
    for t in now["tubes"]:
        t["line"] = line.get(t["way"], t["line"])
    (a.out / cross).write_text(json.dumps(now, ensure_ascii=False))
    manifest["bridges"]["bytes"] += (a.out / cross).stat().st_size - (a.world / cross).stat().st_size
    rows.append((cross, a.out / cross))
(a.out / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
rows.append(("manifest.json", a.out / "manifest.json"))
(a.out / "FILES.txt").write_text("".join(f"{f}\t{p.stat().st_size}\t{md5(p)}\t{md5(a.world / f)}\n" for f, p in rows))
print(f"{len(rows)} files, {sum(p.stat().st_size for _, p in rows) / 1e6:.1f} MB")

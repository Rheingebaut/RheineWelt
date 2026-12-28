"""FILES.txt of an addition: file, bytes, md5, md5 of the file it replaces; and a check of the sizes in its manifest.
  python3 files_list.py <world> <addition>"""
import hashlib
import json
import sys
from pathlib import Path

W, P = map(Path, sys.argv[1:3])
md5 = lambda p: hashlib.md5(p.read_bytes()).hexdigest() if p.exists() else "new"  # noqa: E731
files = sorted(str(p.relative_to(P)) for p in P.rglob("*") if p.is_file() and p.name != "FILES.txt")
(P / "FILES.txt").write_text("\n".join(["file\tbytes\tmd5\tmd5 of the file it replaces"] + [f"{f}\t{(P / f).stat().st_size}\t{md5(P / f)}\t{md5(W / f)}" for f in files]) + "\n")
wrong = [(t["id"], f) for t in json.loads((P / "manifest.json").read_text())["tiles"] for f, n in t["files"].items() if (P / "tiles" / t["id"] / f).exists() and (P / "tiles" / t["id"] / f).stat().st_size != n]
print(len(files), "files; sizes that do not fit the manifest:", wrong or "none")
sys.exit(bool(wrong))

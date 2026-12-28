"""The hand-over of a renewed stretch, and its joining.

    python3 tools/bake/motorway/city/pack.py pack <addition of graft.py> <world it was made for> <package, new>
    python3 tools/bake/motorway/city/pack.py join <package> <world> <joined world, new> <motorway part> [<further part> …]

`pack` adds the houses, which no renewal changes, and proves that every replaced file is the one of that world. `join` proves the same of the
world it is laid over, then runs mix_world.py, far.mjs and finish.sh (the parts in the order in which they go on from one another; the package itself comes last).
Neither writes into an input."""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
md5 = lambda f: hashlib.md5(f.read_bytes()).hexdigest() if f.exists() else "-"  # noqa: E731


def fits(package, world):
    rows = [r.split("\t") for r in (package / "FILES.txt").read_text().splitlines()[1:]]
    wrong = [r[0] for r in rows if md5(world / r[0]) != r[3]]
    if wrong:
        sys.exit(f"{world} is not the world this was made for: {len(wrong)} of {len(rows)} files differ, such as {wrong[:6]}")
    broken = [r[0] for r in rows if md5(package / r[0]) != r[2]]
    if broken:
        sys.exit(f"{package} is damaged: {broken[:6]}")
    print(f"fits: {len(rows)} files, each replaces the one it was made from")


def listed(package):
    """The game and mix_world.py take only the bridge models the manifest names: also those of squares that had none before. → squares added"""
    m = json.loads((package / "manifest.json").read_text())
    have = {t["id"]: t for t in m["bridges"]["tiles"]}
    new = [t for t in sorted(f.parent.name for f in (package / "bridges").glob("*/bridges.glb")) if not have.get(t, {}).get("model")]
    if new:
        m["bridges"]["tiles"] = [t for t in m["bridges"]["tiles"] if t["id"] not in new] + [{**have.get(t, {"id": t}), "model": True} for t in new]
        m["bridges"]["bytes"] = sum(f.stat().st_size for f in (package / "bridges").rglob("*") if f.is_file())
        (package / "manifest.json").write_text(json.dumps(m, ensure_ascii=False))
    return new


def arrived(package, out):
    """Files of the package that the joined world does not have, or has otherwise. The list of crossings is one for the whole world."""
    names = [r.split("\t")[0] for r in (package / "FILES.txt").read_text().splitlines()[1:]]
    return [n for n in names if n != "bridges/crossings.json" and md5(out / n) != md5(package / n)]


def pack(add, world, out):
    if out.exists():
        sys.exit(f"{out} exists: name a new folder")
    fits(add, world)
    shutil.copytree(add, out, symlinks=False)
    shutil.rmtree(out / "houses", ignore_errors=True)
    for d in ["kit", *sorted(p.name for p in (out / "tiles").iterdir())]:
        if (world / "houses" / d).exists():
            shutil.copytree(world / "houses" / d, out / "houses" / d)
    print("bridge models of squares that had none:", *(listed(out) or ["none"]))
    print(f"{out}: {sum(1 for f in out.rglob('*') if f.is_file())} files, {sum(f.stat().st_size for f in out.rglob('*') if f.is_file()) / 1e6:.0f} MB")


def join(package, world, out, *parts):
    if out.exists():
        sys.exit(f"{out} exists: name a new folder")
    fits(package, world)
    for c in ([sys.executable, "tools/mix_world.py", "--centre", package, "--around", world, "--out", out], ["node", "tools/far.mjs", "--world", out],
              ["sh", "tools/bake/motorway/finish.sh", out, *parts, package]):
        subprocess.run([str(x) for x in c], cwd=ROOT, check=True)
    lost = arrived(package, out)
    if lost:
        sys.exit(f"{len(lost)} files of the package are not in the joined world, such as {lost[:6]}")
    dead = [p for p in out.rglob("*") if p.is_symlink() and not p.exists()]
    print("dead links:", len(dead))
    sys.exit(bool(dead))


if __name__ == "__main__":
    if len(sys.argv) < 5 or sys.argv[1] not in ("pack", "join") or (sys.argv[1] == "join" and len(sys.argv) < 6):
        sys.exit(__doc__)
    {"pack": pack, "join": join}[sys.argv[1]](*(Path(p).resolve() for p in sys.argv[2:]))

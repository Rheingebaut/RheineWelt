# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut", "pillow"]
# ///
"""Moves an addition of graft.py to a world whose town markings were baked anew since: the renewed strip is taken out of the new markings.

    uv run tools/bake/motorway/city/relay.py --part <part of the stretch> --add <addition, changed in place> --world <new world>

Only `roads/<square>/markings.glb` may differ from the world the addition was made for; anything else stops it before a file is written. Afterwards pack.py."""
import argparse
import hashlib
import json
import tempfile
from pathlib import Path

import graft

md5 = lambda b: hashlib.md5(b).hexdigest()  # noqa: E731


def main():
    ap = argparse.ArgumentParser()
    for k in ("--part", "--add", "--world"):
        ap.add_argument(k, type=Path, required=True)
    a = ap.parse_args()
    head, *rows = [r.split("\t") for r in (a.add / "FILES.txt").read_text().splitlines()]
    was = {r[0]: r for r in rows}
    now = lambda k: (a.world / k).read_bytes() if (a.world / k).exists() else None  # noqa: E731
    ours = {str(f.relative_to(a.add)) for d in ("tiles", "houses", "roads", "bridges", "barriers") for f in (a.add / d).rglob("*") if f.is_file()} - {"bridges/crossings.json"}
    other = [r[0] for r in rows if (md5(now(r[0])) if now(r[0]) is not None else "-") != r[3]]
    other += [k for k in ours - set(was) if now(k) != (a.add / k).read_bytes()]
    wrong = [k for k in other if not k.endswith("/markings.glb")]
    if wrong:
        raise SystemExit(f"more than markings has changed, bake the stretch again: {len(wrong)} files, such as {wrong[:6]}")
    squares = [t["id"] for t in json.loads((a.add / "manifest.json").read_text())["tiles"]]
    with tempfile.TemporaryDirectory() as d:
        F = Path(d)
        for f in a.part.resolve().iterdir():
            if f.name not in ("manifest.json", "tiles"):
                (F / f.name).symlink_to(f)
        (F / "tiles").symlink_to((a.add / "tiles").resolve())  # the heights are only read, the weights do not depend on them
        (F / "manifest.json").write_text(json.dumps({"tiles": [{"id": t} for t in squares]}))
        g = graft.Graft(a.world, F, F / "out", "relay")
        g.squares, g.w, g.free = squares, {}, {}
        new = {}
        for k in other:
            t = k.split("/")[1]
            g.w[t] = g.ground(t)[1]
            g.glb(k, t)
            new[k] = graft.one_deck.write_glb(*g.files[k]) if k in g.files else now(k)
    for k, b in new.items():
        (a.add / k).write_bytes(b)
        was.pop(k, None)
        if b != now(k):
            was[k] = [k, str(len(b)), md5(b), md5(now(k))]
    (a.add / "FILES.txt").write_text("\n".join("\t".join(r) for r in [head, *(was[k] for k in sorted(was))]) + "\n")
    print(f"{len(new)} files of markings laid anew")


if __name__ == "__main__":
    main()

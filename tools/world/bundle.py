#!/usr/bin/env python3
"""Puts many small files of a freshly joined world into few (docs/contracts/world.md, "Bundles").

    python3 tools/world/bundle.py <world folder> [--start=x,z]

One bundle per tile with the files that say what is there and what holds a wheel, and with `--start` one
start pack with every file of the nine tiles round that place, the landmarks and the house kit. The
files themselves stay where they are: the game asks for them when a bundle does not help, and older
builds know only them. Writes `bundle/` and `bundles` in the manifest of a folder whose manifest is a
file of its own (never a published world: that is read-only). Names carry a sum of their content, so
a server may tell browsers to keep them for good.
"""
import argparse
import gzip
import hashlib
import json
import math
import shutil
import struct
import sys
from pathlib import Path

# `dir/name` for dir/<id>/name, `dir.ext` for dir/<id>.ext: read for a tile's neighbours too, or before it is shown
HOLDS = [
    "tiles/data.json", "tiles/height.bin", "tiles/buildings_col.bin", "tiles/furniture.json", "tiles/trees.bin", "tiles/shrubs.bin",
    "roads/edges.json", "roads/collision.bin", "roads/terrain_hide.bin", "houses/index.json", "houses/instances.bin", "bridges/edit.json",
    "barriers.json", "roadside.json", "structures.json", "graffiti.json", "weeds.bin",
]
PER_TILE = ["tiles", "houses", "roads", "bridges"]  # dir/<id>/…
ROUND_START = 1  # tiles to each side


def files_of(world: Path, tile: str, everything: bool) -> list[str]:
    out = []
    for d in PER_TILE:
        folder = world / d / tile
        if folder.is_dir():
            out += [f"{d}/{tile}/{p.name}" for p in sorted(folder.iterdir()) if p.is_file() and (everything or f"{d}/{p.name}" in HOLDS)]
    for kind in HOLDS:
        if "/" not in kind:
            d, ext = kind.split(".", 1)
            if (world / d / f"{tile}.{ext}").is_file():
                out.append(f"{d}/{tile}.{ext}")
    return out


def pack(world: Path, paths: list[str]) -> bytes:
    files, parts, at = {}, [], 0
    for p in paths:
        data = (world / p).read_bytes()
        files[p] = [at, len(data)]
        parts.append(data)
        at += len(data)
    head = json.dumps({"files": files}, separators=(",", ":")).encode()
    return gzip.compress(struct.pack("<I", len(head)) + head + b"".join(parts), 6, mtime=0)


def write(world: Path, name: str, paths: list[str]) -> tuple[str, int, int]:
    data = pack(world, paths)
    file = f"{name}.{hashlib.sha256(data).hexdigest()[:10]}"
    (world / "bundle" / file).write_bytes(data)
    return file, len(data), sum((world / p).stat().st_size for p in paths)


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("world", type=Path)
    ap.add_argument("--start", help="x,z in the game's metres: where the game begins")
    a = ap.parse_args(argv)
    manifest = a.world / "manifest.json"
    if manifest.is_symlink():
        sys.exit("bundle: the manifest is a link into another world; bundle a joined folder of its own")
    m = json.loads(manifest.read_text())
    out = a.world / "bundle"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    spec = {"path": "bundle", "holds": HOLDS, "tiles": {}}
    packed = raw = 0
    for t in m["tiles"]:
        paths = files_of(a.world, t["id"], False)
        if len(paths) > 1:
            spec["tiles"][t["id"]], n, r = write(a.world, t["id"], paths)
            packed, raw = packed + n, raw + r
    print(f"bundle: {len(spec['tiles'])} tile bundles, {packed / 1e6:.0f} MB for {raw / 1e6:.0f} MB of files")
    if a.start:
        x, z = (float(v) for v in a.start.split(","))
        ix, iz = math.floor(x / m["tileSize"]), math.floor(z / m["tileSize"])
        paths = []
        for t in m["tiles"]:
            if abs(t["ix"] - ix) <= ROUND_START and abs(t["iz"] - iz) <= ROUND_START:
                paths += files_of(a.world, t["id"], True)
        for d in ("landmarks", "houses/kit"):
            paths += sorted(str(p.relative_to(a.world)) for p in (a.world / d).rglob("*") if p.is_file())
        spec["start"], n, r = write(a.world, "start", paths)
        print(f"bundle: start pack of {len(paths)} files, {n / 1e6:.0f} MB for {r / 1e6:.0f} MB")
    m["bundles"] = spec
    manifest.write_text(json.dumps(m, separators=(",", ":"), ensure_ascii=False))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Puts many small files of a freshly joined world into few (docs/contracts/world.md, "Bundles").

    python3 tools/world/bundle.py <world folder> [--start=x,z] [--start-limit=<MB>]

One bundle per tile with the files that say what is there and what holds a wheel, and with `--start` one
start pack with files of the nine tiles round that place, the landmarks and the house kit: what the start
needs first goes in first (`start_groups`), and what would make the pack larger than the limit is left out. The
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
from collections import Counter
from pathlib import Path

# `dir/name` for dir/<id>/name, `dir.ext` for dir/<id>.ext: read for a tile's neighbours too, or before it is shown
HOLDS = [
    "tiles/data.json", "tiles/height.bin", "tiles/buildings_col.bin", "tiles/furniture.json", "tiles/trees.bin", "tiles/shrubs.bin",
    "roads/edges.json", "roads/collision.bin", "roads/terrain_hide.bin", "houses/index.json", "houses/instances.bin", "bridges/edit.json",
    "barriers.json", "roadside.json", "structures.json", "graffiti.json", "weeds.bin",
]
PER_TILE = ["tiles", "houses", "roads", "bridges"]  # dir/<id>/…
ROUND_START = 1  # tiles to each side
# The start pack stays below this, packed, in MB (millions of bytes). Google App Engine, which serves the game online, refuses
# every answer above 32 MB: a larger pack never arrives there. The rest is room for a host that counts otherwise.
START_LIMIT = 28.0
MARK_REACH = 1200  # metres: the game reads the detailed form of a landmark nearer than this (LANDMARK in src/world/tiles/stream.ts)
# files of a tile the game does not read: the plain houses, where the tile has detailed ones, and the coarse photo
UNREAD = {"buildings.glb", "ground_far.webp"}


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


def start_groups(world: Path, m: dict, x: float, z: float) -> list[list[str]]:
    """What the start can use, the most useful first. The files of a group are only of use together."""
    size = m["tileSize"]
    ix, iz = math.floor(x / size), math.floor(z / size)
    near = [t for t in m["tiles"] if abs(t["ix"] - ix) <= ROUND_START and abs(t["iz"] - iz) <= ROUND_START]

    def away(t: dict) -> float:  # from the start to the tile's edge; 0 = the tile he stands on
        dx, dz = x - t["ix"] * size, z - t["iz"] * size
        return math.hypot(max(-dx, 0, dx - size), max(-dz, 0, dz - size))

    detailed = set((m.get("houses") or {}).get("tiles", []))
    tiles = []
    for t in sorted(near, key=away):
        small = files_of(world, t["id"], False)  # one missing and the game asks for the tile's own bundle
        large = [p for p in files_of(world, t["id"], True) if p not in small and (Path(p).name not in UNREAD or t["id"] not in detailed)]
        tiles.append([small, *([p] for p in large)])

    def off(e: dict) -> float:
        return math.hypot(e["anchor"][0] - x, e["anchor"][2] - z)

    marks = sorted(m.get("landmarks") or [], key=off)
    # the simple form of every landmark, however far, is read before the game shows; by name, as the folders may be links
    simple = [[f"{e['path']}/{f}" for f in ["manifest.json", *e["far"]]] for e in marks]
    fine = [[f"{e['path']}/{f}"] for e in marks if off(e) < MARK_REACH for f in e["near"]]
    kit = sorted(str(p.relative_to(world)) for p in (world / "houses/kit").rglob("*") if p.is_file())
    groups = [*(tiles[0] if tiles else []), *simple, kit, *(g for t in tiles[1:] for g in t), *fine]
    there = ([p for p in g if (world / p).is_file()] for g in groups)
    return [g for g in there if g]


def fitting(world: Path, groups: list[list[str]], limit: int) -> list[str]:
    """The files of the groups that fit, in their order; a small group still goes in after a large one that did not."""
    chosen, used = [], 0
    for g in groups:
        n = len(pack(world, g))
        if used + n <= limit:
            chosen.append(g)
            used += n
    # the sum of the parts is close to the whole but not the same: what counts is the whole
    while chosen and len(pack(world, [p for g in chosen for p in g])) > limit:
        chosen.pop()
    return [p for g in chosen for p in g]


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
    ap.add_argument("--start-limit", type=float, default=START_LIMIT, metavar="MB", help="the start pack is never larger than this, packed (default %(default)g)")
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
        groups = start_groups(a.world, m, x, z)
        paths = fitting(a.world, groups, int(a.start_limit * 1e6))
        if paths:
            spec["start"], n, r = write(a.world, "start", paths)
            print(f"bundle: start pack of {len(paths)} files, {n / 1e6:.1f} MB for {r / 1e6:.0f} MB")
        held = set(paths)
        left = Counter("landmarks" if p.startswith("landmarks/") else p.split("/")[1].split(".")[0] for g in groups for p in g if p not in held)
        if left:
            print(f"bundle: {left.total()} files did not fit below {a.start_limit:g} MB and stay single: {', '.join(f'{k} {n}' for k, n in left.items())}")
    m["bundles"] = spec
    manifest.write_text(json.dumps(m, separators=(",", ":"), ensure_ascii=False))


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely", "lxml", "mapbox-earcut", "rasterio", "pillow", "pyproj"]
# ///
"""Takes the old passages out of an addition of into_world.py, for landmarks that have an open passage or arcade of their own.

  uv run linings.py --world W --add ADDITION --raw RAW --landmarks MODEL ...

Where a way ran through a house of the state's model, the world has a box that cuts the house open (`carve` in bridges/<tile>/edit.json and
bridges/edits.json) and a concrete lining, drawn (bridges.glb) and solid (buildings_col.bin). Every such box with its middle in a building
that MODEL replaces goes, with its lining. The world is only read; the changed files join the addition and its FILES.txt."""
import argparse
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
from into_world import Gone, pack_col, read_col
from shapely import contains_xy
from shapely.geometry import Point

ROOM, KINDS = .8, {5123: "<u2", 5125: "<u4"}  # metres that a lining stands outside its box


def inside(T, boxes):
    """Triangles whose three corners all lie in one of the boxes, floors left out."""
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    floor = (n[:, 1] > .7 * np.linalg.norm(n, axis=1))
    out = np.zeros(len(T), bool)
    for b in boxes:
        d, (ux, uz) = T[..., [0, 2]] - b["centre"], b["along"]
        s, t = np.abs(d[..., 0] * ux + d[..., 1] * uz), np.abs(d[..., 1] * ux - d[..., 0] * uz)
        y = T[..., 1]
        out |= ((s < b["half"][0] + ROOM) & (t < b["half"][1] + ROOM) & (y > b["y"][0] - 1.5) & (y < b["y"][1] + ROOM)).all(1)
    return out & ~floor


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for k in ("--world", "--add", "--raw"):
        ap.add_argument(k, type=Path, required=True)
    ap.add_argument("--landmarks", type=Path, nargs="+", required=True)
    a = ap.parse_args()
    new = {}
    get = lambda rel: (f if (f := a.add / rel).exists() else a.world / rel).read_bytes()  # noqa: E731
    dump = lambda d: json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode()  # noqa: E731
    man, edits = json.loads(get("manifest.json")), json.loads(get("bridges/edits.json"))
    marks = [json.loads((d / "manifest.json").read_text()) for d in a.landmarks]
    gone = Gone(a.raw, [i for m in marks for i in m["replaces"]])
    own = [read_col((d / "collision.bin").read_bytes()) + (m["anchor"],) for d, m in zip(a.landmarks, marks)]
    mids = np.vstack([(P[i] + np.asarray(o)).mean(1) for P, i, o in own])
    for tid, e in edits["tiles"].items():
        out = [b for b in e.get("carve", []) if any(g["foot"].contains(Point(b["centre"])) for g in gone.b.values())]
        if not out:
            continue
        e["carve"] = [b for b in e["carve"] if b not in out]
        new[f"bridges/{tid}/edit.json"] = dump(e)
        rel = f"bridges/{tid}/bridges.glb"
        b = bytearray(get(rel))
        n = struct.unpack("<I", b[12:16])[0]
        j, o, drawn = json.loads(b[20:20 + n]), 28 + n, 0
        for nd in j["nodes"]:
            if "mesh" not in nd or not nd.get("name", "").startswith("concrete_light"):
                continue
            assert not {"translation", "scale", "rotation", "matrix"} & set(nd)
            for pr in j["meshes"][nd["mesh"]]["primitives"]:
                p, i = j["accessors"][pr["attributes"]["POSITION"]], j["accessors"][pr["indices"]]
                assert p["componentType"] == 5126
                v, w = j["bufferViews"][p["bufferView"]], j["bufferViews"][i["bufferView"]]
                P = np.ndarray((p["count"], 3), "<f4", bytes(b), o + v.get("byteOffset", 0) + p.get("byteOffset", 0), (v.get("byteStride", 12), 4))
                I = np.ndarray((i["count"] // 3, 3), KINDS[i["componentType"]], b, o + w.get("byteOffset", 0) + i.get("byteOffset", 0))
                k = inside(P[I].astype(float), out)
                I[k] = I[k][:, :1]  # faces without size: every offset in the file stays
                drawn += int(k.sum())
        new[rel] = bytes(b)
        rel = f"tiles/{tid}/buildings_col.bin"
        P, I = read_col(get(rel))
        T = P[I].astype(float)
        k = np.flatnonzero(inside(T, out))
        near = np.array([np.abs(mids - m).max(1).min() < .02 for m in T[k].mean(1)], bool)  # the landmark's own columns and walls stay
        k = k[~near]
        I = np.delete(I, k, 0)
        u, inv = np.unique(I, return_inverse=True)
        new[rel] = pack_col(P[u], inv.reshape(-1, 3))
        t = next(t for t in man["tiles"] if t["id"] == tid)
        t["files"]["buildings_col.bin"], t["tris"] = len(new[rel]), len(I)
        print(f"{tid}: {len(out)} boxes, {drawn} drawn and {len(k)} solid faces of linings out, {near.sum()} solid faces of the landmark kept")
    new["bridges/edits.json"] = dump(edits)
    for rel, s in new.items():
        if rel.startswith("bridges/"):
            man["bridges"]["bytes"] += len(s) - len(get(rel))
        (a.add / rel).parent.mkdir(parents=True, exist_ok=True)
    for rel, s in new.items():
        (a.add / rel).write_bytes(s)
    (a.add / "manifest.json").write_bytes(dump(man))
    md = lambda f: hashlib.md5(f.read_bytes()).hexdigest() if f.exists() else "new"  # noqa: E731
    L = [f for f in sorted(a.add.rglob("*")) if f.is_file() and f.name != "FILES.txt"]
    (a.add / "FILES.txt").write_text("file\tbytes\tmd5\tmd5 of the file it replaces\n" + "".join(f"{(r := f.relative_to(a.add))}\t{f.stat().st_size}\t{md(f)}\t{md(a.world / r)}\n" for f in L))


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "pillow"]
# ///
"""Takes the thin posts of decks.py out from under a free span, on water and on the banks: an addition for a world clone, made from the
world's own files. full_area/river_spans.py does that only where the ground is water, and also mends the ground there; run it as well.

  uv run tools/bake/landmarks/free_span.py --world <world> --out <addition> --span=-7575.6,-10513.4,-7215.1,-10824.3,16 [--span=...] [--clear=-6554,-3637.2,10 ...]
      span: x, z of both ends and half the width; clear: x, z and radius of a circle in which no tree stands (the foot of a pylon)
      thin: as span, and a distance: under several decks side by side only posts that far from each other stay

Writes the changed files, manifest.json (sizes renewed) and FILES.txt into <addition>. Never writes into the world."""
import argparse
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "full_area"))
from river_spans import Glb, components, slim_piers  # noqa: E402

md5 = lambda b: hashlib.md5(b).hexdigest()  # noqa: E731


def cut_piers(pos, tri):
    """The posts that stand on the border of two squares: decks.py shares their triangles out, so no square holds a whole box. Yields as slim_piers does."""
    if not len(tri):
        return
    label = components(pos, tri)
    for l in np.unique(label):
        m = label == l
        q = np.unique(np.round(pos[tri[m]].reshape(-1, 3), 3), axis=0)
        a, b = q.min(0), q.max(0)
        x, z = (a[0] + b[0]) / 2, (a[2] + b[2]) / 2
        if m.sum() < 12 and len(q) <= 8 and b[1] - a[1] >= 2.5 and max(b[0] - a[0], b[2] - a[2]) <= 1.75 and min(abs(x - round(x / 500) * 500), abs(z - round(z / 500) * 500)) < 1.3:
            yield m, float(x), float(z)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--span", action="append", required=True)
    ap.add_argument("--clear", action="append", default=[])
    ap.add_argument("--thin", action="append", default=[])
    o = ap.parse_args()
    circles = [[float(v) for v in t.split(",")] for t in o.clear]
    free, thin = [[float(v) for v in t.split(",")] for t in o.span], [[float(v) for v in t.split(",")] for t in o.thin]
    spans, stay = free + [t[:5] for t in thin], []

    def under(x, z, spans=free):
        for x0, z0, x1, z1, half in spans:
            u = np.array([x1 - x0, z1 - z0])
            L = float(np.hypot(*u))
            u /= L
            if 0 <= (x - x0) * u[0] + (z - z0) * u[1] <= L and abs((z - z0) * u[0] - (x - x0) * u[1]) <= half:
                return True
        return False

    def posts(pos, tri):
        keep, n = np.ones(len(tri), bool), 0
        near = np.flatnonzero(boxed(pos[tri]))
        for m, x, z in (*slim_piers(pos, tri[near]), *cut_piers(pos, tri[near])):
            out = under(x, z)
            for t in thin if not out else ():
                if under(x, z, [t[:5]]):  # drawn and solid posts and every square get the same answer
                    out = not any(np.hypot(x - a, z - b) < 0.6 for a, b in stay)
                    if out and not any(np.hypot(x - a, z - b) < t[5] for a, b in stay):
                        stay.append((x, z))
                        out = False
            if out and keep[near[m]].any():
                keep[near[m]] = False
                n += 1
        return keep, n

    def boxed(T):
        q = T[:, :, [0, 2]].mean(1)
        return np.any([(q[:, 0] > min(a, c) - w) & (q[:, 0] < max(a, c) + w) & (q[:, 1] > min(b, d) - w) & (q[:, 1] < max(b, d) + w) for a, b, c, d, w in spans], axis=0)
    man = json.loads((o.world / "manifest.json").read_text())
    by, changed = {t["id"]: t for t in man["tiles"]}, {}
    for tid, t in by.items():
        if not any(min(a, c) - 30 < t["x0"] + 500 and max(a, c) + 30 > t["x0"] and min(b, d) - 30 < t["z0"] + 500 and max(b, d) + 30 > t["z0"] for a, b, c, d, _ in spans):
            continue
        f, drawn, solid = o.world / "bridges" / tid / "bridges.glb", 0, 0
        if f.exists():
            g = Glb(f.read_bytes())
            for _name, kind, p in g.parts():
                if kind.startswith("concrete"):
                    keep, n = posts(g.read(p["attributes"]["POSITION"]), g.read(p["indices"]).reshape(-1, 3))
                    if n:
                        g.keep(p, keep)
                        drawn += n
            if drawn:
                changed[f"bridges/{tid}/bridges.glb"] = g.bytes()
        f = o.world / "tiles" / tid / "buildings_col.bin"
        if f.exists():
            raw = f.read_bytes()
            nv, nt = struct.unpack_from("<II", raw)
            pos, tri = np.frombuffer(raw, "<f4", nv * 3, 8).reshape(-1, 3), np.frombuffer(raw, "<u4", nt * 3, 8 + 12 * nv).reshape(-1, 3)
            keep, solid = posts(pos, tri)
            if solid:
                b = struct.pack("<II", nv, int(keep.sum())) + pos.tobytes() + tri[keep].tobytes()
                changed[f"tiles/{tid}/buildings_col.bin"] = b
                t["files"]["buildings_col.bin"], t["tris"] = len(b), int(keep.sum())
        f, trees = o.world / "tiles" / tid / "trees.bin", 0
        if circles and f.exists():
            rows = np.frombuffer(f.read_bytes(), "u1", offset=4).reshape(-1, 16)
            x, z = (rows[:, :4].copy().view("<u2") / 100 + [t["x0"], t["z0"]]).T
            out = np.any([np.hypot(x - a, z - b) < r for a, b, r in circles], axis=0)
            trees = int(out.sum())
            if trees:
                b = struct.pack("<I", len(rows) - trees) + rows[~out].tobytes()
                changed[f"tiles/{tid}/trees.bin"] = b
                t["files"]["trees.bin"] = len(b)
                if "trees" in t.get("counts", {}):
                    t["counts"]["trees"] = len(rows) - trees
        print(tid, "posts out:", drawn, "drawn,", solid, "solid; trees out:", trees)
    man["bridges"]["bytes"] += sum(len(b) - (o.world / f).stat().st_size for f, b in changed.items() if f.startswith("bridges/"))
    changed["manifest.json"] = json.dumps(man, separators=(",", ":")).encode()
    lines = ["file\tbytes\tmd5\tmd5 of the file it replaces"]
    for f, b in sorted(changed.items()):
        (o.out / f).parent.mkdir(parents=True, exist_ok=True)
        (o.out / f).write_bytes(b)
        lines.append(f"{f}\t{len(b)}\t{md5(b)}\t{md5((o.world / f).read_bytes())}")
    (o.out / "FILES.txt").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()

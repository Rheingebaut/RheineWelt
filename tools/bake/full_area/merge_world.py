# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2", "rasterio>=1.4", "mapbox-earcut>=1", "pillow>=11"]
# ///
"""Two sets of changes to one world become one: an addition built on `base`, and a newer world that changed the same files.

    uv run tools/bake/full_area/merge_world.py --add <addition> --base <world it was built on> --world <newer world> --out <new folder> [--rooms plan.json]

A file only one of them changed is taken as it is. Of the files both changed, the solids and what is drawn go triangle by triangle, heights and
the ground picture point by point; where both changed the same one, it is counted and the addition's stands. crossings.json: the newer world's,
with the lines the addition moved. --rooms: the tunnels as built (tunnel_room.py); solids that hang unseen in their rooms are taken out.
Writes the files, manifest.json from the newer world and FILES.txt (file, bytes, md5, md5 of the file it replaces). The worlds are only read.
"""
import argparse
import hashlib
import io
import json
import struct
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import decks

md5 = lambda b: hashlib.md5(b).hexdigest()


def three(name, base, add, new, keys):
    """Which rows of `new` stay and which of `add` come in, so that new = base + its own changes + those of the addition."""
    kb, ka, kn = (keys(v) for v in (base, add, new))
    cb, ca = Counter(kb), Counter(ka)
    off, on = cb - ca, ca - cb
    keep, take = np.ones(len(kn), bool), np.zeros(len(ka), bool)
    for i, k in enumerate(kn):
        if off.get(k, 0):
            off[k] -= 1
            keep[i] = False
    for i, k in enumerate(ka):
        if on.get(k, 0):
            on[k] -= 1
            take[i] = True
    lost = sum(v for v in off.values() if v > 0)
    print(f"  {name}: {int((~keep).sum())} out, {int(take.sum())} in" + (f", {lost} CHANGED BY BOTH" if lost else ""))
    return keep, take


def tri_keys(t):
    return [r.tobytes() for r in np.round(np.asarray(t, float).reshape(len(t), 9), 2).astype("<f4") + 0.0]


def solids(raw):
    nv, nt = struct.unpack_from("<2I", raw)
    v = np.frombuffer(raw, "<f4", nv * 3, 8).reshape(-1, 3)
    return v[np.frombuffer(raw, "<u4", nt * 3, 8 + 12 * nv).reshape(-1, 3)]


def pack(t):
    v, at = np.unique(t.reshape(-1, 3), axis=0, return_inverse=True)
    return struct.pack("<2I", len(v), len(t)) + v.astype("<f4").tobytes() + at.reshape(-1).astype("<u4").tobytes()


def drawn(raw, tmp):
    tmp.write_bytes(raw)
    kinds, rows = [], []
    for kind, P, N, uv, mk in decks.read_nodes(tmp):
        kinds += [kind] * len(P)
        rows.append(np.concatenate([P, N, uv, mk], 2))
    tmp.unlink()
    return np.array(kinds, object), np.concatenate(rows)


def in_rooms(plan, t):
    c = t.mean(1)
    hang = np.zeros(len(c), bool)
    for r in plan:
        p, roof = np.array(r["p"]), np.array([np.nan if v is None else v for v in r["roof2"]], float)
        y = np.array(r["y"]) + np.array(r["d"])
        if len(p) < 3:
            continue
        d, k = cKDTree(p).query(c[:, [0, 2]], distance_upper_bound=r["half"] - 0.4)
        m = np.flatnonzero(np.isfinite(d))
        m = m[(k[m] > 0) & (k[m] < len(p) - 1)]
        k = k[m]
        top = np.where(np.isfinite(roof[k]), np.minimum(roof[k], y[k] + 4.5), y[k] + 4.4)
        hang[m[(c[m, 1] > y[k] + 0.6) & (c[m, 1] < top - 0.4)]] = True
    return hang


def main():
    a = argparse.ArgumentParser()
    for name in ("add", "base", "world", "out"):
        a.add_argument(f"--{name}", type=Path, required=True)
    a.add_argument("--rooms", type=Path)
    a.add_argument("--box", default="-7450,-7900,-6840,-7000", help="where --rooms counts")
    a.add_argument("--tiles", type=lambda v: set(v.split(",")), help="only these squares (and crossings.json) of the addition")
    a = a.parse_args()
    a.out.mkdir(parents=True, exist_ok=False)
    manifest, built, was = (json.loads((w / "manifest.json").read_text()) for w in (a.world, a.add, a.base))
    entry, new, old = ({t["id"]: t for t in m["tiles"]} for m in (manifest, built, was))
    plan = json.loads(a.rooms.read_text()) if a.rooms else []
    x0, z0, x1, z1 = map(float, a.box.split(","))
    rows = []

    def put(f, data):
        (a.out / f).parent.mkdir(parents=True, exist_ok=True)
        (a.out / f).write_bytes(data)
        rows.append((f, data))

    for f in sorted(str(p.relative_to(a.add)) for k in ("bridges", "tiles") for p in (a.add / k).rglob("*") if p.is_file()):
        b, m, n = ((w / f).read_bytes() for w in (a.base, a.add, a.world))
        part, tile, name = (f.split("/") + [""])[:3]
        if a.tiles and name and tile not in a.tiles:
            if m != b:
                print("left out:", f)
            continue
        if f == "bridges/crossings.json":
            line = {t["way"]: t["line"] for t in json.loads(m)["tubes"]}
            before = {t["way"]: t["line"] for t in json.loads(b)["tubes"]}
            now = json.loads(n)
            for t in now["tubes"]:
                if line.get(t["way"], t["line"]) != before.get(t["way"]):
                    if t["line"] != before.get(t["way"]):
                        print("  line CHANGED BY BOTH", t["way"])
                    t["line"] = line[t["way"]]
            put(f, json.dumps(now, ensure_ascii=False).encode())
            continue
        if m == b:
            continue
        if n != b:
            print(f, "changed by both")
            if name == "buildings_col.bin":
                B, M, N = map(solids, (b, m, n))
                keep, take = three("solids", B, M, N, tri_keys)
                m = pack(np.concatenate([N[keep], M[take]]))
            elif name == "bridges.glb":
                tmp = a.out / "tmp.glb"
                (kb, B), (km, M), (kn, N) = (drawn(v, tmp) for v in (b, m, n))
                key = lambda q: [k.encode() + r for k, r in zip(q[0], tri_keys(q[1][..., :3]))]
                keep, take = three("drawn", (kb, B), (km, M), (kn, N), key)
                bag = decks.Bag()
                for ks, R, w in ((kn, N, keep), (km, M, take)):
                    for kind in sorted(set(ks[w])):
                        r = R[w & (ks == kind)]
                        bag.add(kind, r[..., :3], r[..., 3:6], r[..., 6:8], r[..., 8:])
                size = struct.unpack_from("<I", n, 12)[0]
                bag.write(tmp, tile, json.loads(n[20:20 + size]).get("asset", {}).get("extras", {}))
                m = tmp.read_bytes()
                tmp.unlink()
            elif name == "height.bin":
                B, M, N = (np.frombuffer(v, "<f4") for v in (b, m, n))
                mine, both = M != B, (M != B) & (N != B)
                print(f"  heights: {int(mine.sum())} of the addition, {int((N != B).sum())} of the newer world, {int(both.sum())} of both, up to {np.abs(M - N)[both].max(initial=0):.2f} m apart")
                m = np.where(mine, M, N).astype("<f4").tobytes()
            elif name == "surface.png":
                B, M, N = (Image.open(io.BytesIO(v)) for v in (b, m, n))
                assert B.mode == M.mode == N.mode and B.size == M.size == N.size
                qb, qm, qn = map(np.asarray, (B, M, N))
                mine, theirs = ((q != qb).reshape(*qb.shape[:2], -1).any(-1) for q in (qm, qn))
                print(f"  ground picture: {int(mine.sum())} points of the addition, {int((mine & theirs).sum())} of both")
                q = Image.fromarray(np.where(mine.reshape(*mine.shape, *[1] * (qb.ndim - 2)), qm, qn).astype(qb.dtype), B.mode)
                if B.mode == "P":
                    q.putpalette(N.getpalette())
                out = io.BytesIO()
                q.save(out, "PNG", optimize=True)
                m = out.getvalue()
            else:
                sys.exit(f"both changed {f}, and I do not know how to join it")
        if name == "buildings_col.bin" and plan:
            t = solids(m)
            c = t.mean(1)
            box = (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 2] > z0) & (c[:, 2] < z1)
            hang = in_rooms(plan, t) & box
            seen = a.out / f"bridges/{tile}/bridges.glb"  # written before, "bridges" sorts first
            seen = seen if seen.exists() else a.world / f"bridges/{tile}/bridges.glb"
            if hang.any() and seen.exists():
                at = np.concatenate([P.mean(1) for _, P, *_ in decks.read_nodes(seen)])
                hang[hang] = cKDTree(at).query(c[hang])[0] > 0.05
            if hang.any():
                print(f"  {f}: {int(hang.sum())} solids hang unseen in a tunnel's room, taken out:", c[hang][:40].round(1).tolist())
            if hang.any():
                m = pack(t[~hang])
        put(f, m)
        if part == "tiles":
            entry[tile]["files"][name] = len(m) if name in entry[tile]["files"] else entry[tile]["files"].get(name)
            if new[tile]["minY"] != old[tile]["minY"]:
                entry[tile]["minY"] = min(entry[tile]["minY"], new[tile]["minY"])
    manifest["bridges"]["bytes"] += sum(len(d) - (a.world / f).stat().st_size for f, d in rows if f.startswith("bridges/"))
    put("manifest.json", json.dumps(manifest, indent=1, ensure_ascii=False).encode())
    (a.out / "FILES.txt").write_text("".join(f"{f}\t{len(d)}\t{md5(d)}\t{md5((a.world / f).read_bytes())}\n" for f, d in rows))
    print(f"{len(rows)} files, {sum(len(d) for _, d in rows) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

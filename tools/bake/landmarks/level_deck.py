# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "pillow"]
# ///
"""Lowers a bridge deck that was baked at a wrong height: an addition for a world clone, made from the world's own files.

decks.py takes the height of a deck from the surface model. Where a truss stands over the track, that model shows the truss, and the
track climbs over it. For the line and the heights given, everything drawn and solid of the deck in the strip comes down to them.
Only lowers, never lifts; a second run changes nothing.

  uv run tools/bake/landmarks/level_deck.py --world <world> --out <addition> --from=-10000,-6320 --to=-9500,-6466 --half 5.5 \\
      --heights "250:46.1,300:46.45,..."          metres along the line from --from : height of the deck above sea level

Writes the changed files, manifest.json (sizes renewed) and FILES.txt into <addition>. Never writes into the world."""
import argparse
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "full_area"))
from river_spans import Glb  # noqa: E402

BELOW = 3.0  # parts this far under the deck's surface belong to it; what is lower are piers and ground
STEP = 2.0
md5 = lambda b: hashlib.md5(b).hexdigest()  # noqa: E731
pair = lambda t: np.array([float(v) for v in t.split(",")])  # noqa: E731


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--from", dest="a", type=pair, required=True)
    ap.add_argument("--to", dest="b", type=pair, required=True)
    ap.add_argument("--half", type=float, required=True, help="half width of the strip")
    ap.add_argument("--heights", required=True)
    o = ap.parse_args()
    u = (o.b - o.a) / np.hypot(*(o.b - o.a))
    S, Y = np.array([[float(v) for v in p.split(":")] for p in o.heights.split(",")]).T
    along = lambda P: ((P[:, 0] - o.a[0]) * u[0] + (P[:, 2] - o.a[1]) * u[1], (P[:, 2] - o.a[1]) * u[0] - (P[:, 0] - o.a[0]) * u[1])  # noqa: E731
    man = json.loads((o.world / "manifest.json").read_text())
    ends = np.array([o.a + u * s for s in np.arange(S[0], S[-1] + 1, 50)] + [o.a + u * S[-1]])
    tiles = [t for t in man["tiles"] if ((ends > [t["x0"] - 30, t["z0"] - 30]) & (ends < [t["x0"] + 530, t["z0"] + 530])).all(1).any()]
    col = {}
    for t in tiles:
        f = o.world / "tiles" / t["id"] / "buildings_col.bin"
        b = f.read_bytes() if f.exists() else struct.pack("<II", 0, 0)  # a square without houses and decks has no such file
        nv, nt = struct.unpack_from("<II", b)
        col[t["id"]] = np.frombuffer(b, "<f4", nv * 3, 8).reshape(-1, 3).copy(), b[8 + nv * 12:], (nv, nt)
    # the height the deck has now, every STEP metres: its topmost solid on the line itself, as railings stand at the edges
    grid = np.arange(S[0], S[-1] + STEP, STEP)
    now = np.full(len(grid), np.nan)
    for P, tri, (nv, nt) in col.values():
        T = P[np.frombuffer(tri, "<u4", nt * 3).reshape(-1, 3)].astype(float)
        s, n = along(T.reshape(-1, 3))
        T, s, n = T, s.reshape(-1, 3), n.reshape(-1, 3)
        k = (n.min(1) <= 0) & (n.max(1) >= 0) & (s.max(1) > S[0]) & (s.min(1) < S[-1])
        for q, m, w in zip(s[k], n[k], T[k][:, :, 1]):  # where the line itself runs over the triangle
            d = (q[1] - q[0]) * (m[2] - m[0]) - (q[2] - q[0]) * (m[1] - m[0])
            if abs(d) < 1e-6:
                continue
            i = np.flatnonzero((grid >= q.min()) & (grid <= q.max()))
            a = ((grid[i] - q[0]) * (m[2] - m[0]) + (q[2] - q[0]) * m[0]) / d
            b = (-(q[1] - q[0]) * m[0] - (grid[i] - q[0]) * (m[1] - m[0])) / d
            on = (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6)
            now[i[on]] = np.fmax(now[i[on]], w[0] + a[on] * (w[1] - w[0]) + b[on] * (w[2] - w[0]))
    if np.isnan(now).all():
        raise SystemExit("no deck found in this strip")
    now = np.interp(grid, grid[~np.isnan(now)], now[~np.isnan(now)])
    now = ndimage.median_filter(now, 5, mode="nearest")  # a beam or a portal across the track is no deck
    drop = np.maximum(now - np.interp(grid, S, Y), 0)
    drop = np.where(drop < .05, 0, drop)
    print("height now", {int(g): round(float(v), 1) for g, v in zip(grid[::12], now[::12])})
    print("largest drop", round(float(drop.max()), 2), "m; at the ends", drop[[0, -1]].round(2))
    if not drop.any():
        return

    def lower(P):
        s, n = along(P.astype(float))
        k = (np.abs(n) < o.half) & (s >= S[0]) & (s <= S[-1]) & (P[:, 1] > np.interp(s, grid, now) - BELOW)
        P[k, 1] -= np.interp(s[k], grid, drop).astype("f4")
        return int(k.sum())
    changed = {}
    for t in tiles:
        tid = t["id"]
        P, tri, (nv, nt) = col[tid]
        if n := lower(P):
            changed[f"tiles/{tid}/buildings_col.bin"] = struct.pack("<II", nv, nt) + P.tobytes() + tri
        f, moved = o.world / "bridges" / tid / "bridges.glb", 0
        if f.exists():
            g = Glb(f.read_bytes())
            done = set()
            for _name, _kind, p in g.parts():
                i = p["attributes"]["POSITION"]
                if i in done:
                    continue
                done.add(i)
                a, dt, m, off = g.view(i)
                Q = g.read(i).copy()
                if k := lower(Q):
                    raw = Q.astype(dt).tobytes()
                    g.bin[off:off + len(raw)] = raw
                    a["min"], a["max"] = Q.min(0).tolist(), Q.max(0).tolist()
                    moved += k
            if moved:
                changed[f"bridges/{tid}/bridges.glb"] = g.bytes()
        print(tid, n, "solid corners,", moved, "drawn corners lowered")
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

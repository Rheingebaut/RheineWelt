# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2"]
# ///
"""Checks the tunnels of a baked stretch from its finished files, every 2 m along and every 0.5 m across. Writes tunnel-check.json.

    uv run tools/bake/motorway/tunnel_check.py <stretch folder>

Room = nothing solid and no terrain between 0.15 m and ROOM over the road, on the whole paving; floor = the road is there, and no terrain
over it; hill = seen from above the ground is closed over the tube, up to 16 m
beside the paving: nowhere 1 m lower than it would be without the tunnel, save in the open cutting of a
neighbouring carriageway (within BESIDE of a station in the open; counted as "cutting"). Portals: the same 40 m outside.
"""
import json
import pickle
import struct
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOM, T, BESIDE = 4.5, 500, 14.0
P = Path(sys.argv[1])
D = pickle.load(open(P / "chains.pkl", "rb"))
TILES = set(D["tiles"])
tri = []
for t in TILES:
    if not (P / "tiles" / t / "buildings_col.bin").exists():  # nothing solid there
        continue
    b = (P / "tiles" / t / "buildings_col.bin").read_bytes()
    nv, nt = struct.unpack("<II", b[:8])
    v = np.frombuffer(b, "<f4", nv * 3, 8).reshape(-1, 3)
    tri.append(v[np.frombuffer(b, "<u4", nt * 3, 8 + nv * 12).reshape(-1, 3)].astype(float))
tri = np.concatenate(tri)
cell = defaultdict(list)
lo, hi = (np.floor(f(tri[..., [0, 2]], 1) / 8).astype(int) for f in (np.min, np.max))
for k in range(len(tri)):
    for a in range(lo[k, 0], hi[k, 0] + 1):
        for b in range(lo[k, 1], hi[k, 1] + 1):
            cell[a, b].append(k)
cell = {k: np.array(v) for k, v in cell.items()}
grid = {t: np.fromfile(P / "tiles" / t / "height.bin", "<f4").reshape(251, 251) for t in TILES}


shut = {t: np.load(f) for t in TILES if (f := P / "parts" / t / "closed.npy").exists()}

open_road = np.concatenate([c["p"][~c["tunnel"]] for c in D["chains"] if c["kind"] in ("main", "link")])


def terrain(x, z, of=grid):
    t = f"{int(x // T)}_{int(z // T)}"
    if t not in of:
        return np.nan
    h, a, b = of[t], x % T / 2, z % T / 2
    i, j = min(249, int(a)), min(249, int(b))
    a, b = a - i, b - j
    p, r, d, s = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return p + (r - p) * a + (d - p) * b if a + b <= 1 else s + (d - s) * (1 - a) + (r - s) * (1 - b)


def solids(x, z):
    k = cell.get((int(x // 8), int(z // 8)))
    if k is None:
        return np.zeros(0)
    t = tri[k]
    e, f = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    a = e[:, 0] * f[:, 2] - e[:, 2] * f[:, 0]
    ok = np.abs(a) > 1e-4
    t, e, f, a = t[ok], e[ok], f[ok], a[ok]
    dx, dz = x - t[:, 0, 0], z - t[:, 0, 2]
    u, v = (dx * f[:, 2] - dz * f[:, 0]) / a, (dz * e[:, 0] - dx * e[:, 2]) / a
    m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return np.sort((t[:, 0, 1] + u * e[:, 1] + v * f[:, 1])[m])


out = []
for c in D["chains"]:
    if c["kind"] not in ("main", "link", "road") or not c["tunnel"].any():
        continue
    e = np.flatnonzero(np.diff(np.concatenate([[0], c["tunnel"].astype(int), [0]])))
    for a, b in zip(e[::2], e[1::2]):
        s0, s1 = c["s"][a], c["s"][b - 1]
        r = {"way": next(w[0] for w in c["ways"] if c["raw_s"][w[2]] >= s1 - 5 or c["raw_s"][w[2]] > (s0 + s1) / 2), "ref": c["ref"], "length": round(float(s1 - s0), 1), "points": 0, "low": [], "noFloor": [], "ground": [], "open": [], "cutting": 0}
        least = 99.0
        for s in np.arange(max(0.5, s0 - 40), min(c["s"][-1] - 0.5, s1 + 40), 2.0):
            p, n = (np.array([np.interp(s, c["s"], c[k][:, i]) for i in (0, 1)]) for k in ("p", "n"))
            y, wl, wr = (float(np.interp(s, c["s"], c[k])) for k in ("h", "wl", "wr"))
            if f"{int(p[0] // T)}_{int(p[1] // T)}" not in TILES:
                continue
            inside = s0 + 3 < s < s1 - 3
            at = lambda q: [round(float(q[0]), 1), round(float(q[1]), 1)]
            for o in np.arange(-wl + 0.15, wr - 0.1, 0.5):
                q = p + n * o
                f, g = solids(*q), terrain(*q)
                r["points"] += 1
                if not ((f > y - 0.12) & (f < y + 0.12)).any():
                    r["noFloor"].append(at(q))
                if g > y + 0.01:
                    r["ground"].append([*at(q), round(float(g - y), 2)])
                over = f[f > y + 0.15]
                if inside and len(over):
                    least = min(least, float(over[0] - y))
                if len(over) and over[0] - y < ROOM:
                    r["low"].append([*at(q), round(float(over[0] - y), 2)])
            if s0 + 8 < s < s1 - 8:
                for o in np.arange(-wl - 16, wr + 16.1, 1.0):  # from above: the highest of ground and lid, against its neighbours
                    q = p + n * o
                    f, g = solids(*q), terrain(*q)
                    top = max([g, *f[-1:]])
                    if top < terrain(*q, shut) - 1.0:
                        if np.hypot(*(open_road - q).T).min() < BESIDE:
                            r["cutting"] += 1
                        else:
                            r["open"].append([*at(q), round(float(terrain(*q, shut) - top), 1)])
        r["leastRoom"] = round(least, 2)
        out.append(r)
        print(f"{r['ref']} way {r['way']}: {r['length']} m, {r['points']} points checked, least room {r['leastRoom']} m; too low {len(r['low'])} {r['low'][:4]}; no road {len(r['noFloor'])} {r['noFloor'][:4]}; "
              f"terrain through the road {len(r['ground'])} {r['ground'][:4]}; hill open {len(r['open'])} {r['open'][:4]}, in the cutting beside {r['cutting']}")
(P / "tunnel-check.json").write_text(json.dumps(out))
if not out:
    print("0 tunnels checked")

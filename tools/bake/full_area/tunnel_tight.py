# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2", "rasterio>=1.4", "mapbox-earcut>=1", "matplotlib>=3.9", "pillow", "lxml", "pyproj"]
# ///
"""Are the tunnels of an area closed, and are their lanes free? From the solids of a world, no browser.

From points along every tube rays go to both sides and up; one that meets nothing within its reach before a mouth is a hole. A second
look goes for solids that stand in the lanes, 0.5 to 2 m over the floor.

    uv run tools/bake/full_area/tunnel_tight.py --world <world> [--add <folder of changed files>] [--box x0,z0,x1,z1]
"""
import argparse
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import drive_check as dc
import tunnel_shell

a = argparse.ArgumentParser()
a.add_argument("--world", type=Path, required=True)
a.add_argument("--add", type=Path)
a.add_argument("--box", default="-7450,-7900,-6840,-7000")
a = a.parse_args()
T = tunnel_shell.Tubes(a.world, [float(v) for v in a.box.split(",")])

T.frame = [float(v) for v in a.box.split(",")]


def solids(line, r):
    out = []
    for t in T.w.names(np.array(line.segmentize(10).coords), r):
        f = next(p / f"tiles/{t}/buildings_col.bin" for p in (a.add, a.world) if p and (p / f"tiles/{t}/buildings_col.bin").exists())
        nv, nt = (int(v) for v in np.fromfile(f, "<u4", 2))
        v = np.fromfile(f, "<f4", nv * 3, offset=8).reshape(-1, 3).astype(float)
        i = np.fromfile(f, "<u4", nt * 3, offset=8 + 12 * nv).reshape(-1, 3)
        b = line.buffer(r).bounds
        p = v[i]
        m = (p[:, :, 0].max(1) > b[0]) & (p[:, :, 0].min(1) < b[2]) & (p[:, :, 2].max(1) > b[1]) & (p[:, :, 2].min(1) < b[3])
        out.append(p[m])
    return np.concatenate(out)


def first(tri, o, d):
    e1, e2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    h = np.cross(d, e2)
    det = (e1 * h).sum(1)
    with np.errstate(divide="ignore", invalid="ignore"):
        s = o - tri[:, 0]
        u = (s * h).sum(1) / det
        q = np.cross(s, e1)
        v = (q @ d) / det
        t = (e2 * q).sum(1) / det
    ok = (np.abs(det) > 1e-9) & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 0.01)
    return t[ok].min() if ok.any() else np.inf


holes, stands, rays = [], [], 0
for t in T.list:
    if not t.own or t.stub:
        continue
    tri = solids(LineString(t.p), 45)
    ends = [np.array(e.centroid.coords[0]) for e in T.ends]
    for i in range(0, len(t.s), 2):
        if not t.closed[i] or not (T.frame[0] < t.p[i][0] < T.frame[2] and T.frame[1] < t.p[i][1] < T.frame[3]) or min((np.hypot(*(t.p[i] - e)) for e in ends), default=99) < 16:
            continue
        e = t.p[min(i + 1, len(t.s) - 1)] - t.p[i]  # not level with the wall's corners: a ray through one meets nothing
        o = np.array([t.p[i][0] + 0.37 * e[0], t.y[i] + 1.6, t.p[i][1] + 0.37 * e[1]])
        near = tri[(np.abs(tri.mean(1) - o)[:, [0, 2]] < 45).all(1)]
        for ang in np.radians([30, 60, 90, 120, 150, 210, 240, 270, 300, 330]):
            f = np.array([-t.n[i][1], t.n[i][0]]) * np.cos(ang) + t.n[i] * np.sin(ang)
            for up in (0.0, 0.25, 0.7, 2.0):
                d = np.array([f[0], up, f[1]])
                d /= np.linalg.norm(d)
                rays += 1
                s = first(near, o, d)
                hit = o + d * min(s, 60)
                if (s > 40 and (up or 50 < np.degrees(ang) % 180 < 130)) or (hit[1] > t.h[i] + 2.2 and up):
                    holes.append((t.id, round(o[0]), round(o[2]), round(float(np.degrees(ang))), up, round(float(min(s, 99)), 1)))
    for i in range(0, len(t.s) - 2, 2):
        A, B = np.array([t.p[i][0], t.y[i], t.p[i][1]]), np.array([t.p[i + 2][0], t.y[i + 2], t.p[i + 2][1]])
        near = tri[(np.abs(tri.mean(1) - A)[:, [0, 2]] < 12).all(1)]
        k = dc.box_hits(near, A, B, t.half - 0.75, 0.5, 2.0)
        k = k if k.dtype == bool else np.isin(np.arange(len(near)), k)
        if k.any():
            stands.append((t.id, round(A[0]), round(A[2]), int(k.sum()), near[k].mean(1)[0].round(1).tolist()))
print(f"{rays} rays, {len(holes)} through a hole; {len(stands)} places with something in the lane")
own = [k for k in range(len(T.q)) if T.own[k] and T.closed[k]]
area = shapely.union_all(T.q[own])
flat = np.concatenate([solids(LineString(t.p), 12) for t in T.list if t.own and not t.stub])
n = np.cross(flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0])
flat = flat[np.abs(n[:, 1]) > 0.3 * np.linalg.norm(n, axis=1)]
tree = shapely.STRtree(shapely.polygons(flat[:, :, [0, 2]]))
bare = []
for k in own:
    c = shapely.get_coordinates(T.q[k].buffer(-0.25).segmentize(1.5))
    I, J = tree.query(shapely.points(c), "intersects")
    top = np.full(len(c), np.inf)
    for i, j in zip(I, J):
        A = np.c_[flat[j][:, [0, 2]], np.ones(3)]
        if abs(np.linalg.det(A)) > 1e-6:
            v = np.append(c[i], 1) @ np.linalg.solve(A, flat[j][:, 1]) - T.y[k]
            if v > 1.9:
                top[i] = min(top[i], v)
    for q, v in zip(c, top):
        if v > T.list[T.at[k]].h[np.hypot(*(T.list[T.at[k]].p - q).T).argmin()] - T.y[k] + 0.7:
            bare.append((T.list[T.at[k]].id, *q.round(0).astype(int).tolist()))
print(len(bare), "points without a ceiling:", sorted(set(bare))[:60])
seen = {}
for h in holes:
    seen.setdefault((h[0], h[1] // 6, h[2] // 6), []).append(h)
for k, v in seen.items():
    print("hole", *v[0], f"and {len(v) - 1} more")
for s in stands:
    print("lane", *s)

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "pillow", "shapely>=2"]
# ///
"""Mends the ground at a bridge over the river. Two faults come from the sources: the aerial photo sees the deck, so the road was painted on
the bank under it; and photo, map and terrain show the river at different levels, so sand and water had hard, wrong edges. An addition for a
world clone, made from the world's own files; never writes into the world.

  uv run tools/bake/landmarks/river_bank.py --world <world> --out <addition> [--strip=x0,z0,x1,z1,lo,hi ...] [--bank=x0,z0,x1,z1 ...] [--quay=ZOLLHOF ...]

strip: from a point to a point on the bridge's axis, lo and hi metres across it (to the right is +; the deck's shadow belongs to it): photo and
       ground class are filled in from both sides, so paths that cross under the bridge go on. Buildings and streets that go on keep their class; what is water on both sides is water.
bank:  a rectangle in which the edge of the water follows the photo: what is water in the map and pale sand in the photo becomes sand that
       rises gently from the river; the water surfaces of data.json are cut to it.
quay:  a line of quays.py: the ground's slope moves behind the upright wall that a landmark model puts there, jetties are no longer painted
       on the water, and the railing that barriers.py hung on the slope goes, because the model brings its own."""
import argparse
import hashlib
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from scipy import ndimage
from shapely.geometry import LineString, Polygon, box

sys.path.insert(0, str(Path(__file__).resolve().parent))
import quays  # noqa: E402

WATER, SOIL, ROADISH = 8, 7, (1, 2)
RISE, MOST = 0.035, 0.9  # metres up per metre from the water, and in all
TREE = np.dtype([("x", "<u2"), ("z", "<u2"), ("y", "<f4"), ("h", "<u2"), ("r", "<u2"), ("rest", "u1", 4)])
md5 = lambda b: hashlib.md5(b).hexdigest()  # noqa: E731


def ground_at(h, x, z):
    """Height on the 2 m grid as the game reads it (docs/contracts/world.md); x and z in metres from the square's corner."""
    fx, fz = np.clip(x / 2, 0, 249.999), np.clip(z / 2, 0, 249.999)
    i, j = fz.astype(int), fx.astype(int)
    u, v = fx - j, fz - i
    a, b, c, d = h[i, j], h[i, j + 1], h[i + 1, j], h[i + 1, j + 1]
    return np.where(u + v <= 1, a + u * (b - a) + v * (c - a), d + (1 - u) * (c - d) + (1 - v) * (b - d))


class Mosaic:
    """The squares round a rectangle as one picture each of photo, class and height."""

    def __init__(self, world, x0, z0, x1, z1):
        self.i0, self.j0, self.i1, self.j1 = (int(np.floor(v / 500)) for v in (x0, z0, x1, z1))
        w, d = self.i1 - self.i0 + 1, self.j1 - self.j0 + 1
        self.photo = np.zeros((d * 2048, w * 2048, 3), np.uint8)
        self.cls = np.zeros((d * 1024, w * 1024), np.uint8)
        self.h = np.full((d * 250 + 1, w * 250 + 1), np.nan, np.float32)
        self.ids = {}
        for j in range(d):
            for i in range(w):
                t = f"{self.i0 + i}_{self.j0 + j}"
                f = world / "tiles" / t
                if not (f / "surface.png").exists():
                    continue
                self.ids[t] = (i, j)
                self.photo[j * 2048 : (j + 1) * 2048, i * 2048 : (i + 1) * 2048] = np.array(Image.open(f / "ground.webp").convert("RGB"))
                self.cls[j * 1024 : (j + 1) * 1024, i * 1024 : (i + 1) * 1024] = np.array(Image.open(f / "surface.png"))
                self.h[j * 250 : (j + 1) * 250 + 1, i * 250 : (i + 1) * 250 + 1] = np.fromfile(f / "height.bin", "<f4").reshape(251, 251)

    def window(self, a, px, x0, z0, x1, z1):
        """Slice of picture a (px pixels a square) for a rectangle, and the middles of its pixels in world metres."""
        k = px / 500
        c0, c1 = (int(np.clip((v - self.i0 * 500) * k, 0, a.shape[1])) for v in (x0, x1))
        r0, r1 = (int(np.clip((v - self.j0 * 500) * k, 0, a.shape[0])) for v in (z0, z1))
        X, Z = np.meshgrid(self.i0 * 500 + (np.arange(c0, c1) + 0.5) / k, self.j0 * 500 + (np.arange(r0, r1) + 0.5) / k)
        return (slice(r0, r1), slice(c0, c1)), X, Z

    def cells(self, a, px, x, z):
        k = px / 500
        return np.clip(((z - self.j0 * 500) * k).astype(int), 0, a.shape[0] - 1), np.clip(((x - self.i0 * 500) * k).astype(int), 0, a.shape[1] - 1)


def fill_strip(M, s):
    x0, z0, x1, z1, lo, hi = s
    u = np.array([x1 - x0, z1 - z0])
    L = float(np.hypot(*u))
    u /= L
    v = np.array([-u[1], u[0]])
    reach = max(abs(lo), abs(hi)) + 2
    for a, px, classes in ((M.photo, 2048, False), (M.cls, 1024, True)):
        w, X, Z = M.window(a, px, min(x0, x1) - reach, min(z0, z1) - reach, max(x0, x1) + reach, max(z0, z1) + reach)
        s_, n = (X - x0) * u[0] + (Z - z0) * u[1], (X - x0) * v[0] + (Z - z0) * v[1]
        inside = (s_ >= 0) & (s_ <= L) & (n >= lo) & (n <= hi)
        # mirrored at the nearer edge; the seam in the middle winds a little, so that it does not read as a line
        seam = (lo + hi) / 2 + 2.2 * np.sin(s_ / 7.3) + 1.4 * np.sin(s_ / 2.9 + 1)
        src = lambda edge: a[M.cells(a, px, X + (2 * edge - 2 * n) * v[0], Z + (2 * edge - 2 * n) * v[1])]  # noqa: E731, B023
        left, right = src(lo), src(hi)
        now = a[w]
        if classes:
            wet = (left == WATER) & (right == WATER)
            new = np.where(n < seam, left, right)
            other = np.where(n < seam, right, left)
            new = np.where((new == WATER) | (new == 11), other, new)
            take = inside & np.isin(now, ROADISH) & (wet | ~np.isin(new, (WATER, 11)))
            now[take] = new[take]
        else:
            t = np.clip((n - seam) / 3 + 0.5, 0, 1)[..., None]
            now[inside] = (left * (1 - t) + right * t).astype(np.uint8)[inside]


def outline(mask, x0, z0, k):
    """Polygons of a mask, corners in world metres."""
    runs = []
    for r in range(mask.shape[0]):
        e = np.flatnonzero(np.diff(np.r_[0, mask[r].astype(np.int8), 0]))
        runs += [box(x0 + a / k, z0 + r / k, x0 + b / k, z0 + (r + 1) / k) for a, b in zip(e[::2], e[1::2])]
    return shapely.make_valid(shapely.union_all(runs).buffer(0.4).buffer(-0.4).simplify(0.6))


def lay_bank(M, b):
    """New sand and its rise. Returns the polygon of the new sand and what was done."""
    k = 1024 / 500
    w, X, Z = M.window(M.cls, 1024, *b)
    cls = M.cls[w]
    rgb = ndimage.uniform_filter(M.photo.astype(np.float32), (4, 4, 1))[1::2, 1::2][w]
    pale = (rgb.mean(2) > 118) & (rgb[..., 0] > rgb[..., 2] - 6)
    old = cls != WATER
    land = old | pale
    land = ndimage.binary_opening(ndimage.binary_closing(np.pad(land, 24, mode="edge"), iterations=18), iterations=4)[24:-24, 24:-24] | old
    holes, n = ndimage.label(~land)
    size = np.bincount(holes.ravel())
    land |= (holes > 0) & (size[holes] < 900 * k * k)  # pools the river left on the sand
    parts, n = ndimage.label(land)
    size = np.bincount(parts.ravel())
    land &= size[parts] > 1500 * k * k  # loose islands go back to the river
    # towards the rim of the rectangle the new edge comes back to the old one
    rim = np.minimum(np.minimum(X - b[0], b[2] - X), np.minimum(Z - b[1], b[3] - Z))
    land &= old | (ndimage.distance_transform_edt(~old) / k <= rim * 0.7)
    # smooth edge
    land = ndimage.gaussian_filter(np.pad(land, 12, mode="edge").astype(np.float32), 3)[12:-12, 12:-12] > 0.5
    sand, drowned = land & ~old, ~land & old
    cls[sand], cls[drowned] = SOIL, WATER
    parts, n = ndimage.label(np.isin(cls, ROADISH))  # scraps of the painted road in the sand
    size, rim_ = np.bincount(parts.ravel()), ndimage.binary_dilation(cls == SOIL, iterations=2)
    held = np.bincount(parts[rim_], minlength=len(size)) / np.maximum(1, np.bincount(parts[ndimage.binary_erosion(parts > 0) ^ (parts > 0)], minlength=len(size)))
    cls[(parts > 0) & (size[parts] < 200 * k * k) & (held[parts] > 0.9)] = SOIL
    cover_pools(M, w, sand, pale, cls)
    # ---- heights: grid points every 2 m
    level = float(np.median(M.h[M.cells2(X[~land], Z[~land])])) if (~land).any() else None
    away = ndimage.distance_transform_edt(np.pad(land, 1, mode="edge"))[1:-1, 1:-1] / k
    street = ndimage.distance_transform_edt(~np.isin(cls, ROADISH)) / k
    r0, c0 = w[0].start, w[1].start
    gz, gx = np.mgrid[0 : M.h.shape[0], 0 : M.h.shape[1]] * 2.0
    wx, wz = gx + M.i0 * 500, gz + M.j0 * 500
    m = (wx > b[0] + 1) & (wx < b[2] - 1) & (wz > b[1] + 1) & (wz < b[3] - 1)
    r, c = np.clip((gz[m] * k).astype(int) - r0, 0, land.shape[0] - 1), np.clip((gx[m] * k).astype(int) - c0, 0, land.shape[1] - 1)
    h = M.h[m]
    edge = np.min([wx[m] - b[0], b[2] - wx[m], wz[m] - b[1], b[3] - wz[m]], axis=0)
    goal = level + np.minimum(MOST, RISE * away[r, c]) * np.clip(edge / 25, 0, 1)
    free = np.clip((level + MOST - h) / 0.6, 0, 1) * np.clip((street[r, c] - 1) / 4, 0, 1)
    new = np.where(land[r, c], h + free * np.maximum(0, goal - h), h)
    was_low = drowned[r, c]
    new = np.where(was_low, np.minimum(new, level), new)
    M.h[m] = new
    x0, z0 = M.i0 * 500 + c0 / k, M.j0 * 500 + r0 / k
    return outline(sand, x0, z0, k), outline(drowned, x0, z0, k), dict(level=round(level, 2), newSand=round(sand.sum() / k / k), newWater=round(drowned.sum() / k / k), mostRaised=round(float((new - h).max()), 2))


def cover_pools(M, w, sand, pale, cls):
    """Pools and shadows that the photo shows in the middle of new sand get the colour and grain of the pale sand round them."""
    k = 1024 / 500
    inner = ndimage.distance_transform_edt(np.pad(cls != WATER, 1, mode="edge"))[1:-1, 1:-1] / k > 5
    spots = ndimage.binary_dilation(sand & inner & ~pale, iterations=3) & inner & (cls == SOIL)
    if not spots.any() or not (pale & sand).any():
        return
    fine = (slice(w[0].start * 2, w[0].stop * 2), slice(w[1].start * 2, w[1].stop * 2))
    photo = M.photo[fine].astype(np.float32)
    good = (pale & (cls == SOIL) & ~spots).astype(np.float32)
    coarse = photo.reshape(good.shape[0], 2, good.shape[1], 2, 3).mean((1, 3))
    colour, weight = np.zeros_like(coarse), np.zeros_like(good)
    for sigma, share in ((8, 1.0), (30, 1e-2), (90, 1e-4)):  # the nearest sand counts, farther sand only where there is none
        weight += share * ndimage.gaussian_filter(good, sigma)
        for c in range(3):
            colour[..., c] += share * ndimage.gaussian_filter(coarse[..., c] * good, sigma)
    colour /= np.maximum(weight, 1e-9)[..., None]
    grain = ndimage.gaussian_filter(np.random.default_rng(1).normal(size=photo.shape[:2]), 0.8) * 9
    up = lambda q: ndimage.zoom(q, (2, 2), order=1, grid_mode=True, mode="nearest")  # noqa: E731
    share = np.clip(up(ndimage.gaussian_filter(spots.astype(np.float32), 1.5)) * 1.6, 0, 1)[..., None]
    new = np.dstack([up(colour[..., c]) for c in range(3)]) + grain[..., None]
    M.photo[fine] = np.clip(photo * (1 - share) + new * share, 0, 255).astype(np.uint8)


def along(line, X, Z):
    """How far each point is along a line (m, negative and beyond its length outside) and to the right of it."""
    best, S, D, s = None, None, None, 0.0
    p = np.array(line, float)
    for k, (a, b) in enumerate(zip(p, p[1:])):
        L = float(np.hypot(*(b - a)))
        u = (b - a) / L
        t, d = (X - a[0]) * u[0] + (Z - a[1]) * u[1], (Z - a[1]) * u[0] - (X - a[0]) * u[1]
        c = np.clip(t, 0, L)
        far = np.hypot(t - c, d)
        t = np.where((k == 0) & (t < 0) | (k == len(p) - 2) & (t > L), t, c)
        if best is None:
            best, S, D = far, s + t, d.copy()
        else:
            m = far < best
            best, S, D = np.where(m, far, best), np.where(m, s + t, S), np.where(m, d, D)
        s += L
    return S, D, s


def lay_quay(M, pieces):
    w, X, Z = M.window(M.cls, 1024, *quay_box(pieces))
    cls, raised, lowered = M.cls[w], 0, 0
    gz, gx = np.mgrid[0 : M.h.shape[0], 0 : M.h.shape[1]] * 2.0
    wx, wz = gx + M.i0 * 500, gz + M.j0 * 500
    for top, line in pieces:
        s, d, L = along(line, wx, wz)
        m = (s >= 0) & (s <= L) & (d > -8) & (d < 5) & np.isfinite(M.h)
        up, down = m & (d >= 1) & (M.h < top - 0.25), m & (d < 1) & (M.h > quays.WATER + 0.02)
        M.h[up], M.h[down] = top, quays.WATER
        raised, lowered = raised + int(up.sum()), lowered + int(down.sum())
        s, d, L = along(line, X, Z)
        cls[(s >= 0) & (s <= L) & (d < 0.4) & (d > -8) & (cls != WATER)] = WATER
    for spine, fingers in quays.JETTIES if pieces is quays.ZOLLHOF else ():
        for q, half in [(spine, 2.4)] + [(f, 2.2) for f in fingers]:
            c0, c1, r0, r1 = X.min(), X.max(), Z.min(), Z.max()
            assert c0 < min(p[0] for p in q) and max(p[0] for p in q) < c1 and r0 < min(p[1] for p in q) and max(p[1] for p in q) < r1
            cls[shapely.contains_xy(LineString(q).buffer(half), X, Z) & np.isin(cls, ROADISH) & (M.h[M.cells2(X, Z)] < quays.WATER + 0.3)] = WATER
    return dict(raised=raised, lowered=lowered)


def quay_box(pieces):
    x, z = np.array([p for _, line in pieces for p in line]).T
    return x.min() - 10, z.min() - 90, x.max() + 10, z.max() + 10


def without_rails(doc, pieces):
    """barriers/: the runs beside a drop, without what lies along the quay. Returns the metres taken out."""
    zone = shapely.union_all([LineString(line).buffer(5.5, cap_style=2) for _, line in pieces])
    runs, out = [], 0.0
    for r in doc["runs"]:
        g = LineString(np.reshape(r["line"], (-1, 2))) if len(r["line"]) >= 4 else None
        if g is None or r.get("why") != "drop or water beside a path" or not g.intersects(zone):
            runs.append(r)
            continue
        rest = g.difference(zone)
        out += g.length - rest.length
        for p in getattr(rest, "geoms", [rest]):
            if p.length > 1:
                runs.append(r | {"line": [round(float(v), 2) for v in np.asarray(p.coords).ravel()]})
    doc["runs"] = runs
    return out


def cells2(self, x, z):
    return np.clip(np.round((z - self.j0 * 500) / 2).astype(int), 0, self.h.shape[0] - 1), np.clip(np.round((x - self.i0 * 500) / 2).astype(int), 0, self.h.shape[1] - 1)


Mosaic.cells2 = cells2


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--strip", action="append", default=[])
    ap.add_argument("--bank", action="append", default=[])
    ap.add_argument("--quay", action="append", default=[])
    o = ap.parse_args()
    strips, banks = ([[float(v) for v in t.split(",")] for t in q] for q in (o.strip, o.bank))
    man = json.loads((o.world / "manifest.json").read_text())
    by, changed = {t["id"]: t for t in man["tiles"]}, {}
    # one mosaic for everything that lies together
    groups = []
    for kind, q in [("strip", s) for s in strips] + [("bank", b) for b in banks] + [("quay", getattr(quays, n)) for n in o.quay]:
        if kind == "quay":
            B = box(*quay_box(q))
            groups.append((B, [(kind, q)]))
            continue
        x0, x1, z0, z1 = min(q[0], q[2]) - 60, max(q[0], q[2]) + 60, min(q[1], q[3]) - 60, max(q[1], q[3]) + 60
        B = box(x0, z0, x1, z1)
        near = [g for g in groups if g[0].intersects(B)]
        groups = [g for g in groups if g not in near] + [(shapely.union_all([B] + [g[0] for g in near]).envelope, sum((g[1] for g in near), []) + [(kind, q)])]
    for env, jobs in groups:
        M = Mosaic(o.world, *env.bounds)
        before = (M.photo.copy(), M.cls.copy(), M.h.copy())
        sand, wet = [], []
        for kind, q in jobs:
            if kind == "strip":
                fill_strip(M, q)
        for kind, q in jobs:
            if kind == "bank":
                s, d, rep = lay_bank(M, q)
                sand.append(s)
                wet.append(d)
                print("bank", [round(v) for v in q], rep)
            if kind == "quay":
                print("quay", lay_quay(M, q))
                for t in M.ids:
                    f = o.world / "barriers" / f"{t}.json"
                    doc = json.loads(f.read_text()) if f.exists() else {"runs": []}
                    n = without_rails(doc, q)
                    if n:
                        changed[f"barriers/{t}.json"] = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
                        print(t, "metres of railing out:", round(n))
        sand, wet = shapely.union_all(sand), shapely.union_all(wet)
        for t, (i, j) in M.ids.items():
            cut = lambda a, px, extra=0: a[j * px : (j + 1) * px + extra, i * px : (i + 1) * px + extra]  # noqa: E731, B023
            d, e = o.world / "tiles" / t, by[t]
            new = {}
            if (cut(M.photo, 2048) != cut(before[0], 2048)).any():
                im = Image.fromarray(cut(M.photo, 2048))
                for name, size in (("ground.webp", 2048), ("ground_far.webp", Image.open(d / "ground_far.webp").size[0])):
                    buf = io.BytesIO()
                    im.resize((size, size), Image.LANCZOS).save(buf, "WEBP", quality=82, method=4)
                    new[name] = buf.getvalue()
            if (cut(M.cls, 1024) != cut(before[1], 1024)).any():
                buf = io.BytesIO()
                Image.fromarray(cut(M.cls, 1024)).save(buf, "PNG", optimize=True)
                new["surface.png"] = buf.getvalue()
            h, h0 = cut(M.h, 250, 1), cut(before[2], 250, 1)
            if (h != h0).any():
                new["height.bin"] = h.astype("<f4").tobytes()
                e["minY"], e["maxY"] = min(e["minY"], round(float(h.min()), 2)), max(e["maxY"], round(float(h.max()), 2))
                b = (d / "trees.bin").read_bytes()
                rows = np.frombuffer(b, TREE, offset=4).copy()
                x, z = rows["x"] / 100, rows["z"] / 100
                moved = np.abs(ground_at(h, x, z) - ground_at(h0, x, z)) > 0.005
                if moved.any():
                    rows["y"][moved] += (ground_at(h, x, z) - ground_at(h0, x, z))[moved]
                    new["trees.bin"] = b[:4] + rows.tobytes()
            square = box(e["x0"], e["z0"], e["x0"] + 500, e["z0"] + 500)
            if sand.intersects(square) or wet.intersects(square):
                doc = json.loads((d / "data.json").read_text())
                waters, touched, grown = [], False, wet.intersection(square)
                for q in doc["water"]:
                    if "rings" not in q:
                        waters.append(q)
                        continue
                    p = shapely.make_valid(Polygon(np.reshape(q["rings"][0], (-1, 2)), [np.reshape(r, (-1, 2)) for r in q["rings"][1:]]))
                    n = p.difference(sand)
                    if q.get("water") == "river" and not grown.is_empty and n.distance(grown) < 1:
                        n, grown = n.union(grown), Polygon()
                    if n.equals(p):
                        waters.append(q)
                        continue
                    touched = True
                    for g in getattr(n, "geoms", [n]):
                        if g.geom_type == "Polygon" and g.area > 20:
                            rings = [[round(float(v), 1) for v in np.asarray(r.coords)[:-1].ravel()] for r in (g.exterior, *g.interiors)]
                            waters.append(q | {"area": round(g.area, 1), "rings": rings})
                if touched:
                    doc["water"] = waters
                    new["data.json"] = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
                    e["counts"]["water"] = len(waters)
            for name, b in new.items():
                changed[f"tiles/{t}/{name}"] = b
                e["files"][name] = len(b)
            print(t, sorted(new))
    changed["manifest.json"] = json.dumps(man, separators=(",", ":")).encode()
    lines = ["file\tbytes\tmd5\tmd5 of the file it replaces"]
    for f, b in sorted(changed.items()):
        (o.out / f).parent.mkdir(parents=True, exist_ok=True)
        (o.out / f).write_bytes(b)
        lines.append(f"{f}\t{len(b)}\t{md5(b)}\t{md5((o.world / f).read_bytes())}")
    (o.out / "FILES.txt").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()

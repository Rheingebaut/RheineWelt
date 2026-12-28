# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["shapely>=2", "numpy", "pillow"]
# ///
"""The farm fields of a region with the direction of their rows and what stands on them in winter.

    uv run tools/bake/fields.py --world <world folder> --cache <scratch folder> \
        --out regions/de-0211-duesseldorf/content/fields.json

Source: "Beantragte und als förderfähig festgestellte Teilschläge in NRW", Landwirtschaftskammer NRW,
Datenlizenz Deutschland Namensnennung 2.0 (dl-de/by-2-0): every field with the crop of this year. Asked box by
box and one at a time; the answers stay in --cache. Only the outline and a kind of our own go into the file.

The game stands in winter. Autumn-sown crops are up and are taken as they are; a field whose crop is sown in
spring gets one of the states such a field is in at Christmas, chosen by its place (WINTER). Farmland of the map that has no entry there is filled the same way
(NOT_KNOWN).
Where the aerial photo of the world (DOP10, Geobasis NRW, dl-de/zero-2-0) shows several strips in one field, it is
cut between them, and each strip gets a state of its own. `light`: how bright the photo is there.
File format: docs/contracts/fields.md.
"""
import argparse
import collections
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from shapely import make_valid
from shapely.geometry import Polygon, box, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

E0, N0 = 351000, 5669000
WFS = "https://www.wfs.nrw.de/umwelt/lwk_eufoerderung"
LAYER = "umwelt_lwk_eufoerderung:Beantragte_und_als_foerderfaehig_festgestellte_Teilschlaege_in_NRW"
BOX = 4000
LEAST = 1500        # m²; smaller strips are left as they are
SIMPLER = 0.8       # metres an outline may move
NARROW = 7          # metres; half the width of the narrowest strip that is filled where no crop is known
UNIT = 0.5          # metres of one step in the file

KINDS = ["wheat", "barley", "rape", "plough", "stubble", "maize_stubble", "catch_crop", "greens", "bare", "ridges"]
AFTER_BEET = [("catch_crop", 0.4), ("plough", 0.35), ("bare", 0.25)]
AFTER_GRAIN = [("plough", 0.45), ("stubble", 0.35), ("catch_crop", 0.2)]
MAIZE = [("maize_stubble", 0.6), ("plough", 0.4)]
VEGETABLES = [("greens", 0.6), ("bare", 0.4)]
WINTER = {
    **dict.fromkeys((112, 114, 115, 118, 121, 126, 142, 156), [("wheat", 1)]),
    131: [("barley", 1)], 145: [("barley", 1)], 311: [("rape", 1)],
    **dict.fromkeys((411, 171, 172, 177), MAIZE),
    **dict.fromkeys((602, 603, 604), AFTER_BEET),
    **dict.fromkeys((113, 116, 119, 120, 122, 125, 132, 143, 144, 157, 210, 220, 230, 240, 250, 312, 320, 330, 341, 393, 619, 701, 703, 750), AFTER_GRAIN),
    **dict.fromkeys((860, 851), [("ridges", 1)]),
    **dict.fromkeys((613, 633, 641, 707, 638, 615), [("greens", 1)]),
    **dict.fromkeys((650, 657, 662, 664, 684, 690, 720), [("bare", 1)]),
    **dict.fromkeys((610, 611, 612, 622, 624, 627, 629, 630, 634, 635, 636, 637, 639, 645, 646, 647, 648), VEGETABLES),
}

NOT_KNOWN = [("bare", 0.45), ("wheat", 0.35), ("plough", 0.2)]

# beside the strip that keeps the crop of the field: what else stands on narrow plots at Christmas
STRIPS = [("bare", 0.27), ("plough", 0.23), ("catch_crop", 0.2), ("greens", 0.15), ("wheat", 0.15)]
STRIP = 8           # metres; the narrowest strip
STRIP_AREA = 1300   # m²
UNLIKE = 0.13       # difference of two strips in the photo, share of their brightness
SHARP = 0.6         # of that difference must lie within 4 m


def chance(x, z):
    """0 to 1, the same for the same place every time."""
    return math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1.0


def fetch(tiles, cache):
    cache.mkdir(parents=True, exist_ok=True)
    out = {}
    for a, b in sorted({(math.floor((t["x0"] + 250) / BOX), math.floor((t["z0"] + 250) / BOX)) for t in tiles}):
        f = cache / f"fields_{a}_{b}.json"
        if not f.exists():
            e, n = E0 + a * BOX, N0 - (b + 1) * BOX
            srs = "urn:ogc:def:crs:EPSG::25832"
            q = {"SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature", "TYPENAMES": LAYER, "SRSNAME": srs,
                 "BBOX": f"{e},{n},{e + BOX},{n + BOX},{srs}", "OUTPUTFORMAT": "GEOJSON"}
            r = urllib.request.Request(f"{WFS}?{urllib.parse.urlencode(q)}", headers={"User-Agent": "open-data-client/1.0"})
            raw = urllib.request.urlopen(r, timeout=180).read()
            if len(json.loads(raw)["features"]) >= 5000:
                raise SystemExit(f"box {a} {b}: the service cuts its answer off at 5000 fields, make BOX smaller")
            f.write_bytes(raw)
            time.sleep(1)
        for p in json.loads(f.read_bytes())["features"]:
            out[p["properties"]["ID"]] = (int(p["properties"]["CODE"]), p["geometry"])
    return out.values()


def farmland(file):
    if not file.exists():
        return []
    out = []
    for a in json.loads(file.read_text()).get("areas", []):
        if a["kind"] == "farmland":
            outer, *holes = [list(zip(r[::2], r[1::2])) for r in a["rings"]]
            out.append(make_valid(Polygon(outer, holes)))
    return out


class Photo:
    """The aerial photo of the world, one linear colour per metre."""

    def __init__(self, world, tiles):
        self.files = {(t["x0"] // 500, t["z0"] // 500): world / "tiles" / t["id"] / "ground_far.webp" for t in tiles}
        self.held = {}

    def tile(self, key):
        if key not in self.held:
            f = self.files.get(key)
            v = None
            if f and f.exists():
                v = np.asarray(Image.open(f).convert("RGB").resize((500, 500), Image.Resampling.BOX), dtype=np.float32) / 255
                v = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)
            self.held[key] = v
        return self.held[key]

    def at(self, x, z):
        """Colours at places; nan where there is no photo."""
        out = np.full((len(x), 3), np.nan, dtype=np.float32)
        a, b = np.floor(x / 500).astype(int), np.floor(z / 500).astype(int)
        for key in set(zip(a.tolist(), b.tolist())):
            v = self.tile(key)
            if v is not None:
                m = (a == key[0]) & (b == key[1])
                out[m] = v[np.floor(z[m]).astype(int) - key[1] * 500, np.floor(x[m]).astype(int) - key[0] * 500]
        return out


def inside(poly, step, away):
    """Places in a field, `step` metres apart, `away` from its edge."""
    g = poly.buffer(-away)
    if g.is_empty:
        return np.empty(0), np.empty(0)
    x0, z0, x1, z1 = g.bounds
    x, z = [v.ravel() for v in np.meshgrid(np.arange(x0, x1, step), np.arange(z0, z1, step))]
    m = shapely.contains_xy(g, x, z)
    return x[m], z[m]


def best_cut(photo, poly, degrees):
    """Where two unlike strips meet that run along `degrees`: how unlike, and metres across; None = nowhere."""
    x, z = inside(poly, 1.4, 1.5)
    if len(x) < 300:
        return None
    c = photo.at(x, z)
    m = ~np.isnan(c[:, 0])
    if m.mean() < 0.9:
        return None
    a = math.radians(degrees)
    v = z[m] * math.cos(a) - x[m] * math.sin(a)
    c = c[m]
    low = v.min()
    b = np.floor(v - low).astype(int)
    n = np.bincount(b).astype(float)
    if len(n) < 2 * STRIP:
        return None
    total = np.stack([np.bincount(b, weights=c[:, i], minlength=len(n)) for i in range(3)], 1)
    # wheel tracks and other lines narrower than 4 m are no border of a strip
    lines = np.pad(total / np.maximum(n, 1)[:, None], ((3, 3), (0, 0)), mode="edge")
    total = np.median(np.lib.stride_tricks.sliding_window_view(lines, 7, axis=0), axis=2) * n[:, None]
    cn, ct = np.concatenate([[0], np.cumsum(n)]), np.concatenate([np.zeros((1, 3)), np.cumsum(total, 0)])

    def mean(i, j):
        return (ct[j] - ct[i]) / max(cn[j] - cn[i], 1)

    best = None
    for k in range(STRIP, len(n) - STRIP + 1):
        # the strips themselves, not the whole rest of the field: 25 m to each side at most
        l, r = mean(max(0, k - 25), k), mean(k, min(len(n), k + 25))
        near = mean(max(0, k - 4), k) - mean(k, min(len(n), k + 4))
        light = (l.mean() + r.mean()) / 2 + 0.01
        d = np.abs(l - r).max() / light
        if d < UNLIKE or np.abs(near).max() / light < SHARP * d:
            continue
        if best is None or d > best[0]:
            best = (d, low + k)
    return best


def strips(photo, poly, degrees, depth=0):
    """The plots the photo shows in one field, with the direction of their rows."""
    if depth > 6 or poly.area < 2 * STRIP_AREA:
        return [(poly, degrees)]
    found = [(cut, d) for d in (degrees, (degrees + 90) % 180) if (cut := best_cut(photo, poly, d))]
    for (_, v), d in sorted(found, key=lambda f: -f[0][0]):
        far = 5000
        cx, cz = poly.centroid.x, poly.centroid.y
        a = math.radians(d)
        ux, uz = math.cos(a), math.sin(a)
        t = cx * ux + cz * uz
        px, pz = t * ux - v * uz, t * uz + v * ux  # on the cut, beside the middle of the field
        half = Polygon([(px - far * ux, pz - far * uz), (px + far * ux, pz + far * uz), (px + far * ux - far * uz, pz + far * uz + far * ux), (px - far * ux - far * uz, pz - far * uz + far * ux)])
        parts = [g for whole in (poly.intersection(half), poly.difference(half)) for g in getattr(whole, "geoms", [whole]) if g.geom_type == "Polygon" and g.area > 30]
        if len(parts) == 2 and min(g.area for g in parts) >= STRIP_AREA:
            return [p for g in parts for p in strips(photo, g, d, depth + 1)]
    return [(poly, degrees)]


def way(poly):
    """Direction of the rows, whole degrees 0 to 179 from +x towards +z: the one most of the outline runs in."""
    d = np.diff(np.array(poly.exterior.coords), axis=0)
    length = np.hypot(d[:, 0], d[:, 1])
    angle = np.degrees(np.arctan2(d[:, 1], d[:, 0])) % 180
    away = np.abs((np.arange(180)[:, None] - angle[None, :] + 90) % 180 - 90)
    return int((np.clip(1 - away / 4, 0, None) * length).sum(1).argmax())


def ring(coords):
    p = [(round(x / UNIT), round(z / UNIT)) for x, z in list(coords)[:-1]]
    p = [q for i, q in enumerate(p) if q != p[i - 1]]
    out = list(p[0])
    for a, b in zip(p, p[1:]):
        out += [b[0] - a[0], b[1] - a[1]]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--cache", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    tiles = json.loads((a.world / "manifest.json").read_text())["tiles"]
    land = STRtree([box(t["x0"], t["z0"], t["x0"] + 500, t["z0"] + 500) for t in tiles])
    fields, area, unused, known = [], collections.Counter(), collections.Counter(), []

    photo = Photo(a.world, tiles)
    cut = 0

    def field(g, degrees, states):
        c = g.representative_point()
        dice = chance(round(c.x), round(c.y))
        for kind, share in states:
            dice -= share
            if dice < 0:
                break
        x, z = inside(g, 3, 2)
        light = np.nanmean(photo.at(x, z) @ [0.2126, 0.7152, 0.0722]) if len(x) else np.nan
        area[kind] += g.area
        fields.append([KINDS.index(kind), degrees, 0 if np.isnan(light) else max(1, round(float(light) * 1000)), ring(g.exterior.coords), *[ring(h.coords) for h in g.interiors if len(h.coords) > 3]])

    def add(g, states):
        nonlocal cut
        g = g.simplify(SIMPLER)
        if g.geom_type != "Polygon" or g.area < LEAST or not len(land.query(g, predicate="intersects")):
            return
        plots = sorted(strips(photo, g, way(g)), key=lambda p: -p[0].area)
        cut += len(plots) > 1
        for i, (p, degrees) in enumerate(plots):
            field(p, degrees, states if i == 0 or len(states) > 1 else [(states[0][0], 0.35), *[(k, s * 0.65) for k, s in STRIPS]])

    for code, geometry in fetch(tiles, a.cache):
        for g in getattr(shape(geometry), "geoms", [shape(geometry)]):
            g = Polygon([(x - E0, N0 - y) for x, y in g.exterior.coords], [[(x - E0, N0 - y) for x, y in h.coords] for h in g.interiors])
            known.append(g.buffer(1.5))
            if code in WINTER:
                add(g, WINTER[code])
            else:
                unused[code] += g.area
    # farmland of the map that nobody asked money for: what is left of it beside the known fields
    mapped = [farmland(a.world / "tiles" / t["id"] / "data.json") for t in tiles]
    rest = unary_union([g for m in mapped for g in m]).buffer(0.3).difference(unary_union(known))
    before = sum(area.values())
    for g in getattr(rest.buffer(-NARROW).buffer(NARROW - 1), "geoms", []):
        add(g, NOT_KNOWN)
    print(f"farmland of the map without a crop code: {(sum(area.values()) - before) / 1e4:.0f} ha")
    fields.sort(key=lambda f: (f[3][0] // 1000, f[3][1], f[3][0]))
    rows = ",\n".join(json.dumps(f, separators=(",", ":")) for f in fields)
    credit = "Teilschläge: Landwirtschaftskammer NRW, dl-de/by-2-0 (www.govdata.de/dl-de/by-2-0), Daten verändert"
    a.out.write_text(f'{{"credit":{json.dumps(credit, ensure_ascii=False)},"unit":{UNIT},"kinds":{json.dumps(KINDS)},"fields":[\n{rows}\n]}}\n')
    print(f"{cut} fields of the map cut into the strips of the photo")
    print(f"{len(fields)} fields, {a.out.stat().st_size / 1000:.0f} kB; hectares:", {k: round(v / 1e4) for k, v in area.most_common()})
    print("left as they are, hectares by crop code:", {k: round(v / 1e4) for k, v in unused.most_common(12)})


if __name__ == "__main__":
    main()

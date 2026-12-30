# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium", "pyproj"]
# ///
"""Shop fronts of a street by rule, for the game's part `shopRows` (docs/dev/shop-rows.md).

  uv run rows.py --pbf <map cut with the street> --world <world folder> --street immermannstrasse.json --out <content>/shop-rows/rows.json

Walls: seen from the middle of the street, the first house wall on each side, from the outlines in the world's tiles.
Shops: from OpenStreetMap, laid onto the wall in front of them; neighbours meet half-way, what is left over becomes house
doors and plain glass. Heights: the ground floor ends below the lowest window of the first floor in the baked houses.
Names and looks: the table beside this file."""
import argparse
import json
import math
import struct
from pathlib import Path

import osmium
from pyproj import Transformer

HERE = Path(__file__).parent
KINDS = {"restaurant": "cafe", "fast_food": "cafe", "cafe": "cafe", "bar": "bar", "pub": "bar", "ice_cream": "sweets", "bakery": "sweets", "confectionery": "sweets", "supermarket": "market", "convenience": "market",
         "kiosk": "kiosk", "books": "books", "tea": "tea", "houseware": "tea", "hairdresser": "salon", "beauty": "salon", "pharmacy": "pharmacy", "hotel": "hotel", "travel_agency": "travel", "dry_cleaning": "travel", "bank": "shop"}
STONES = [["granite", "#55524f"], ["travertine", "#cfc3ad"], ["granite", "#8b8782"], ["limestone", "#cbbfa8"], ["stucco", "#d9d6cd"], ["granite", "#3f3d40"]]
ap = argparse.ArgumentParser()
for n in ("pbf", "world", "street", "out"):
    ap.add_argument(f"--{n}", required=True)
a = ap.parse_args()
hand = json.loads((HERE / a.street).read_text())
(px, pz), (qx, qz) = hand["from"], hand["to"]
long = math.hypot(qx - px, qz - pz)
ux, uz = (qx - px) / long, (qz - pz) / long
sd = lambda x, z: ((x - px) * ux + (z - pz) * uz, -(x - px) * uz + (z - pz) * ux)  # noqa: E731
xz = lambda s, d: [round(px + ux * s - uz * d, 2), round(pz + uz * s + ux * d, 2)]  # noqa: E731
world, mid = Path(a.world), hand["middle"]
lo, hi = hand["along"]

# ---- the houses along the street: outlines, and the fittings the bake put on them
corners = [xz(s, d) for s in (lo - 60, hi + 60) for d in (-90, 90)]
tiles = [f"{i}_{k}" for i in range(math.floor(min(c[0] for c in corners) / 500), math.floor(max(c[0] for c in corners) / 500) + 1)
         for k in range(math.floor(min(c[1] for c in corners) / 500), math.floor(max(c[1] for c in corners) / 500) + 1)]
edges, fits, seen = [], [], set()
for t in tiles:
    for b in json.loads((world / "tiles" / t / "data.json").read_text())["buildings"]:
        ring = [sd(*p) for p in zip(b["ring"][::2], b["ring"][1::2])]
        key = (b["id"], ring[0])
        if b["h"] < 6 or key in seen:
            continue
        seen.add(key)
        edges += [(p, q, b["id"]) for p, q in zip(ring, ring[1:] + ring[:1]) if abs(p[0] - q[0]) > 0.3 and min(abs(p[1] - mid), abs(q[1] - mid)) < 60]
    index = json.loads((world / "houses" / t / "index.json").read_text())
    data = (world / "houses" / t / "instances.bin").read_bytes()
    for chunk in index["chunks"].values():
        for part, start, count in chunk["parts"]:
            if part.startswith(("win", "strip", "balcony", "door", "shop")):
                for k in range(start, start + count):
                    o = k * index["recordBytes"]
                    x, y, z = struct.unpack_from("<fff", data, o)
                    s, d = sd(x, z)
                    if lo - 30 < s < hi + 30 and abs(d - mid) < 60:
                        fits.append((s, d, y, struct.unpack_from("<H", data, o + 16)[0] / 1000, part))


def ground(x, z):
    i, k = math.floor(x / 500), math.floor(z / 500)
    f = world / "tiles" / f"{i}_{k}" / "height.bin"
    raw = f.read_bytes()
    col, row = round((x - i * 500) / 2), round((z - k * 500) / 2)
    return HEIGHT(raw, row * 251 + col)


HEIGHT = lambda raw, n: struct.unpack_from("<f", raw, len(raw) - 251 * 251 * 4 + n * 4)[0]  # noqa: E731

# ---- the walls one sees from the middle of the street
walls = []
for side in (1, -1):
    run = None
    for i in range(int((hi - lo) * 2) + 1):
        s, best = lo + i / 2, None
        for p, q, house in edges:
            if (p[0] - s) * (q[0] - s) <= 0:
                d = p[1] + (q[1] - p[1]) * (s - p[0]) / (q[0] - p[0])
                away = (d - mid) * side
                if 0 < away < 45 and (best is None or away < best[0]):
                    best = (away, d, house)
        if run and best and best[2] == run["house"] and abs(best[1] - run["pts"][-1][1]) < 0.3:
            run["pts"].append((s, best[1]))
        else:
            run = best and {"side": side, "house": best[2], "pts": [(s, best[1])]}
            if run:
                walls.append(run)
walls = [w for w in walls if w["pts"][-1][0] - w["pts"][0][0] >= 5]

# ---- the shops of the map
geo = Transformer.from_crs(4326, 25832, always_xy=True)
shops = []


def shop(ident, tags, lon, lat):
    e, n = geo.transform(lon, lat)
    s, d = sd(e - 351000, -(n - 5669000))
    own = hand["shops"].get(ident)
    kind = tags.get("shop") or tags.get("amenity") or tags.get("tourism")
    if ident in hand["skip"] or not own and kind not in KINDS and "shop" not in tags:
        return
    for w in walls:
        s0, s1 = w["pts"][0][0], w["pts"][-1][0]
        behind = (d - w["pts"][0][1]) * w["side"]
        at = (own or {}).get("at", s)
        named = tags.get("addr:street") == hand["street"]
        # `at` in the table: a door the map has in the yard, or round the corner
        if s0 - 1 < at < s1 + 1 and (-7 < behind < 16 or (named or "at" in (own or {})) and -7 < behind < 40):
            w.setdefault("shops", []).append({"id": ident, "s": min(max(at, s0 + 1), s1 - 1), "type": kind, "real": tags.get("name"), **(own or {"look": KINDS.get(kind, "shop")})})
            shops.append(ident)
            return
    if own:
        print("no wall for", ident, tags.get("name"), round(s), round(d))


class Reader(osmium.SimpleHandler):
    def node(self, o):
        if f"n{o.id}" in hand["shops"] or any(k in o.tags for k in ("shop", "amenity", "tourism")):
            shop(f"n{o.id}", dict(o.tags), o.location.lon, o.location.lat)

    def way(self, o):
        if any(k in o.tags for k in ("shop", "tourism")) and f"w{o.id}" in hand["shops"]:
            pts = [(n.lon, n.lat) for n in o.nodes][:-1]
            shop(f"w{o.id}", dict(o.tags), sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


Reader().apply_file(a.pbf, locations=True)
# what the map does not have as one thing: set by hand
for ident, own in hand.get("extra", {}).items():
    at = own["at"]
    wall = next(w for w in walls if w["pts"][0][0] < at < w["pts"][-1][0] and (w["side"] > 0) == (own["d"] > 0))
    wall.setdefault("shops", []).append({"id": ident, "s": at, **own})

# ---- units: every shop its piece of wall
WIDE = {"hotel": 12, "market": 9.5, "books": 7.5}
out = []
for w in walls:
    if not w.get("shops"):
        continue
    s0, s1 = w["pts"][0][0] - 0.25, w["pts"][-1][0] + 0.25
    d0, d1 = w["pts"][0][1], w["pts"][-1][1]
    L = sorted(w["shops"], key=lambda o: o["s"])
    # too close together for the wall: spread them evenly in their order
    least = min(4.2, (s1 - s0) / len(L))
    for _ in range(40):
        for p, q in zip(L, L[1:]):
            gap = least - (q["s"] - p["s"])
            if gap > 0:
                p["s"] -= gap / 2
                q["s"] += gap / 2
        for o in L:
            o["s"] = min(max(o["s"], s0 + least / 2), s1 - least / 2)
    spans = []
    for i, o in enumerate(L):
        half = o.get("wide", WIDE.get(o["look"], 6.5)) / 2
        left = (L[i - 1]["s"] + o["s"]) / 2 if i else s0
        right = (L[i + 1]["s"] + o["s"]) / 2 if i + 1 < len(L) else s1
        # a shop at the edge of its room takes the rest from the other side
        x0, x1 = max(left, o["s"] - half), min(right, o["s"] + half)
        x0, x1 = max(left, x1 - 2 * half), min(right, x0 + 2 * half)
        spans.append([x0, x1, o])
    units, at = [], s0

    def rest(x0, x1):
        """Wall between two shops: a house door, and glass if there is room."""
        room = x1 - x0
        if room < 0.05:
            return
        if room < 1.6:
            units.append({"w": room, "look": "wall"})
        elif room < 5:
            units.append({"w": room, "look": "door"})
        else:
            units.append({"w": 2.6, "look": "door"})
            n = max(1, round((room - 2.6) / 7))
            units.extend({"w": (room - 2.6) / n, "look": "glass"} for _ in range(n))

    for x0, x1, o in spans:
        rest(at, x0)
        units.append({"w": x1 - x0, **{k: o[k] for k in ("id", "look", "type", "invented", "real", "sign") if o.get(k)}})
        at = x1
    rest(at, s1)
    n0, n1 = xz(s0, d0), xz(s1, d1)
    if w["side"] > 0:  # a is on the left as seen from the street
        n0, n1 = n1, n0
        units.reverse()
    feet = [ground(*xz(s0 + (s1 - s0) * t, d0 + (d1 - d0) * t - w["side"] * 2)) for t in (0.1, 0.5, 0.9)]
    base = min(feet)
    first = [y for s, d, y, wide, part in fits if s0 < s < s1 and abs(d - d0) < 1 and base + 2.7 < y < base + 6 and (part.startswith("balcony") or wide > 1.15)]
    high = min(4.1, max(2.9, (min(first) if first else base + 4.3) - base - 0.2))
    out.append({"id": f"{'n' if w['side'] > 0 else 's'}{round(s0)}", "house": w["house"], "a": n0, "b": n1, "ground": round(base, 2), "high": round(high, 2),
                "canopy": w["house"] in hand["canopy"], "stone": STONES[sum(map(ord, w["house"])) % len(STONES)], "units": [{**u, "w": round(u["w"], 2)} for u in units]})
out.sort(key=lambda w: (w["id"][0], int(w["id"][1:])))
missing = [k for k in hand["shops"] if k not in shops]
if missing:
    print("in the table, not on a wall:", missing)
body = ",\n".join(json.dumps(w, ensure_ascii=False) for w in out)
Path(a.out).write_text('{"credit": "© OpenStreetMap contributors, ODbL 1.0; Geobasis NRW, dl-de/zero-2-0", "about": "Written by tools/shop-rows/rows.py: change its table, not this file.", "rows": [\n' + body + "\n]}\n")
print(len(out), "walls,", sum(1 for w in out for u in w["units"] if "id" in u), "shops,", sum(len(w["units"]) for w in out), "units")

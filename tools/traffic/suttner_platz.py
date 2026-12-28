# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium", "pyproj", "shapely"]
# ///
"""Bertha-von-Suttner-Platz behind the main station for src/world/suttner-platz/: basins and plinths as mapped, outlines and heights
of the houses round it from the baked building model, in the frame of the station's passage (t along the passage, u along the
tracks; content/underground/stations.json).

  uv run tools/traffic/suttner_platz.py <regional .osm.pbf> <content/underground/stations.json> <joined world> <out: content/suttner-platz/square.json>
"""
import json
import sys

import osmium
from pyproj import Transformer
from shapely import Polygon, union_all

pbf, under, world, out = sys.argv[1:]
S = next(s for s in json.load(open(under))["stations"] if s["name"] == "Hauptbahnhof")
BOX = (6.7950, 51.2175, 6.8010, 51.2215)
utm = Transformer.from_crs(4326, 25832, always_xy=True)
# the houses that are built anew; other parts with the same id (blocks farther behind) stay as they are
HOUSES = {"DENW20AL0000sHMW": "south", "DENW20AL0000sHMV": "low", "DENW20AL0000sHMg": "south gate", "DENW20AL0000sHMY": "west", "DENW20AL0000sHN0": "low",
          "DENW20AL0000sHMU": "north gate", "DENW20AL0000sHMT": "north", "DENW20AL0000sHMR": "low", "DENWAT01D000A93k": "station"}


def frame(x, z):
    x, z = x - S["x"], z - S["z"]
    return round(x * S["dx"] + z * S["dz"], 2), round(z * S["dx"] - x * S["dz"], 2)


def local(n):
    e, north = utm.transform(n.lon, n.lat)
    return frame(e - 351000, 5669000 - north)


ways, wet = {}, []
for w in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY | osmium.osm.RELATION).with_locations():
    if w.is_relation():
        if w.tags.get("natural") == "water" or w.tags.get("amenity") == "fountain":
            wet += [m.ref for m in w.members if m.type == "w" and m.role == "outer"]
        continue
    if not w.is_way() or len(w.nodes) < 4 or not w.is_closed() or not all(n.location.valid() and BOX[0] < n.lon < BOX[2] and BOX[1] < n.lat < BOX[3] for n in w.nodes):
        continue
    ring = [local(n) for n in w.nodes][:-1]
    if not all(-192 < t < -98 and -55 < u < 50 for t, u in ring):
        continue
    ways[w.id] = ring
    if w.tags.get("amenity") == "fountain":
        wet.append(w.id)
    elif w.tags.get("tourism") == "artwork":
        ways[w.id, "art"] = ring
basins = [ways[i] for i in dict.fromkeys(wet) if i in ways]
plinths = [r for k, r in ways.items() if isinstance(k, tuple)]
assert (len(basins), len(plinths)) == (3, 3), (len(basins), len(plinths))


houses, others, seen = [], [], set()
for i in range(-12, -9):
    for j in range(-17, -14):
        for b in json.load(open(f"{world}/tiles/{i}_{j}/data.json"))["buildings"]:
            r = b["ring"]
            ring = [frame(r[k], r[k + 1]) for k in range(0, len(r), 2)]
            key = b["id"], tuple(ring)
            if key in seen:
                continue
            seen.add(key)
            if b["id"] not in HOUSES or any(abs(u) > 71.5 or t < -211 for t, u in ring):
                if any(-260 < t < -50 and abs(u) < 120 for t, u in ring):
                    others.append(Polygon(ring).buffer(0))
                continue
            houses.append({"part": HOUSES[b["id"]], "h": b["h"], "ring": ring})
# What goes: sills, awnings and boards stand up to 1.6 m out from the walls, so the outlines are that much wider, but not
# where a house stands that stays: its walls would get holes.
stay = union_all(others).buffer(1.0)
gone = []
for h in houses:
    own = Polygon(h["ring"]).buffer(0)
    wide = own.union(own.buffer(1.6, join_style="mitre").difference(stay)).buffer(0)
    for p in getattr(wide, "geoms", [wide]):
        if p.area > 1:
            gone.append([(round(t, 2), round(u, 2)) for t, u in p.simplify(0.05).exterior.coords[:-1]])
json.dump({"credit": "© OpenStreetMap contributors, ODbL 1.0 (basins, plinths); outlines and heights of the houses: Geobasis NRW, dl-de/zero-2-0",
           "basins": basins, "plinths": plinths, "houses": houses, "gone": gone}, open(out, "w"), separators=(",", ":"))
print(*[(h["part"], h["h"], h["ring"]) for h in houses], sep="\n")
print(*basins, *plinths, sep="\n")

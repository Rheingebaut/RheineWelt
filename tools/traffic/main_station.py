# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium", "pyproj", "numpy"]
# ///
"""The platform hall of the main station for src/world/main-station/: roofs, pillars and lifts as mapped, in the frame of the
passage below it (t along the passage, u along the tracks; content/underground/stations.json).

  uv run tools/traffic/main_station.py <regional .osm.pbf> <content/underground/stations.json> <joined world> <out: content/main-station/hall.json>
"""
import json
import sys

import osmium
from pyproj import Transformer

pbf, under, world, out = sys.argv[1:]
S = next(s for s in json.load(open(under))["stations"] if s["name"] == "Hauptbahnhof")
BOX = (6.7885, 51.2165, 6.8010, 51.2235)
ROOF = "DENW20AL0000QNSY"  # the hall in the building model: one flat block
utm = Transformer.from_crs(4326, 25832, always_xy=True)


def local(n):
    e, north = utm.transform(n.lon, n.lat)
    x, z = e - 351000 - S["x"], 5669000 - north - S["z"]
    return round(x * S["dx"] + z * S["dz"], 2), round(z * S["dx"] - x * S["dz"], 2)


flat, raised, canopies, pillars, lifts = [], [], [], [], []
for w in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.KeyFilter("building", "building:part")):
    if not w.is_way() or not all(n.location.valid() and BOX[0] < n.lon < BOX[2] and BOX[1] < n.lat < BOX[3] for n in w.nodes):
        continue
    ring = [local(n) for n in w.nodes][:-1]
    t, u = [p[0] for p in ring], [p[1] for p in ring]
    middle = [round((min(t) + max(t)) / 2, 2), round((min(u) + max(u)) / 2, 2)]
    if not (-85 < middle[0] < 80 and -130 < middle[1] < 130):
        continue
    if max(t) - min(t) > 100 and w.tags.get("min_height"):
        raised.append(ring)
    elif max(t) - min(t) > 100 and w.tags.get("building") == "roof":
        flat.append(ring)
    elif w.tags.get("building") == "roof" and max(u) - min(u) > 40:
        canopies.append(ring)
    elif w.tags.get("height") == "9.9":
        pillars.append(middle)
    elif w.tags.get("building:part") == "elevator":
        lifts.append(middle)
assert (len(flat), len(raised), len(canopies), len(pillars)) == (5, 4, 6, 40), (len(flat), len(raised), len(canopies), len(pillars))


def corners(ring):
    """A band across the tracks: its four outer corners, front end first, u rising."""
    ends = [sorted((p for p in ring if (p[0] > 0) == front), key=lambda p: p[1]) for front in (True, False)]
    return [ends[0][0], ends[0][-1], ends[1][-1], ends[1][0]]


gone = [b["ring"] for t in ("-11_-16",) for b in json.load(open(f"{world}/tiles/{t}/data.json"))["buildings"] if b["id"] == ROOF]
assert len(gone) == 1
by = lambda r: r[0][1]  # noqa: E731
json.dump({"credit": "© OpenStreetMap contributors, ODbL 1.0; outline of the hall: Geobasis NRW, dl-de/zero-2-0",
           "flat": sorted(map(corners, flat), key=by), "raised": sorted(map(corners, raised), key=by), "canopies": canopies,
           "pillars": sorted(pillars), "lifts": sorted(lifts), "gone": gone}, open(out, "w"), separators=(",", ":"))

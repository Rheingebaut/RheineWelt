# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["osmium>=4", "pyproj", "numpy", "shapely>=2"]
# ///
"""Motorway corridors, step 1: what OpenStreetMap knows along the motorways around Düsseldorf.

    uv run tools/bake/motorway/read_osm.py [--like "L 418" --box x0,z0,x1,z1 --also x0,z0,x1,z1 --slips id,id] <motorways.json> <out.pkl> <extract.osm.pbf> [...]

`motorways.json` = all motorway and motorway_link ways of the region (Overpass, `out geom`): it says where
the strip is. The extracts give everything within 700 m of it, in world metres (docs/contracts/world.md):
`ways` (id, tags, points, node ids: roads, railways, water, barriers), `areas` (id, tags, polygon) and
`nodes` (id, tags, x, z: junctions, kilometre stones, signs, places).

`--unbuilt id,id`: motorways under construction are built as if finished, save these: a second bridge that nothing leads off yet.
`--built id,id`: pieces the map has as `proposed` inside such a building site: without them the carriageway has a gap. A site further than
700 m from every finished motorway is read only with `--also`: compare the first and last points of the lines in the log of the solution.

`--like REF`: the expressway of that number is built like a motorway too, with the slip roads that hang on it. Its ways get the
class of a motorway; what the map calls them stays in the tag `_class`. A hard shoulder only where the map has one. `--box` = only motorways in this part of the world, in metres.
`--also` (several times): everything in this rectangle too, for an ordinary road that goes on from the motorway. `--slips`: ways the map calls
primary that are slip roads of an interchange (class in `_class` again). A motorway that is a building site today is taken as the finished
motorway, the lanes that replace it meanwhile are left out, and a gallery with one open side (`avalanche_protector`) as an open road.
"""
import argparse
import json
import pickle
import sys

import numpy as np
import osmium
import shapely
from pyproj import Transformer

REACH = 700
to_world = Transformer.from_crs(4326, 25832, always_xy=True)
WAYS = ("highway", "railway", "waterway", "barrier")
AREAS = ("landuse", "natural", "leisure", "water", "place", "amenity", "waterway")
NODES = {"highway": ("motorway_junction", "milestone", "traffic_sign", "emergency_access_point"), "tourism": ("information", "attraction"), "traffic_sign": None, "place": None, "railway": ("milestone",), "barrier": ("toll_booth",)}
AREA_LANDUSE = {"farmland", "farmyard", "meadow", "grass", "forest", "orchard", "residential", "industrial", "commercial", "retail", "allotments", "quarry", "landfill", "construction", "basin", "cemetery",
                "recreation_ground", "village_green", "greenfield", "brownfield", "plant_nursery", "vineyard", "greenhouse_horticulture", "railway", "reservoir", "garages", "military", "flowerbed", "religious"}


def world(lon, lat):
    e, n = to_world.transform(lon, lat)
    return np.stack([np.asarray(e) - 351000, 5669000 - np.asarray(n)], -1)


def lonlat(p):
    return np.stack(to_world.transform(p[:, 0] + 351000, 5669000 - p[:, 1], direction="INVERSE"), -1)


def expressway(pbfs, ref):
    """{way id: line} of an expressway and of the one-way slip roads that hang on it."""
    main, slips = {}, {}
    for pbf in pbfs:
        for o in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.KeyFilter("highway")):
            if not o.is_way():
                continue
            # the same road for motor vehicles only stays an expressway where the map calls it primary for a kilometre
            if o.tags["highway"] not in ("trunk", "trunk_link", "motorway_link") and not (o.tags["highway"] == "primary" and o.tags.get("motorroad") == "yes" and o.tags.get("oneway") == "yes"):
                continue
            q = [n for n in o.nodes if n.location.valid()]
            if len(q) > 1:
                own = ref in [r.strip() for r in o.tags.get("ref", "").split(";")]
                if o.tags["highway"] == "primary" and not own:
                    continue
                (main if own else slips)[o.id] = (shapely.LineString([(n.lon, n.lat) for n in q]), {n.ref for n in q}, o.tags["highway"], o.tags.get("oneway") == "yes")
    slips = {i: w for i, w in slips.items() if w[2] == "trunk_link" and w[3]}
    known = set().union(*(w[1] for w in main.values()))
    while more := {i for i, w in slips.items() if i not in main and w[1] & known}:
        main |= {i: slips[i] for i in more}
        known |= set().union(*(slips[i][1] for i in more))
    return {i: w[0] for i, w in main.items()}


UNBUILT = set()  # `--unbuilt`: motorways under construction that stay unbuilt
BUILT = set()  # `--built`: proposed pieces that count as built


def finished(t, way=None):
    """The tags of a way without today's building site and without a gallery over it."""
    if way in BUILT:
        t = {k: v for k, v in t.items() if k != "proposed"} | {"highway": t["proposed"]}
    if t.get("highway") == "construction" and t.get("construction", "").startswith("motorway") and way not in UNBUILT:
        t = {k: v for k, v in t.items() if k != "construction"} | {"highway": t["construction"]}
    if t.get("highway", "").startswith("motorway") and t.get("tunnel") == "avalanche_protector":
        t = {k: v for k, v in t.items() if k not in ("tunnel", "covered", "layer")} | {"_gallery": "yes"}
    return t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("pbfs", nargs="*")
    ap.add_argument("--like")
    rect = lambda v: tuple(map(float, v.split(",")))
    ap.add_argument("--box", type=rect)
    ap.add_argument("--also", type=rect, action="append", default=[])
    ap.add_argument("--slips", type=lambda v: [int(i) for i in v.split(",")], default=[])
    ap.add_argument("--unbuilt", type=lambda v: [int(i) for i in v.split(",")], default=[])
    ap.add_argument("--built", type=lambda v: [int(i) for i in v.split(",")], default=[])
    a = ap.parse_args()
    UNBUILT.update(a.unbuilt)
    BUILT.update(a.built)
    src, out, pbfs = a.src, a.out, a.pbfs
    raw = [e for e in json.load(open(src))["elements"] if e["type"] == "way"]
    if a.box:
        inside = shapely.box(*a.box)
        raw = [e for e in raw if inside.intersects(shapely.LineString(world([p["lon"] for p in e["geometry"]], [p["lat"] for p in e["geometry"]])))]
    lines = [shapely.LineString([(p["lon"], p["lat"]) for p in e["geometry"]]) for e in raw]
    also = expressway(pbfs, a.like) if a.like else {}
    if a.box:  # a federal road goes on through the whole region
        also = {i: g for i, g in also.items() if inside.intersects(shapely.transform(g, lambda c: world(c[:, 0], c[:, 1])))}
    lines += also.values()
    # degrees are not metres: a circle of REACH metres is 1.6 times as wide as high here
    squash = lambda g: shapely.transform(g, lambda c: c * [1, 1.59])
    strip = shapely.union_all([squash(g).simplify(0.001).buffer(REACH / 70000) for g in lines] + [squash(shapely.transform(shapely.box(*b), lonlat)) for b in a.also])
    shapely.prepare(strip)
    near = lambda g: strip.intersects(squash(g))
    wkb = osmium.geom.WKBFactory()
    ways, areas, nodes = {}, {}, {}
    if not pbfs:  # only fill up what is there
        old = pickle.load(open(out, "rb"))
        ways, areas, nodes = ({v[0]: v for v in old[k]} for k in ("ways", "areas", "nodes"))
    for pbf in pbfs:
        fp = osmium.FileProcessor(pbf).with_locations().with_areas(osmium.filter.KeyFilter(*AREAS)).with_filter(osmium.filter.KeyFilter(*WAYS, *AREAS, *NODES, "man_made"))
        for o in fp:
            t = o.tags
            try:
                if o.is_node():
                    if any(k in t and (v is None or t[k] in v) for k, v in NODES.items()) and near(shapely.Point(o.lon, o.lat)):
                        nodes[o.id] = (o.id, dict(t), *(float(v) for v in world(o.lon, o.lat)))
                elif o.is_way():
                    if not any(k in t for k in WAYS) and t.get("man_made") != "embankment":
                        continue
                    p = [(q.lon, q.lat) for q in o.nodes if q.location.valid()]
                    if len(p) > 1 and near(shapely.LineString(p)):
                        p = np.array(p)
                        if o.id not in ways or len(ways[o.id][2]) < len(p):
                            ways[o.id] = (o.id, dict(t), world(p[:, 0], p[:, 1]), [q.ref for q in o.nodes if q.location.valid()])
                elif o.is_area():
                    if "landuse" in t and t["landuse"] not in AREA_LANDUSE and "natural" not in t:
                        continue
                    if not any(k in t for k in ("landuse", "natural", "leisure", "water")) and t.get("amenity") != "parking" and t.get("waterway") != "riverbank":
                        continue
                    g = shapely.from_wkb(wkb.create_multipolygon(o))
                    if near(g):
                        areas[o.id] = (o.id, dict(t), shapely.transform(g, lambda c: world(c[:, 0], c[:, 1])))
            except (osmium.InvalidLocationError, RuntimeError):
                pass  # cut off at the border of the extract: the other extract has it whole
        print(pbf, len(ways), "ways", len(areas), "areas", len(nodes), "nodes", flush=True)
    n = 0  # motorways that cross the border of an extract are in none of them
    for e in raw:
        if (e["id"] not in ways or len(ways[e["id"]][3]) < len(e["nodes"])):
            p = np.array([(q["lon"], q["lat"]) for q in e["geometry"]])
            ways[e["id"]] = (e["id"], e["tags"], world(p[:, 0], p[:, 1]), e["nodes"])
            n += 1
    for i in also:
        w = ways[i]
        c = w[1]["highway"].replace("primary", "trunk")
        ways[i] = (i, w[1] | {"highway": c.replace("trunk", "motorway"), "_class": c, "shoulder": "yes" if w[1].get("shoulder") in ("yes", "right", "both") else "no"}, *w[2:])
    for i in a.slips:
        w = ways[i]
        ways[i] = (i, w[1] | {"highway": "motorway_link", "_class": w[1]["highway"]}, *w[2:])
    # a building site's own lanes, laid over the other carriageway: the road they stand in for is open here
    detour = {i for i, w in ways.items() if w[1].get("highway") in ("motorway", "motorway_link") and "Gegenverkehr" in w[1].get("note:construction", "")}
    ways = {i: (i, finished(w[1], i), *w[2:]) for i, w in ways.items() if i not in detour}
    if also:
        print(len(also), "ways built like a motorway")
    print(n, "motorway pieces from the list itself")
    pickle.dump({"ways": list(ways.values()), "areas": list(areas.values()), "nodes": list(nodes.values())}, open(out, "wb"), 5)


main()

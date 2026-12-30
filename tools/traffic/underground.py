# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "osmium>=4", "pyproj>=3"]
# ///
"""The light-rail tunnel under the city for src/world/underground/: stations to walk into, tubes, and the U lines.

  uv run tools/traffic/underground.py <extract.osm.pbf or its cache .json> <joined world> <U lines of rails.py> <out folder>

Writes stations.json, tubes.json and lines.json (region content/underground/). With ONLY=<station> it makes the rooms of that
station anew in <out folder>/stations.json and leaves all else as it is: for a change above its platforms. With ONLY=entrances it
writes entrances.json and nothing else: the mapped stairs of stops that have no hall in the game (CLOSED), and for all stairs to
the street the pits the survey has there (it reads the stations.json in <out folder>: run it after a change of that). The U lines come from
  REFS=U75,U76,U77,U78,U79 SHORT=U75,U76,U77,U78,U79 uv run tools/traffic/rails.py <transit of the city> <world> <U lines> <world>/bridges
which knows the track above ground; below ground this tool gives it its height. Run it again after a change of the ground.

Where platforms, stairs, lifts and tracks lie is mapped (OpenStreetMap). The map has no heights: those follow from the
ground of the world at the mouths of the tunnel and above the stations, and from the levels in the map.

A station lies in a frame of its own: t metres along the platforms, u metres to the right of that. Its rooms are a list of
steps, each a rectangle: what is hollow between the heights lo and hi goes, and `air` comes instead (from, to, look).
"""
import json
import math
import os
import sys
from pathlib import Path

import numpy as np

source, world, raw, out = sys.argv[1:]
RISE, TREAD = 0.165, 0.30  # metres of a step
SHIELD = [-4700, -4060, -7360, -6290]  # x, z from, to: the tunnel through Oberbilk, the first one here bored with a shield
BED, TUBE, HALF = 0.17, 4.6, 1.9  # bed of the track under the rail, clear height over the rail, half the width of a tube
EDGE, GAUGE, CAR = 0.95, 1.42, 14.0  # platform over the rail, its edge from the middle of a car, and half a car: straight between two bogies
WALL, PARAPET = 0.25, 1.05
HEAD = 3.7  # height of a platform hall over the platform
SLAB = 0.4
LANE = "light_rail", "tram", "subway"

# ---- the map


def extract(pbf):
    """What the map has of the tunnel: ways, stops and routes, in world metres."""
    import osmium
    from pyproj import Transformer

    grid = Transformer.from_crs(4326, 25832, always_xy=True)
    box = lambda lon, lat: 6.74 < lon < 6.82 and 51.20 < lat < 51.26

    def at(lon, lat):
        e, n = grid.transform(lon, lat)
        return round(e - 351000, 2), round(5669000 - n, 2)

    got = {"ways": [], "nodes": [], "rels": []}
    for o in osmium.FileProcessor(pbf).with_locations():
        t = dict(o.tags)
        if o.is_node():
            if t.get("highway") == "elevator" and box(o.lon, o.lat):
                x, z = at(o.lon, o.lat)
                got["nodes"].append({"id": o.id, "x": x, "z": z, "t": t})
        elif o.is_way():
            if t.get("railway") in (*LANE, "platform", "platform_edge") or t.get("highway") == "steps":
                q = [(n.location.lon, n.location.lat, n.ref) for n in o.nodes if n.location.valid()]
                if any(box(a, b) for a, b, _ in q):
                    got["ways"].append({"id": o.id, "p": [at(a, b) for a, b, _ in q], "n": [r for *_, r in q], "t": t})
        elif t.get("route") in LANE:
            got["rels"].append({"id": o.id, "t": t, "m": [(m.type, m.ref, m.role) for m in o.members]})
    return got


osm = json.load(open(source)) if source.endswith(".json") else extract(source)
WAYS = {w["id"]: w for w in osm["ways"]}
RELS = {r["id"]: r for r in osm["rels"]}

GROUND = {}


def ground(x, z):
    """As the game has it: the grid cell is split from its north-east to its south-west corner."""
    k = math.floor(x / 500), math.floor(z / 500)
    if k not in GROUND:
        GROUND[k] = np.fromfile(Path(world) / "tiles" / f"{k[0]}_{k[1]}" / "height.bin", "<f4").reshape(251, 251)
    h = GROUND[k]
    gx, gz = (x - k[0] * 500) / 2, (z - k[1] * 500) / 2
    i, j = min(249, int(gx)), min(249, int(gz))
    fx, fz = gx - i, gz - j
    a, b, c, d = (float(h[j + q, i + p]) for q, p in ((0, 0), (0, 1), (1, 0), (1, 1)))
    return a + fx * (b - a) + fz * (c - a) if fx + fz <= 1 else d + (1 - fx) * (c - d) + (1 - fz) * (b - d)


HOUSES = {}


def houses(x, z):
    """Houses of the map with their solids' triangles, those within 60 m."""
    got = []
    for i in range(math.floor((x - 60) / 500), math.floor((x + 60) / 500) + 1):
        for j in range(math.floor((z - 60) / 500), math.floor((z + 60) / 500) + 1):
            if (i, j) not in HOUSES:
                f = Path(world) / "tiles" / f"{i}_{j}"
                b = (f / "buildings_col.bin").read_bytes()
                n, m = np.frombuffer(b, "<u4", 2)
                v = np.frombuffer(b, "<f4", n * 3, 8).reshape(-1, 3)
                HOUSES[i, j] = v[np.frombuffer(b, "<u4", m * 3, 8 + int(n) * 12).reshape(-1, 3)], json.load(open(f / "data.json"))["buildings"]
            got.append(HOUSES[i, j])
    return got


def hull(ring):
    """The walls of the map are thin and bent; the game takes away what lies in an outline, so it gets a convex one."""
    p = sorted({(x, z) for x, z in zip(ring[::2], ring[1::2])})
    out = []
    for q in (p, p[::-1]):
        side = []
        for c in q:
            while len(side) > 1 and (side[-1][0] - side[-2][0]) * (c[1] - side[-2][1]) - (side[-1][1] - side[-2][1]) * (c[0] - side[-2][0]) <= 0:
                side.pop()
            side.append(c)
        out += side[:-1]
    return [round(v, 2) for q in out for v in q]


def within(ring, x, z):
    p = list(zip(ring[::2], ring[1::2]))
    c = False
    for (a, b), (e, f) in zip(p, p[1:] + p[:1]):
        if (b > z) != (f > z) and x < (e - a) * (z - b) / (f - b) + a:
            c = not c
    return c


# ---- the tracks

# one route each way for every pair of tracks; the map's numbers of the platforms are the numbers of the tracks
ROUTES = {"U75 E": 2424190, "U75 W": 2424189, "U76 S": 2425324, "U76 N": 2425323, "U77 E": 2325258, "U77 W": 2325259,
          "U79 S": 1804557, "U79 N": 1804558}


def chain(rel):
    """The route's ways in order, each with its points in the direction of travel."""
    ids = [m[1] for m in RELS[rel]["m"] if m[0] == "w" and m[2] == "" and m[1] in WAYS and WAYS[m[1]]["t"].get("railway") in LANE]
    done, last = [], None
    for i in ids:
        n, p = WAYS[i]["n"], WAYS[i]["p"]
        after = WAYS[ids[1]]["n"]
        if (last is None and n[0] in (after[0], after[-1])) or (last is not None and n[-1] == last):
            n, p = n[::-1], p[::-1]
        assert last is None or n[0] == last, (rel, i)
        last = n[-1]
        done.append((i, n, [tuple(q) for q in p]))
    return done


CHAINS = {k: chain(v) for k, v in ROUTES.items()}
under = lambda i: WAYS[i]["t"].get("tunnel") == "yes"

STEP = 4.0


def near_ring(ring, x, z, reach=0.4):
    p = np.array(ring).reshape(-1, 2)
    d = np.roll(p, -1, 0) - p
    k = np.clip(((x - p[:, 0]) * d[:, 0] + (z - p[:, 1]) * d[:, 1]) / np.maximum(1e-9, (d ** 2).sum(1)), 0, 1)
    return bool((np.hypot(p[:, 0] + d[:, 0] * k - x, p[:, 1] + d[:, 1] * k - z) < reach).any())


class Tracks:
    """Places every few metres on every tunnel way of the routes, joined as the map joins them."""

    def __init__(self):
        self.p, self.links, self.of, self.node = [], [], {}, {}
        for c in CHAINS.values():
            for i, n, p in c:
                if under(i) and i not in self.of:
                    self.of[i] = self.lay(n, p)
        self.p = np.array(self.p)
        self.y = np.full(len(self.p), np.nan)
        self.fixed = np.zeros(len(self.p), bool)
        self.hard = np.zeros(len(self.p), bool)  # halls and mouths: rounded nowhere

    def lay(self, n, p):
        got = []
        for k, (a, b) in enumerate(zip(p, p[1:])):
            m = max(1, math.ceil(math.dist(a, b) / STEP))
            for j in range(m):
                got.append(self.spot(n[k] if j == 0 else None, a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m))
        got.append(self.spot(n[-1], *p[-1]))
        self.links += list(zip(got, got[1:]))
        return got

    def spot(self, node, x, z):
        if node is not None and node in self.node:
            return self.node[node]
        self.p.append((x, z))
        if node is not None:
            self.node[node] = len(self.p) - 1
        return len(self.p) - 1

    def fix(self, k, y, hard=True):
        self.y[k], self.fixed[k], self.hard[k] = y, True, hard

    def solve(self):
        """Straight slopes between what is fixed, rounded where they bend."""
        n = len(self.p)
        a, b = np.array(self.links).T
        w = 1 / np.maximum(0.2, np.hypot(*(self.p[a] - self.p[b]).T))
        m = np.zeros((n, n))
        np.add.at(m, (a, b), -w), np.add.at(m, (b, a), -w)
        m[np.arange(n), np.arange(n)] = -m.sum(1)
        free = ~self.fixed
        self.y[free] = np.linalg.solve(m[np.ix_(free, free)], -m[np.ix_(free, self.fixed)] @ self.y[self.fixed])
        near = np.zeros((n, n))
        near[a, b] = near[b, a] = 1
        near /= near.sum(1, keepdims=True)
        soft = ~self.hard
        for _ in range(60):
            self.y[soft] = (0.5 * self.y + 0.5 * near @ self.y)[soft]


T = Tracks()


def route(name):
    """All places of a route below ground, in the direction of travel."""
    got = []
    for i, n, p in CHAINS[name]:
        if under(i):
            k = T.of[i]
            k = k if np.allclose(T.p[k[0]], p[0]) else k[::-1]
            got += k if not got else k[1:]
    return got


# where a tunnel comes out, the ground of the world has the ramp already: the rail lies on it there
MOUTHS = []
for name, c in CHAINS.items():
    for (i, _, p), (j, _, q) in zip(c, c[1:]):
        if under(i) == under(j):
            continue
        inner, outer = (p, q) if under(i) else (q[::-1], p[::-1])
        x, z = inner[-1]
        n = next(d for d in outer if math.dist(d, inner[-1]) > 2)
        long = math.dist(n, (x, z))
        ux, uz = (n[0] - x) / long, (n[1] - z) / long
        y = min(ground(x + ux * d, z + uz * d) for d in (1, 2, 3, 4, 5)) + 0.03
        k = T.node[WAYS[i]["n"][-1] if WAYS[i]["p"][-1] == [x, z] or tuple(WAYS[i]["p"][-1]) == (x, z) else WAYS[i]["n"][0]] if under(i) else T.node[WAYS[j]["n"][-1] if tuple(WAYS[j]["p"][-1]) == (x, z) else WAYS[j]["n"][0]]
        if not T.fixed[k]:
            T.fix(k, y)
            MOUTHS.append({"x": x, "z": z, "dx": ux, "dz": uz, "y": round(y, 3)})

# ---- the stations

# out of the main station towards the old town, and into it
OUT, IN = ("U75 W", "U76 N", "U77 W", "U79 N"), ("U75 E", "U76 S", "U77 E", "U79 S")
EAST, SOUTH = ("U75 W", "U75 E", "U77 E", "U77 W"), ("U76 N", "U76 S", "U79 N", "U79 S")
# looks of a floor; `cap`: top of a parapet, nobody walks there; `open`: a stair under the sky, the top is where its wall ends
SHOPS = ["Bäckerei", "Blumen", "Presse", "Imbiss", "Bücher", "Reisebedarf"]
HALL, BAY, FOYER, STAIR, OPEN, CAP = "hall", "bed", "foyer", "stair", "open", "cap"
# name, colour of its tiles; levels from the upper one down: number in the map, height of the rail, platforms (outline or edges),
# names of the tracks, routes, from and to along the platform if not as mapped; floor of the upper halls, and where one ends and
# the next begins; what of the map does not fit
STATIONS = [
    {"name": "Heinrich-Heine-Allee", "colour": 0x9C2F2A, "box": (-6262, -6186, -8392, -8222), "without": [332181427, 226088305, 332181424], "foyer": 31.5,
     "levels": [{"level": -2, "rail": 26.55, "platforms": [(499024164, 226088299), (499063272, 314744871)], "tracks": [["4", "2"], ["1", "3"]], "routes": OUT + IN}]},
    {"name": "Oststraße", "colour": 0x2F6B4F, "box": (-5600, -5400, -7970, -7810), "without": [], "foyer": 31.6, "split": [0],
     "levels": [{"level": -2, "rail": 26.6, "platforms": [(362654317,)], "tracks": [["3", "1"]], "routes": OUT, "t": (-66, 51.5)},
                {"level": -3, "rail": 21.4, "platforms": [(362654317,)], "tracks": [["4", "2"]], "routes": IN}]},
    {"name": "Steinstraße/Königsallee", "colour": 0xB9852B, "box": (-6110, -5790, -8010, -7910), "without": [],
     # as mapped, the trams of the 705 would scrape along their walls: metres each side is moved
     "moved": {314247439: (-0.65, -0.65), 314247485: (0.35, 0), 314247464: (0.35, 0)}, "foyer": 31.6, "split": [0],
     # the long escalators from the lower platform (-3;-1 in the map): beyond its end a passage, then up below the stairs of the upper one.
     # Which way along the platform, where the steps begin, from and to across
     "deep": [(-1, -62.4, -1.9, 1.8), (1, 60.9, -1.9, 1.8)],
     "levels": [{"level": -2, "rail": 26.6, "platforms": [(314247429,)], "tracks": [["3", "1"]], "routes": OUT, "t": (-64, 62.5)},
                {"level": -3, "rail": 21.4, "platforms": [(314247429,)], "tracks": [["4", "2"]], "routes": IN}]},
    # no platform is mapped at these two: it lies between the two tracks, `between` = its middle and how far it reaches along them
    {"name": "Nordstraße", "colour": 0x5B4A7A, "box": (-6170, -6030, -9360, -9125), "foyer": 32.6, "split": [0], "between": (-6100, -9231.5, 71),
     # two flights with a landing between them: the lower one (its axis, foot, way and sides) and the rooms of the landing
     "without": [402370507, 402370511], "levels of": {402370508: "-1;0", 402370512: "-1;0"},
     "landings": {402370508: (35.5, ("u", 4.8, 1, 70.2, 72.2), [(70.2, 72.2, 10.2, 24.6), (65.6, 72.2, 21.6, 24.6)]),
                  402370512: (35.5, ("u", -7.7, -1, 69.3, 71.3), [(69.3, 92.2, -15.9, -13.1)])},
     "levels": [{"level": -2, "rail": 27.4, "platforms": [("between",)], "tracks": [["1", "2"]], "routes": ("U79 N", "U79 S")}]},
    {"name": "Victoriaplatz/Klever Straße", "colour": 0x2E7C86, "box": (-6385, -6235, -9875, -9640), "without": [], "foyer": 32.4, "split": [0], "between": (-6310, -9764.7, 65), "aside": 1.6,
     "ends at stairs": True,  # beside them it would be too narrow to stand
     "levels": [{"level": -2, "rail": 27.4, "platforms": [("between",)], "tracks": [["1", "2"]], "routes": ("U79 N", "U79 S")}]},
    {"name": "Oberbilk S", "colour": 0x7A3B52, "box": (-4150, -4070, -6375, -6270), "without": [], "foyer": 34.0,
     "moved": {303794355: (1.0, 0)},  # off the corner of a house: as mapped it runs aslant, the game has it straight
     "levels": [{"level": -2, "rail": 28.8, "platforms": [(303794340,), (303794332,)], "tracks": [["1"], ["2"]], "routes": SOUTH}]},
    {"name": "Oberbilker Markt/Warschauer Straße", "colour": 0xA8642A, "box": (-4490, -4380, -7270, -7150), "without": [], "foyer": 35.0, "levels of": {312848771: "-2;-1"},
     "levels": [{"level": -2, "rail": 30.0, "platforms": [(312848766,), (312848767,)], "tracks": [["1"], ["2"]], "routes": SOUTH}]},
    # its stairs begin where the mapped platform ends: the hall goes on beside them
    {"name": "Ellerstraße", "colour": 0x4C7A3A, "box": (-4290, -4180, -6930, -6780), "without": [], "foyer": 35.5,
     "levels": [{"level": -2, "rail": 30.5, "platforms": [(334852052,), (334852047,)], "tracks": [["1"], ["2"]], "routes": SOUTH, "t": (-73.2, 33)}]},
    # one track above the other, each with a platform of its own. `through`: from the lower one stairs lead past the upper one to the
    # hall; `direct`: from the upper one straight up to the street
    {"name": "Handelszentrum/Moskauer Straße", "colour": 0x2A5E8C, "box": (-4560, -4360, -7560, -7425), "without": [], "foyer": 33.6, "through": True, "direct": True,
     "levels": [{"level": -2, "rail": 28.4, "platforms": [(385698864,)], "tracks": [["1"]], "routes": ("U75 W", "U77 W"), "t": (-51, 54)},
                {"level": -3, "rail": 22.8, "platforms": [(385698863,)], "tracks": [["2"]], "routes": ("U75 E", "U77 E"), "t": (-65, 45)}]},
    {"name": "Kettwiger Straße", "colour": 0x8C7A2A, "box": (-4040, -3880, -7690, -7570), "without": [], "foyer": 35.0,
     "levels": [{"level": -2, "rail": 30.0, "platforms": [(58015341,)], "tracks": [["1", "2"]], "routes": EAST, "t": (-61.3, 42)}]},
    # Its stairs lead straight up into the passage below the railway (level 0), which the map has with its side ways: from the square in
    # the east to the front hall. `rooms`: t and u from, to, ceiling, one after the other; `cuts`: where a room lies in the open or higher
    # than the ground of the world; `carves`: what goes of the houses round it (t, u from, to, heights from, to); `ways`: how one walks in
    # (t, u, height outside, then t, u inside); the last carve is the front door, whose panes go as well
    {"name": "Hauptbahnhof", "colour": 0x3F6E8C, "box": (-5140, -4940, -7660, -7450),
     # an escalator the map draws the wrong way round: the stair beside it takes its place too
     "without": [230429218], "moved": {230429214: (0, 2.3)}, "foyer": 36.8, "lid": 39.5,
     "rooms": [(-100.5, 104.5, -5.5, 5.5, 39.5), (-71.6, -67.2, -13, 13, 39.5), (-9.7, -5.5, -12.5, 13, 39.5), (5.2, 9.4, -12.5, 13, 39.5), (27, 32.4, -13, 12.8, 39.5),
               (90.8, 95, -11.5, 13.2, 39.5), (95, 104.5, -5.5, 20, 39.5), (104.5, 130.6, -5.6, 22.6, 49.8), (130.6, 131.8, 1.25, 11.05, 39.9)],
     "cuts": [(-100.5, -85, -5.5, 5.5), (97, 104.5, -5.5, 20), (104.5, 130.6, -5.6, 22.6), (130.6, 131.8, 1.25, 11.05)],
     "free": True,  # the tall hall has no columns
     "carves": [(-112, -81, -5.6, 5.6, 35, 39.6), (95.5, 98, -5.6, 20.1, 35, 39.6), (130.7, 132.3, 1.25, 11.05, 35, 39.9)],
     "clear": [(-96, -86, -6.4, 6.4)],  # a deck of the world's bridges, inside the house
     "ends": [(-100.5, -1, -5.5, 5.5, 36.8, 39.5), (131.8, 1, 1.25, 11.05, 36.8, 39.9)],
     "ways": [(-104, 0, -97, 0), (135, 6, 126, 6)],
     "boards": [(-78, 0, "Bertha-von-Suttner-Platz"), (-20, 0, "Bertha-von-Suttner-Platz"), (42, 0, "Konrad-Adenauer-Platz"), (101, 0, "Konrad-Adenauer-Platz"), (129.5, 6, "Konrad-Adenauer-Platz")],
     "signs": [(-112.5, -7.2, "u"), (134.6, 12.6, "u")],
     "shops": [(-95, -75), (-64, -53.5), (-47.5, -32.5), (-26, -13), (13, 25), (35, 46), (52.5, 66), (72, 88)],
     # stairs up to the eight platforms of the railway, on both sides: from the ends of the ways across, and between the shops.
     # From and to along the passage, and where the steps begin on each side
     "risers": [(-71.2, -67.6, -13, 13), (-52.4, -49, -5.5, 5.5), (-31, -27.6, -5.5, 5.5), (-9.4, -6.4, -12.5, 13), (5.5, 9.1, -12.5, 13), (27.3, 30.3, -14.1, 13.9), (47.5, 51, -5.5, 5.5), (67.2, 70.6, -5.5, 5.5)],
     "levels": [{"level": -1, "rail": 28.9, "platforms": [(230429204,), (53798451,)], "tracks": [["4", "2"], ["1", "3"]], "routes": OUT + IN}]},
]


# Stops whose tunnel the game does not have (the line of 2016 below the Schadowstraße and the Friedrichstraße), and an exit of the
# Heinrich-Heine-Allee far from its hall: name on the sign, box of their mapped stairs. Each stair stands where it is mapped, and ends
# at a closed shutter one flight down
CLOSED = [
    ("Schadowstraße", (-5860, -5665, -8415, -8315)),
    ("Heinrich-Heine-Allee", (-6070, -6040, -8320, -8260)),
    ("Benrather Straße", (-6380, -6280, -8000, -7980)),
    ("Graf-Adolf-Platz", (-6380, -6300, -7515, -7470)),
    ("Kirchplatz", (-6420, -6330, -6990, -6910)),
    ("Pempelforter Straße", (-5360, -5200, -8555, -8470)),
]
FLIGHT, LANDING = 30, 2.6  # steps down to the landing, and how far it goes on to the shutter


def levels(t):
    try:
        return sorted({int(v) for v in t.get("level", "").split(";")})
    except ValueError:
        return []


def flat(v):
    return [round(float(q), 3) for q in v]


class Level:
    """The platforms of one floor with their tracks, in one hall."""

    def __init__(self, o, edges):
        self.o, self.edges, self.rail = o, edges, o["rail"]
        self.top, self.bed, self.lid = self.rail + EDGE, self.rail - BED, self.rail + EDGE + HEAD

    def width(self, p, a, b):
        """The platform where it is narrowest between two places along it."""
        n = len(p["edges"])
        i, j = (min(n - 1, max(0, int((v - self.t0) / (self.t1 - self.t0) * n))) for v in sorted((a, b)))
        return max(e[0] for e in p["edges"][i:j + 1]), min(e[1] for e in p["edges"][i:j + 1])


class Station:
    def __init__(self, o):
        self.o = o
        if "between" in o:
            WAYS["between"] = {"p": self.between_tracks(*o["between"], o["levels"][0]["routes"])}
        self.levels = [Level(l, [[WAYS[i]["p"] for i in p] for p in l["platforms"]]) for l in o["levels"]]
        edges = self.levels[0].edges
        pts = np.array([q for e in edges for w in e for q in w])
        e = max((w for e in edges for w in e), key=lambda w: math.dist(w[0], w[-1]))
        a, b = np.array(e[0]), np.array(e[-1])
        if len(edges[0]) == 1:  # an outline: its long side
            q = pts - pts.mean(0)
            _, v = np.linalg.eigh(q.T @ q)
            a, b = pts.mean(0) - v[:, 1], pts.mean(0) + v[:, 1]
        self.d = (b - a) / np.linalg.norm(b - a)
        self.o0 = pts.mean(0)
        self.ops, self.stairs, self.lifts, self.signs, self.holes, self.gone = [], [], [], [], [], []
        self.gates, self.posts, self.foyers = [], [], []
        self.carves, self.open, self.ways, self.marks, self.boards, self.shops, self.bare = [], [], [], [], [], [], []

    def between_tracks(self, x, z, reach, names):
        """The outline of a platform between two tracks."""
        a, b = (T.p[route(r)] for r in names)
        near = lambda p, x, z: p[int(np.hypot(*(p - (x, z)).T).argmin())]
        i = int(np.hypot(*(a - (x, z)).T).argmin())
        d = (a[i + 5] - a[i - 5]) / np.linalg.norm(a[i + 5] - a[i - 5])
        ends = []
        for s in (-reach, reach):
            p = np.array([x, z]) + d * s
            q, r = near(a, *p), near(b, *p)
            across = np.array([-d[1], d[0]])
            ends.append((p + across * ((q - p) @ across + (r - p) @ across) / 2, across * (abs((q - r) @ across) / 2 - GAUGE)))
        (p, u), (q, v) = ends
        return [tuple(w) for w in (p - u, q - v, q + v, p + u, p - u)]

    def to(self, x, z):
        q = np.array([x, z]) - self.o0
        return float(q @ self.d), float(q[1] * self.d[0] - q[0] * self.d[1])

    def world(self, t, u):
        return self.o0[0] + self.d[0] * t - self.d[1] * u, self.o0[1] + self.d[1] * t + self.d[0] * u

    def op(self, t0, t1, u0, u1, lo, hi, *air):
        """air: (floor, top, look); floor and top a height, or (height at 0, 0, per metre of t, per metre of u)."""
        t0, t1, u0, u1 = min(t0, t1), max(t0, t1), min(u0, u1), max(u0, u1)
        if t1 - t0 < 0.02 or u1 - u0 < 0.02:
            return
        plane = lambda h: flat(h) if isinstance(h, tuple) else [round(h, 3), 0, 0]
        self.ops.append({"r": flat((t0, t1, u0, u1)), "lo": round(lo, 3), "hi": round(hi, 3), "air": [[plane(f), plane(c), k] for f, c, k in air]})

    def edge(self, track, cuts, way):
        """The platform's edge beside a track, piece by piece: a hand's breadth from the steps of a car, also where it cuts a bend."""
        at = lambda t: np.interp(t, *track.T)
        out = []
        for a, b in zip(cuts, cuts[1:]):
            t = np.linspace(a, b, 5)
            most = max(float((way * (at(v) + (at(v + CAR) - at(v)) * (t - v) / CAR)).max()) for v in np.arange(a - CAR, b + 0.1, 0.5))
            out.append(math.ceil((most + GAUGE) / 0.02) * 0.02 * way)
        return np.array(out)

    def hall(self, l):
        """The platforms with their tracks in one hall."""
        rail, top, bed, lid = l.rail, l.top, l.bed, l.lid
        spots = [np.array([self.to(*q) for w in e for q in w]) for e in l.edges]
        t0, t1 = l.o.get("t") or (min(s[:, 0].min() for s in spots), max(s[:, 0].max() for s in spots))
        if self.o.get("ends at stairs"):
            feet = [s["a"] for s in self.mapped([l.o["level"], -1])]
            t0, t1 = min(feet) - 0.3, max(feet) + 0.3
        l.t0, l.t1 = t0, t1
        # the tracks beside it, all along the platforms: each once
        l.rails, lines = {}, []
        for r in l.o["routes"]:
            line = [(*self.to(*T.p[k]), k) for k in route(r)]
            near = sorted(q for q in line if t0 - 8 < q[0] < t1 + 8 and abs(q[1]) < 40)
            for t, u, k in near:
                if t0 - 3 < t < t1 + 3:
                    l.rails.setdefault(k, (t, u))
            at = np.array([q[:2] for q in near])
            if len(at) and not any(abs(np.interp(0, *at.T) - np.interp(0, *b.T)) < 1 for b in lines):
                lines.append(at)
        us = np.array([u for _, u in l.rails.values()])
        n = math.ceil((t1 - t0) / 4)
        cuts = np.linspace(t0, t1, n + 1)
        l.platforms = []
        for s in spots:
            lo, hi = s[:, 1].min(), s[:, 1].max()
            mid = (lo + hi) / 2
            sides, edges = [], []
            for way, own in ((-1, lo), (1, hi)):
                q = [b for b in lines if 0 < (np.interp(0, *b.T) - mid) * way < (hi - lo) / 2 + 4]
                b = min(q, key=lambda b: abs(np.interp(0, *b.T) - mid), default=None)
                sides.append(b)
                # a bend is followed in short straight pieces
                edges.append(np.full(n, own) if b is None else self.edge(b, cuts, -way))
                if b is not None:
                    print(f"    level {l.o['level']}: track {b[:, 1].min():.2f} to {b[:, 1].max():.2f} from the axis")
            l.platforms.append({"u": (float(edges[0].max()), float(edges[1].min())), "tracks": sides, "edges": list(zip(*edges))})
        low = min(us.min() - 2.1, min(e[0] for p in l.platforms for e in p["edges"]))
        high = max(us.max() + 2.1, max(e[1] for p in l.platforms for e in p["edges"]))
        l.u0, l.u1 = low, high
        self.op(t0 - 1, t1 + 1, low, high, bed - 0.2, lid + 0.2, (bed, lid, BAY))
        for p in l.platforms:
            for a, b, e in zip(cuts, cuts[1:], p["edges"]):
                self.op(a, b, *e, bed - 0.2, lid + 0.2, (top, lid, HALL))
            for a, b, down in ((t0, t0 + 0.5, 0.74), (t0 + 0.5, t0 + 1, 0.37), (t1 - 1, t1 - 0.5, 0.37), (t1 - 0.5, t1, 0.74)):
                side = p["edges"][0 if a < 0 else -1][0] + 0.9  # beside the stairs, which may begin at the very end
                self.op(a, b, side - 0.6, side + 0.6, bed - 0.2, lid + 0.2, (top - down, lid, HALL))
        for k in l.rails:
            T.fix(k, rail)
        # the mouths of the tubes at both ends
        for end, t in ((-1, t0 - 1), (1, t1 + 1)):
            open_ = []
            for u in sorted(float(np.interp(t, *b.T)) for b in lines):
                if open_ and u - HALF < open_[-1][1]:  # two tracks side by side leave through one opening
                    open_[-1][1] = u + HALF - 0.04
                else:
                    open_.append([u - HALF + 0.04, u + HALF - 0.04])
            for a, b in open_:
                self.op(t, t + end * 1.2, a, b, bed - 0.2, lid + 0.2, (bed + 0.02, rail + TUBE - 0.04, "tube"))
                self.gates.append(flat((t + end * 1.2, end, a, b, bed + 0.02, rail + TUBE - 0.04)))
        # posts between the two inner tracks
        for p, q in zip(l.platforms, l.platforms[1:]):
            a, b = p["tracks"][1], q["tracks"][0]
            if a is not None and b is not None and np.interp(0, *b.T) - np.interp(0, *a.T) > 4.6:
                m = float(np.interp(0, *a.T) + np.interp(0, *b.T)) / 2
                for t in np.arange(t0 + 4, t1, 8.0):
                    self.op(t - 0.3, t + 0.3, m - 0.3, m + 0.3, bed - 0.2, lid + 0.2)
                    self.posts.append(flat((t, m)))

    def mapped(self, want):
        """Stairs of the map between two levels, those beside each other as one: foot and head on the axis of the frame."""
        x0, x1, z0, z1 = self.o["box"]
        got = []
        for w in osm["ways"]:
            p, t = w["p"], w["t"]
            if w["id"] in self.o.get("levels of", {}):
                t = {**t, "level": self.o["levels of"][w["id"]]}
            if t.get("highway") != "steps" or levels(t) != want or w["id"] in self.o["without"]:
                continue
            if not all(x0 < x < x1 and z0 < z < z1 for x, z in (p[0], p[-1])):
                continue
            # where the map does not say which way is up, the order of its levels does
            first, *_, last = t["level"].split(";")
            down = t["incline"] == "down" if t.get("incline") in ("up", "down") else int(first) > int(last)
            a, b = (p[-1], p[0]) if down else (p[0], p[-1])
            (ta, ua), (tb, ub) = self.to(*a), self.to(*b)
            along = abs(tb - ta) > abs(ub - ua)
            wide = float(t.get("width", 1.8))
            if along:
                m = (ua + ub) / 2
                got.append({"axis": "t", "a": ta, "b": tb, "m0": m - wide / 2, "m1": m + wide / 2, "ids": [w["id"]]})
            else:
                m = (ta + tb) / 2
                got.append({"axis": "u", "a": ua, "b": ub, "m0": m - wide / 2, "m1": m + wide / 2, "ids": [w["id"]]})
        done = []
        for s in sorted(got, key=lambda s: s["m0"]):
            for d in done:
                if d["axis"] == s["axis"] and (d["b"] > d["a"]) == (s["b"] > s["a"]) and abs(d["b"] - s["b"]) < 3 and s["m0"] - d["m1"] < 1.6:
                    d["m1"] = max(d["m1"], s["m1"])
                    d["ids"] += s["ids"]
                    break
            else:
                done.append(s)
        for s in done:
            a, b = self.o.get("moved", {}).get(s["ids"][0], (0, 0))
            s["m0"], s["m1"] = s["m0"] + a, s["m1"] + b
        return done

    def flight(self, s, low, high, foot=None, head=None):
        """Steps between two floors; one end is given, the length follows from the height."""
        n = max(2, math.ceil((high - low) / RISE))
        way = 1 if s["b"] > s["a"] else -1
        a = foot if foot is not None else head - way * n * TREAD
        return {**s, "a": a, "b": a + way * n * TREAD, "way": way, "n": n, "low": low, "high": high}

    def slope(self, f):
        g = (f["high"] - f["low"]) / (f["b"] - f["a"])
        h = f["low"] - g * f["a"]
        return (h, g, 0) if f["axis"] == "t" else (h, 0, g)

    def rect(self, f, a, b, m0, m1):
        return (a, b, m0, m1) if f["axis"] == "t" else (m0, m1, a, b)

    def inner_stair(self, f, l):
        """Between two floors of the station: closed below, with a parapet round the hole above."""
        up = f["high"] + PARAPET
        top = f["ceiling"]
        lo, hi = l.bed - 0.2, top + 0.2
        w = WALL
        r = lambda a, b, m0, m1: self.rect(f, a, b, m0, m1)
        self.op(*r(f["a"], f["b"], f["m0"] - w, f["m0"]), lo, hi, (up, top, CAP))
        self.op(*r(f["a"], f["b"], f["m1"], f["m1"] + w), lo, hi, (up, top, CAP))
        self.op(*r(f["a"], f["a"] - f["way"] * w, f["m0"] - w, f["m1"] + w), f["high"] - 0.2, hi, (up, top, CAP))
        self.op(*r(f["a"], f["b"], f["m0"], f["m1"]), lo, hi, (self.slope(f), top, STAIR))
        self.stairs.append(self.step_data(f))

    def deep_stair(self, f, l):
        """From beyond the end of the lower platform up below other rooms: a sloping ceiling, and a hole in the floor above only at its head."""
        way, w, m0, m1 = f["way"], WALL, f["m0"], f["m1"]
        end = l.t0 if way < 0 else l.t1
        high, top, room = f["high"], f["ceiling"], 2.5
        self.op(end, end + way, m0, m1, l.bed - 0.2, l.lid + 0.2, (l.top, l.lid, HALL))
        self.op(end + way, f["a"], m0, m1, l.top - 0.2, l.top + room + 0.2, (l.top, l.top + room, FOYER))
        h, g, _ = self.slope(f)
        # from here on somebody on the steps would touch the floor above
        out = (high - 0.3 - room - h) / g
        cuts = [f["a"] + (out - f["a"]) * i / 8 for i in range(9)]
        for a, b in zip(cuts, cuts[1:]):
            lo, hi = sorted((h + g * a, h + g * b))
            self.op(a, b, m0, m1, lo - 0.2, hi + room + 0.05, ((h, g, 0), (h + room, g, 0), STAIR))
        up = high + PARAPET
        for u0, u1 in ((m0 - w, m0), (m1, m1 + w)):
            self.op(out, f["b"], u0, u1, high - 0.3, top + 0.2, (up, top, CAP))
        self.op(out, out - way * w, m0 - w, m1 + w, high - 0.2, top + 0.2, (up, top, CAP))
        self.op(out, f["b"], m0, m1, h + g * out - 0.2, top + 0.2, (self.slope(f), top, STAIR))
        self.stairs.append(self.step_data(f))

    def half_stair(self, high, foot, rooms):
        """From the hall up to a landing below the street, closed all round, and the landing."""
        axis, a, way, m0, m1 = foot
        f = {**self.flight({"axis": axis, "a": a, "b": a + way, "m0": m0, "m1": m1, "ids": [None]}, self.floor, high, foot=a), "half": True}
        room = 2.3
        h, *g = self.slope(f)
        self.op(*self.rect(f, f["a"], f["b"], m0, m1), self.floor - 0.2, high + room + 0.2, ((h, *g), (h + room, *g), STAIR))
        self.stairs.append(self.step_data(f))
        for r in rooms:
            self.op(*r, high - 0.2, high + room + 0.2, (high, high + room, FOYER))
            least = min(ground(*self.world(t, u)) for t in np.arange(r[0], r[1], 0.5) for u in np.arange(r[2], r[3], 0.5)) - high - room
            print(f"    landing with {least:.2f} m of ground above it at least")
            assert least > 0.4
        return f

    def step_data(self, f):
        (t0, t1, u0, u1) = self.rect(f, f["a"], f["b"], f["m0"], f["m1"])
        return {"axis": f["axis"], "a": round(f["a"], 3), "b": round(f["b"], 3), "m0": round(f["m0"], 3), "m1": round(f["m1"], 3), "low": round(f["low"], 3), "high": round(f["high"], 3), "n": f["n"], **{k: True for k in ("street", "trains", "half") if f.get(k)}}

    def downs(self, want, l, high, ceiling):
        """The stairs from the platforms of a level up to the next floor."""
        got = []
        for s in self.mapped(want):
            m = (s["m0"] + s["m1"]) / 2
            f = self.flight(s, l.top, high, foot=s["a"])
            p = next((p for p in l.platforms if s["axis"] == "t" and p["u"][0] < m < p["u"][1] and l.t0 < s["a"] < l.t1), None)
            if not p:
                print("    stair to no platform", s["ids"])
                continue
            # room to walk past on both sides
            u0, u1 = l.width(p, f["a"], f["b"])
            aside = self.o.get("aside", 2.0)
            f["m0"], f["m1"] = max(s["m0"], u0 + aside), min(s["m1"], u1 - aside)
            assert f["m1"] - f["m0"] > 1.5, (s["ids"], f["m0"], f["m1"])
            got.append({**f, "ceiling": ceiling, "mapped": s["b"]})
        return got

    def between(self):
        """Stairs from the lower platforms to the upper ones."""
        for l, up in zip(self.levels[1:], self.levels):
            for f in self.downs([l.o["level"], up.o["level"]], l, up.top, up.lid):
                self.inner_stair(f, l)

    def foyer(self):
        """The floors between street and platforms, with every stair up and down."""
        o = self.o
        up = self.levels[0]
        floor = self.floor = o["foyer"]
        lid = self.ceiling = floor + 2.7
        downs = self.downs([up.o["level"], -1], up, floor, lid)
        through = [f for l in self.levels[1:] for f in self.downs([l.o["level"], -1], l, floor, lid)] if o.get("through") else []
        for way, a, m0, m1 in o.get("deep", []):
            f = {"axis": "t", "a": a, "b": a + way, "m0": m0, "m1": m1, "ids": [], "deep": True}
            through.append({**self.flight(f, self.levels[-1].top, floor, foot=a), "ceiling": lid})
        ups, direct, high = [], [], []
        for s in self.mapped([up.o["level"], 0]) if o.get("direct") else []:
            x, z = self.world(s["b"], (s["m0"] + s["m1"]) / 2)
            f = {**self.flight(s, up.top, self.beside(x, z), head=s["b"]), "street": True, "under": up.bed}
            assert up.t0 + 2 < f["a"] < up.t1 - 2, (f["ids"], f["a"], up.t1)
            if not self.blocked(f):
                direct.append(f)
        for s in self.mapped([-1, 0]):
            m = (s["m0"] + s["m1"]) / 2
            x, z = self.world(*((s["b"], m) if s["axis"] == "t" else (m, s["b"])))
            landing = o.get("landings", {}).get(s["ids"][0])
            f = {**self.flight(s, landing[0] if landing else floor, self.beside(x, z), head=s["b"]), "street": True}
            if self.blocked(f):
                continue
            if landing:
                f["half"] = True
                high.append(f)
                f = self.half_stair(*landing)
            ups.append(f)
        x0, x1, z0, z1 = o["box"]
        lifts = [n for n in osm["nodes"] if x0 < n["x"] < x1 and z0 < n["z"] < z1 and levels(n["t"])]
        along = lambda f: f["a"] if f["axis"] == "t" else (f["m0"] + f["m1"]) / 2
        ends = [-1e9, *o.get("split", []), 1e9]
        self.ups = [f for f in ups if not f.get("half")] + high + direct
        self.halves = [f for f in ups if f.get("half")]
        for a, b in zip(ends, ends[1:]):
            here = [[f for f in fs if a < along(f) < b] for fs in (downs + through, ups)]
            if here[0] and here[1]:
                self.upper_hall(*here, lifts)
            else:
                print("    no upper hall between", a, "and", b)
        for n in lifts:
            self.lift(n, downs + through, self.ups + self.halves)
        for f in downs:
            self.inner_stair(f, up)
        for f in through:
            (self.deep_stair if f.get("deep") else self.inner_stair)(f, self.levels[-1])
        for f in self.ups:
            self.street_stair(f)
        self.columns = []
        for self.core in self.foyers:
            self.pillars(downs + through, self.ups + self.halves)

    def mall(self):
        """Instead of an upper hall: the passage and the halls of a railway station, as given."""
        o, up = self.o, self.levels[0]
        floor, self.ceiling, self.ups = o["foyer"], o["lid"], []
        self.floor = floor
        for *r, lid in o["rooms"]:
            self.op(*r, floor - 0.2, lid + 0.2, (floor, lid, FOYER))
            self.foyers.append([*r, lid])
        downs = []
        for f in self.downs([up.o["level"], 0], up, floor, self.ceiling):
            # its head lies at the side of a way across
            head = min((v for r in o["rooms"] if r[2] < f["m0"] and f["m1"] < r[3] for v in r[:2]), key=lambda v: abs(v - f["mapped"]))
            assert abs(head - f["mapped"]) < 1.6, (f["ids"], head, f["mapped"])
            f = {**self.flight(f, up.top, floor, head=head), "ceiling": self.ceiling}
            u0, u1 = up.width(next(p for p in up.platforms if p["u"][0] < f["m0"] < p["u"][1]), f["a"], f["b"])
            assert f["m0"] - u0 > 1.9 and u1 - f["m1"] > 1.9 and up.t0 + 2 < f["a"] < up.t1 - 2, f
            downs.append(f)
        for m0, m1, *feet in o["risers"]:
            for a in feet:
                way = 1 if a > 0 else -1
                # right at its head: nothing is sunk there, and a few metres aside the ground lies up to half a metre higher
                heads = [ground(*self.world(m, a + way * 9.6)) for m in (m0, (m0 + m1) / 2, m1)]
                head = (min(heads) + max(heads)) / 2
                f = {**self.flight({"axis": "u", "a": a, "b": a + way, "m0": m0, "m1": m1, "ids": [m0, way]}, floor, head, foot=a), "street": True, "trains": True}
                if not self.blocked(f):
                    self.op(m0, m1, a - way * 1.6, a, floor - 0.2, self.ceiling + 0.2, (floor, self.ceiling, FOYER))
                    self.ups.append(f)
        x0, x1, z0, z1 = o["box"]
        for n in osm["nodes"]:
            if x0 < n["x"] < x1 and z0 < n["z"] < z1 and levels(n["t"]) == [up.o["level"], 0]:
                self.lift(n, downs, self.ups)
        for f in downs:
            self.inner_stair(f, up)
        for f in self.ups:
            self.street_stair(f)
        self.columns = []
        for self.core in [r for r in self.foyers if r[4] > self.ceiling + 1 and not o.get("free")]:
            self.pillars(downs, self.ups)
        for t0, t1, u0, u1 in o["cuts"]:
            self.holes.append(flat(c for q in ((t0, u0), (t1, u0), (t1, u1), (t0, u1)) for c in self.world(*q)))
        for (t0, t1, u0, u1, *_), (*_, lid) in ((r[:4], r) for r in o["rooms"]):
            for t in np.arange(t0, t1, 1):
                for u in np.arange(u0, u1, 1):
                    if not any(a <= t <= b and c <= u <= d for a, b, c, d in o["cuts"]):
                        assert ground(*self.world(t, u)) > lid + 0.4, (t, u, ground(*self.world(t, u)))
        for t0, t1, u0, u1, y0, y1 in o["carves"]:
            self.carves.append(flat((*self.world((t0 + t1) / 2, (u0 + u1) / 2), *self.d, (t1 - t0) / 2, (u1 - u0) / 2, y0, y1)))
        self.bare = [flat(c for q in ((t0, u0), (t1, u0), (t1, u1), (t0, u1)) for c in self.world(*q)) for t0, t1, u0, u1 in o["clear"]]
        self.open = [flat(e) for e in o["ends"]]
        self.ways = [flat((t, u, ground(*self.world(t, u)), a, b)) for t, u, a, b in o["ways"]]
        self.marks = [[*flat((t, u, ground(*self.world(t, u)))), axis] for t, u, axis in o["signs"]]
        self.boards = [list(b) for b in o["boards"]]
        # shops along both walls of the passage: from, to, which wall, what they sell
        i = 0
        for a, b in o["shops"]:
            n = max(1, int((b - a + 1.5) / 8))
            wide = (b - a + 1.5) / n
            for side in (-1, 1):
                for k in range(n):
                    self.shops.append([*flat((a + k * wide, a + (k + 1) * wide - 1.5, side * o["rooms"][0][3], -side)), SHOPS[i % len(SHOPS)]])
                    i += 1

    def upper_hall(self, downs, ups, lifts):
        floor, lid = self.floor, self.ceiling
        self.core = core = [
            min([min(f["a"], f["b"]) for f in downs]) - 3.5, max([max(f["a"], f["b"]) for f in downs]) + 3.5,
            min(f["m0"] for f in downs) - 2.6, max(f["m1"] for f in downs) + 2.6]
        for f in ups:
            t = f["a"] if f["axis"] == "t" else (f["m0"] + f["m1"]) / 2
            core[0], core[1] = min(core[0], t if f["axis"] == "t" and f["way"] < 0 else t - 2.5), max(core[1], t if f["axis"] == "t" and f["way"] > 0 else t + 2.5)
        if not self.o.get("split"):
            up = self.levels[0]
            for n in lifts:
                t, u = self.to(n["x"], n["z"])
                if up.o["level"] in levels(n["t"]) and core[2] < u < core[3] and up.t0 < t < up.t1:
                    core[0], core[1] = min(core[0], t - 3), max(core[1], t + 3)
        low = min(ground(*self.world(t, u)) for t in np.arange(core[0], core[1], 1) for u in np.arange(core[2], core[3], 1) if self.clear(t, u, 4, ups))
        least = min(ground(*self.world(t, u)) for t in np.arange(core[0], core[1], 1) for u in np.arange(core[2], core[3], 1) if self.clear(t, u, 0, ups))
        print(f"    upper hall {core[1] - core[0]:.0f} x {core[3] - core[2]:.0f} m, {low - lid:.2f} m of ground above it at least")
        assert low - lid > 0.6 and least > lid, least - lid  # the ground sinks round the real stairs
        self.op(*core, floor - 0.2, lid + 0.2, (floor, lid, FOYER))
        for f in ups:
            self.passage(f)
        self.foyers.append(core)

    def passage(self, f):
        """From the hall of the foyer to the foot of a stair: along u, then along t."""
        c, lid = self.core, self.ceiling
        m = (f["m0"] + f["m1"]) / 2
        half = (f["m1"] - f["m0"]) / 2 + 0.6
        air = (self.floor, lid, FOYER)
        t, u = (f["a"], m) if f["axis"] == "t" else (m, f["a"])
        if f["axis"] == "u":
            # straight on from the stair
            tc = min(max(t, c[0] + half), c[1] - half)
            if u < c[2] or u > c[3]:
                self.op(t - half, t + half, u, c[2] + 0.5 if u < c[2] else c[3] - 0.5, self.floor - 0.2, lid + 0.2, air)
            if abs(tc - t) > 0.01:
                e = c[2] + 0.5 if u < c[2] else c[3] - 0.5 if u > c[3] else u
                self.op(min(t, tc) - half, max(t, tc) + half, e - 3 if u > c[3] else e, e if u > c[3] else e + 3, self.floor - 0.2, lid + 0.2, air)
            return
        uc = min(max(u, c[2] + half), c[3] - half)
        tc = min(max(t, c[0] + 2), c[1] - 2)
        self.op(min(t, tc - 2), max(t, tc + 2), u - half, u + half, self.floor - 0.2, lid + 0.2, air)
        if abs(uc - u) > 0.01:
            self.op(tc - 2, tc + 2, min(u, uc) - half, max(u, uc) + half, self.floor - 0.2, lid + 0.2, air)

    def blocked(self, f):
        """Do walls of a house stand in the opening? The map's own roofs over entrances go: the stair stands for them."""
        a, b = f["a"], f["b"] + f["way"] * 1.2
        t0, t1, u0, u1 = self.rect(f, min(a, b), max(a, b), f["m0"] - WALL, f["m1"] + WALL)
        x, z = self.world((t0 + t1) / 2, (u0 + u1) / 2)
        spots = [self.world(t, u) for t in np.linspace(t0, t1, 9) for u in np.linspace(u0, u1, 5)]

        def touches(ring):
            """Many of them are walls as thin as a hand: every 20 cm along their outline."""
            p = [self.to(*q) for q in zip(ring[::2], ring[1::2])]
            g0, g1, v0, v1 = self.rect(f, min(a - 3.5 * f["way"], b), max(a - 3.5 * f["way"], b), f["m0"] - WALL, f["m1"] + WALL)  # and over the way to its foot
            return any(g0 - 0.3 < c[0] + (d[0] - c[0]) * k < g1 + 0.3 and v0 - 0.3 < c[1] + (d[1] - c[1]) * k < v1 + 0.3 for c, d in zip(p, p[1:] + p[:1]) for k in np.arange(0, 1, 0.2 / max(0.2, math.dist(c, d))))

        roofs, hits = [], 0
        for tri, list_ in houses(x, z):
            roofs += [h["ring"] for h in list_ if h["h"] < 4.8 and h["fn"][:5] in ("51009", "31001", "osm:r") and (any(within(h["ring"], *q) for q in spots) or touches(h["ring"]))]
        for tri, _ in houses(x, z):
            for v in tri[(np.abs(tri[:, :, 0] - x) < 14).any(1) & (np.abs(tri[:, :, 2] - z) < 14).any(1)]:
                for i in range(9):
                    for j in range(9 - i):
                        p = (v[0] * i + v[1] * j + v[2] * (8 - i - j)) / 8
                        t, u = self.to(p[0], p[2])
                        if t0 < t < t1 and u0 < u < u1 and f["low"] < p[1] < f["high"] + 2.2:
                            c = v.mean(0)
                            hits += not any(within([w for a, b in zip(r[::2], r[1::2]) for w in (a + (a - c[0]) * 0.02, b + (b - c[2]) * 0.02)], c[0], c[2]) or near_ring(r, c[0], c[2]) for r in roofs)
        if hits:
            print(f"    stair {f['ids']} would come up inside a house ({hits} points): left out")
            return True
        self.gone += [r for r in roofs if r not in self.gone]
        return False

    def street_stair(self, f):
        """Up into the open: the ground is cut there, a parapet stands round it."""
        w, r = WALL, lambda a, b, m0, m1: self.rect(f, a, b, m0, m1)
        t0, t1, u0, u1 = r(min(f["a"], f["b"]), max(f["a"], f["b"]), f["m0"], f["m1"])
        self.holes.append(flat(c for q in ((t0, u0), (t1, u0), (t1, u1), (t0, u1)) for c in self.world(*q)))
        # the ground along its rim, every metre
        rim = []
        for m, inner in ((f["m0"] - w / 2, 0), (f["m1"] + w / 2, 0)):
            n = max(1, round(abs(f["b"] - f["a"])))
            line = [self.rect(f, f["a"] + (f["b"] - f["a"]) * i / n, 0, m, 0) for i in range(n + 1)]
            rim.append([v for q in line for v in self.rim(*((q[0], q[2]) if f["axis"] == "t" else (q[0], q[2])))])
        n = max(1, round(f["m1"] - f["m0"]))
        a = f["a"] - f["way"] * w / 2
        ends = [((a, f["m0"] - w / 2 + (f["m1"] - f["m0"] + w) * i / n) if f["axis"] == "t" else (f["m0"] - w / 2 + (f["m1"] - f["m0"] + w) * i / n, a)) for i in range(n + 1)]
        rim.append([v for q in ends for v in self.rim(*q)])
        # its top runs level with the street at the head: no farther down than a street falls over such a length
        rim = [[max(v, round(f["high"] - 0.25, 3)) if i % 3 == 2 else v for i, v in enumerate(line)] for line in rim]
        base = min(v for line in rim for v in line[2::3]) - 0.05
        deep = min([base] + [ground(*self.world(*q)) for line in rim for q in zip(line[::3], line[1::3])]) - 0.3
        lo = f.get("under", f["low"]) - 0.2
        self.op(*r(f["a"], f["b"], f["m0"] - w, f["m1"] + w), lo, 99)
        self.op(*r(f["a"], f["b"], f["m0"], f["m1"]), lo, 99, (self.slope(f), base, OPEN))
        self.stairs.append(self.step_data(f))
        m = f["m1"] + w + 0.35
        s = (f["b"] - f["way"] * 0.4, m) if f["axis"] == "t" else (m, f["b"] - f["way"] * 0.4)
        self.signs.append({"base": round(base, 3), "deep": round(deep, 3), "rims": rim, "post": self.rim(*s), "way": f["way"], "axis": f["axis"], **({"trains": True} if f.get("trains") else {})})

    def beside(self, x, z):
        """The ground of the world sinks where the real stairs are: the height of the street round them."""
        return max(ground(x + a, z + b) for a in (-1.8, 0, 1.8) for b in (-1.8, 0, 1.8))

    def rim(self, t, u):
        return flat((t, u, self.beside(*self.world(t, u))))

    def clear(self, t, u, half, stairs):
        """Is there no stair and no way to one within `half` metres?"""
        for f in stairs:
            a, b = sorted((f["a"] - f["way"] * 2.2, f["b"] + f["way"] * 2.2))
            t0, t1, u0, u1 = self.rect(f, a, b, f["m0"] - WALL, f["m1"] + WALL)
            if t0 - half < t < t1 + half and u0 - half < u < u1 + half:
                return False
        return True

    def lift(self, n, downs, ups):
        """A closed shaft from the lowest floor it serves to the highest one, with doors on each."""
        t, u = self.to(n["x"], n["z"])
        have, size = levels(n["t"]), 1.05
        served = [l for l in self.levels if l.o["level"] in have and l.t0 + 2 < t < l.t1 - 2 and any(p["u"][0] + 2.2 < u < p["u"][1] - 2.2 for p in l.platforms)]
        c = min(self.foyers, key=lambda c: max(c[0] - t, t - c[1], 0) + max(c[2] - u, u - c[3], 0))
        inside = c[0] + 1.5 < t < c[1] - 1.5 and c[2] + 1.5 < u < c[3] - 1.5
        if not self.clear(t, u, size + 0.3, downs + ups + self.lower) or any(math.dist((t, u), (q["t"], q["u"])) < 4 for q in self.lifts):
            return
        doors, street = [l.top for l in served[::-1]], None
        if inside or not served:
            doors.append(self.floor)
        if 0 in have and (not served or not inside):
            x, z = self.world(t, u)
            street = ground(x, z)
            f = {"ids": [n["id"]], "axis": "t", "a": t - size, "b": t + size - 1.2, "way": 1, "m0": u - size, "m1": u + size, "low": self.ceiling, "high": street}
            if self.blocked(f):  # it comes up inside a house: nobody sees it there
                street = None
            else:
                doors.append(street)
        if len(doors) < 2:
            return
        if not served and not inside:
            e = c[2] if u < c[2] else c[3]
            tc = min(max(t, c[0] + 2), c[1] - 2)
            air = (self.floor, self.ceiling, FOYER)
            self.op(min(t, tc) - 1.9, max(t, tc) + 1.9, u - 1.6, u + 1.6, self.floor - 0.2, self.ceiling + 0.2, air)
            self.op(tc - 1.9, tc + 1.9, min(u, e) - 1.6, max(u, e) + 1.6, self.floor - 0.2, self.ceiling + 0.2, air)
        self.lifts.append({"t": round(t, 3), "u": round(u, 3), "low": round(doors[0], 3), "top": round(street + 2.7 if street else self.ceiling if inside else served[0].lid, 3), "doors": flat(doors), **({"street": round(street, 3)} if street else {})})
        self.op(t - size, t + size, u - size, u + size, doors[0] - EDGE - BED - 0.2 if served else self.floor - 0.2, self.ceiling + 0.2)
        # hollow inside, with a door on both sides of every floor; what is seen above the street the game builds
        rooms = [d for d in doors if d != street]
        low, top, thick = rooms[0], street or rooms[-1] + 2.45, 0.08
        self.op(t - size + thick, t + size - thick, u - size + thick, u + size - thick, low, top, (low, top, OPEN if street else STAIR))
        if street:  # the car comes up through the ground
            i = size - thick
            self.holes.append(flat(c for q in ((t - i, u - i), (t + i, u - i), (t + i, u + i), (t - i, u + i)) for c in self.world(*q)))
        for d in rooms:
            for a, b in ((t - size, t - size + thick), (t + size - thick, t + size)):
                self.op(a, b, u - 0.6, u + 0.6, d, d + 2.14, (d, d + 2.14, STAIR))

    def pillars(self, downs, ups):
        c = self.core
        for u in np.linspace(c[2], c[3], max(3, round((c[3] - c[2]) / 7) + 1))[1:-1]:
            for t in np.arange(c[0] + 4, c[1] - 3, 7.0):
                if self.clear(t, u, 0.9, downs + ups) and all(math.dist((t, u), (q["t"], q["u"])) > 2.4 for q in self.lifts):
                    self.op(t - 0.3, t + 0.3, u - 0.3, u + 0.3, self.floor - 0.2, self.ceiling + 0.2)
                    self.columns.append(flat((t, u)))

    def data(self):
        line = lambda b: None if b is None else flat(v for q in b for v in q)
        return {"name": self.o["name"], "colour": self.o["colour"], "x": round(float(self.o0[0]), 3), "z": round(float(self.o0[1]), 3),
                "dx": round(float(self.d[0]), 6), "dz": round(float(self.d[1]), 6), "floor": self.floor, "lid": round(self.ceiling, 3),
                "levels": [{"rail": l.rail, "lid": round(l.lid, 3), "t": flat((l.t0, l.t1)), "u": flat((l.u0, l.u1)),
                            "platforms": [{"u": flat(p["u"]), "edges": [flat(e) for e in p["edges"]], "tracks": [line(b) for b in p["tracks"]], "names": n} for p, n in zip(l.platforms, l.o["tracks"])]} for l in self.levels],
                "foyers": [flat(c) for c in self.foyers], "ops": self.ops, "stairs": self.stairs, "lifts": self.lifts, "entrances": self.signs, "gates": self.gates, "holes": self.holes, "gone": [hull(r) for r in self.gone], "columns": self.columns, "posts": self.posts,
                **{k: v for k, v in (("carves", self.carves), ("open", self.open), ("ways", self.ways), ("marks", self.marks), ("boards", self.boards), ("shops", self.shops), ("clear", self.bare)) if v}}


# ---- how deep the tracks lie between the stations: middle, reach, height of the rail by route. From the levels of the map: from
# before the second stop to behind the third the tracks towards the main station run below those out of it
DEPTHS = [
    (-5040, -7557, 66, {OUT + IN: 28.9}),  # main station
    (-5348, -7785, 25, {OUT: 27.4, IN: 22.0}),
    (-5505, -7885, 62, {OUT: 26.6, IN: 21.4}),  # Oststraße
    (-5700, -7960, 30, {OUT: 26.6, IN: 21.4}),
    (-5952, -7964, 58, {OUT: 26.6, IN: 21.4}),  # Steinstraße
    (-6128, -8000, 30, {OUT: 26.6, IN: 21.4}),
    (-6195, -8697, 25, {("U79 N", "U79 S"): 22.9}),
    (-6195, -8690, 6, {("U75 W", "U76 N", "U77 W"): 28.8}),
    (-6103, -9240, 60, {("U79 N", "U79 S"): 27.4}),  # Nordstraße
    (-6308, -9760, 60, {("U79 N", "U79 S"): 27.4}),  # Klever Straße
    (-6343, -9858, 14, {("U79 N", "U79 S"): 27.4}),  # its upper hall reaches over the tracks there
    (-4932, -7462, 45, {OUT + IN: 28.9}),
    (-4645, -7400, 45, {("U75 E", "U77 E"): 23.4, ("U75 W", "U77 W") + SOUTH: 28.8}),
    (-4467, -7484, 60, {("U75 E", "U77 E"): 22.8, ("U75 W", "U77 W"): 28.4}),  # Moskauer Straße
    (-3946, -7623, 78, {EAST: 30.0}),  # Kettwiger Straße
    (-4430, -7210, 60, {SOUTH: 30.0}),  # Oberbilker Markt
    (-4238, -6854, 60, {SOUTH: 30.5}),  # Ellerstraße
    (-4105, -6318, 60, {SOUTH: 28.8}),  # Oberbilk
    (-4075, -6227, 14, {SOUTH: 28.5}),  # under the cutting of the railway
]


def deep():
    for x, z, reach, by in DEPTHS:
        for names, y in by.items():
            for k in {k for r in names for k in route(r) if math.dist(T.p[k], (x, z)) < reach}:
                if not T.fixed[k]:
                    T.fix(k, y, reach >= 58)


def check():
    """Slopes a train can climb, ground above every tube, and no tube through another one."""
    a, b = np.array(T.links).T
    g = np.abs(T.y[a] - T.y[b]) / np.maximum(0.5, np.hypot(*(T.p[a] - T.p[b]).T))
    for k in np.argsort(-g)[:3]:
        print(f"    slope {100 * g[k]:.1f} % at {T.p[a[k]].round()}")
    over = np.array([ground(*q) for q in T.p]) - T.y - TUBE
    print("    least ground over a tube away from the mouths", sorted((round(float(over[k]), 1), *T.p[k].round().tolist()) for k in range(len(over)) if all(math.dist(T.p[k], (m["x"], m["z"])) > 90 for m in MOUTHS))[:3])
    for s in built:
        for k, q in enumerate(T.p):
            t, u = s.to(*q)
            for c in s.foyers:
                assert not (c[0] < t < c[1] and c[2] - HALF < u < c[3] + HALF) or T.y[k] + TUBE < s.floor - 0.15, (s.o["name"], t, u, T.y[k])
    joined = {(p, q) for p, q in T.links} | {(q, p) for p, q in T.links}
    bad = []
    for i in range(len(T.p)):
        d = np.hypot(*(T.p - T.p[i]).T)
        for j in np.nonzero(d < 4.0)[0]:
            if j > i and (i, int(j)) not in joined and 0.35 < abs(T.y[i] - T.y[j]) < TUBE + BED + 0.25:
                bad.append((round(float(d[j]), 1), round(float(T.y[i] - T.y[j]), 1), *T.p[i].round().tolist()))
    print("    tubes in each other:", len(bad), bad[:: max(1, len(bad) // 12)])


DRIVEN = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service", "busway", "primary_link", "secondary_link", "tertiary_link"}
STREETS = {}


def driven(x, z, more=0.0):
    """Does a car or a tram pass there?"""
    k = math.floor(x / 500), math.floor(z / 500)
    if k not in STREETS:
        d = json.load(open(Path(world) / "tiles" / f"{k[0]}_{k[1]}" / "data.json"))
        STREETS[k] = [(np.array(r["line"]).reshape(-1, 2), r["width"] / 2) for r in d["roads"] if r["class"] in DRIVEN and not r.get("tunnel")] + [
            (np.array(r["line"]).reshape(-1, 2), 1.5) for r in d["rails"] if not r.get("tunnel") and not r.get("underground")]
    for p, half in STREETS[k]:
        d = p[1:] - p[:-1]
        f = np.clip((((x, z) - p[:-1]) * d).sum(1) / np.maximum(1e-9, (d ** 2).sum(1)), 0, 1)
        if np.hypot(*(p[:-1] + d * f[:, None] - (x, z)).T).min() < half + more:
            return True
    return False


class Closed(Station):
    """One stair from the street to a landing with a shutter. Its frame: t along the stair, up it."""

    def __init__(self, name, box, way):
        self.o = {"name": name, "colour": 0x6A7076, "box": box, "without": []}
        a, b = (np.array(way["p"][i], float) for i in (0, -1))
        t = way["t"]
        down = t["incline"] == "down" if t.get("incline") in ("up", "down") else int(t["level"].split(";")[0]) > int(t["level"].split(";")[-1])
        if down:
            a, b = b, a
        self.d, self.o0 = (b - a) / np.linalg.norm(b - a), b
        self.ops, self.stairs, self.lifts, self.signs, self.holes, self.gone = [], [], [], [], [], []
        self.gates, self.foyers, self.columns = [], [], []
        self.levels, self.lower, self.posts = [], [], []
        self.carves, self.open, self.ways, self.marks, self.boards, self.shops, self.bare = [], [], [], [], [], [], []

    def dig(self, s):
        m = (s["m0"] + s["m1"]) / 2
        high = self.beside(*self.world(s["b"], m))
        self.floor = round(high - FLIGHT * RISE + 0.002, 3)  # so many steps and not one more
        self.ceiling = self.floor + 2.5
        f = {**self.flight(s, self.floor, high, head=s["b"]), "street": True}
        spots = [self.world(t, u) for t in np.arange(f["a"], f["b"] + 0.5, 0.5) for u in np.linspace(f["m0"] - WALL, f["m1"] + WALL, 9)]
        if any(driven(*q) for q in spots):
            print("    stair", f["ids"], "would open in a carriageway: left out")
            return False
        if self.blocked(f):
            return False
        end = f["a"] - f["way"] * LANDING
        self.foyers.append([min(end, f["a"]), max(end, f["a"]), f["m0"], f["m1"]])
        self.op(end, f["a"], f["m0"], f["m1"], self.floor - 0.2, self.ceiling + 0.2, (self.floor, self.ceiling, FOYER))
        self.street_stair(f)
        return True


def closed():
    """All of them; stairs and escalators beside each other are one opening."""
    out = []
    for name, box in CLOSED:
        x0, x1, z0, z1 = box
        ways = [w for w in osm["ways"] if w["t"].get("highway") == "steps" and levels(w["t"]) == [-1, 0] and all(x0 < x < x1 and z0 < z < z1 for x, z in (w["p"][0], w["p"][-1]))]
        print(name, len(ways), "mapped")
        done = set()
        for w in ways:
            if w["id"] in done:
                continue
            c = Closed(name, box, w)
            s = next(s for s in c.mapped([-1, 0]) if w["id"] in s["ids"])
            done |= set(s["ids"])
            if c.dig(s):
                out.append({**c.data(), "id": f"w{min(s['ids'])}"})
                print(f"    {s['ids']}: {s['m1'] - s['m0']:.1f} m wide at {c.world(s['b'], (s['m0'] + s['m1']) / 2)}")
    return out


def pits(stations):
    """
    The survey saw the real stairs: the ground sinks into them, and up to 4 m beside them. The game cuts its own opening, so the rest
    of such a pit has to go. For every stair in one: the opening, and the plane of the street round it (height at the middle of the
    opening, and per metre of x and z). Where the street is no plane (a ramp beside it) nothing is said and the ground stays.
    """
    out = []
    for s in stations:
        to = lambda x, z: ((x - s["x"]) * s["dx"] + (z - s["z"]) * s["dz"], (z - s["z"]) * s["dx"] - (x - s["x"]) * s["dz"])
        world_ = lambda t, u: (s["x"] + s["dx"] * t - s["dz"] * u, s["z"] + s["dz"] * t + s["dx"] * u)
        for f in s["stairs"]:
            if not f.get("street") or f.get("trains"):
                continue
            a, b = sorted((f["a"], f["b"]))
            t0, t1, u0, u1 = (a, b, f["m0"], f["m1"]) if f["axis"] == "t" else (f["m0"], f["m1"], a, b)
            cx, cz = world_((t0 + t1) / 2, (u0 + u1) / 2)
            p = []
            for x in range(int((cx - 26) // 2) * 2, int(cx + 27), 2):  # the corners of the ground's grid
                for z in range(int((cz - 26) // 2) * 2, int(cz + 27), 2):
                    t, u = to(x, z)
                    d = math.hypot(max(t0 - t, 0, t - t1), max(u0 - u, 0, u - u1))
                    if d < 14:
                        p.append((x - cx, z - cz, ground(x, z), d))
            p = np.array(p)
            m = np.c_[np.ones(len(p)), p[:, :2]]
            plane = np.array([f["high"], 0, 0])
            for _ in range(30):  # what lies far below it hardly counts, or the pit would pull it down
                off = p[:, 2] - m @ plane
                w = m * (1 / (1 + (off / np.where(off < 0, 0.12, 0.3)) ** 2) ** 2)[:, None]
                plane = np.linalg.solve(w.T @ m + np.diag([0, 2, 2]), w.T @ p[:, 2])
            off = p[:, 2] - m @ plane
            deep, sure = -off[p[:, 3] < 4].min(), float(np.median(np.abs(off[p[:, 3] > 8])))
            if deep < 0.3:
                continue
            if sure > 0.12:
                print(f"    {s['name']}: a pit of {deep:.1f} m at {cx:.0f}, {cz:.0f} stays, the street round it is no plane ({sure:.2f} m off)")
                continue
            out.append({"hole": flat(c for q in ((t0, u0), (t1, u0), (t1, u1), (t0, u1)) for c in world_(*q)), "plane": [round(float(plane[0]), 3), round(float(plane[1]), 4), round(float(plane[2]), 4)]})
    print(f"pits to fill: {len(out)}")
    return out


built = []
ONLY = os.environ.get("ONLY")
if ONLY == "entrances":
    (Path(out) / "entrances.json").write_text(json.dumps({"credit": "© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright); heights: Geobasis NRW, dl-de/zero-2-0", "entrances": (shut := closed()), "pits": pits(json.loads((Path(out) / "stations.json").read_text())["stations"] + shut)}, ensure_ascii=False, separators=(",", ":")))
    sys.exit()
for o in STATIONS:
    if ONLY and o["name"] != ONLY:
        continue
    print(o["name"])
    s = Station(o)
    for l in s.levels:
        s.hall(l)
    s.lower = [f for l, up in zip(s.levels[1:], s.levels) for f in s.downs([l.o["level"], up.o["level"]], l, up.top, up.lid)]
    if o.get("rooms"):
        s.mall()
    else:
        s.foyer()
    s.between()
    built.append(s)
    print(f"    {len(s.ops)} steps, {len(s.stairs)} stairs, {len(s.ups)} to the street, {len(s.lifts)} lifts")

if ONLY:
    f = Path(out) / "stations.json"
    all_of = json.loads(f.read_text())
    [i] = [i for i, s in enumerate(all_of["stations"]) if s["name"] == ONLY]
    # where the tubes come in is worked out with the tubes: it stays
    new = built[0].data() | {k: all_of["stations"][i][k] for k in ("gates",)}
    print("    changed:", [k for k in new if json.loads(json.dumps(new[k])) != all_of["stations"][i].get(k)])
    all_of["stations"][i] = new
    f.write_text(json.dumps(all_of, ensure_ascii=False, separators=(",", ":")))
    sys.exit()

deep()
T.solve()
check()

# ---- the tubes

PORTAL = -4.5, 2.6  # metres along the track, from the mouth: so long is the concrete frame there, the ground is cut inside it


def inside(k):
    """Does the place lie in the hall of a station?"""
    return any(l.t0 - 1 < t < l.t1 + 1 and l.u0 < u < l.u1 and abs(T.y[k] - l.rail) < 1.5 for s in built for t, u in [s.to(*T.p[k])] for l in s.levels)


tubes = []
for i, l in T.of.items():
    run = []
    for k in [*l, None]:
        if k is not None:
            run.append(k)
        if (k is None or inside(k)) and run:
            # one place reaches into the hall, so that nothing is open between them; the game leaves out what lies inside
            if sum(not inside(q) for q in run) > 0 and len(run) > 1:
                tubes.append(run)
            run = [k] if k is not None else []
MOUTH_AT = {T.node[n]: m for m in MOUTHS for n in T.node if abs(T.p[T.node[n]][0] - m["x"]) < 0.01 and abs(T.p[T.node[n]][1] - m["z"]) < 0.01}
lay = []
for run in tubes:
    p = [(*T.p[k], T.y[k]) for k in run]
    for end in (0, -1):
        m = MOUTH_AT.get(run[end])
        if m:
            # it goes on climbing in the frame
            before = run[1] if end == 0 else run[-2]
            grade = min(0.07, max(0, (m["y"] - T.y[before]) / math.dist(T.p[before], (m["x"], m["z"]))))
            q = [(m["x"] + m["dx"] * d, m["z"] + m["dz"] * d, m["y"] + grade * d) for d in (1.3, PORTAL[1])]
            m["lid"] = round(float(q[1][2]), 3)
            p = q[::-1] + p if end == 0 else p + q
    lay.append([round(float(v), 2) for x, z, y in p for v in (x, y, z)])
gone = []  # the map's own walls across a mouth: the frame stands for them
for m in MOUTHS:
    cut = [(m["x"] + m["dx"] * d - m["dz"] * o, m["z"] + m["dz"] * d + m["dx"] * o) for d in np.arange(PORTAL[0], PORTAL[1] + 0.1, 0.4) for o in np.arange(-HALF, HALF + 0.1, 0.4)]
    for _, near in houses(m["x"], m["z"]):
        gone += [h["ring"] for h in near if h["fn"].startswith("51009") and h["h"] < 6 and h["ring"] not in gone and any(within(h["ring"], *q) for q in cut)]
    m["top"] = round(max(ground(m["x"] + m["dx"] * d - m["dz"] * o, m["z"] + m["dz"] * d + m["dx"] * o) for d in np.arange(PORTAL[0], 0, 0.5) for o in (-2, 0, 2)) + 0.25, 2)
    for k in ("x", "z", "dx", "dz"):
        m[k] = round(m[k], 5)
print(f"tubes: {len(lay)} pieces, {len(gone)} walls of the map gone, {sum(math.dist((a[0], a[2]), (b[0], b[2])) for t in lay for a, b in zip(zip(*[iter(t)] * 3), list(zip(*[iter(t)] * 3))[1:])):.0f} m")

# ---- the lines: above ground as rails.py has them, below it in the tubes

# as the stops were called in 2005, and no company's name
NAMES = {"ERGO-Platz/Klever Straße": "Victoriaplatz/Klever Straße", "MERKUR SPIEL-ARENA/Messe Nord": "Arena/Messe Nord", "Düsseldorf Hauptbahnhof": "Hauptbahnhof"}
MISSING = {("U78", "U79"): [("Nordstraße", -6108, -9238)]}  # the route in the map leaves it out
EVERY = 225  # seconds: three lines share one pair of tracks in the middle of the town, two the other one
lines = []
for l in json.load(open(raw))["lines"]:
    p = np.array(l["line"]).reshape(-1, 3)
    # the route below ground that goes the same way
    best = None
    for r in ROUTES:
        k = route(r)
        q = T.p[k]
        d = np.hypot(p[:, None, 0] - q[None, :, 0], p[:, None, 2] - q[None, :, 1])
        far = np.where(d.min(1) < 2.5, d.min(1), np.nan)
        n = int((d.min(1) < 0.6).sum())
        if best is None or n > best[0]:
            at = d.argmin(1)
            hits = np.nonzero(d.min(1) < 0.6)[0]
            if len(hits) > 5 and at[hits[-1]] > at[hits[0]]:
                best = n, r, k, hits
    n, r, k, hits = best
    first, last = int(hits[0]), int(hits[-1])
    q, y = T.p[k], T.y[k]
    qs = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))])
    worst = 0.0
    for i in range(first, last + 1):
        a, b = q[:-1], q[1:]
        d = b - a
        f = np.clip(((p[i, [0, 2]] - a) * d).sum(1) / np.maximum(1e-9, (d ** 2).sum(1)), 0, 1)
        off = np.hypot(*(a + d * f[:, None] - p[i, [0, 2]]).T)
        j = int(off.argmin())
        worst = max(worst, float(off[j]))
        p[i, 1] = y[j] + (y[j + 1] - y[j]) * f[j]
    # on the ramps the rail lies on the ground, from the mouth up to where the two agree
    for i, way in ((first - 1, -1), (last + 1, 1)):
        while 0 <= i < len(p) and abs(s[i] - s[first if way < 0 else last]) < 70:
            low = min(ground(p[i, 0] + o, p[i, 2] + v) for o in (-0.7, 0, 0.7) for v in (-0.7, 0, 0.7)) + 0.05
            f = min(1, (70 - abs(s[i] - s[first if way < 0 else last])) / 35)
            p[i, 1] += (low - p[i, 1]) * f
            i += way
    e = [i for i in range(max(0, first - 45), min(len(p), last + 45)) if i < first or i > last]
    for _ in range(6):
        for i in e:
            if 0 < i < len(p) - 1 and i not in (first, last):
                p[i, 1] = (p[i - 1, 1] + 2 * p[i, 1] + p[i + 1, 1]) / 4
    # as many points as the tubes have, or the train cuts the bends of the slope
    speed = np.array(l["speed"], float)
    more = np.array([a + (b - a) * j / n for i, (a, b) in enumerate(zip(s, s[1:])) if first <= i < last for n in [math.ceil((b - a) / 3)] for j in range(1, n)])
    ends = s[first], s[last]
    if len(more):
        w = np.sort(np.concatenate([s, more]))
        x, z = np.interp(w, s, p[:, 0]), np.interp(w, s, p[:, 2])
        h = np.interp(w, s, p[:, 1])
        for i in np.nonzero((w >= s[first]) & (w <= s[last]))[0]:
            a, b = q[:-1], q[1:]
            d = b - a
            f = np.clip((((x[i], z[i]) - a) * d).sum(1) / np.maximum(1e-9, (d ** 2).sum(1)), 0, 1)
            j = int(np.hypot(*(a + d * f[:, None] - (x[i], z[i])).T).argmin())
            h[i] = y[j] + (y[j + 1] - y[j]) * f[j]
        speed = np.interp(w, s, speed)
        p, s = np.stack([x, h, z], 1), w
        first, last = int(np.searchsorted(s, ends[0])), int(np.searchsorted(s, ends[1]))
    stops = []
    for o in l["stops"]:
        o = {**o, "name": NAMES.get(o["name"], o["name"])}
        x, z = np.interp(o["s"], s, p[:, 0]), np.interp(o["s"], s, p[:, 2])
        for b in built:
            t, u = b.to(x, z)
            if b.o["name"] == o["name"] and abs(u) < 30:
                v = min(b.levels, key=lambda v: abs(v.rail - np.interp(o["s"], s, p[:, 1])))
                # the middle of the platform, whatever the map says, and on which side it lies
                o["s"] = round(float(s[np.argmin([abs(b.to(*w)[0] - (v.t0 + v.t1) / 2) + (1e3 if abs(b.to(*w)[1]) > 30 else 0) for w in p[:, [0, 2]]])]), 1)
                i = int(np.argmin(np.abs(s - o["s"])))
                t, u = b.to(*p[i, [0, 2]])
                near = min(v.platforms, key=lambda q: min(abs(np.interp(t, *w.T) - u) for w in q["tracks"] if w is not None))
                way = b.to(*p[i + 1, [0, 2]])[0] - b.to(*p[i - 1, [0, 2]])[0]
                o["side"] = "right" if (sum(near["u"]) / 2 - u) * way > 0 else "left"
        stops.append(o)
    for refs, more in MISSING.items():
        if l["ref"] in refs:
            for name, x, z in more:
                i = int(np.argmin(np.hypot(p[:, 0] - x, p[:, 2] - z)))
                stops.append({"name": name, "s": round(float(s[i]), 1)})
    # nobody is let out into a bare tube: below the ground only where there is a station
    ready = {b.o["name"] for b in built}
    past = [o["name"] for o in stops if ends[0] - 30 < o["s"] < ends[1] + 30 and o["name"] not in ready]
    stops = sorted((o for o in stops if o["name"] not in past), key=lambda o: o["s"])
    print("    goes through, no station yet:", ", ".join(past))
    g = np.abs(np.diff(p[:, 1])) / np.maximum(0.5, np.diff(s))
    print(f"{l['ref']} {l['to']}: like {r}, under ground {s[first]:.0f}–{s[last]:.0f} m, {worst:.2f} m beside the tube at most, steepest {100 * g.max():.0f} % at {s[g.argmax()]:.0f} m")
    lines.append({"ref": l["ref"], "kind": "tram", "to": NAMES.get(l["to"], l["to"]), "every": EVERY, "under": [round(float(s[first]), 1), round(float(s[last]), 1)],
                  "stops": stops, "line": [round(float(v), 2) for w in p for v in w], "speed": [round(float(v)) for v in speed]})

# Two cars that meet: 1.55 m from the middle to a mirror, 1.35 m to the steps of the other. In places the map draws the two tracks
# nearer to each other than that: each gives way by half of what is missing, slowly, below the ground nothing moves
CLEAR = 2.92


def spread():
    old, given = [], []
    for l in lines:
        # places enough to see where two are near each other; those that need not move go again
        p = np.array(l["line"]).reshape(-1, 3)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))])
        more = [a + (b - a) * k / n for a, b in zip(s, s[1:]) if b - a > 5 for n in [math.ceil((b - a) / 5)] for k in range(1, n)]
        w = np.sort(np.concatenate([s, more]))
        given.append(np.isin(w, s))
        l["speed"] = np.interp(w, s, l["speed"])
        old.append(np.stack([np.interp(w, s, p[:, k]) for k in range(3)], 1))
    tracks = [t.copy() for t in old]
    for l, t, p, keep in zip(lines, tracks, old, given):
        d = np.gradient(p[:, [0, 2]], axis=0)
        d /= np.maximum(1e-9, np.hypot(*d.T))[:, None]
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))])
        need, away, joined = np.zeros(len(p)), np.zeros((len(p), 2)), []
        for o in old:
            a, b = o[:-1], o[1:]
            e = (b - a)[:, [0, 2]]
            n = np.maximum(1e-9, (e ** 2).sum(1))
            for i in range(len(p)):
                near = np.abs(a[:, 0] - p[i, 0]) + np.abs(a[:, 2] - p[i, 2]) < 80
                if not near.any():
                    continue
                f = np.clip(((p[i, [0, 2]] - a[near][:, [0, 2]]) * e[near]).sum(1) / n[near], 0, 1)
                q = a[near][:, [0, 2]] + e[near] * f[:, None]
                off = np.hypot(*(q - p[i, [0, 2]]).T)
                j = int(off.argmin())
                if (e[near][j] * d[i]).sum() / math.sqrt(n[near][j]) > -0.9 or abs(a[near][j, 1] - p[i, 1]) > 2:
                    continue
                if off[j] <= 2.0:  # they become one track there: nobody passes
                    joined.append(s[i])
                elif off[j] < CLEAR + 0.6:
                    if (CLEAR - off[j]) / 2 > need[i]:
                        need[i] = (CLEAR - off[j]) / 2
                    if not away[i].any():
                        away[i] = (p[i, [0, 2]] - q[j]) / off[j]
        for v in joined:
            need[np.abs(s - v) < 40] = 0
        need[(s > l["under"][0] - 40) & (s < l["under"][1] + 40)] = 0
        # square to its own way, on the side away from the other track; a metre sideways takes 160 m
        side = np.stack([-d[:, 1], d[:, 0]], 1)
        sign = np.where((side * away).sum(1) >= 0, 1.0, -1.0)
        at = np.nonzero(need)[0]
        move = np.zeros(len(p))
        for i in range(len(p) if len(at) else 0):
            v = need[at] - np.abs(s[at] - s[i]) / 160
            j = int(v.argmax())
            move[i] = max(0, v[j]) * sign[at[j]]
        move[(s > l["under"][0] - 5) & (s < l["under"][1] + 5)] = 0
        t[:, 0] += side[:, 0] * move
        t[:, 2] += side[:, 1] * move
        now = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(t[:, [0, 2]], axis=0).T))])
        for o in l["stops"]:
            o["s"] = round(float(np.interp(o["s"], s, now)), 1)
        l["under"] = [round(float(np.interp(v, s, now)), 1) for v in l["under"]]
        keep = keep | (np.abs(move) > 0)
        l["line"] = [round(float(v), 2) for w in t[keep] for v in w]
        l["speed"] = [round(float(v)) for v in l["speed"][keep]]
        print(f"    {l['ref']} {l['to']}: moved aside by {np.abs(move).max():.2f} m at most, on {(np.abs(move) > 0.02).mean() * 100:.0f} % of its points")


spread()

out = Path(out)
out.mkdir(parents=True, exist_ok=True)
CREDIT = "© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright); heights: Geobasis NRW, dl-de/zero-2-0"
for name, data in (("stations", {"stations": [s.data() for s in built]}), ("tubes", {"half": HALF, "bed": BED, "clear": TUBE, "portal": PORTAL, "tubes": lay, "mouths": MOUTHS, "gone": [hull(r) for r in gone], "shield": SHIELD}), ("lines", {"lines": lines})):
    (out / f"{name}.json").write_text(json.dumps({"credit": CREDIT, **data}, ensure_ascii=False, separators=(",", ":")))

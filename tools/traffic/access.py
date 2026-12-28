# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2", "numpy>=2"]
# ///
"""Plain ways from the street to the platforms where no real way in is modelled (ways_in.py has those): steps up from the
ground where no track lies between, else a footbridge over the tracks, and a paved path to the nearest street or path.

  uv run tools/traffic/access.py <joined world> <rails/stations.json> <rails/lines.json> <out: rails/access.json> <station> …

Same form as ways-in.json; the game shows them with the switch `railNetwork`. Run it again after stations.py.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

world, stations_file, lines_file, out, *names = sys.argv[1:]
RISE, RUN = 0.17, 0.3
OVER = 5.6  # metres from the rail to the floor of a footbridge
DECK = 2.2  # its width
THICK = 0.35
FAR = 70.0  # a street no farther from the foot of the steps than this
STREETS = ("footway", "path", "pedestrian", "cycleway", "living_street", "residential", "service", "unclassified", "tertiary", "secondary", "primary")
START, END = 3, 1  # the sides of a strip

GROUND, TILES = {}, {}


def ground(x, z):
    """As src/world/heightgrid.ts has it."""
    k = math.floor(x / 500), math.floor(z / 500)
    if k not in GROUND:
        f = Path(world) / "tiles" / f"{k[0]}_{k[1]}" / "height.bin"
        GROUND[k] = np.fromfile(f, "<f4").reshape(251, 251) if f.exists() else None
    h = GROUND[k]
    if h is None:
        return None
    gx, gz = (x - k[0] * 500) / 2, (z - k[1] * 500) / 2
    i, j = min(249, int(gx)), min(249, int(gz))
    fx, fz = gx - i, gz - j
    a, b, c, d = (float(h[j + q, i + p]) for q, p in ((0, 0), (0, 1), (1, 0), (1, 1)))
    return a + fx * (b - a) + fz * (c - a) if fx + fz <= 1 else d + (1 - fx) * (c - d) + (1 - fz) * (b - d)


def pts(v):
    return [(v[i], v[i + 1]) for i in range(0, len(v), 2)]


def tile(k):
    if k not in TILES:
        f = Path(world) / "tiles" / f"{k[0]}_{k[1]}" / "data.json"
        TILES[k] = json.load(open(f)) if f.exists() else {}
    return TILES[k]


STATIONS = {s["name"]: s for s in json.load(open(stations_file))["stations"]}
RAIL = []  # points of the railway lines with their height
for l in json.load(open(lines_file))["lines"]:
    v = l["line"]
    RAIL += [(v[i], v[i + 1], v[i + 2]) for i in range(0, len(v), 3)]
RAIL = np.array(RAIL)


def rail_y(x, z, else_):
    d = np.hypot(RAIL[:, 0] - x, RAIL[:, 2] - z)
    i = int(d.argmin())
    return float(RAIL[i, 1]) if d[i] < 40 else else_


class Around:
    """What the world has round a station."""

    def __init__(self, x, z):
        tracks, houses, walls, roads, roofs = [], [], [], [], []
        keys = [(i, j) for i in range(math.floor((x - 400) / 500), math.floor((x + 400) / 500) + 1) for j in range(math.floor((z - 400) / 500), math.floor((z + 400) / 500) + 1)]
        for k in keys:
            t = tile(k)
            tracks += [LineString(pts(r["line"])) for r in t.get("rails", []) if not r.get("tunnel") and len(r["line"]) >= 4]
            houses += [Polygon(pts(b["ring"])).buffer(0) for b in t.get("buildings", []) if b.get("fn") != "51009_1610"]
            roofs += [Polygon(pts(b["ring"])).buffer(0) for b in t.get("buildings", []) if b.get("fn") == "51009_1610"]
            walls += [LineString(pts(b["line"])) for b in t.get("barriers", []) if len(b["line"]) >= 4 and b["kind"] != "kerb"]
            walls += [Polygon(pts(a["rings"][0])).buffer(0) for a in t.get("water", []) if isinstance(a, dict) and "rings" in a]
            roads += [LineString(pts(r["line"])) for r in t.get("roads", []) if r["class"] in STREETS and len(r["line"]) >= 4]
        self.tracks = unary_union(tracks)
        self.roofs = unary_union(roofs)  # over the platforms: a footbridge passes above, steps do not run into one
        self.solid = [g for g in houses + walls if g.distance(Point(x, z)) < 320]
        self.tree = STRtree(self.solid)
        self.streets = []  # places one may start from
        for r in roads:
            if r.distance(Point(x, z)) > 320:
                continue
            for d in np.arange(0, r.length, 2.0):
                q = r.interpolate(d)
                if self.tracks.distance(q) > 3.5 and self.free(q.buffer(0.3)):
                    self.streets.append((q.x, q.y))
        self.streets = np.array(self.streets)

    def free(self, shape):
        return not any(self.solid[i].intersects(shape) for i in self.tree.query(shape))


class Platform:
    def __init__(self, p):
        self.p = p
        self.len = p["step"] * (len(p["y"]) - 1)
        self.shape = Polygon([self.at(t, u) for t, u in pts(p["ring"])], [[self.at(t, u) for t, u in pts(h)] for h in p["holes"]]).buffer(0)

    def at(self, t, u=0.0):
        p = self.p
        return p["x"] + p["dx"] * t - p["dz"] * u, p["z"] + p["dz"] * t + p["dx"] * u

    def top(self, t):
        p = self.p
        k = min(len(p["y"]) - 1, max(0, t / p["step"]))
        i = min(len(p["y"]) - 2, int(k))
        return p["y"][i] + (p["y"][i + 1] - p["y"][i]) * (k - i)

    def across(self, t):
        """The widest stretch of paving across it at t: from, to."""
        cut = LineString([self.at(t, -40), self.at(t, 40)]).intersection(self.shape)
        got = []
        for g in getattr(cut, "geoms", [cut]):
            if g.length > 0:
                u = [-(x - self.p["x"]) * self.p["dz"] + (z - self.p["z"]) * self.p["dx"] for x, z in g.coords]
                got.append((min(u), max(u)))
        return max(got, key=lambda g: g[1] - g[0], default=None)

    def clear(self, t0, t1, u, half):
        """No shelter stands there. What else does, the game takes away under the steps (plan.ts)."""
        return not any(i[0] == "shelter" and t0 - 4 < i[1] < t1 + 4 and abs(i[2] - u) < half + 2 for i in self.p["items"])


def strip(a, b, wide):
    n = math.dist(a, b)
    nx, nz = -(b[1] - a[1]) / n * wide / 2, (b[0] - a[0]) / n * wide / 2
    return [(a[0] + nx, a[1] + nz), (b[0] + nx, b[1] + nz), (b[0] - nx, b[1] - nz), (a[0] - nx, a[1] - nz)]


def lerp(a, b, f):
    return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f


class Way:
    def __init__(self, station, name):
        self.station, self.name = station, name
        self.parts, self.stairs, self.covers, self.routes = [], [], [], []
        self.foot = []  # what it covers on the ground

    def strip(self, a, b, wide, fa, fb, rail=0.0, gate=(), under=None):
        ring = strip(a, b, wide)
        f = [fa, fb, fb, fa]
        self.parts.append({"ring": [round(v, 3) for q in ring for v in q], "f": [round(v, 3) for v in f], "t": [round(v, 3) for v in f], "rail": rail, "gate": list(gate),
                           **({} if under is None else {"u": [round(v, 3) for v in (under[0], under[1], under[1], under[0])]})})
        self.foot.append(Polygon(ring))

    def stairs_up(self, a, b, wide, ya, yb):
        """From a (low, open) to b; closed below up to 2.3 m, so that nobody gets stuck under it."""
        k = min(0.9, 2.3 / (yb - ya))
        m, y = lerp(a, b, k), ya + (yb - ya) * k
        self.strip(a, m, wide, ya, y, rail=1.0, gate=(START,), under=(ya - 0.05, ya - 0.05))
        self.strip(m, b, wide, y, yb, rail=1.0, under=(y - THICK, yb - THICK))
        self.stairs.append([round(v, 3) for v in (*a, *b, wide, ya, yb)] + [max(1, math.ceil((yb - ya) / RISE))])

    def path(self, q, foot):
        """Paving on the ground from the street."""
        n = max(1, math.ceil(math.dist(q, foot) / 2.5))
        for i in range(n):
            a, b = lerp(q, foot, i / n), lerp(q, foot, (i + 1) / n)
            self.strip(a, b, 2.0, ground(*a) + 0.05, ground(*b) + 0.05)

    def post(self, x, z, y):
        """Four posts and a slab under the footbridge."""
        r = [(x - 0.5, z - 0.5), (x + 0.5, z - 0.5), (x + 0.5, z + 0.5), (x - 0.5, z + 0.5)]
        self.covers.append({"ring": [round(v, 2) for q in r for v in q], "y": round(y - 0.16, 2), "foot": [round(ground(*q) - 0.1, 2) for q in r]})

    def json(self):
        ring = self.parts[0]["ring"]
        x, z = sum(ring[0::2]) / 4, sum(ring[1::2]) / 4
        return {"station": self.station, "name": self.name, "x": round(x, 3), "z": round(z, 3), "parts": self.parts, "stairs": self.stairs, "lifts": [], "open": [], "clear": [],
                "fronts": [], "sills": [], "doors": [], "gone": [], "covers": self.covers, "routes": self.routes}


def steps_on_ground(around, taken, shape, floor):
    """May steps stand there: clear of tracks, houses, fences, water and other ways, and not in the ground."""
    if around.tracks.distance(shape) < 1.8 or not around.free(shape) or any(t.intersects(shape) for t in taken):
        return False
    for i in range(1, len(floor)):
        g = ground(*floor[i][0])
        if g is None or g > floor[i][1] + 0.35:
            return False
    return True


def street_to(around, taken, foot, platforms):
    """The nearest place of a street from which one walks straight to the foot."""
    if not len(around.streets):
        return None
    d = np.hypot(around.streets[:, 0] - foot[0], around.streets[:, 1] - foot[1])
    for i in np.argsort(d):
        if d[i] > FAR:
            return None
        q = tuple(float(v) for v in around.streets[i])
        if d[i] < 1:
            continue
        band = LineString([q, foot]).buffer(0.9, cap_style="flat")
        if around.tracks.distance(band) < 1.2 or not around.free(band) or any(s.intersects(band) for s in platforms) or any(t.intersects(band) for t in taken):
            continue
        h = [ground(*lerp(q, foot, k / max(1, int(d[i])))) for k in range(max(1, int(d[i])) + 1)]
        if None in h or any(abs(b - a) > 0.6 for a, b in zip(h, h[1:])):
            continue
        return q, float(d[i])
    return None


def options(around, taken, P, platforms):
    others = [s for s in platforms if s is not P.shape]
    # t beyond an end: the footbridge crosses there, and its steps come down onto that end of the platform
    for t in np.arange(-14.0, P.len + 14, 2.0):
        beyond_end = not 4 <= t <= P.len - 4
        w = P.across(min(P.len - 4, max(4.0, t)))
        if not w:
            continue
        um = (w[0] + w[1]) / 2
        for side in (-1, 1):
            edge = w[1] if side > 0 else w[0]
            n = (-P.p["dz"] * side, P.p["dx"] * side)
            p0 = P.at(t, um)
            hit = LineString([p0, (p0[0] + n[0] * 90, p0[1] + n[1] * 90)]).intersection(around.tracks)
            crossed = sorted(math.dist(p0, (g.x, g.y)) for g in getattr(hit, "geoms", [hit]) if g.geom_type == "Point")
            half = abs(edge - um)
            top = P.top(t)
            # beside the platform, no track between: a landing and steps down to the ground
            room = (crossed[0] if crossed else 99) - half
            if room > 4 and not beyond_end and P.clear(t - 1.2, t + 1.2, edge - side * 0.6, 0.6):
                e = P.at(t, edge - side * 0.02)
                lip = P.at(t, edge + side * 1.6)
                length = 0.6
                for _ in range(8):
                    a = (lip[0] + n[0] * length, lip[1] + n[1] * length)
                    g = ground(*a)
                    if g is None:
                        break
                    need = max(0.6, math.ceil((top - g) / RISE) * RUN)
                    if abs(need - length) < 0.01:
                        break
                    length = need
                if g is None or top - g < -0.25 or top - g > 9 or length + 3 > room:
                    room = 0
                landing = Polygon(strip(e, lip, 2.4))
                flight = Polygon(strip(a, lip, 2.0))
                street = None
                if (room and not around.roofs.intersects(landing) and not any(s.intersects(flight) or s.intersects(landing) for s in others) and steps_on_ground(around, taken, flight, [(a, g), (lerp(a, lip, 0.5), (g + top) / 2), (lip, top)])
                        and around.tracks.distance(landing) >= 1.8 and around.free(landing) and not any(x.intersects(landing) for x in taken)):
                    beyond = (a[0] + n[0] * 1.2, a[1] + n[1] * 1.2)
                    street = street_to(around, taken + [flight, landing], beyond, platforms)
                if street:
                    yield street[1] + length, ("beside", t, um, edge, side, e, lip, a, beyond, street[0], top, g)
                    continue
            # over the tracks on a footbridge
            gaps = [(x, y) for x, y in zip(crossed, crossed[1:] + [crossed[-1] + 40] if crossed else []) if y - x > 6.4]
            for k, (last, _) in enumerate(gaps[:3]):
                O = last + 3.2
                under = [(p0[0] + n[0] * d, p0[1] + n[1] * d) for d in crossed if d < O]
                H = max([top - P.p["height"]] + [rail_y(*q, top - P.p["height"]) for q in under]) + OVER
                foot_at = (p0[0] + n[0] * O, p0[1] + n[1] * O)
                if any((g := ground(*lerp(p0, foot_at, f))) is not None and g > H - 1 for f in np.linspace(0, 1, 20)):
                    continue
                deck = Polygon(strip((p0[0] - n[0] * DECK / 2, p0[1] - n[1] * DECK / 2), (foot_at[0] + n[0] * DECK / 2, foot_at[1] + n[1] * DECK / 2), DECK))
                if not around.free(deck) or any(x.intersects(deck) for x in taken):
                    continue
                for way in (1, -1):  # which way the steps on the platform lead down
                    wide = next((v for v in (2.0, 1.6, 1.3) if w[1] - w[0] >= v + 1.6), None)
                    if wide is None:
                        continue
                    n1 = math.ceil((H - top) / RISE)
                    b_t = t + way * DECK / 2
                    a_t = b_t + way * n1 * RUN
                    if not 0.4 < a_t < P.len - 0.4:
                        continue
                    ya = P.top(a_t) + 0.02
                    lanes = [P.across(v) for f in np.linspace(0, 1, 8) if 0.8 < (v := a_t + (b_t - a_t) * f) < P.len - 0.8]
                    if any(v is None or um - wide / 2 < v[0] + 0.7 or um + wide / 2 > v[1] - 0.7 for v in lanes) or not P.clear(min(a_t, b_t) - 1, max(a_t, b_t) + 1, um, wide / 2):
                        continue
                    on_it = Polygon(strip(P.at(a_t, um), P.at(b_t, um), wide))
                    off = on_it.difference(P.shape.buffer(0.3))  # the part that stands beyond the platform
                    if around.roofs.intersects(on_it.buffer(0.5)) or not around.free(on_it.buffer(0.5)) or any(x.intersects(on_it) for x in taken) or (not off.is_empty and around.tracks.distance(off) < 1.8) or any(s.intersects(on_it) for s in others):
                        continue
                    for down in (way, -way):  # and those on the street side
                        side_b = (foot_at[0] + P.p["dx"] * down * DECK / 2, foot_at[1] + P.p["dz"] * down * DECK / 2)
                        length = 3.0
                        for _ in range(8):
                            a = (side_b[0] + P.p["dx"] * down * length, side_b[1] + P.p["dz"] * down * length)
                            g = ground(*a)
                            if g is None:
                                break
                            need = max(0.6, math.ceil((H - g) / RISE) * RUN)
                            if abs(need - length) < 0.01:
                                break
                            length = need
                        if g is None or H - g > 12:
                            continue
                        flight = Polygon(strip(a, side_b, 2.0))
                        if any(s.intersects(flight) for s in platforms) or not steps_on_ground(around, taken, flight, [(a, g), (lerp(a, side_b, 0.5), (g + H) / 2), (side_b, H)]):
                            continue
                        beyond = (a[0] + P.p["dx"] * down * 1.2, a[1] + P.p["dz"] * down * 1.2)
                        street = street_to(around, taken + [flight], beyond, platforms)
                        if street:
                            yield street[1] + O * 0.7 + 8 * len(under) + (6 if wide < 2 else 0), ("over", t, um, wide, way, down, p0, foot_at, P.at(a_t, um), P.at(b_t, um), a, side_b, beyond, street[0], H, ya, g, n)


ways = []
taken = []
for name in names:
    s = STATIONS[name]
    around = Around(s["x"], s["z"])
    platforms = [Platform(p) for p in s["platforms"]]
    shapes = [P.shape for P in platforms]
    for i, P in enumerate(platforms):
        if P.len < 60:
            continue
        best = min(options(around, taken, P, shapes), key=lambda o: o[0], default=None)
        if not best:
            print(f"{name}: tracks {P.p['tracks'] or '?'}: NO WAY FOUND")
            continue
        kind, *v = best[1]
        way = Way(name, f"{'footbridge' if kind == 'over' else 'steps'} {i + 1}")
        if kind == "beside":
            t, um, edge, side, e, lip, a, beyond, q, top, g = v
            way.strip(e, lip, 2.4, top, top, rail=1.0, gate=(START, END), under=(min(top, g) - THICK, min(top, g) - THICK))
            if top - g > 0.12:
                way.stairs_up(a, lip, 2.0, g + 0.02, top)
            else:
                way.strip(a, lip, 2.0, g + 0.05, top)
            way.path(q, beyond)
            way.strip(beyond, a, 2.0, ground(*beyond) + 0.05, g + 0.02)
            line = [q, beyond, a, lip, P.at(t, edge - side * 0.8)]
            text = f"steps {top - g:.1f} m up"
        else:
            t, um, wide, direction, down, p0, foot_at, pa, pb, a, side_b, beyond, q, H, ya, g, n = v
            way.strip((p0[0] - n[0] * DECK / 2, p0[1] - n[1] * DECK / 2), (foot_at[0] + n[0] * DECK / 2, foot_at[1] + n[1] * DECK / 2), DECK, H, H, rail=1.0, under=(H - THICK, H - THICK))
            way.stairs_up(pa, pb, wide, ya, H)
            way.stairs_up(a, side_b, 2.0, g + 0.02, H)
            way.path(q, beyond)
            way.strip(beyond, a, 2.0, ground(*beyond) + 0.05, g + 0.02)
            for end in (p0, foot_at):
                if around.tracks.distance(Point(end)) > 2.4 and not P.shape.intersects(Point(end).buffer(1)):
                    way.post(*end, H - THICK)
            ux, uz = P.p["dx"] * direction, P.p["dz"] * direction
            line = [q, beyond, a, side_b, (side_b[0] - P.p["dx"] * down * DECK / 2, side_b[1] - P.p["dz"] * down * DECK / 2), p0, pb, pa, (pa[0] + ux * 1.5, pa[1] + uz * 1.5)]
            text = f"footbridge {math.dist(p0, foot_at):.0f} m long, {H - g:.1f} m above the street"
        way.routes.append({"from": "the street", "to": P.p["tracks"], "line": [round(c, 2) for q_ in line for c in q_]})
        taken += way.foot
        ways.append(way.json())
        print(f"{name}: tracks {P.p['tracks'] or '?'}: {text}, from ({q[0]:.0f}, {q[1]:.0f})")

json.dump({"credit": "© OpenStreetMap contributors, ODbL 1.0; heights: Geobasis NRW, dl-de/zero-2-0", "ways": ways}, open(out, "w"), ensure_ascii=False, separators=(",", ":"))

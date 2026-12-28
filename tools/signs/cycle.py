# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["osmium>=4", "pyproj", "shapely>=2"]
# ///
"""What each cycle signpost of the open map shows: the baked world has the posts, but no cycle routes.

    uv run tools/signs/cycle.py --pbf $GAME_DATA/city/osm/area.osm.pbf \
        --tiles <world>/manifest.json --out regions/<id>/content/cycle.json

For every mapped guidepost and route marker in the world: what its boards show. Where mappers wrote
the boards down (direction_north="Kalkum 2.4 km;..."), that text; else, from the cycle routes
(route=bicycle) through the post, per direction the places reached along them with the distance along
the route. Also per direction the themed routes and the junction numbers (rcn_ref) of the node network.
A board inside a town calls that town's centre "Stadtmitte". Read by
src/world/dressing/cycle-signs.ts. Map data (c) OpenStreetMap contributors, ODbL 1.0.
x = E - 351000, z = 5669000 - N.
"""
import argparse, collections, heapq, json, math, pathlib, re
import osmium
import shapely
from pyproj import Transformer

SNAP = 30.0      # metres from a post to the route it signs
PLACE = 500.0    # a route passes a place when it comes this near its centre
REACH = 15000.0  # furthest destination
AHEAD = 25.0     # the direction of an arm is taken this far along the route

ap = argparse.ArgumentParser()
for n in ("pbf", "tiles", "out"):
    ap.add_argument(f"--{n}", type=pathlib.Path, required=True)
a = ap.parse_args()
manifest = json.loads(a.tiles.read_text())
SIZE = manifest["tileSize"]
TILES = {t["id"] for t in manifest["tiles"]}
tr = Transformer.from_crs(4326, 25832, always_xy=True)


def world(lon, lat):
    e, n = tr.transform(lon, lat)
    return e - 351000, 5669000 - n


def title(t):
    """Name of a themed route as a plate shows it; None for the plain network and its numbered links."""
    name = t.get("name", "")
    if t.get("network:type") == "node_network" or re.search(r"netz|^\d+-\d+$|\(\d+\)", name, re.I):
        return None
    if re.match(r"EuroVelo \d+", name):
        return re.match(r"EuroVelo \d+", name)[0]
    if re.match(r"EV\d+\b", name):
        return "EuroVelo " + re.match(r"EV(\d+)", name)[1]
    name = re.sub(r"\s*[\[(].*|-V\d+$", "", name)
    name = {"Pilerroute": "Pilgerroute", "Pilgerroute NRW": "Pilgerroute", "Deutsche Fußball Route NRW": "Deutsche Fußballroute", "Rhein-Route D8": "Rhein-Route"}.get(name.strip(), name)
    name = re.split(r" - (?:Teilstrecke|Verbindung)", name)[0].strip()
    return name if 2 < len(name) <= 30 else None


COMPASS = {"east": 0, "southeast": 45, "south": 90, "southwest": 135, "west": 180, "northwest": -135, "north": -90, "northeast": -45}


def four(lines):
    """Nearest first; of more than four, the three next and the furthest."""
    lines = sorted(dict((n, k) for n, k in lines).items(), key=lambda r: r[1])
    return [list(r) for r in (lines if len(lines) <= 4 else [*lines[:3], lines[-1]])]


def written(t):
    """The boards as the mapper read them off the post: [[degrees, lines, junction numbers]], route names."""
    boards, routes = [], set()
    for side, degrees in COMPASS.items():
        lines = []
        for part in t.get(f"direction_{side}", "").split(";"):
            m = re.fullmatch(r"(.+?)\s*(\d+(?:[.,]\d+)?)\s*km", part.strip())
            if not m:
                continue
            name = re.sub(r"\((S|U|Bf|R|H)\)", lambda k: "S " if k[1] == "S" else "U " if k[1] == "U" else "", m[1])
            name = " ".join(name.split())
            if 0 < len(name) <= 30:
                lines.append((name, float(m[2].replace(",", "."))))
        along = [p.strip() for p in t.get(f"direction_{side}:route", "").split(";")]
        numbers = [p for p in along if re.fullmatch(r"\d{1,2}", p)]
        routes |= {title({"name": p}) for p in along if not p.isdigit()} - {None}
        if lines:
            boards.append([degrees, four(lines), *([numbers[:2]] if numbers else [])])
    return boards, sorted(routes)


def angle(a, b):
    return abs((a - b + 180) % 360 - 180)


def centred(entry, town):
    """Inside a town its own name on a board means the centre."""
    for arm in entry.get("arms", ()):
        seen, lines = set(), []
        for name, km in arm[1]:
            if name in (town, f"{town}-Stadtmitte"):
                name = "Stadtmitte"
            if name not in seen:
                seen.add(name)
                lines.append([name, km])
        arm[1] = lines


towns = []  # (name, outline in longitude and latitude) of the municipalities
wkb = osmium.geom.WKBFactory()
for o in osmium.FileProcessor(str(a.pbf)).with_areas(osmium.filter.KeyFilter("boundary")):
    if o.is_area() and o.tags.get("boundary") == "administrative" and o.tags.get("admin_level") in ("6", "8") and o.tags.get("name"):
        try:
            shape = shapely.from_wkb(wkb.create_multipolygon(o))
        except RuntimeError:
            continue
        shapely.prepare(shape)
        towns.append((o.tags["name"], shape))

# ---------------------------------------------------------------- routes, posts, places
member = collections.defaultdict(set)  # way -> route titles
on = collections.defaultdict(set)  # (route point, next one) -> route titles
for o in osmium.FileProcessor(str(a.pbf), osmium.osm.RELATION):
    t = dict(o.tags)
    if t.get("type") == "route" and t.get("route") == "bicycle":
        name = title(t)
        for m in o.members:
            if m.type == "w":
                member[m.ref].add(name)

lonlat = {}  # post -> where it stands
posts, numbered, places, at, link, names = [], [], [], {}, collections.defaultdict(dict), collections.defaultdict(set)
newest = ""
for o in osmium.FileProcessor(str(a.pbf)).with_locations():
    t = dict(o.tags)
    newest = max(newest, o.timestamp.date().isoformat())
    if o.is_node():
        info = t.get("information")
        ref = t.get("rcn_ref", "")
        town = t.get("place") in ("city", "town", "suburb", "quarter", "village")
        if info not in ("guidepost", "route_marker") and not town and not ref:
            continue
        x, z = world(o.lon, o.lat)
        if re.fullmatch(r"\d{1,2}", ref):
            numbered.append((x, z, ref))
        if town and 0 < len(t.get("name", "")) <= 24:
            places.append((t["name"], x, z, t["place"] in ("city", "town")))
        if info in ("guidepost", "route_marker") and f"{math.floor(x / SIZE)}_{math.floor(z / SIZE)}" in TILES:
            lonlat[o.id] = (o.lon, o.lat)
            posts.append((o.id, x, z, info == "route_marker", t.get("hiking") == "yes" and t.get("bicycle") != "yes", written(t)))
    elif o.is_way() and o.id in member:
        line = []
        for n in o.nodes:
            if n.location.valid():
                at[n.ref] = at.get(n.ref) or world(n.lon, n.lat)
                line.append(n.ref)
                names[n.ref] |= member[o.id] - {None}
        for u, v in zip(line, line[1:]):
            if u != v:
                link[u][v] = link[v][u] = math.dist(at[u], at[v])
                on[u, v] |= member[o.id] - {None}
                on[v, u] |= member[o.id] - {None}

# ---------------------------------------------------------------- a grid over the route's points
grid = collections.defaultdict(list)
for n, (x, z) in at.items():
    grid[int(x // 100), int(z // 100)].append(n)


def nearest(x, z, reach):
    best, found = reach, None
    for i in range(int((x - reach) // 100), int((x + reach) // 100) + 1):
        for j in range(int((z - reach) // 100), int((z + reach) // 100) + 1):
            for n in grid.get((i, j), ()):
                d = math.dist(at[n], (x, z))
                if d < best:
                    best, found = d, n
    return found, best


passed = collections.defaultdict(list)  # route point -> places it stands for
for name, x, z, big in places:
    n, d = nearest(x, z, PLACE)
    if n is not None:
        passed[n].append((name, d, big))


def ahead(start, first):
    """The route's point AHEAD metres on from `start` by way of `first`, straight on at forks."""
    prev, here, run = start, first, link[start][first]
    while run < AHEAD:
        on = [n for n in link[here] if n != prev]
        if not on:
            break
        ux, uz = at[here][0] - at[prev][0], at[here][1] - at[prev][1]
        nxt = max(on, key=lambda n: ((at[n][0] - at[here][0]) * ux + (at[n][1] - at[here][1]) * uz) / (link[here][n] or 1))
        run += link[here][nxt]
        prev, here = here, nxt
    return here


def arms(start):
    """[(degrees from east towards south, [first points that way])], one per direction out of the post."""
    out = []
    for first in sorted(link[start]):
        p = at[ahead(start, first)]
        b = math.degrees(math.atan2(p[1] - at[start][1], p[0] - at[start][0]))
        same = next((o for o in out if abs((o[0] - b + 180) % 360 - 180) < 40), None)
        if same:
            same[1].append(first)
        else:
            out.append((b, [first]))
    return out


def reached(start, ways):
    """Per arm the places whose shortest way along the routes begins with it: [(metres, name, big)]."""
    best, out = {start: 0.0}, [dict() for _ in ways]
    queue = [(link[start][n], n, i) for i, (_, firsts) in enumerate(ways) for n in firsts]
    heapq.heapify(queue)
    done = {start}
    while queue:
        d, n, i = heapq.heappop(queue)
        if n in done or d > REACH:
            continue
        done.add(n)
        for name, off, big in passed.get(n, ()):
            if not any(name in o for o in out):
                out[i][name] = (d + off, big)
        for m, step in link[n].items():
            if m not in done and d + step < best.get(m, math.inf):
                best[m] = d + step
                heapq.heappush(queue, (d + step, m, i))
    return [sorted((d, name, big) for name, (d, big) in o.items() if d >= 300) for o in out]


def rows(found):
    """At most three: the next two places and one far goal (a town, else the furthest), nearest first."""
    if len(found) <= 3:
        pick = found
    else:
        towns = [f for f in found[2:] if f[2]]
        pick = [*found[:2], towns[0] if towns else found[-1]]
    return [[name, round(d / 1000, 1)] for d, name, _ in sorted(pick)]


out = {}
tally = collections.Counter()
for i, x, z, marker, walkers, (boards, named) in sorted(posts):
    entry = {}
    if marker:
        entry["marker"] = 1
    start, _ = nearest(x, z, SNAP)
    number = min(((math.dist((x, z), (p, q)), r) for p, q, r in numbered), default=(math.inf, ""))
    if number[0] < SNAP:
        entry["number"] = number[1]
    # at most five route plates a direction: with the junction's they fill a board
    along = lambda start, firsts: sorted(set().union(*(on[start, n] for n in firsts)))[:5]
    ways = arms(start) if start is not None else []
    if boards and not marker:
        for board in boards:
            way = min(ways, key=lambda w: angle(w[0], board[0]), default=None)
            routes = named or (along(start, way[1]) if way and angle(way[0], board[0]) < 45 else [])
            if routes:
                board[:] = [board[0], board[1], board[2] if len(board) > 2 else [], routes[:5]]
        entry["arms"] = boards
        tally["guidepost, boards as mapped"] += 1
    elif walkers:
        tally["for walkers only"] += 1
        entry = {"walkers": 1}
    elif start is None:
        tally["no cycle route within 30 m"] += 1
    else:
        found = [[] for _ in ways] if marker else reached(start, ways)
        entry["arms"] = []
        for (b, firsts), f in zip(ways, found):
            if marker:
                entry["arms"].append([round(b), rows(f)])
            elif f:
                routes = along(start, firsts)
                entry["arms"].append([round(b), rows(f), *([[], routes] if routes else [])])
        tally["route marker" if marker else "guidepost with destinations" if any(arm[1] for arm in entry["arms"]) else "guidepost, no place on the routes"] += 1
    spot = shapely.Point(lonlat[i])
    town = next((name for name, shape in towns if shape.contains(spot)), None)
    if town:
        centred(entry, town)
    out[f"n{i}"] = entry
a.out.write_text(json.dumps({"credit": "© OpenStreetMap contributors, ODbL 1.0", "extract": newest, "posts": out}, ensure_ascii=False, separators=(",", ":")) + "\n")
print(len(out), "posts", dict(tally))

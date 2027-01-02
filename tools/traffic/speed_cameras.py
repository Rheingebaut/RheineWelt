# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["osmium>=4", "pyproj"]
# ///
"""The fixed speed cameras of the open map: where they stand, whom they catch, and how fast one may go there.

    uv run tools/traffic/speed_cameras.py --pbf $GAME_DATA/city/osm/area.osm.pbf \
        --world <world folder with all tiles> --version 2026.12.28 \
        --out regions/<id>/content/speed-cameras.json

Taken are `highway=speed_camera` nodes and the devices of `enforcement` relations for speed or a red light; cameras for tolls,
parking or number plates and those marked as removed are not. One entry per device that stands in a tile of the world:

    id      `n` + node of the map; stays for good, saved games refer to it
    x, z    the foot, in world metres. A device mapped on the carriageway is moved to the edge of it (`moved`, metres)
    kind    `column`, `box` (on a post) or `tunnel` (at the wall); `kindFrom`: `map` or `rule`
    watches `speed`, `red` (only who runs the light) or `both`
    catches headings of the cars it catches, along the road; `catchesFrom`: `relation` (from -> to), `tag` (the map's `direction`
            is where the lens looks, so the cars come the other way), `oneway` or `side` (the traffic on its side of the road)
    turn    heading the front of the housing looks: towards those cars
    limit   km/h, not for `red`; `limitFrom`: `camera`, `road` or `rule` (none mapped)
    road, class   name and class of the road it stands at; `bridge` if that is a bridge

A device mapped on the line of the road beside another one for the same cars is left out: that is the older way to map the same camera.
Headings are radians, 0 = north (-z), positive to the left. Map data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import argparse, collections, json, math, pathlib
import osmium
from pyproj import Transformer

CAR = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service"}
NEAR = 40.0    # metres from a device to its road
EDGE = 0.7     # foot behind the edge of the carriageway
BARE = 2.7     # ... of a motorway without a guard rail: past the hard strip
TWIN = 26.0    # two devices for the same cars no further apart than this may be one camera

# mapped on a bridge, right above the two cameras of the motorway below it: taken as one of those on the wrong storey
WRONG = {1422776170}
HAND = {
    # mapped in the gap between the two decks of a bridge, over nothing: on the kerb of the deck whose cars they catch, behind its rail (from the world's bridge model)
    8919053871: (-6457.35, -3997.0), 8919053872: (-6449.05, -3997.0),
    # junctions paved wider than their roads say, the foot would be on the carriageway: on the traffic island behind it, and on the grass between the two roads
    5282774535: (-4393.3, -10932.0), 5617949073: (18540.7, -12106.4),
    # the plate of a street name hung right before its lenses: a good metre to the side, on the same pavement
    9811915647: (-4460.5, -11009.1),
    # beside the pier of a bridge, which hides it from the cars it catches: 7 m towards them, behind the same rail
    3143609357: (-8180.9, -13288.3),
}

ap = argparse.ArgumentParser()
for n in ("pbf", "world", "out"):
    ap.add_argument(f"--{n}", type=pathlib.Path, required=True)
ap.add_argument("--version", required=True, help="version of that world, kept in the list")
a = ap.parse_args()
manifest = json.loads((a.world / "manifest.json").read_text())
SIZE = manifest["tileSize"]
TILES = {t["id"] for t in manifest["tiles"]}
tr = Transformer.from_crs(4326, 25832, always_xy=True)


def world(loc):
    e, n = tr.transform(loc.lon, loc.lat)
    return e - 351000, 5669000 - n


def heading(dx, dz):
    return math.atan2(-dx, -dz)


def apart(a, b):
    return abs((a - b + math.pi) % math.tau - math.pi)


def tile(x, z):
    return f"{math.floor(x / SIZE)}_{math.floor(z / SIZE)}"


def roads(x, z):
    """Car roads in the tiles around a place, each once per tile."""
    for i in (-1, 0, 1):
        for k in (-1, 0, 1):
            f = a.world / "tiles" / tile(x + i * SIZE, z + k * SIZE) / "data.json"
            if f.exists():
                yield from (r for r in json.loads(f.read_text())["roads"] if r["class"].removesuffix("_link") in CAR)


def onto(r, x, z):
    """Nearest point of a road: distance, point, heading along the line."""
    best = (math.inf,)
    p = list(zip(r["line"][::2], r["line"][1::2]))
    for (ax, az), (bx, bz) in zip(p, p[1:]):
        dx, dz = bx - ax, bz - az
        l2 = dx * dx + dz * dz
        if l2:
            t = min(1, max(0, ((x - ax) * dx + (z - az) * dz) / l2))
            q = (ax + t * dx, az + t * dz)
            best = min(best, (math.dist(q, (x, z)), q, heading(dx, dz)))
    return best


def behind(x, z, rx, rz):
    """Metres to the right (rx, rz) of a place at which a column stands behind the guard rails there, or None without a rail."""
    at = set()
    for i in (-1, 0, 1):
        for k in (-1, 0, 1):
            f = a.world / "roadside" / f"{tile(x + i * SIZE, z + k * SIZE)}.json"
            for g in json.loads(f.read_text()).get("guard", []) if f.exists() else []:
                p = [(g[q] - x, g[q + 2] - z) for q in range(2, len(g), 5)]
                for (ax, az), (bx, bz) in zip(p, p[1:]):
                    la, lb = ax * -rz + az * rx, bx * -rz + bz * rx        # along the road
                    if min(la, lb) <= 0 <= max(la, lb) and la != lb:
                        s = la / (la - lb)
                        at.add(round((ax + s * (bx - ax)) * rx + (az + s * (bz - az)) * rz, 2))
    near = sorted(q for q in at if 0 < q < 4)
    if not near:
        return None
    return (near[0] + near[1]) / 2 if len(near) > 1 and near[1] - near[0] < 1.3 else near[0] + 0.6


def number(v):
    return int(v) if v and v.isdigit() else None


# ---------------------------------------------------------------- the map
checks, want = collections.defaultdict(list), set()
fp = osmium.FileProcessor(str(a.pbf), osmium.osm.RELATION).with_filter(osmium.filter.TagFilter(("type", "enforcement")))
for o in fp:
    what = set(o.tags.get("enforcement", "").split(";"))
    if not what & {"maxspeed", "traffic_signals"}:
        continue
    m = collections.defaultdict(list)
    for q in o.members:
        if q.type == "n":
            m[q.role].append(q.ref)
    if not m["device"]:
        print("no device in the map: relation", o.id, dict(o.tags), "from", m["from"], "to", m["to"])
        want.update(m["from"])
    for d in m["device"]:
        checks[d].append((what, number(o.tags.get("maxspeed")), m["from"], m["to"]))
        want.update([d, *m["from"], *m["to"]])
nodes, tags = {}, {}
for o in osmium.FileProcessor(str(a.pbf), osmium.osm.NODE).with_filter(osmium.filter.KeyFilter("highway")):
    if o.tags.get("highway") == "speed_camera":
        nodes[o.id], tags[o.id] = world(o.location), dict(o.tags)
for o in osmium.FileProcessor(str(a.pbf), osmium.osm.NODE).with_filter(osmium.filter.IdFilter(want)):
    nodes[o.id] = world(o.location)
reader = osmium.io.Reader(str(a.pbf))
extract = (reader.header().get("osmosis_replication_timestamp") or "")[:10]
reader.close()

# ---------------------------------------------------------------- one entry per device
out, online = [], {}
for d in sorted(tags.keys() | checks.keys()):
    if d in WRONG or d not in nodes or tile(*nodes[d]) not in TILES:
        continue
    (x, z), t = nodes[d], tags.get(d, {})
    what = set().union(*(w for w, *_ in checks[d])) | ({"traffic_signals"} if t.get("speed_camera") == "traffic_signals" else set())
    watches = "red" if what == {"traffic_signals"} else "both" if "traffic_signals" in what else "speed"
    # which way the cars go: from -> to, else against the lens
    ways = []
    for _, _, fr, to in checks[d]:
        fr, to = [nodes[q] for q in fr if q in nodes], [nodes[q] for q in to if q in nodes]
        if fr and to:
            f, g = min(((p, q) for p in fr for q in to), key=lambda s: math.dist(*s))
            ways.append(heading(g[0] - f[0], g[1] - f[1]))
    how = "relation"
    looks = [-math.radians(float(q)) for q in t.get("direction", "").split(";") if q.replace(".", "", 1).isdigit()]     # not "both" or "forward"
    if not ways and looks:
        ways, how = [q + math.pi for q in looks], "tag"
    # its road: the nearest that runs that way
    near = []
    for r in roads(x, z):
        s = onto(r, x, z)
        if s[0] < NEAR:
            bend = min((min(apart(s[2], w), apart(s[2] + math.pi, w)) for w in ways), default=0)
            wrong = r.get("oneway") and ways and min(apart(s[2] + (math.pi if r.get("onewayReversed") else 0), w) for w in ways) > math.pi / 2
            near.append((s[0] - r["width"] / 2 + 12 * bend + (20 if wrong else 0) + (8 if r["class"] == "service" else 0), s, r))
    if not near:
        print("no road near", d, (round(x), round(z)), t)
        continue
    _, (gap, (px, pz), along), r = min(near, key=lambda q: q[0])
    side = math.cos(along) * (x - px) - math.sin(along) * (z - pz)          # right of the line = positive
    flow = along + (math.pi if r.get("onewayReversed") else 0)
    if not ways:
        ways, how = ([flow], "oneway") if r.get("oneway") else ([along if side >= 0 else along + math.pi], "side")
    catches = sorted({round((along if apart(along, w) < math.pi / 2 else along + math.pi) % math.tau, 3) for w in ways})
    # off the carriageway
    moved = 0
    least = r["width"] / 2 + EDGE
    tube = bool(r.get("tunnel") and not r.get("passage"))               # hangs from the ceiling: stays over the road
    if gap < least and not tube:
        if abs(side) < 1:                                                  # mapped on the line: to the right of the cars
            side = 1 if apart(along, catches[0]) < 1 else -1
        s = math.copysign(least, side)
        nx, nz = px + s * math.cos(along), pz - s * math.sin(along)
        moved, x, z = math.dist((nx, nz), (x, z)), nx, nz
    if r["class"] == "motorway" and not tube and d not in HAND:
        s = math.copysign(1, side)
        rx, rz = s * math.cos(along), -s * math.sin(along)                 # away from the road
        off = behind(x, z, rx, rz)
        if off is None:
            off = max(0, r["width"] / 2 + BARE - math.dist((x, z), (px, pz)))
        moved, x, z = moved + off, x + rx * off, z + rz * off
    if d in HAND:
        moved, (x, z) = math.dist(HAND[d], (x, z)), HAND[d]
    # the housing looks at the cars a little way up the road, as far as the map does not say where
    up = (px - 28 * -math.sin(catches[0]), pz - 28 * -math.cos(catches[0]))
    turn = looks[0] if looks else heading(up[0] - x, up[1] - z)
    mast = {"column": "column", "pole": "box"}.get(t.get("mast:type") or t.get("support") or t.get("camera:mount"))
    big = r["class"].startswith(("motorway", "trunk"))
    e = {"id": f"n{d}", "x": round(x, 1), "z": round(z, 1), "road": r.get("name") or r.get("ref") or "", "class": r["class"],
         "kind": "tunnel" if tube else mast or ("column" if big and watches == "speed" else "box"),
         "kindFrom": "map" if mast else "rule", "watches": watches, "catches": catches, "catchesFrom": how, "turn": round(turn % math.tau, 3)}
    if watches != "red":
        given = next((m for _, m, *_ in checks[d] if m), None) if number(t.get("maxspeed")) is None else number(t["maxspeed"])
        rule = 30 if r["class"] in ("residential", "living_street", "service") else 100 if big else 50
        e["limit"], e["limitFrom"] = (given, "camera") if given else (r["maxspeed"], "road") if r.get("maxspeed") else (rule, "rule")
    if r.get("bridge"):
        e["bridge"] = True
    if moved > 0.05:
        e["moved"] = round(moved, 1)
    online[e["id"]] = gap < 0.5 and not tube
    out.append(e)
    print(e["id"], (e["x"], e["z"]), e["road"], e["class"], r["width"], "maxspeed", r.get("maxspeed"), e["kind"], watches, e.get("limit"), e.get("limitFrom"), how, [round(-math.degrees(c)) % 360 for c in catches], "gap", round(gap, 1), "moved", round(moved, 1), "bridge" if r.get("bridge") else "", t.get("name", ""))

same = lambda e, o: o is not e and o["road"] == e["road"] and math.dist((o["x"], o["z"]), (e["x"], e["z"])) < TWIN and apart(o["catches"][0], e["catches"][0]) < 0.5
for e in [e for e in out if online[e["id"]] and any(same(e, o) and not online[o["id"]] for o in out)]:
    print("the same camera mapped once more on the road, left out:", e["id"])
    out.remove(e)
head = {"credit": "© OpenStreetMap contributors, ODbL 1.0", "extract": extract, "world": a.version}
a.out.write_text(json.dumps(head, ensure_ascii=False)[:-1] + ', "cameras": [\n  ' + ",\n  ".join(json.dumps(e, ensure_ascii=False) for e in out) + "\n]}\n")
print(len(out), "cameras,", dict(collections.Counter(e["kind"] for e in out)), dict(collections.Counter(e["watches"] for e in out)))

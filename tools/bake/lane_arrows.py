# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.3.5", "shapely==2.1.2", "osmium==4.2.0"]
# ///
"""Lane arrows of a finished world, from the map's turn lanes. Writes a package that is laid over the world.

    uv run tools/bake/lane_arrows.py --world DIR --osm area.osm.pbf --roads osm_all.pkl --out NEWDIR [--tiles x_z ...]

NEWDIR/roads/<tile>/markings.glb: the world's own file with every arrow taken out and new ones put in, only for tiles in
which something changed. NEWDIR/arrows.json lists each arrow (place, direction of travel, way, turns, where from).

The rule. Every lane with `turn:lanes` (`:forward`, `:backward`) gets the arrow the tag names; a lane tagged `none` or empty
between others stays bare. Up to three rows, the first behind the stop line, along all ways that carry the tag. Where the map has no
tag, arrows stand only where the world had some already; what they show follows from the arms one can reach there, with one-way
streets and turn restrictions. A symbol's uv runs from the left foot (0, 0) to the right head (1, 1) along the traffic.
"""
import argparse
import json
import math
import pickle
import struct
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

import numpy as np
import osmium
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

TILE = 500
SIZE = (1.0, 5.0)
LIFT = 0.006
ROWS = (6.0, 30.0, 58.0)  # metres before the stop line
MAIN = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"}
SIDE = {"left": "left", "slight_left": "left", "sharp_left": "left", "right": "right", "slight_right": "right", "sharp_right": "right", "through": "through"}


# ---------------------------------------------------------------- the rule, without files
def turns_of(tag):
    """'left;through|right' -> [{'left', 'through'}, {'right'}], lanes from the left in the direction of travel."""
    return [{SIDE[t] for t in lane.split(";") if t in SIDE} for lane in tag.split("|")]


def pictures(turns):
    """(texture, mirrored) of the pictures that together show these turns."""
    left, through, right = (t in turns for t in ("left", "through", "right"))
    if through:
        return [("arrow_straightright", m) for m, on in ((True, left), (False, right)) if on] or [("arrow_straight", False)]
    return [(f"arrow_{t}", False) for t, on in (("left", left), ("right", right)) if on]


def derived(arms, n):
    """Turns of n lanes when the map is silent: arms = the turns one can make at all."""
    if not arms or n < 1:
        return [set() for _ in range(n)]
    if n == 1:
        return [set(arms)]
    middle = "through" if "through" in arms else None
    lanes = [{middle} if middle else set() for _ in range(n)]
    if middle:
        if "left" in arms:
            lanes[0] = {"left"}
        if "right" in arms:
            lanes[-1] = {"through", "right"}
    elif arms == {"left", "right"}:
        lanes = [{"left"} if i < (n + 1) // 2 else {"right"} for i in range(n)]
    else:
        lanes = [set(arms) for _ in range(n)]
    return lanes


def turn_between(a, b):
    """Turn from direction a to direction b (x east, z south): left, through, right, or None for the way back."""
    ang = math.degrees(math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]))  # to the right positive
    return "through" if abs(ang) <= 35 else None if abs(ang) > 150 else "right" if ang > 0 else "left"


def lane_middles(el, er, total, own, sg, oneway):
    """Offsets (right of the map's line positive) of the lanes of one direction, from the left as its drivers see it."""
    wide = (el + er) / total
    if oneway:
        return [-el + wide * (i + 0.5) for i in range(own)], wide
    if sg > 0:
        return [er - wide * (own - i - 0.5) for i in range(own)], wide
    return [-el + wide * (own - i - 0.5) for i in range(own)], wide


# ---------------------------------------------------------------- map
class Tags(osmium.SimpleHandler):
    KEYS = ("turn:lanes", "turn:lanes:forward", "turn:lanes:backward", "lanes", "lanes:forward", "lanes:backward")

    def __init__(self):
        super().__init__()
        self.ways, self.no = {}, []

    def way(self, w):
        if "highway" in w.tags:
            t = {k: w.tags[k] for k in self.KEYS if k in w.tags}
            if t:
                self.ways[f"w{w.id}"] = t

    def relation(self, r):
        kind = r.tags.get("restriction", "")
        if r.tags.get("type") != "restriction" or not kind or "conditional" in kind:
            return
        m = defaultdict(list)
        for q in r.members:
            m[q.role].append(f"{q.type}{q.ref}")
        if m["from"] and m["to"]:
            self.no.append((kind, m["from"], m["to"]))


class Net:
    def __init__(self, roads, tags):
        self.roads, self.no, self.only = [], defaultdict(set), defaultdict(set)
        for r, g in roads:
            base = r["class"].replace("_link", "")
            if base not in MAIN | {"service"} or g.geom_type != "LineString" or g.length < 0.5:
                continue
            c = np.asarray(g.coords)[:, :2]
            one = bool(r.get("oneway"))
            if r.get("onewayReversed"):
                c, one = c[::-1], True
            self.roads.append({"id": r["id"], "base": base, "oneway": one, "turned": bool(r.get("onewayReversed")), "geom": LineString(c), "c": c, "lanes": r.get("lanes"), "off": bool(r.get("tunnel")), "tags": tags.ways.get(r["id"], {})})
        for kind, a, b in tags.no:
            for x in a:
                (self.no if kind.startswith("no_") else self.only)[x].update(b)
        self.at = defaultdict(list)
        for k, r in enumerate(self.roads):
            self.at[key(r["c"][0])].append((k, 1))
            self.at[key(r["c"][-1])].append((k, -1))
        # nodes in the middle of a way count as well
        self.inner = defaultdict(list)
        for k, r in enumerate(self.roads):
            for i, p in enumerate(r["c"][1:-1], 1):
                if key(p) in self.at:
                    self.inner[key(p)].append((k, i))
        self.tree = STRtree([r["geom"] for r in self.roads])

    def tag(self, k, sg):
        r = self.roads[k]
        t = r["tags"]
        if r["oneway"]:
            return t.get("turn:lanes") or t.get("turn:lanes:forward") if not r["turned"] else t.get("turn:lanes:backward")
        return t.get("turn:lanes:forward" if sg > 0 else "turn:lanes:backward")

    def end(self, k, sg):
        return key(self.roads[k]["c"][-1 if sg > 0 else 0])

    def beside(self, k, p, u, n, el, er):
        """The same edges, but not beyond the middle between this and a road that runs along beside it on the same paving."""
        for j in self.tree.query(LineString([p - n * el, p + n * er]), "intersects"):
            r = self.roads[j]
            if j == k or r["base"] == "service":
                continue
            s = r["geom"].project(Point(p))
            q, a, b = (np.array(r["geom"].interpolate(v).coords[0]) for v in (s, max(0, s - 1), s + 1))
            t, d = float((q - p) @ n), (b - a) / max(np.hypot(*(b - a)), 1e-6)
            if abs(d @ u) < 0.9 or abs(t) < 2.5 or abs(float((q - p) @ u)) > 1.5:
                continue
            if t < 0:
                el = min(el, -t / 2)
            else:
                er = min(er, t / 2)
        return el, er

    def against(self, k, at, d):
        """Is a one-way road that leads the other way nearer to this place than the arrow's own road?"""
        p = Point(at)
        own = self.roads[k]["geom"].distance(p)
        for j in self.tree.query(p.buffer(min(own, 6.0)), "intersects"):
            r = self.roads[j]
            if j == k or not r["oneway"] or r["base"] == "service" or r["geom"].distance(p) >= own:
                continue
            s = r["geom"].project(p)
            a, b = (np.array(r["geom"].interpolate(v).coords[0]) for v in (max(0, s - 1), s + 1))
            if (b - a) @ d < -0.9 * np.hypot(*(b - a)):
                return True
        return False

    def onward(self, k, sg):
        """The one way that goes on at the end, with the direction one drives it; None at a junction."""
        n = self.end(k, sg)
        if self.inner[n]:
            return None
        on = [(j, s) for j, s in self.at[n] if j != k and self.roads[j]["base"] != "service"]
        return on[0] if len(on) == 1 and not (self.roads[on[0][0]]["oneway"] and on[0][1] < 0) else None

    def arms(self, k, sg):
        """The turns one can make at the end of this way, looking 35 m on through the junction."""
        c = self.roads[k]["c"] if sg > 0 else self.roads[k]["c"][::-1]
        q = LineString(c)
        a = np.subtract(c[-1], q.interpolate(max(0, q.length - 15)).coords[0])
        start, me = c[-1], self.roads[k]["id"]
        out, todo, seen = set(), [(self.end(k, sg), 0.0, k)], set()
        while todo:
            node, gone, came = todo.pop()
            if (node, came) in seen:
                continue
            seen.add((node, came))
            for j, i, s in [(j, 0 if s > 0 else len(self.roads[j]["c"]) - 1, s) for j, s in self.at[node]] + [(j, i, s) for j, i in self.inner[node] for s in (1, -1)]:
                r = self.roads[j]
                if (j == came and gone == 0) or r["base"] == "service" or (r["oneway"] and s < 0):
                    continue
                if gone == 0 and (r["id"] in self.no[me] or (self.only[me] and r["id"] not in self.only[me])):
                    continue
                p, d = r["c"][i], gone
                i += s
                while 0 <= i < len(r["c"]):
                    step = math.dist(p, r["c"][i])
                    if d + step >= 35:
                        f = (35 - d) / max(step, 1e-6)
                        t = turn_between(a, (p[0] + (r["c"][i][0] - p[0]) * f - start[0], p[1] + (r["c"][i][1] - p[1]) * f - start[1]))
                        if t:
                            out.add(t)
                        break
                    p, d = r["c"][i], d + step
                    if key(p) in self.at:
                        todo.append((key(p), d, j))
                        break
                    i += s
        return out


def key(p):
    return (round(float(p[0]), 1), round(float(p[1]), 1))


# ---------------------------------------------------------------- files
CTYPE = {5126: "<f4", 5120: "i1", 5121: "u1", 5123: "<u2", 5125: "<u4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def array(g, blob, i):
    a = g["accessors"][i]
    v, d, k = g["bufferViews"][a["bufferView"]], np.dtype(CTYPE[a["componentType"]]), WIDTH[a["type"]]
    return np.ndarray((a["count"], k), d, blob, v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride", d.itemsize * k), d.itemsize)).copy()


def write_glb(path, g, blob, drop, more):
    """The file again without the meshes in `drop` and with `more` = {name: (pos, uv, opacity)} as triangles."""
    out = {k: g[k] for k in ("asset", "extensionsUsed", "extensionsRequired", "scene") if k in g}
    out |= {"scenes": [{**g["scenes"][0], "nodes": []}], "nodes": [], "meshes": [], "materials": list(g.get("materials", [])), "accessors": [], "bufferViews": [], "buffers": []}
    data, new = bytearray(), {}

    def view(raw, rest):
        while len(data) % 4:
            data.append(0)
        out["bufferViews"].append({"buffer": 0, "byteOffset": len(data), "byteLength": len(raw), **rest})
        data.extend(raw)
        return len(out["bufferViews"]) - 1

    def keep(i):
        if i not in new:
            a = dict(g["accessors"][i])
            v = g["bufferViews"][a["bufferView"]]
            o = v.get("byteOffset", 0)
            a["bufferView"] = view(blob[o:o + v["byteLength"]], {k: v[k] for k in ("byteStride", "target") if k in v})
            out["accessors"].append(a)
            new[i] = len(out["accessors"]) - 1
        return new[i]

    def fresh(a, ctype, kind, target, **rest):
        out["accessors"].append({"bufferView": view(a.tobytes(), {"target": target, **({"byteStride": a.dtype.itemsize * a.shape[1]} if a.ndim == 2 else {})}), "componentType": ctype, "count": len(a), "type": kind, **rest})
        return len(out["accessors"]) - 1

    def node(name, prim, kind):
        out["meshes"].append({"name": name, "primitives": prim})
        out["nodes"].append({"name": name, "mesh": len(out["meshes"]) - 1, "extras": {"kind": kind}})
        out["scenes"][0]["nodes"].append(len(out["nodes"]) - 1)

    for m in g["meshes"]:
        if m["name"] not in drop:
            node(m["name"], [{**p, "attributes": {k: keep(i) for k, i in p["attributes"].items()}, "indices": keep(p["indices"])} for p in m["primitives"]], m["name"].rsplit("_", 1)[0])
    for name, (pos, uv, alpha) in sorted(more.items()):
        kind = name.rsplit("_", 1)[0]
        names = [m["name"] for m in out["materials"]]
        if kind not in names:
            out["materials"].append({"name": kind, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.95}})
            names.append(kind)
        _, first, idx = np.unique(np.round(np.c_[pos * 1000, uv * 500]).astype(int), axis=0, return_index=True, return_inverse=True)
        pos, uv, alpha = pos[first], uv[first], alpha[first]
        tri = idx.reshape(-1, 3)
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        p = np.round(pos, 3).astype("<f4")
        up = np.zeros((len(p), 4), "i1")
        up[:, 1] = 127
        mask = np.zeros((len(p), 4), "u1")
        mask[:, 1] = np.round(alpha * 255)
        at = {"POSITION": fresh(p, 5126, "VEC3", 34962, min=p.min(0).tolist(), max=p.max(0).tolist()), "NORMAL": fresh(up, 5120, "VEC3", 34962, normalized=True),
              "TEXCOORD_0": fresh(uv.astype("<f4"), 5126, "VEC2", 34962), "TEXCOORD_1": fresh(mask, 5121, "VEC2", 34962, normalized=True)}
        node(name, [{"attributes": at, "indices": fresh(tri.ravel().astype("<u2" if len(p) < 65536 else "<u4"), 5123 if len(p) < 65536 else 5125, "SCALAR", 34963), "material": names.index(kind)}], kind)
    while len(data) % 4:
        data.append(0)
    out["buffers"] = [{"byteLength": len(data)}]
    js = json.dumps(out, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(js) + len(data), len(js), 0x4E4F534A) + js + struct.pack("<II", len(data), 0x004E4942) + bytes(data))


class World:
    def __init__(self, root):
        self.root = root

    @lru_cache(maxsize=60)
    def surface(self, tile):
        """Triangles of the carriageways of a tile, and a tree over them."""
        f = self.root / "roads" / tile / "roads.glb"
        if not f.exists():
            return np.zeros((0, 3, 3)), None
        g, blob = read_glb(f)
        t = [array(g, blob, p["attributes"]["POSITION"])[array(g, blob, p["indices"]).ravel()].reshape(-1, 3, 3) for m in g["meshes"] if m["name"].startswith("road_") and "_edge" not in m["name"] for p in m["primitives"]]
        t = np.concatenate(t).astype(float) if t else np.zeros((0, 3, 3))
        return t, STRtree(shapely.polygons(t[:, :, [0, 2]])) if len(t) else None

    @lru_cache(maxsize=60)
    def lines(self, tile):
        f = self.root / "roads" / tile / "markings.glb"
        if not f.exists():
            return None
        g, blob = read_glb(f)
        t = [array(g, blob, p["attributes"]["POSITION"])[array(g, blob, p["indices"]).ravel()].reshape(-1, 3, 3)[:, :, [0, 2]] for m in g["meshes"] if m["name"].startswith("mark_line") for p in m["primitives"]]
        return STRtree(shapely.polygons(np.concatenate(t))) if t else None

    def bays(self, p, u, n, el, er):
        """The same edges without the parking bays: their line is unbroken and lies a bay's width inside the edge."""
        tree = self.lines(f"{int(p[0] // TILE)}_{int(p[1] // TILE)}")
        if tree is None:
            return el, er
        line = lambda t: all(len(tree.query(Point(p + u * o + n * t).buffer(0.12), "intersects")) for o in (-1.7, 0.0, 1.2, 2.9))
        for w in np.arange(1.6, 2.7, 0.1):
            if el > 4 and line(w - el):
                el -= w
            if er > 4 and line(er - w):
                er -= w
        return el, er

    def under(self, shape):
        x0, z0, x1, z1 = shape.bounds
        for i in range(int(x0 // TILE), int(x1 // TILE) + 1):
            for j in range(int(z0 // TILE), int(z1 // TILE) + 1):
                t, tree = self.surface(f"{i}_{j}")
                if tree is not None:
                    yield from t[tree.query(shape, "intersects")]

    def edges(self, p, n, reach=16.0):
        """How far the carriageway goes on without a gap to the left and to the right of a point."""
        a, b = p - n * reach, p + n * reach
        l = LineString([a, b])
        spans = []
        for t in self.under(l):
            q = Polygon(t[:, [0, 2]]).intersection(l)
            if q.length > 0:
                s = [np.dot(np.subtract(c, p), n) for c in q.coords]
                spans.append((min(s), max(s)))
        el = er = 0.0
        for lo, hi in sorted(spans):
            if lo <= er + 0.12 and hi >= -0.12:
                er = max(er, hi)
        for lo, hi in sorted(spans, key=lambda s: -s[1]):
            if hi >= -el - 0.12 and lo <= 0.12:
                el = max(el, -lo)
        return el, er

    def lay(self, at, d):
        """The rectangle of a symbol cut along the road's own triangles: positions, uv; None where the road does not carry all of it."""
        r = np.array([-d[1], d[0]])
        w, l = SIZE
        quad = Polygon([at + r * x * w / 2 + d * y * l / 2 for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        pos, area = [], 0.0
        for t in self.under(quad):
            nrm = np.cross(t[1] - t[0], t[2] - t[0])
            if abs(nrm[1]) < 1e-9:
                continue
            q = Polygon(t[:, [0, 2]]).intersection(quad)
            if q.geom_type != "Polygon" or q.area < 1e-5:
                continue
            area += q.area
            c = np.asarray(shapely.geometry.polygon.orient(q, -1).exterior.coords)[:-1]  # upwards: x east, z south
            y = t[0][1] - (nrm[0] * (c[:, 0] - t[0][0]) + nrm[2] * (c[:, 1] - t[0][2])) / nrm[1] + LIFT
            v = np.stack([c[:, 0], y, c[:, 1]], 1)
            pos += [v[[0, i, i + 1]] for i in range(1, len(v) - 1)]
        if not 0.97 * w * l < area < 1.03 * w * l:
            return None
        pos = np.concatenate(pos)
        if not np.isfinite(pos).all() or np.ptp(pos[:, 1]) > 1.2:
            return None
        off = pos[:, [0, 2]] - at
        return pos, np.stack([off @ r / w + 0.5, off @ d / l + 0.5], 1)


def old_arrows(g, blob):
    """Place and direction of travel of every arrow in a file."""
    for m in g["meshes"]:
        if not m["name"].startswith("mark_arrow"):
            continue
        for p in m["primitives"]:
            pos, uv, idx = (array(g, blob, i) for i in (p["attributes"]["POSITION"], p["attributes"]["TEXCOORD_0"], p["indices"]))
            up = list(range(len(pos)))

            def find(a):
                while up[a] != a:
                    up[a] = up[up[a]]
                    a = up[a]
                return a
            for a, b, c in idx.reshape(-1, 3):
                up[find(a)] = find(b)
                up[find(b)] = find(c)
            of = np.array([find(i) for i in range(len(pos))])
            for k in np.unique(of):
                s = of == k
                if s.sum() < 3:
                    continue
                M = np.linalg.lstsq(np.c_[uv[s], np.ones(s.sum())], pos[s][:, [0, 2]], rcond=None)[0]
                yield M[2] + M[0] / 2 + M[1] / 2, M[1] / np.hypot(*M[1])


def main():
    ap = argparse.ArgumentParser()
    for k in ("--world", "--osm", "--roads", "--out"):
        ap.add_argument(k, type=Path, required=True)
    ap.add_argument("--tiles", nargs="*")
    a = ap.parse_args()
    if a.out.exists():
        raise SystemExit(f"{a.out} is there already: name a new folder")
    tags = Tags()
    tags.apply_file(str(a.osm))
    data = pickle.loads(a.roads.read_bytes())
    net = Net(data["roads"], tags)
    stops = [Point(p["x"], p["z"]) for p in data["points"] if p["kind"] == "crossing"]
    stop_tree = STRtree(stops)
    del data
    world = World(a.world)
    tiles = set(a.tiles or [d.name for d in (a.world / "roads").iterdir()])
    made, count = defaultdict(lambda: defaultdict(list)), defaultdict(int)
    rows, taken = [], []

    def put(at, d, turns, k, why):
        tile = f"{int(at[0] // TILE)}_{int(at[1] // TILE)}"
        if tile not in tiles or not turns:
            return False
        if any(abs(at[0] - q[0]) < 6 and abs(at[1] - q[1]) < 6 and abs((at - q) @ d) < 5 and abs((at - q) @ np.array([-d[1], d[0]])) < 1.2 for q in near[int(at[0] // 10), int(at[1] // 10)]):
            count["another arrow there"] += 1
            return False
        if net.against(k, at, d):
            count["on the other carriageway"] += 1
            return False
        got = world.lay(at, d)
        if got is None:
            count["no whole place on the road"] += 1
            return False
        pos, uv = got
        alpha = 0.65 + 0.3 * ((math.sin(at[0] * 12.9898 + at[1] * 78.233) * 43758.5453) % 1)
        chunk = f"{int(at[0] % TILE // 250)}{int(at[1] % TILE // 250)}"
        for tex, mirrored in pictures(turns):
            made[tile][f"mark_{tex}_{chunk}"].append((pos, uv if not mirrored else np.c_[1 - uv[:, 0], uv[:, 1]], np.full(len(pos), alpha)))
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                near[int(at[0] // 10) + i, int(at[1] // 10) + j].append(at)
        rows.append({"at": [round(float(v), 2) for v in at], "go": [round(float(v), 3) for v in d], "way": net.roads[k]["id"], "turns": sorted(turns), "from": why})
        count[why] += 1
        return True
    near = defaultdict(list)

    # ---- lanes with a tag
    ahead = {}

    def tail(k, sg, seen=()):
        """Metres from the end of this way to the junction its tag speaks of, and from there back to the stop line."""
        if (k, sg) in ahead:
            return ahead[k, sg]
        r = net.roads[k]
        on = net.onward(k, sg)
        if on and on not in seen and net.tag(*on):
            t, line = tail(*on, seen=(*seen, (k, sg)))
            got = (t + net.roads[on[0]]["geom"].length, line)
        else:
            L, line = r["geom"].length, 6.0
            if on:
                line = 0.0
            else:
                back = [s if sg < 0 else L - s for q in stop_tree.query(r["geom"].buffer(1.0), "intersects") for s in (r["geom"].project(stops[q]),)]
                back = [s for s in back if 2 < s < 40]
                if back:
                    line = min(back) + 3.25
            got = (0.0, line)
        ahead[k, sg] = got
        return got

    for k, r in enumerate(net.roads):
        for sg in (1,) if r["oneway"] else (1, -1):
            tag = net.tag(k, sg)
            if not tag or r["off"] or r["base"] == "service":
                continue
            lanes = turns_of(tag)
            other = net.tag(k, -sg) if not r["oneway"] else None
            own = len(lanes)
            say = r["tags"].get("lanes:backward" if sg > 0 else "lanes:forward", "")
            back = 0 if r["oneway"] else len(other.split("|")) if other else int(say) if say.isdigit() else max(1, (r["lanes"] or own + 1) - own)
            gone, line = tail(k, sg)
            g = r["geom"]
            for row in ROWS:
                s = line + row - gone  # metres before the end of this way
                if not SIZE[1] / 2 <= s <= g.length - SIZE[1] / 2:
                    continue
                s = g.length - s if sg > 0 else s
                if "{}_{}".format(*(int(v // TILE) for v in g.interpolate(s).coords[0])) not in tiles:
                    continue
                p, q0, q1 = (np.array(g.interpolate(v).coords[0]) for v in (s, s - 1, s + 1))
                u = (q1 - q0) / np.hypot(*(q1 - q0))
                n = np.array([-u[1], u[0]])
                el, er = net.beside(k, p, u, n, *world.bays(p, u, n, *world.edges(p, n)))
                middles, wide = lane_middles(el, er, own + back, own, sg, r["oneway"])
                if wide > 4.6:  # the paving runs on into something else: lanes of the usual width round the line
                    half = (own + back) * 3.25 / 2
                    middles, wide = lane_middles(min(el, half), min(er, half), own + back, own, sg, r["oneway"])
                if wide < 2.1:
                    count["lanes too narrow"] += own
                    continue
                for t, m in zip(lanes, middles):
                    put(p + n * m, u * sg, t, k, "turn:lanes")

    # ---- where the world had arrows and the map says nothing
    files = {}
    for t in sorted(tiles):
        f = a.world / "roads" / t / "markings.glb"
        if f.exists():
            files[t] = read_glb(f)
    groups = defaultdict(list)
    for t, (g, blob) in files.items():
        for at, d in old_arrows(g, blob):
            count["before"] += 1
            best = None
            for k in net.tree.query(Point(at).buffer(14)):
                r = net.roads[k]
                if r["base"] == "service":
                    continue
                s = r["geom"].project(Point(at))
                u = np.subtract(r["geom"].interpolate(s + 1).coords[0], r["geom"].interpolate(max(0, s - 1)).coords[0])
                c = float(u @ d) / max(np.hypot(*u), 1e-6)
                dist = r["geom"].distance(Point(at))
                if abs(c) > 0.94 and not (r["oneway"] and c < 0) and (best is None or dist < best[0]):
                    best = (dist, k, 1 if c > 0 else -1, s)
            if best is None:
                count["before, no way found"] += 1
                continue
            _, k, sg, s = best
            groups[k, sg, round(s / 3)].append((at, d))
    for (k, sg, _), list_ in groups.items():
        if net.tag(k, sg):
            continue
        list_.sort(key=lambda q: float(q[0] @ np.array([-q[1][1], q[1][0]])))
        e, s2 = k, sg
        for _ in range(4):  # on to the junction
            on = net.onward(e, s2)
            if not on:
                break
            e, s2 = on
        if net.tag(e, s2):
            continue  # its last piece has a tag and its own arrows
        for (at, d), turns in zip(list_, derived(net.arms(e, s2), len(list_))):
            put(at, d, turns, k, "arms")

    changed = 0
    for t, (g, blob) in files.items():
        drop = {m["name"] for m in g["meshes"] if m["name"].startswith("mark_arrow")}
        if not drop and t not in made:
            continue
        changed += 1
        more = {n: tuple(np.concatenate(c) for c in zip(*l)) for n, l in made[t].items()}
        write_glb(a.out / "roads" / t / "markings.glb", g, blob, drop, more)
    (a.out / "arrows.json").write_text(json.dumps({"credit": "© OpenStreetMap contributors, ODbL 1.0", "arrows": rows}, separators=(",", ":")))
    print(json.dumps({"tiles": changed, "arrows": len(rows), **count}, indent=1))


if __name__ == "__main__":
    main()

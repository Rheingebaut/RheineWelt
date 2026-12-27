# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "shapely>=2", "scipy", "pillow", "pyproj"]
# ///
"""Railings in whole runs: `content/railings.json` of a region, laid over the railings of the baked `barriers/`.

    uv run tools/bake/railings.py --world <baked world> [--world <another>] --out regions/<id>/content/railings.json [--tiles 0_-1,1_-1]

barriers.py cuts a mapped railing wherever it lies more than 1.3 m inside the pavement as it is drawn, and sets
railings by rule piece by piece, so runs stop and start. Here each run is laid again from the same map lines and the
same ground: along the water side of the pavement, open only where a way or a gate goes through, and led up to
the wall, parapet or next railing its end stands near. One sort for each kind of place:
  pond  beside water: cast posts and three rails (the pond of the palace has such posts on photos, palace_fences.json)
  rail  beside a path, a drop or a playground without water: upright bars
  tube  stairs: a hand rail on tubes
The worlds are only read. A tile keeps what it has if its baked railings are not those this was made from (`was`).
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
import shapely
import shapely.ops
from shapely.geometry import LineString, Point

import barriers as B

ASIDE = 4.5  # metres a mapped line may be moved out of the pavement or carriageway
REACH = 4.0  # an end this near to a wall, parapet or railing is led up to it
REACH_DECK = 12.0  # the same for the parapet of a bridge the run leads to
CLOSE = 4.0  # gaps between pieces by rule that are closed
LEAST = 6.0  # shorter runs beside a drop or water guard nothing
WATER = 11.0  # half of a run lies nearer to water than this: a railing at the water
LEAST_STAIR, LEAST_PLAY = 2.0, 20.0  # the same beside stairs, and round a playground
BUILT = {"w1085311385", "w1191353515", "w1301531609"}  # stairs whose model (public/models/) brings its own hand rails: none beside them
WALLS = ("brick", "render_wall", "concrete_light", "concrete", "steel_rail", "galvanised", "rail_white")


class Disk(B.World):
    """A world of which not every tile has to be there."""

    def data(self, tid):
        return super().data(tid) if self.whole(tid) else {}

    def whole(self, tid):
        return (self.dir / "tiles" / tid / "data.json").exists()

    def complete(self, tid):
        """The tile and all its neighbours are on this disk."""
        ix, iz = map(int, tid.split("_"))
        return all(self.whole(n) for i in (-1, 0, 1) for j in (-1, 0, 1) if (n := f"{ix + i}_{iz + j}") in self.tiles)


def is_railing(r):
    return (r["t"] in ("rail", "pond", "tube")) and not r["why"].startswith("front garden")


def metres(r):
    return LineString(np.reshape(r["line"], (-1, 2))).length


def parapets(site):
    """The feet of walls and railings on bridges near by: upright faces, seen from above."""
    out = []
    ix, iz = map(int, site.tid.split("_"))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            f = site.world.dir / "bridges" / f"{ix + i}_{iz + j}" / "bridges.glb"
            if not f.exists():
                continue
            faces = [q for kind, t in upright(f, site.window.bounds).items() if kind in WALLS for q in t]
            if not faces:
                continue
            # the walls under a deck end as high as the road and stop nobody: only what is as high as the parapet beside it
            mid, tops = np.array([(a + b) / 2 for a, b, _ in faces]), np.array([y for _, _, y in faces])
            near = cKDTree(mid).query_ball_point(mid, 2.5)
            out += [LineString([a, b]) for (a, b, y), n in zip(faces, near) if y > tops[n].max() - 0.45]
    return out


def upright(path, frame):
    """{kind: [two ends of each upright face, from above, and its top]} that reach above the ground beside them."""
    import struct
    b = path.read_bytes()
    n = struct.unpack_from("<I", b, 12)[0]
    doc, start = json.loads(b[20:20 + n]), 28 + n
    types = {5121: "<u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}

    def array(i, width):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        kind = np.dtype(types[a["componentType"]])
        raw = np.ndarray((a["count"], width), kind, b, start + v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride") or kind.itemsize * width, kind.itemsize))
        return raw.astype(float) / np.iinfo(kind).max if a.get("normalized") else raw.astype(float)
    out = {}
    for node in doc["nodes"]:
        for p in doc["meshes"][node["mesh"]]["primitives"] if "mesh" in node else []:
            pos = array(p["attributes"]["POSITION"], 3) * node.get("scale", [1, 1, 1]) + node.get("translation", [0, 0, 0])
            idx = array(p["indices"], 1)[:, 0].astype(int) if "indices" in p else np.arange(len(pos))
            for t in pos[idx].reshape(-1, 3, 3):
                q = t[:, [0, 2]]
                d = [np.hypot(*(q[k] - q[(k + 1) % 3])) for k in range(3)]
                k = int(np.argmax(d))
                u, v = q[(k + 1) % 3] - q[k], q[(k + 2) % 3] - q[k]
                if d[k] < 0.02 or abs(u[0] * v[1] - u[1] * v[0]) > 2e-3 or np.ptp(t[:, 1]) < 0.15 or not (frame[0] < q[0, 0] < frame[2] and frame[1] < q[0, 1] < frame[3]):
                    continue
                out.setdefault(node.get("extras", {}).get("kind", ""), []).append((q[k], q[(k + 1) % 3], t[:, 1].max()))
    return out


def crossing(site, g):
    """What goes through a railing: ways that meet it at more than 30 degrees, with their width; mapped gates."""
    out = []
    for r, way in site.ways:
        if r["class"] == "steps" and way.length < 1:
            continue
        for p in shapely.get_parts(way.intersection(g)) if way.intersects(g) else []:
            if p.geom_type != "Point":
                continue
            u, v = (tangent(line, line.project(p)) for line in (g, way))
            if abs(u[0] * v[1] - u[1] * v[0]) > 0.5:
                out.append(p.buffer((r["width"] / 2 + 0.2) / abs(u[0] * v[1] - u[1] * v[0])))
    for p in site.points:
        if p["kind"] in ("gate", "lift_gate", "cycle_barrier") and g.distance(Point(p["x"], p["z"])) < 1:
            out.append(Point(p["x"], p["z"]).buffer(0.85))
    return B.union(out)


def tangent(line, s, d=0.3):
    a, b = line.interpolate(max(0, s - d)), line.interpolate(min(line.length, s + d))
    n = math.hypot(b.x - a.x, b.y - a.y) or 1
    return (b.x - a.x) / n, (b.y - a.y) / n


def beside(site, g, blocked, notes):
    """The line moved out of streets and paths, to the water where there is some, along one smooth curve."""
    n = max(2, round(g.length / 0.5))
    s = np.linspace(0, g.length, n + 1)
    p = shapely.get_coordinates(shapely.line_interpolate_point(g, s))
    if not shapely.contains(blocked, shapely.points(p)).any():
        return g
    u = np.array([tangent(g, d, 1.0) for d in s])
    side = np.column_stack([-u[:, 1], u[:, 0]])
    lane = site.of["lane"]

    def off(sign):
        need = np.full(len(p), np.nan)
        for d in np.arange(0, ASIDE + 0.01, 0.1):
            free = ~shapely.contains(blocked, shapely.points(p + side * sign * d)) & np.isnan(need)
            need[free] = d
        return need
    best = None
    for sign in (1, -1):
        need = off(sign)
        water = np.nanmean(shapely.distance(site.water, shapely.points(p + side * sign * 2))) if not site.water.is_empty and site.water.distance(g) < 15 else 0
        cost = (water, np.isnan(need).sum(), np.nansum(need))
        if best is None or cost < best[0]:
            best = (cost, sign, need)
    _, sign, need = best
    lost = np.isnan(need)
    need = np.interp(s, s[~lost], need[~lost]) if (~lost).any() else np.zeros(len(p))
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    need = uniform_filter1d(maximum_filter1d(need, 9, mode="nearest"), 9, mode="nearest")
    q = p + side * sign * need[:, None]
    notes["metres moved out of the pavement"] += round(float((need > 0.05).sum()) * g.length / n)
    parts, run = [], []
    for k in range(len(q)):
        if lost[k] or lane.contains(Point(q[k])):
            parts.append(run)
            run = []
        else:
            run.append(q[k])
    parts = [LineString(r) for r in (*parts, run) if len(r) > 1]
    return shapely.multilinestrings(parts) if parts else LineString()


def joined(lines, reach, blocked_by):
    """Pieces whose ends lie near each other and go on in one direction become one line."""
    lines = [np.asarray(g.coords) for g in lines]
    while True:
        best = None
        for i, a in enumerate(lines):
            for j, b in enumerate(lines):
                if i >= j:
                    continue
                for x in (a, a[::-1]):
                    for y in (b, b[::-1]):
                        gap = y[0] - x[-1]
                        d = float(np.hypot(*gap))
                        if d > reach or (best and d >= best[0]):
                            continue
                        if d > 0.3:
                            u, v = x[-1] - x[-2], y[1] - y[0]
                            if gap @ u < 0.6 * d * np.hypot(*u) or gap @ v < 0.6 * d * np.hypot(*v) or blocked_by(LineString([x[-1], y[0]])):
                                continue
                        best = (d, i, j, np.concatenate([x, y if d > 0.05 else y[1:]]))
        if not best:
            return [LineString(c) for c in lines]
        lines = [c for k, c in enumerate(lines) if k not in best[1:3]] + [best[3]]


def sort_of(run, g, site):
    """Which railing a place gets, and how high."""
    if run["why"] == "steps":
        return "tube", 0.95
    along = [g.interpolate(d) for d in np.arange(0, g.length + 0.01, max(1, g.length / 20))]
    if run["h"] <= 1.1 and not run["why"].startswith("playground") and not site.water.is_empty and np.median([site.water.distance(p) for p in along]) < WATER:
        return "pond", 1.0
    return "rail", (1.0 if run["h"] <= 1.1 else run["h"])


def lay(site, baked, notes):
    was = [r for r in baked["runs"] if is_railing(r)]
    if not was:
        return None
    decks = parapets(site)
    deck_tree = shapely.STRtree(decks)
    walls = list(decks)
    walls += [LineString(np.reshape(r["line"], (-1, 2))) for r in baked["runs"] if not is_railing(r) and not r["why"].startswith("front garden")]
    walls += [g.exterior for b, g in site.houses if g.geom_type == "Polygon"]
    tree = shapely.STRtree(walls)
    solid = shapely.union_all([site.of[k] for k in ("lane", "pave", "path", "yard", "track")]).buffer(B.OFF)
    keep = shapely.union_all([site.of[k] for k in ("lane", "track")])
    shapely.prepare([solid, keep])
    pool = B.union([B.area_of(q["rings"]) for n in [site.tid, *beyond(site, site.box, 1)] for q in site.world.data(n).get("water") or [] if q["kind"] == "pool"] if any(r["why"].startswith("drop") for r in was) else [])
    ways = [g for r, g in site.ways if r["class"] != "steps"]
    crossed = lambda g: any(w.crosses(g) for w in ways) or keep.intersects(g)
    done = []
    # as the map has them
    ids = {}
    for r in was:
        if r["from"] == "map":
            ids.setdefault(r["id"], r)
    for oid, r in ids.items():
        pieces = [q for b, g in site.lines if b["id"] == oid for q in shapely.get_parts(g)]
        merged = shapely.line_merge(shapely.union_all(pieces)) if len(pieces) > 1 else pieces[0]
        for g in shapely.get_parts(merged):
            line = beside(site, g, solid, notes).difference(crossing(site, g)).difference(site.of["deck"].buffer(0.05)).difference(site.house)
            line = B.union([q for q in joined([q for q in shapely.get_parts(line) if q.geom_type == "LineString" and q.length > 0.3], 1.5, crossed)])
            done += [(r, q) for q in shapely.get_parts(line) if q.length >= 1.5]
    # by rule
    groups = {}
    for r in was:
        if r["from"] != "map":
            groups.setdefault((r["why"], r.get("id"), r["t"]), []).append(r)
    for (why, oid, _), runs in groups.items():
        if oid in BUILT:
            notes["stairs with hand rails of their own"] += 1
            continue
        lines = [LineString(np.reshape(r["line"], (-1, 2))) for r in runs]
        if why.startswith("drop"):
            n = len(lines)
            lines = [g for g in lines if pool.is_empty or pool.distance(g) > 6]
            notes["railings round a swimming pool left out"] += n - len(lines)
            lines = [g for g in joined(lines, CLOSE, crossed)]
        elif why == "steps":
            lines = joined(lines, 1.5, crossed)
        for g in lines:
            if why.startswith("drop") and g.length < LEAST:
                notes["short pieces by rule left out"] += 1
            elif g.length < (LEAST_STAIR if why == "steps" else LEAST_PLAY if why.startswith("playground") else 1):
                notes["short pieces by rule left out"] += 1
            else:
                done.append((runs[0], g))
    # ends are led up to what they stand near
    out = []
    for i, (r, g) in enumerate(done):
        t, h = sort_of(r, g, site)
        c = [tuple(p) for p in np.asarray(g.simplify(0.04).coords)]
        if t != "tube":
            others = [q for j, (_, q) in enumerate(done) if j != i]
            for end in (0, -1):
                p = Point(c[end])
                if not site.box.buffer(-0.3).contains(p):
                    continue
                reach = min(REACH, 0.35 * g.length)
                near = [walls[k] for k in tree.query(p, "dwithin", reach)] + [q for q in others if q.distance(p) < reach]
                spots = sorted((q.interpolate(q.project(p)) for q in near), key=p.distance)
                if not spots and h <= 1.1 and g.length > 20:  # on along the water to the parapet of the bridge ahead
                    ahead = tangent(g, 0 if end == 0 else g.length)
                    q = min((q.interpolate(q.project(p)) for q in (decks[k] for k in deck_tree.query(p, "dwithin", REACH_DECK))), key=p.distance, default=None)
                    way = (-1 if end == 0 else 1)
                    if q and ((q.x - p.x) * ahead[0] + (q.y - p.y) * ahead[1]) * way > 0.7 * p.distance(q) and not any(w.crosses(LineString([p, q])) for w in ways):
                        on = beside(site, LineString([p, q]), solid, notes)
                        if on.geom_type == "MultiLineString" and len(on.geoms) == 1:
                            on = on.geoms[0]
                        if on.geom_type == "LineString" and on.length > 0:
                            more = [tuple(v) for v in np.asarray(on.simplify(0.04).coords)][1:-1] + [(q.x, q.y)]
                            c = [*more[::-1], *c] if end == 0 else [*c, *more]
                            notes["ends led on to a bridge"] += 1
                            continue
                if not spots or p.distance(spots[0]) < 0.06:
                    notes["ends at something" if spots else "free ends"] += 1
                    continue
                link = LineString([p, spots[0]])
                if any(w.crosses(link) for w in ways):
                    notes["free ends"] += 1
                    continue
                notes["ends led up to a wall or railing"] += 1
                c.insert(0, spots[0].coords[0]) if end == 0 else c.append(spots[0].coords[0])
        for q in shapely.get_parts(LineString(c).intersection(site.box)):
            if q.geom_type != "LineString" or q.length < 0.3:
                continue
            q = np.asarray(q.coords)
            border = [int(goes_on(site, r, e)) for e in (q[0], q[-1])]
            out.append({"t": t, "h": h, "from": r["from"], "why": r["why"]} | ({"id": r["id"]} if "id" in r else {}) | {"whole": border, "line": [round(float(v), 2) for v in q.ravel()]})
    notes["metres before"] += round(sum(map(metres, was)))
    notes["metres after"] += round(sum(map(metres, out)))
    return {"was": [len(was), round(sum(map(metres, was)))], "runs": out}


def goes_on(site, r, e):
    """Does the run go on in the next tile?"""
    if all(abs(v - round(v / B.TILE) * B.TILE) > 0.02 for v in e):
        return False
    return any(b["id"] == r.get("id") for n in beyond(site, Point(e), 0.05) for b in site.world.data(n).get("barriers") or [])


def beyond(site, g, reach):
    """Tiles round this one that come near a place."""
    ix, iz = map(int, site.tid.split("_"))
    around = {f"{ix + i}_{iz + j}": shapely.box(500 * (ix + i), 500 * (iz + j), 500 * (ix + i + 1), 500 * (iz + j + 1)) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j}
    return [n for n, square in around.items() if n in site.world.tiles and square.distance(g) < reach]


def one_sort(runs):
    """One mapped railing is one sort from end to end, in every tile: the sort of most of its metres."""
    long = {}
    for r in runs:
        if r.get("id") and r["t"] != "tube" and r["h"] <= 1.1:
            sorts = long.setdefault(r["id"], {})
            sorts[r["t"]] = sorts.get(r["t"], 0) + LineString(np.reshape(r["line"], (-1, 2))).length
    for r in runs:
        if r.get("id") in long and r["t"] != "tube" and r["h"] <= 1.1:
            r["t"] = max(long[r["id"]], key=long[r["id"]].get)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--world", action="append", required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--tiles")
    o = a.parse_args()
    from collections import Counter
    notes, tiles = Counter(), {}
    for folder in o.world:
        w = Disk(folder)
        for f in sorted((w.dir / "barriers").glob("*.json")):
            if f.stem in tiles or f.stem not in w.tiles or (o.tiles and f.stem not in o.tiles.split(",")):
                continue
            if not w.complete(f.stem):
                notes["tiles left out, not all on this disk"] += 1
                continue
            baked = json.loads(f.read_text())
            if any(is_railing(r) for r in baked["runs"]):
                tiles[f.stem] = lay(B.Site(w, f.stem), baked, notes)
                print(f.stem, tiles[f.stem]["was"], len(tiles[f.stem]["runs"]), flush=True)
    one_sort([r for t in tiles.values() for r in t["runs"]])
    text = ",\n".join(f'  "{k}": ' + json.dumps(v, separators=(",", ":"), ensure_ascii=False) for k, v in sorted(tiles.items()))
    about = "Railings laid in whole runs, made by tools/bake/railings.py from map lines and the baked ground; instead of the railings of barriers/. " + B.CREDIT
    Path(o.out).write_text('{\n "about": ' + json.dumps(about, ensure_ascii=False) + ',\n "tiles": {\n' + text + "\n }\n}\n", encoding="utf-8")
    print(dict(notes))


if __name__ == "__main__":
    main()

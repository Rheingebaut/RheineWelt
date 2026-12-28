#!/usr/bin/env python3
"""The lanes of the motorways for the traffic (src/traffic/motorway/), from the alignment files of the bake (docs/dev/motorway.md).

  python3 tools/traffic/motorway_lanes.py <stretch>/alignment.json … --out <file.json>

Several stretches of one solution may be given; a line that is in more than one counts once. Never edit the result: line ids change
with every new solution.

`--beside <alignment.json>`: a part of another solution that goes on from these (corridor.py --pin). Its own lines are added; what it
says about a carriageway both have is told of the line that is there already. Where it lies beside that line, its own course counts:
its squares are what one drives on. Where one of its carriageways only begins on the last metres of an earlier one, or ends on the first metres (a gap that is
closed later, such as the motorways inside the city), those metres go and the lanes run on from line to line.

Lanes carry one number along the whole of a line: 0 is the left lane at its beginning, a lane that comes in on the left is −1.
`lanes: [[at, lo, hi, limit], …]` = from `at` metres on there are lanes lo … hi − 1; limit in km/h, 0 = none, −1 = not mapped.
`ways: [[line, at, lane, line, at, lane], …]` = that lane goes on there. A lane that ends without one has to be left before.
"""
import argparse
import bisect
import json
import math
from pathlib import Path

FAST = ("main", "link")
# a change of the lanes this near to a junction belongs to it, metres
SAME = 12
# metres over which the lanes swing where one comes in on the left (sigma)
SWING = 12


def number(v):
    if v == "none":
        return 0
    try:
        return int(v)
    except (TypeError, ValueError):
        return -1  # not mapped, or shown on displays


def pack(v, f=100):
    r = [round(a * f) for a in v]
    return r[:1] + [b - a for a, b in zip(r, r[1:])]


def soft(v, step):
    """Evens out a list along the line; the ends keep their value."""
    n = max(1, round(3 * SWING / step))
    w = [math.exp(-0.5 * (k * step / SWING) ** 2) for k in range(-n, n + 1)]
    last = len(v) - 1
    return [sum(a * v[min(last, max(0, i + k))] for a, k in zip(w, range(-n, n + 1))) / sum(w) for i in range(len(v))]


ALONG = {"at", "edge", "from", "to", "limitFrom", "limitTo", "taperFrom", "openAt"}  # metres along the line, in roadside-lines.json


def nearest(l, x, z):
    """(metres along, metres beside) of the place of a line nearest to a point"""
    best = (1e18, 0.0)
    for k in range(len(l["x"]) - 1):
        ax, az, bx, bz = l["x"][k], l["z"][k], l["x"][k + 1], l["z"][k + 1]
        dx, dz = bx - ax, bz - az
        f = min(1, max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1)))
        best = min(best, ((ax + f * dx - x) ** 2 + (az + f * dz - z) ** 2, (k + f) * l["step"]))
    return best[1], math.sqrt(best[0])


def splice(o, x):
    """(a carriageway of an earlier part with the course of a further part's where that part has it, metres along it before -> now):
    the earlier one may have followed what was there on the day of its map, such as lanes laid over the other carriageway by a building site."""
    a, b = (nearest(o, x["x"][k], x["z"][k])[0] for k in (0, -1))
    L, old, move = x["length"], o["step"], lambda s: s if s <= a else s - b + a + x["length"] if s >= b else a + nearest(x, *point(o, s))[0]
    rows = [(k * old, o, k) for k in range(len(o["x"])) if k * old < a - 1] + [(a + k * x["step"], x, k) for k in range(len(x["x"]))]
    rows += [(k * old - b + a + L, o, k) for k in range(len(o["x"])) if k * old > b + 1]
    length = move(o["length"])
    n = max(1, round(length / 5))
    new, at = {k: [] for k in ("x", "z", "y", "left", "right", "laneLeft", "laneWidth", "lanes")}, [r[0] for r in rows]
    for i in range(n + 1):
        s = length * i / n
        k = min(len(rows) - 2, max(0, bisect.bisect_right(at, s) - 1))
        (s0, p, i0), (s1, q, i1) = rows[k], rows[k + 1]
        t = min(1, max(0, (s - s0) / (s1 - s0)))
        for key, v in new.items():
            v.append((p if t < 0.5 else q)["lanes"][i0 if t < 0.5 else i1] if key == "lanes" else p[key][i0] * (1 - t) + q[key][i1] * t)
    before, behind = [c for c in o["laneChanges"] if c["at"] < a], [c for c in o["laneChanges"] if c["at"] > b]
    count = lambda l, s: l["lanes"][min(len(l["lanes"]) - 1, max(0, round(s / l["step"])))]
    seam = lambda s, n0, n1: [{"at": s, "from": n0, "to": n1, "side": "right", "what": "begins" if n1 > n0 else "ends", "source": "seam"}] if n0 != n1 else []
    last = (before[-1]["to"] if before else o["lanes"][0], behind[0]["from"] if behind else count(o, o["length"]))
    end = x["laneChanges"][-1]["to"] if x["laneChanges"] else x["lanes"][0]
    changes = before + seam(a, last[0], x["lanes"][0]) + [c | {"at": a + c["at"]} for c in x["laneChanges"]] + seam(a + L, end, last[1]) + [c | {"at": move(c["at"])} for c in behind]
    limits = [q | {"to": min(q["to"], a)} for q in o["limits"] if q["from"] < a] + [q | {"from": a + q["from"], "to": a + q["to"]} for q in x["limits"]]
    limits += [q | {"from": move(max(q["from"], b)), "to": move(q["to"])} for q in o["limits"] if q["to"] > b]
    ways = [w for w in o["ways"] if w["from"] < a] + [w | {"from": a + w["from"], "to": a + w["to"]} for w in x["ways"]] + [w | {"from": move(w["from"]), "to": move(w["to"])} for w in o["ways"] if w["to"] > b]
    return o | new | {"length": round(length, 1), "step": length / n, "laneChanges": changes, "limits": limits, "ways": ways}, move


def point(l, s):
    k = min(len(l["x"]) - 2, max(0, int(s / l["step"])))
    t = s / l["step"] - k
    return tuple(l[c][k] + (l[c][k + 1] - l[c][k]) * t for c in ("x", "z"))


def off_course(o, x):
    """Metres the line of a further part lies beside the earlier one, and above or below it, at most."""
    at = [(k, *nearest(o, x["x"][k], x["z"][k])) for k in {*range(0, len(x["x"]), 4), len(x["x"]) - 1}]
    return max(b for _, _, b in at), max(abs(x["y"][k] - o["y"][min(len(o["y"]) - 1, round(s / o["step"]))]) for k, s, _ in at)


def shorter(x, a, b):
    """A line without its first and last metres: only what lies from `a` to `b`, counted from `a`."""
    n = max(1, round((b - a) / x["step"]))
    at = [(a + (b - a) * k / n) / x["step"] for k in range(n + 1)]
    m = len(x["x"])
    new = {}
    for key, v in x.items():
        if not isinstance(v, list) or len(v) != m or not isinstance(v[0], (int, float)):
            continue
        if key in ("lanes", "median"):
            new[key] = [v[min(m - 1, round(u))] for u in at]
        else:
            new[key] = [v[min(m - 2, int(u))] * (1 - u + min(m - 2, int(u))) + v[min(m - 2, int(u)) + 1] * (u - min(m - 2, int(u))) for u in at]
    limits = [q | {"from": max(0.0, q["from"] - a), "to": min(q["to"], b) - a} for q in x["limits"] if q["to"] > a and q["from"] < b]
    return x | new | {"length": b - a, "step": (b - a) / n, "limits": limits, "laneChanges": [c | {"at": c["at"] - a} for c in x["laneChanges"] if a < c["at"] < b]}


def gaps(a, notes, lines):
    """(alignment, notes, [(line, line), …]): carriageways of a further part that go on from the end of an earlier one, or run into its beginning.
    An own line in the pairs is told as ("own", id)."""
    pairs, out, off = [], [], {}
    for x in a["lines"]:
        ways = {w["id"] for w in x["ways"]}
        lo, hi, shared = 0.0, x["length"], set()
        for i, o in lines.items():
            both = ways & {w["id"] for w in o["ways"]}
            if x["kind"] != "main" or o["kind"] != "main" or not both:
                continue
            s0, d0 = nearest(o, x["x"][0], x["z"][0])
            s1, d1 = nearest(o, x["x"][-1], x["z"][-1])
            if (d0 < 1.5) == (d1 < 1.5):  # all of it lies there, or nothing
                continue
            if d0 < 1.5:  # it begins on the last metres of the earlier one
                cut = nearest(x, o["x"][-1], o["z"][-1])
                if cut[1] < 1.5:
                    lo, shared = cut[0], shared | both
                    pairs.append((i, ("own", x["id"])))
                    lines[i] = o | {"endsAtOldSquare": [o["endsAtOldSquare"][0], False]}
            else:
                cut = nearest(x, o["x"][0], o["z"][0])
                if cut[1] < 1.5:
                    hi, shared = cut[0], shared | both
                    pairs.append((("own", x["id"]), i))
                    lines[i] = o | {"endsAtOldSquare": [False, o["endsAtOldSquare"][1]]}
        if shared:
            off[x["id"]] = lo
            ends = [x["endsAtOldSquare"][0] and lo == 0, x["endsAtOldSquare"][1] and hi == x["length"]]
            print(f"  {x['ref']}: line {x['id']} of the further part closes a gap: its first {lo:.0f} m and last {x['length'] - hi:.0f} m lie on earlier lines and go")
            x = shorter(x, lo, hi) | {"endsAtOldSquare": ends, "ways": [w for w in x["ways"] if w["id"] not in shared]}
        out.append(x)
    less = lambda i, at: round(max(0.0, at - off.get(i, 0)), 1)  # noqa: E731
    a = a | {"lines": out, "laneJoins": [j | {"at": less(j["trunk"], j["at"])} for j in a["laneJoins"]],
             "meets": [m | {"lines": [e | {"at": less(e["line"], e["at"])} for e in m["lines"]]} for m in a["meets"]]}
    notes = notes | {k: [w | {q: less(w["line"], v) for q, v in w.items() if q in ALONG and v is not None} for w in notes.get(k, [])] for k in ("works", "closed")}
    return a, notes, pairs


def known(a, lines):
    """{line of a further part: the line that is here already}: a carriageway by its ways, a slip road only when all of it lies on the other."""
    here = {}
    for i, l in lines.items():
        if l["kind"] in FAST:
            for w in l["ways"]:
                here.setdefault((l["kind"], w["id"]), []).append(i)
    same = {}
    for l in a["lines"]:
        if l["kind"] == "main":
            i = next((here["main", w["id"]][-1] for w in l["ways"] if ("main", w["id"]) in here), None)
        else:
            i = next((i for i in dict.fromkeys(i for w in l["ways"] for i in here.get((l["kind"], w["id"]), [])) if off_course(lines[i], l)[0] < 1.5), None)
        if i is not None:
            same[l["id"]] = i
    return same


def adopt(a, notes, lines, shift):
    """(Alignment, notes): an alignment and the roadworks and closures of another solution in the numbers of this one: a carriageway or slip road that is here already is this one's line."""
    same = known(a, lines)
    own = {l["id"]: l for l in a["lines"]}

    def place(i, at):
        if i not in same:
            return i + shift, at
        l, k = own[i], min(len(own[i]["x"]) - 1, round(at / own[i]["step"]))
        s, beside = nearest(lines[same[i]], l["x"][k], l["z"][k])
        if beside > 1:
            raise SystemExit(f"line {i} of the further part lies {beside:.1f} m beside line {same[i]}: it was not baked with --pin on this alignment")
        return same[i], round(s + at - k * l["step"], 1)

    joins = []
    for j in a["laneJoins"]:
        t, at = place(j["trunk"], j["at"])
        joins.append(j | {"trunk": t, "at": at, "branch": place(j["branch"], 0)[0]})
    meets = [m | {"lines": [dict(zip(("line", "at"), place(e["line"], e["at"]))) for e in m["lines"]]} for m in a["meets"]]
    lay = {k: [w | {"line": place(w["line"], 0)[0]} | {q: place(w["line"], v)[1] for q, v in w.items() if q in ALONG} for w in notes.get(k, [])] for k in ("works", "closed")}
    a = a | {"lines": [l | {"id": l["id"] + shift} for l in a["lines"] if l["id"] not in same], "laneJoins": joins, "meets": meets}
    return a, lay | {"opened": notes.get("opened", [])}


def condense(paths, further=()):
    lines, joins, meets, works, closed, runs_on = {}, {}, {}, {}, {}, []
    for n, path in enumerate([*paths, *further]):
        a = json.loads(Path(path).read_text())
        notes = Path(path).parent / "roadside-lines.json"  # roadworks close the right lane (tools/bake/motorway/roadside/works.py)
        notes = json.loads(notes.read_text()) if notes.exists() else {}
        if n >= len(paths):
            a, notes, pairs = gaps(a, notes, lines)
            shift = 100000 * (n - len(paths) + 1)
            runs_on += [tuple(p[1] + shift if isinstance(p, tuple) else p for p in q) for q in pairs]
            also = known(a, lines)
            for x in a["lines"]:
                i = also.get(x["id"])
                if i is None or max(beside := off_course(lines[i], x)) < 0.3:
                    continue
                if beside[0] > 20:
                    raise SystemExit(f"line {x['id']} of the further part lies {beside[0]:.0f} m beside line {i}: it was not baked with --pin on this alignment")
                print(f"  line {i} ({x['ref']}) takes the course of the further part over {x['length']:.0f} m: up to {beside[0]:.1f} m beside it, {beside[1]:.1f} m above or below")
                lines[i], move = splice(lines[i], x)
                for j in joins.values():
                    if j["trunk"] == i:
                        j["at"] = move(j["at"])
                for m in meets.values():
                    for k in [k for k in m if k[0] == i]:
                        m[k] = move(m[k])
                for w in (*works.values(), *closed.values()):
                    if w["line"] == i:
                        w.update({k: move(v) for k, v in w.items() if k in ALONG and v is not None})
            a, notes = adopt(a, notes, lines, shift)
            for i, at, *place in notes["opened"]:  # a closure of an earlier part, opened again (roadside/reopen.py)
                if place:  # the numbers are those of the part it was closed in; the place holds in all of them
                    i = min(lines, key=lambda k: nearest(lines[k], *place)[1])
                    at = nearest(lines[i], *place)[0]
                closed = {k: w for k, w in closed.items() if not (w["line"] == i and abs(w["at"] - at) < 60)}
        for l in a["lines"]:
            if l["kind"] in FAST:
                if l["id"] in lines and abs(lines[l["id"]]["length"] - l["length"]) > 0.2:
                    raise SystemExit(f"line {l['id']} differs in {path}: the stretches are not of one solution")
                lines[l["id"]] = l
        for w in notes.get("works", []):
            works[w["line"], w["from"]] = w
        for w in notes.get("closed", []):  # and the closures at the edge of the world all lanes (closed.py there)
            closed[w["line"], w["from"]] = w
        for j in a["laneJoins"]:
            joins[j["node"], j["what"], j["trunk"], j["branch"]] = j
        for m in a["meets"]:
            meets.setdefault(m["node"], {}).update({(e["line"], e["at"] > 1): e["at"] for e in m["lines"]})
    joins = [j for j in joins.values() if j["trunk"] in lines and j["branch"] in lines]
    # a slip road that simply goes on as another line, which the alignment does not call a junction
    named = {(j["trunk"], j["branch"]) for j in joins} | {(j["branch"], j["trunk"]) for j in joins}
    follows = []
    for m in meets.values():
        here = [(i, at) for (i, _), at in m.items() if i in lines]
        inn = [i for i, at in here if at >= lines[i]["length"] - 1]
        out = [i for i, at in here if at <= 1]
        follows += [(i, j) for i in inn for j in out if i != j and len(inn) == len(out) == 1 and (i, j) not in named]
    follows += [q for q in runs_on if q not in follows]
    # what does not hang together with a motorway is left out: slip roads of streets
    reach = {i for i, l in lines.items() if l["kind"] == "main"}
    grown = True
    while grown:
        more = {q for j in joins for p, q in ((j["trunk"], j["branch"]), (j["branch"], j["trunk"])) if p in reach} | {q for f in follows for p, q in (f, f[::-1]) if p in reach}
        more -= reach
        grown = bool(more)
        reach |= more
    ids = {i: k for k, i in enumerate(sorted(reach))}

    table = {}
    for i in ids:
        l = lines[i]
        marks = [j["at"] for j in joins if j["trunk"] == i]
        lo, rows = 0, [[0.0, 0, l["lanes"][0]]]
        hi = l["lanes"][0]
        for c in sorted(l["laneChanges"], key=lambda c: c["at"]):
            d = c["to"] - c["from"]
            if c["side"] == "left":
                lo -= d
            else:
                hi += d
            at = min(marks, key=lambda m: abs(m - c["at"]), default=c["at"])
            at = at if abs(at - c["at"]) < SAME else c["at"]
            if at == rows[-1][0]:
                rows[-1][1:] = [lo, hi]
            else:
                rows.append([at, lo, hi])
        for w in works.values():
            if w["line"] != i:
                continue
            a, b = w["taperFrom"] + 30, w["openAt"]
            before = [r for r in rows if r[0] <= a][-1]
            last = [r for r in rows if r[0] <= b][-1]
            inside = [[r[0], r[1], r[2] - 1] for r in rows if a < r[0] < b]
            rows = [r for r in rows if r[0] <= a] + [[a, before[1], before[2] - 1], *inside, [b, *last[1:]]] + [r for r in rows if r[0] > b]
        table[i] = rows

    def section(i, at):
        rows = table[i]
        return rows[bisect.bisect_right([r[0] for r in rows], at) - 1]

    ways = []
    for j in joins:
        if j["trunk"] not in ids:
            continue
        t, b, at, L = j["trunk"], j["branch"], j["at"], lines[j["branch"]]["length"]
        out = j["what"] in ("leaves", "split")
        trunk = section(t, at - 0.5 if out else at + 0.05)
        branch = table[b][0] if out else table[b][-1]
        first, n = j["trunkLanes"][0], min(j["trunkLanes"][1] - j["trunkLanes"][0], j["branchLanes"][1] - j["branchLanes"][0]) + 1
        for k in range(n):
            q, p = trunk[1] + first - 1 + k, branch[1] + j["branchLanes"][0] - 1 + k
            if not (trunk[1] <= q < trunk[2] and branch[1] <= p < branch[2]):
                print(f"  {j['what']} of {b} at {t}/{at}: lane {first + k} is not there")
                continue
            ways.append([ids[t], round(at, 1), q, ids[b], 0, p] if out else [ids[b], round(L, 1), p, ids[t], round(at, 1), q])

    for i, j in follows:
        if i in ids:
            a, b = table[i][-1], table[j][0]
            ways += [[ids[i], round(lines[i]["length"], 1), a[1] + k, ids[j], 0, b[1] + k] for k in range(min(a[2] - a[1], b[2] - b[1]))]
    ends = {(w[0], w[1]) for w in ways}
    for i in ids:
        if not any(a == ids[i] and at >= lines[i]["length"] - 1 for a, at in ends) and not lines[i]["endsAtOldSquare"][1]:
            print(f"  {lines[i]['kind']} {i} ({lines[i]['ref']}) ends in the open at {lines[i]['x'][-1]:.0f}, {lines[i]['z'][-1]:.0f}: its traffic ends there")

    out = []
    for i in ids:
        l = lines[i]
        step, n = l["step"], len(l["x"])
        # lane 0's middle, from the drawn left edge; evened out, for the edge swings where the count of lanes jumps
        rows, limits = table[i], l["limits"]
        zero = soft([-l["laneLeft"][k] + (0.5 - section(i, k * step)[1]) * l["laneWidth"][k] for k in range(n)], step)
        width = soft(l["laneWidth"], step)
        cuts = []
        sites = [w for w in (*works.values(), *closed.values()) if w["line"] == i and "limit" in w]
        for at in sorted({r[0] for r in rows} | {round(q["from"], 1) for q in limits} | {max(0.0, w[k]) for w in sites for k in ("limitFrom", "limitTo")}):
            if at >= l["length"] - 1 and at > 0:
                continue
            r = section(i, at)
            q = [q["limit"] for q in limits if q["from"] <= at + 0.06] or [None]
            own = [w["limit"] for w in sites if w["limitFrom"] <= at + 0.06 < w["limitTo"]]
            row = [round(at, 1), r[1], r[2], own[-1] if own else number(q[-1])]
            if not cuts or cuts[-1][1:] != row[1:]:
                cuts.append(row)
        # carriageways bend gently: every second point is enough
        every = 2 if l["kind"] == "main" else 1
        keep = list(range(0, n, every))
        cut = (n - 1) % every
        # the last piece is as long as the others, so the points are spread anew when it does not come out even
        if cut:
            m = len(keep)
            pos = [k * (n - 1) / (m - 1) for k in range(m)] if m > 1 else [0, n - 1]
        else:
            pos = keep
        def pick(v):
            r = []
            for u in pos:
                a = min(int(u), n - 2)
                r.append(v[a] + (v[a + 1] - v[a]) * (u - a))
            return r
        out.append({"kind": l["kind"], "ref": l["ref"], "length": l["length"], "step": round(l["length"] / (len(pos) - 1), 5),
                    **{k: pack(pick(v)) for k, v in (("x", l["x"]), ("z", l["z"]), ("y", l["y"]), ("zero", zero), ("width", width))},
                    "lanes": cuts, "open": l["endsAtOldSquare"]})
    shut = [[ids[w["line"]], *((w["from"], w["edge"]) if w["way"] == "out" else (w["edge"], w["to"]))] for w in closed.values() if w["line"] in ids]
    return {"version": 2, "credit": "© OpenStreetMap contributors, ODbL 1.0", "of": list(ids), "lines": out, "ways": ways, **({"closed": shut} if shut else {})}


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("alignment", nargs="+")
    p.add_argument("--beside", action="append", default=[])
    p.add_argument("--out", required=True)
    p.add_argument("--list", action="store_true")
    o = p.parse_args()
    net = condense(o.alignment, o.beside)
    Path(o.out).write_text(json.dumps(net, ensure_ascii=False, separators=(",", ":")))
    if o.list:
        for i, l in enumerate(net["lines"]):
            print(i, l["kind"], l["ref"], round(l["length"]), l["lanes"])
        print("ways", *net["ways"], sep="\n  ")
    print(f"{len(net['lines'])} lines, {sum(l['length'] for l in net['lines']) / 1000:.0f} km, {len(net['ways'])} lanes that go on, {Path(o.out).stat().st_size / 1000:.0f} kB")

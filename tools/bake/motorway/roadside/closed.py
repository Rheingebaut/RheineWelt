"""Motorway roadside: where the built world ends. A carriageway that leads out of it is announced and closed across all lanes, one that
comes in is closed at the very edge, so that nobody gets there against the traffic."""
import json

import numpy as np

import faces as fa
import traffic as tr

T = 500
BEFORE, LEAST = 275.0, 25.0  # metres from the closure to the edge: wished, and at least
EDGE = 20.0  # the same where a road comes in
AROUND = (-16.0, 8.0)  # metres before and behind the closure, for the one who comes, in which its things stand: `space.py` leaves them out there
STEP = 5.0
HIGH, WIDE = 1.0, 2.0  # the barrier, and the length of one of its pieces


def squares(files):
    """The squares other worlds have, from their manifest.json."""
    return {t["id"] for f in files for t in json.loads(f.read_text())["tiles"]}


def find(R, others):
    """→ R.closed, in the order of the lines. `others`: squares beside this stretch where the road goes on."""
    have, W = set(R.w.squares) | others, R.w
    joins = {}
    for m in W.a["meets"]:
        at = {v["line"]: v["at"] for v in m["lines"] if v["line"] in W.lines}
        for i, s in at.items():
            if any(j != i and W.lines[j].fast for j in at):
                joins.setdefault(i, []).append(s)
    for l in W.paved:
        if not l.fast:
            continue
        s = np.append(np.arange(0, l.L, STEP), l.L)
        # a line that stops on the edge itself has no point beyond it: one more, straight on, at either end
        q = np.concatenate([[l.at(0.0) - l.dir(0.0) * 20], l.at(s), [l.at(l.L) + l.dir(l.L) * 20]])
        inside = np.array([f"{int(x // T)}_{int(z // T)}" in have for x, z in q])
        s = np.concatenate([[0.0], s, [l.L]])
        for k in np.flatnonzero(inside[1:] != inside[:-1]):
            out = bool(inside[k])
            edge = float(s[k] if out else s[k + 1])
            if out:
                last = max([v for v in joins.get(l.id, []) if edge - 1500 < v < edge - LEAST and v > 1], default=None)
                tries = np.arange(max(edge - BEFORE, 0.0 if last is None else last + 20, 20.0), edge - LEAST + 1, 5.0)
            else:
                tries = np.arange(edge + EDGE, min(edge + 200, l.L - 20), 5.0)
            at = next((float(v) for v in tries if clear(W, l, v, out)), None)
            x, z = l.at(edge).round().astype(int).tolist()
            if at is None:
                R.notes.append(f"NO CLOSURE at the edge of the world: line {l.id} ({l.kind}, {l.ref}) at {edge:.0f} m, {x}, {z}, {'out' if out else 'in'}")
                continue
            c = {"line": l.id, "way": "out" if out else "in", "at": round(at, 1), "edge": round(edge, 1), "from": round(at + min(around(out)), 1), "to": round(at + max(around(out)), 1), "x": x, "z": z}
            if out and l.kind == "main":
                c |= {"limit": 60, "limitFrom": round(max(0.0, at - 200), 1), "limitTo": round(edge, 1)}
            R.closed.append(c)


def around(out):
    return AROUND if out else [-v for v in AROUND]


def clear(W, l, s, out):
    """Is all of the closure inside the stretch and none of it on another road, such as a slip road that is still beside this one?"""
    off = np.arange(-float(l.v("left", s)) - 0.5, float(l.v("right", s)) + 1.0, 0.8)
    for a in (*around(out), 0.0):
        if not 0 <= s + a <= l.L:
            return False
        q = l.at(np.full(len(off), s + a), off)
        if any(W.square(p) is None for p in q) or (W.room(q, np.full(len(q), float(l.v("y", s + a))), (l.id,)) < 0.3).any():
            return False
    return True


def build(R):
    for c in R.closed:
        l, at = R.w.lines[c["line"]], c["at"]
        if "limit" in c:
            announce(R, l, at)
        face(R, l, at, c["way"] == "out")
        for sign in (-1, 1):  # no way round it
            R.need[l.id, sign].append((at - 70, at + 25))


def announce(R, l, at):
    """The end 800 and 400 m before, the limits between them. In a tunnel there is no room for a sign: it stands before the tunnel."""
    near = (0, -10, 10, -20, 20, -35, 35, -50, 50, -80, -110, -150, -200)
    f = min(1.0, (at - 30) / 800)
    for d in (800, 400):
        m = int(round(d * f, -2)) or 50
        R.board(l, at - d * f, f"road closed {m}", lambda m=m: fa.road_closed(m), f"road closed {m} m", tries=near)
    held = next((i["limit"] for i in l.d.get("limits", []) if i["from"] <= at - 700 * f <= i["to"]), None)
    for v, d in ((100, 700), (80, 500), (60, 200)):
        if not isinstance(held, (int, float)) or held > v:
            tr.put(R, l, at - d * f, f"limit {v}", lambda v=v: fa.limit(v), f"limit {v} (road closed)", tries=near)


def face(R, l, s, out):
    """Barrier pieces from edge to edge, striped boards and lit crosses for the one who comes."""
    way = 1 if out else -1
    a, b = -float(l.v("left", s)) - 0.4, float(l.v("right", s)) + 0.4
    n = max(1, int(np.ceil((b - a) / WIDE)))
    half, d, y = (b - a) / n / 2, l.dir(s), float(l.v("y", s))
    across = np.array([-d[1], d[0]])
    for i in range(n):
        R.soup.box("rail_white" if i % 2 else "works_yellow", l.at(s, a + (2 * i + 1) * half), across, (half, 0.3), y - 0.3, y + HIGH)
    R.atlas.add("works beacon", fa.works_beacon)
    s1 = s - way * 10
    d1, y1 = l.dir(s1) * way, float(l.v("y", s1))
    for o in np.linspace(a + 0.6, b - 0.6, max(2, int((b - a) / 1.8))):
        R.signs.append({"at": l.at(s1, o), "y": y1, "r": float(np.arctan2(d1[0], d1[1])), "light": True, "posts": [[0.0, 0.3, 0.05]], "key": "works beacon", "low": 0.12, "what": "works beacon", "line": l.id, "s": float(s1)})
    s2 = s + way * 3.5  # behind the barrier, over which one sees them
    d2, y2 = l.dir(s2) * way, float(l.v("y", s2))
    for o in ((a + b) / 2,) if b - a < 9 else (a + (b - a) * 0.27, a + (b - a) * 0.73):
        c = l.at(s2, float(o))
        R.arrows.append([round(float(c[0]), 2), round(y2 + 2.05, 2), round(float(c[1]), 2), round(float(np.arctan2(d2[0], d2[1])), 3), 1])
        R.soup.box("works_yellow", c + d2 * 1.3, d2, (1.1, 0.8), y2 + 0.35, y2 + 0.75)
        R.soup.box("bearing", c + d2 * 1.3, d2, (0.35, 0.95), y2, y2 + 0.55, solid=False)
        R.soup.box("galvanised", c + d2 * 0.3, d2, (0.05, 0.05), y2 + 0.5, y2 + 1.4, solid=False)

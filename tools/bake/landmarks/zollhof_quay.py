"""Quay of the old harbour basin at the Zollhof, state of 2005: upright stone wall with kerb, railing and ladders, and the floating jetties
of the marina with a gangway. The terrain model knows heights every 2 m only and turns an upright wall into teeth; river_bank.py --quay
moves its slope behind this wall."""
import numpy as np
from geom import Frame, box, lin, shade, tube
from quays import BRIDGE, FACE, JETTIES, WATER, ZOLLHOF
from schloss import Ctx
from shapely.geometry import LineString, Point

ANCHOR = (-7640.0, 0.0, -7286.0)
STONE, KERB, STEEL, PLANK, FLOAT, PILE = lin("#6F6A62"), lin("#9A968D"), lin("#5C6266"), lin("#8B8374"), lin("#5B5E60"), lin("#474B4D")
BACK = 5.2  # width of the slab that covers the slope of the ground
LIE = -5.0  # the walk along the wall floats here, measured from the map's line
RAMP = (-7520.0, 14.0)  # gangway: x of its upper end on the lower quay, length
NOTES = {"farDistance": 700}


def mitred(line, d):
    """The line moved d to the right of its direction, corners kept."""
    p = np.array(line, float)
    u = np.diff(p, axis=0)
    u /= np.linalg.norm(u, axis=1)[:, None]
    n = np.c_[-u[:, 1], u[:, 0]]
    m = np.vstack([n[:1], [(a + b) / (1 + a @ b) for a, b in zip(n, n[1:])], n[-1:]])
    return p + m * d


def strip(m, mat, a, b, y, col):
    """Level band between two lines of the same number of points."""
    for i in range(len(a) - 1):
        t = [(a[i][0], y, a[i][1]), (b[i][0], y, b[i][1]), (b[i + 1][0], y, b[i + 1][1]), (a[i + 1][0], y, a[i + 1][1])]
        t = [np.array(v, float) for v in t]
        t = t if np.cross(t[1] - t[0], t[2] - t[0])[1] > 0 else t[::-1]
        m.add(mat, [t[0], t[1], t[2], t[0], t[2], t[3]], col)


def ramp_line(top):
    p = np.array(ZOLLHOF[1][1])
    u = (p[1] - p[0]) / np.linalg.norm(p[1] - p[0])
    a = p[0] + u * (RAMP[0] - p[0][0]) / u[0]
    return a, u, np.array([-u[1], u[0]])


def wall(cx, top, line, far, rng, gaps):
    m = cx.m
    face, back = mitred(line, FACE), mitred(line, FACE + BACK)
    strip(m, "stone", face, back, top + .03, shade(KERB, .93))
    cx.solid(LineString(mitred(line, FACE + BACK / 2)).buffer(BACK / 2, cap_style=2, join_style=2), WATER - 2, top + .03)
    for a, b in zip(face, face[1:]):
        f, L = Frame.edge(b, a, 0)  # seen from the water
        if far:
            box(m, "stone", f, 0, L, WATER - .6, top - .3, -.3, 0, STONE, "flr")
            box(m, "stone", f, 0, L, top - .3, top + .16, -.45, .08, KERB, "flrbtd")
            continue
        box(m, "stone", f, 0, L, WATER - .6, WATER + .55, -.3, 0, shade(STONE, .5), "flr")  # what the river wets
        n, rows = max(1, round(L / 2.4)), max(2, round((top - WATER - .85) / .62))
        y = np.linspace(WATER + .55, top - .3, rows + 1)
        for r in range(rows):
            k = np.clip((np.arange(n + 1) + (r % 2) * .5) * L / n, 0, L)
            k[0] = 0
            for t0, t1 in zip(k, k[1:]):
                box(m, "stone", f, t0, t1, y[r], y[r + 1], -.3, 0, shade(STONE, rng.uniform(.82, 1.08) * (.8 if r == 0 else 1)), "f")
        box(m, "stone", f, 0, L, top - .3, top + .16, -.45, .08, KERB, "flrbtd")
        for t in np.arange(9, L - 4, 27):  # ladders in the wall
            for s in (-.22, .22):
                box(m, "trim", f, t + s - .03, t + s + .03, WATER - .4, top + .1, .04, .1, STEEL, "flr")
            for h in np.arange(WATER + .1, top, .3):
                box(m, "trim", f, t - .2, t + .2, h - .015, h + .015, .05, .09, STEEL, "ftd")
    rail = LineString(mitred(line, FACE + .3))
    for g in gaps:
        rail = rail.difference(Point(g[:2]).buffer(g[2]))
    for part in getattr(rail, "geoms", [rail]):
        q = np.array(part.coords)
        for h, r in ((1.1, .03), (.6, .018)) if far else ((1.1, .028), (.82, .014), (.57, .014), (.32, .014)):
            tube(m, "trim", [(x, top + h, z) for x, z in q], r, STEEL, 3 if far else 5, caps=False)
        for d in np.arange(0, part.length, 6 if far else 2):
            p = part.interpolate(d)
            tube(m, "trim", [(p.x, top, p.y), (p.x, top + 1.1, p.y)], .028, STEEL, 3 if far else 5, caps=False)
        cx.solid(part.buffer(.06, cap_style=2), top, top + 1.1, top=False)


def raft(cx, a, b, w, far):
    """Floating walk from a to b."""
    f, L = Frame.edge(a, b, 0)
    if L < .5:
        return
    m, y = cx.m, WATER + .5
    box(m, "trim", f, 0, L, WATER - .15, y - .12, -w / 2 + .12, w / 2 - .12, FLOAT, "flrb")
    if far:
        box(m, "trim", f, 0, L, y - .12, y, -w / 2, w / 2, PLANK, "flrbt")
    else:
        n = max(1, round(L / .6))
        for i in range(n):
            box(m, "trim", f, i * L / n, (i + 1) * L / n - .015, y - .12, y, -w / 2, w / 2, shade(PLANK, (.92, 1.04, .98)[i % 3]), "flrbt")
    cx.solid(LineString([a, b]).buffer(w / 2, cap_style=2), WATER - .3, y)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m, rng = cx.m, np.random.default_rng(1896)
    m.group, m.eave, m.base = "quay", 37, WATER
    a, u, n = ramp_line(ZOLLHOF[1][0])
    head = a + n * (FACE + .3)
    for top, line in ZOLLHOF:
        wall(cx, top, line, far, rng, [(*BRIDGE, 3.6), (*(head + u * .9), .9)])
    (hi, up), (lo, _) = ZOLLHOF  # the step between the two heights
    f, L = Frame.edge(mitred(up, FACE)[-1], mitred(up, FACE + BACK)[-1], 0)
    for s in (f, Frame(f(L, 0, 0), -f.t)):
        box(m, "stone", s, 0, L, lo, hi + .03, -.02, .0, STONE, "f")
    # the walk along the wall, from the first jetty to the last
    run = LineString(mitred([*up[:-1], *ZOLLHOF[1][1]], LIE))
    s0, s1 = (run.project(Point(j[0][-1])) for j in (JETTIES[0], JETTIES[-1]))
    d = np.linspace(s0 - 6, s1 + 4, 2 + int((s1 - s0) / 12))
    p = [np.array(run.interpolate(v).coords[0]) for v in d]
    for q, r in zip(p, p[1:]):
        raft(cx, q, r, 1.9, far)
    piles = [run.interpolate(v).coords[0] for v in d[::2]]
    for spine, fingers in JETTIES:
        end = np.array(run.interpolate(run.project(Point(spine[-1]))).coords[0])
        q = [np.array(v, float) for v in spine]
        while len(q) > 1 and np.linalg.norm(q[-1] - q[0]) > np.linalg.norm(end - q[0]) - 1:
            q.pop()
        q.append(end)
        for v, w in zip(q, q[1:]):
            raft(cx, v, w, 1.9, far)
        for v, w in fingers:
            raft(cx, np.array(v, float), np.array(w, float), 1.0, far)
            piles += [v, w]
        piles.append(spine[0])
    for x, z in piles:
        tube(m, "trim", [(x + 1.05, WATER - 1, z), (x + 1.05, WATER + 3.2, z)], .14, PILE, 5 if far else 9)
        cx.solid(Point(x + 1.05, z).buffer(.14, 2), WATER - 1, WATER + 3.2)
    # gangway from the lower quay down to the walk
    top, foot, w = lo + .03, WATER + .5, .7
    g = lambda s, h, k: np.array([*(a + u * s + n * (FACE - .85 + k)), 0])[[0, 2, 1]] + (0, h, 0)  # noqa: E731
    at = lambda s: top + (foot - top) * np.clip((s - 1.8) / RAMP[1], 0, 1)  # noqa: E731
    line = [0, 1.8, 1.8 + RAMP[1], RAMP[1] + 4.4]
    T = []
    for s, t in zip(line, line[1:]):
        for y, c in ((0, PLANK), (-.14, shade(STEEL, .7))):
            q = [g(s, at(s) + y, -w), g(t, at(t) + y, -w), g(t, at(t) + y, w), g(s, at(s) + y, w)]
            q = q if (np.cross(q[1] - q[0], q[2] - q[0])[1] > 0) == (y == 0) else q[::-1]
            q = np.array([q[0], q[1], q[2], q[0], q[2], q[3]]).reshape(2, 3, 3)
            m.add("trim", q, c)
            T += [q] if y == 0 else []
        for k in (-w, w):
            if k > 0 and s == 0:
                continue  # open towards the quay
            if k < 0 and t == line[-1]:
                continue  # and towards the walk
            for h, r in ((1.0, .025), (.5, .015), (-.07, .06)):
                tube(m, "trim", [g(s, at(s) + h, k), g(t, at(t) + h, k)], r, STEEL, 3 if far else 5)
            for v in np.linspace(s, t, 2 + int((t - s) / 1.8)):
                tube(m, "trim", [g(v, at(v), k), g(v, at(v) + 1.0, k)], .02, STEEL, 3 if far else 5)
            q = [g(s, at(s), k), g(t, at(t), k), g(t, at(t) + 1, k), g(s, at(s) + 1, k)]
            T.append(np.array([q[0], q[1], q[2], q[0], q[2], q[3]]).reshape(2, 3, 3))
    e = [g(line[-2], foot, w), g(line[-1], foot, w), g(line[-1], foot, -w - .9), g(line[-2], foot, -w - .9)]  # landing on the walk
    e = e if np.cross(e[1] - e[0], e[2] - e[0])[1] > 0 else e[::-1]
    e = np.array([e[0], e[1], e[2], e[0], e[2], e[3]]).reshape(2, 3, 3) + (0, .004, 0)
    m.add("trim", e, PLANK)
    cx.col += [t for t in (*T, e)]
    return cx


CREDITS = """Quay wall and jetties of the harbour basin at the Zollhof, state of 2005. Own model, built in code (tools/bake/landmarks/zollhof_quay.py).
Lines: OpenStreetMap contributors, ODbL. Heights: terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
"""

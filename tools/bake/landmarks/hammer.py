"""Hammer Eisenbahnbrücke (1987): the steel arch of 250 m over the river, its two ribs leaning towards each other, hangers down to the truss
that carries the two middle tracks and runs on over the next span, the girder below and the piers. Tracks and deck belong to
tools/bake/full_area/decks.py; that tool took the truss for the track, level_deck.py puts it right. The truss has no solid shape:
trains take the height of the track from the topmost solid."""
import numpy as np
from geom import lin, shade
from pylons import frame, pier
from schloss import Ctx

U = np.array([.95991, -.28029])  # along the bridge towards Düsseldorf
START = np.array([-10000.0, -6320.0])  # distances below count from here
S0, S1, S2 = 293.0, 425.0, 675.0  # piers: end of the truss, west and east foot of the arch
MIDDLE = 550.0
MID = START + U * MIDDLE
ANCHOR = (float(MID[0]), 0.0, float(MID[1]))
STEEL, EDGE, STONE = lin("#5E6A6C"), lin("#C9CCC8"), lin("#94866F")
HEIGHTS = [(275, 46.25), (300, 46.45), (350, 46.8), (400, 47.1), (450, 47.2), (500, 47.2), (550, 47.1), (600, 46.9), (650, 46.6), (700, 46.2)]
track = lambda s: float(np.interp(s, *zip(*HEIGHTS)))  # noqa: E731
TRUSS, CHORD = 5.0, 11.4  # half distance of its two walls; upper edge above the track
PANELS = 25
rise = lambda s: 91.8 - .00297 * (s - MIDDLE) ** 2  # noqa: E731   upper edge of the arch: surface model
lean = lambda y: 12.7 - (y - 46) * .172  # noqa: E731   half distance of the two ribs


def beam(cx, a, b, deep, wide, col):
    """Box beam from a to b (world points): deep = upright size, wide = across the bridge."""
    d = (b - a) / np.linalg.norm(b - a)
    side = np.array([-U[1], 0, U[0]])
    side = side - d * (side @ d)
    side /= np.linalg.norm(side)
    up = np.cross(d, side)
    up = up if up[1] >= 0 else -up
    r = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    A, B = ([p + side * i * wide / 2 + up * j * deep / 2 for i, j in r] for p in (a, b))
    c = (a + b) / 2
    for i in range(4):
        j = (i + 1) % 4
        t = [A[i], A[j], B[j], A[i], B[j], B[i]]
        if np.cross(t[1] - t[0], t[2] - t[0]) @ ((A[i] + A[j]) / 2 + (b - a) / 2 - c) < 0:
            t = t[::-1]
        cx.m.add("trim", t, shade(col, (.7, 1, .95, 1)[i]))


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "arch", 92, 28
    f = frame(START, U)
    at = lambda s, y, n: f(s, y, n)  # noqa: E731
    # ribs of the arch, 1.9 m deep, and the struts between them
    s = np.linspace(S1, S2, 13 if far else 41)
    for side in (-1, 1):
        for a, b in zip(s, s[1:]):
            ya, yb = max(rise(a) - 1, 44.5), max(rise(b) - 1, 44.5)
            beam(cx, at(a, ya, side * lean(ya)), at(b, yb, side * lean(yb)), 2.4, 1.3, STEEL)
    if not far:
        for v in np.linspace(S1 + 46, S2 - 46, 12):
            y = rise(v) - 1.2
            beam(cx, at(v, y, -lean(y)), at(v, y, lean(y)), .9, .9, shade(STEEL, .9))
    # truss: chord, slanting posts, hangers from the arch to each upper node
    node = np.linspace(S0, S2, (PANELS if not far else 13) + 1)
    top = [(a + b) / 2 for a, b in zip(node, node[1:])]
    for side in (-1, 1):
        n = side * TRUSS
        for i, v in enumerate(top):
            y0, y1 = track(v), track(v) + CHORD
            for w in (node[i], node[i + 1]):
                beam(cx, at(w, track(w) - .2, n), at(v, y1 - .8, n), .95, .7, shade(STEEL, .95))
            if i:
                beam(cx, at(top[i - 1], track(top[i - 1]) + CHORD - .75, n), at(v, y1 - .75, n), 1.5, .9, STEEL)
            ya = rise(v) - 2.2
            if S1 < v < S2 and ya > y1 + 1.5:
                beam(cx, at(v, y1, n), at(v, ya, side * lean(ya)), .3 if far else .16, .3 if far else .16, shade(STEEL, .8))
        a, b = node[0], node[-1]
        beam(cx, at(a, track(a) + .2, n), at(top[0], track(top[0]) + CHORD - .8, n), 1.1, .9, STEEL)
    if not far:
        for v in top:
            beam(cx, at(v, track(v) + CHORD - .7, -TRUSS), at(v, track(v) + CHORD - .7, TRUSS), .6, .6, shade(STEEL, .8))
    # girder under the four tracks with its light edge and the cantilevers
    g = np.linspace(S0, S2, 9 if far else 60)
    for i, (a, b) in enumerate(zip(g, g[1:])):
        ya, yb = track(a), track(b)
        for side in (-1, 1):
            for (o0, h0), (o1, h1), col in (((11.2, -.35), (11.2, -1.3), EDGE), ((11.2, -1.3), (7, -2.0), shade(STEEL, .5)), ((7, -2.0), (6.4, -4.4), shade(STEEL, .6))):
                q = [at(a, ya + h0, side * o0), at(b, yb + h0, side * o0), at(b, yb + h1, side * o1), at(a, ya + h1, side * o1)]
                want = f.n * side if o0 == o1 or h1 < -4 else np.array([0, -1.0, 0])
                q = q if np.cross(q[1] - q[0], q[2] - q[0]) @ want > 0 else q[::-1]
                m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], col)
        q = [at(a, ya - 4.4, -6.4), at(b, yb - 4.4, -6.4), at(b, yb - 4.4, 6.4), at(a, ya - 4.4, 6.4)]
        q = q if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0 else q[::-1]
        m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(STEEL, .4))
    for v, half, foot in ((S0, 2.2, 28), (S1, 4.2, 26), (S2, 3.2, 34)):
        pier(cx, frame(START + U * v, U), half, 13.4, foot, track(v) - 4.4, STONE, far, .97)
    return cx


NOTES = {"farDistance": 600, "skyline": True}
CREDITS = """Arch, truss, girder and piers of the Hammer Eisenbahnbrücke, state of 2005. Own model, built in code (tools/bake/landmarks/hammer.py).
Positions and heights: surface model nDOM50, terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape and colour after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/hammer-bruecke/CREDITS.txt); no photo is part of the model.
"""

"""Fleher Brücke (1979, A 46): the one concrete pylon like an upside-down Y, 149 m above the river, with seven bundles of cables to each
side in the middle between the carriageways, the box girder under the deck of the river span and its pier on the other bank.
The deck, its rails and the paths belong to tools/bake/full_area/decks.py; its thin posts leave the river with river_spans.py."""
import numpy as np
from city import RED, ball
from geom import box, lin, shade, tube
from pylons import frame
from schloss import Ctx
from shapely.geometry import Polygon

U = np.array([.1752, -.9845])  # along the bridge towards Neuss, over the river
MID = np.array([-6520.0, -3631.2])  # the pylon, in the middle of the deck
ANCHOR = (float(MID[0]), 0.0, float(MID[1]))
CONCRETE, STRIPE, CABLE, STEEL = lin("#A39A8B"), lin("#B07560"), lin("#C2515A"), lin("#8E9493")
FOOT, JOINT, TOP = 28.5, 108.2, 179.6  # heights above sea level: surface model
SPREAD = 34.5  # of a leg's middle from the middle of the deck, at the foot
RIVER = 368.0  # free span
# distance from the pylon, height on the pylon
MAIN = [(326, 171), (280, 161), (234, 151), (188, 140.5), (142, 129.5), (96, 118.5), (50, 109)]
BACK = [(-240, 171), (-216, 161), (-192, 151), (-168, 140.5), (-144, 129.5), (-120, 118.5), (-96, 109)]
DECK = [(-300, 48.5), (-240, 49), (-180, 49.4), (-90, 49.9), (0, 50.2), (90, 50.2), (180, 50.05), (240, 49.8), (300, 49.55), (360, 49.2), (400, 48.8)]
deck = lambda s: float(np.interp(s, *zip(*DECK)))  # noqa: E731


def leg(m, f, y0, c0, w0, d0, y1, c1, w1, d1, col, n=1):
    """Leaning or upright pier: middle (across) c, half sizes w across and d along, at the heights y0 and y1."""
    y = np.linspace(y0, y1, n + 1)
    at = lambda v, a, b: a + (b - a) * (v - y0) / (y1 - y0)  # noqa: E731
    ring = lambda v: f(np.array([-1, 1, 1, -1]) * at(v, d0, d1), v, at(v, c0, c1) + np.array([1, 1, -1, -1]) * at(v, w0, w1))  # noqa: E731
    for i in range(n):
        a, b = ring(y[i]), ring(y[i + 1])
        for k in range(4):
            j = (k + 1) % 4
            m.add("stone", [a[k], a[j], b[j], a[k], b[j], b[k]], shade(col, (1, .86)[k % 2] * (1 if i % 2 else .96)))
    return ring


def stripe(m, f, y0, c0, y1, c1, half, d0, d1):
    """The brick-red band down the middle of the two faces that look along the bridge."""
    for s in (-1, 1):
        q = [f(s * d, y, c + e) for d, y, c, e in ((d0, y0, c0, -half), (d0, y0, c0, half), (d1, y1, c1, half), (d1, y1, c1, -half))]
        q = q if s > 0 else q[::-1]
        if np.cross(q[1] - q[0], q[2] - q[0]) @ f.t * s < 0:
            q = q[::-1]
        m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], STRIPE)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "pylon", 180, 30
    f = frame(MID, U)
    join = 3.4  # half of the distance between the legs' middles where they meet
    for s in (-1, 1):
        leg(m, f, FOOT, s * SPREAD, 2.5, 3.6, JOINT, s * join, 3.0, 3.0, CONCRETE, 1 if far else 9)
        stripe(m, f, FOOT + 4, s * (SPREAD - 4 * (SPREAD - join) / (JOINT - FOOT)), JOINT, s * join, 1.0, 3.62, 3.03)
        leg(m, f, 26, s * (SPREAD + .3), 4.2, 5.6, 32.6, s * (SPREAD - .8), 3.4, 4.6, shade(CONCRETE, .9))
        # what a car or a boat can touch: the leg in pieces, each as wide as the leaning leg is there
        for y0, y1 in ((26, 40), (40, 52), (52, 66)):
            c = [s * (SPREAD - (y - FOOT) * (SPREAD - join) / (JOINT - FOOT)) for y in (max(y0, FOOT), y1)]
            a, b = min(c) - 2.6, max(c) + 2.6
            cx.solid(Polygon([p[[0, 2]] for p in f(np.array([-3.7, 3.7, 3.7, -3.7]), 0, np.array([a, a, b, b]))]), y0, y1, top=False)
    leg(m, f, JOINT, 0, 6.4, 3.0, JOINT + 9, 0, 3.9, 2.9, CONCRETE)
    leg(m, f, JOINT + 9, 0, 3.9, 2.9, TOP, 0, 3.0, 2.6, CONCRETE, 1 if far else 7)
    stripe(m, f, JOINT, 0, JOINT + 9, 0, 1.0, 3.03, 2.93)
    stripe(m, f, JOINT + 9, 0, TOP, 0, 1.0, 2.93, 2.63)
    q = f(np.array([-2.6, 2.6, 2.6, -2.6]), TOP, np.array([3, 3, -3, -3]))
    m.add("stone", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(CONCRETE, .8))
    tube(m, "trim", [f(0, TOP, 0), f(0, TOP + 17, 0)], .5 if far else .28, lin("#D8DAD8"), 4 if far else 6)
    ball(m, f(0, TOP + 17.4, 0), .9 if far else .4, lin("#8C3B30"), RED, 7.9, 6, 3)
    box(m, "stone", f, -2.6, 2.6, 45.6, 48.6, -SPREAD + 8, SPREAD - 8, shade(CONCRETE, .8), "flrbd")  # beam between the legs, under the deck
    for d, y in MAIN + BACK:
        thick = 3 if y == 171 else 2
        for i in (0,) if far else range(thick):
            o = 0 if far else (i - (thick - 1) / 2) * .55
            tube(m, "trim", [f(np.sign(d) * 2, y, o), f(d, deck(d), o)], .42 if far else .19, CABLE, 3 if far else 5, caps=False)
        if not far:
            box(m, "trim", f, d - 1.4, d + 1.4, deck(d) - .8, deck(d) + .7, -.95, .95, shade(STEEL, .8), "flrbt")
    # box girder of the river span and what carries it on the other bank
    s = np.linspace(0, RIVER, 5 if far else 38)
    lower = shade(STEEL, .8)
    for i, (a, b) in enumerate(zip(s, s[1:])):
        g = frame(MID + U * a, U)
        L, ya, yb = b - a, deck(a), deck(b)
        for side in (-1, 1):
            q = [g(0, ya - 1.0, side * 9), g(L, yb - 1.0, side * 9), g(L, yb - 4.3, side * 6.6), g(0, ya - 4.3, side * 6.6)]
            q = q if np.cross(q[1] - q[0], q[2] - q[0]) @ g.n * side > 0 else q[::-1]
            m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(lower, 1 if i % 2 else .95))
            # underside of the strip between carriageway and footpath, which decks.py draws from above only
            up = [d - float(np.interp(v, (0, 150, 300, RIVER), (.2, .4, .95, 1.0))) for d, v in ((ya, a), (yb, b))]
            q = [g(0, ya - 1.0, side * 9), g(L, yb - 1.0, side * 9), g(L, up[1], side * 17.6), g(0, up[0], side * 17.6)]
            q = q if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0 else q[::-1]
            m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(lower, .62))
            if not far:  # the slanting struts that carry the edges
                tube(m, "trim", [g(0, ya - 4.0, side * 6.8), g(0, ya - 1.1, side * 17.5)], .16, shade(lower, .8), 4, caps=False)
        q = [g(0, ya - 4.3, -6.6), g(L, yb - 4.3, -6.6), g(L, yb - 4.3, 6.6), g(0, ya - 4.3, 6.6)]
        q = q if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0 else q[::-1]
        m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(lower, .7))
    g = frame(MID + U * RIVER, U)
    top = deck(RIVER) - 4.3
    box(m, "stone", g, -1.8, 1.8, 30, top, -8, 8, shade(CONCRETE, .9), "flrbt")
    cx.solid(Polygon([p[[0, 2]] for p in g(np.array([-1.8, 1.8, 1.8, -1.8]), 0, np.array([-8, -8, 8, 8]))]), 30, top)
    return cx


NOTES = {"farDistance": 600, "skyline": True}
CREDITS = """Pylon, cables, river girder and pier of the Fleher Brücke, state of 2005. Own model, built in code (tools/bake/landmarks/fleher.py).
Positions and heights: surface model nDOM50, terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape and colour after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/fleher-bruecke/CREDITS.txt); no photo is part of the model.
"""

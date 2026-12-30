"""Music pavilion beside the Carsch-Haus: stone base, iron columns with a railing, a wide flared roof with a small raised one on top; and
round it the low walls, seats and tree tubs of the square, which the state's model only knows as blocks of three metres."""
import numpy as np
from city import WARM, revolve
from geom import Frame, box, flat, lathe, lin, railing, rect, rings_of, shade, skirt, tube
from schloss import Ctx
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

ID = "DENW20AL0000"
WALLS = {"DbHB": .85, "DbHz": .85, "DbHv": .85, "DbHw": .55, "DbHC": .4, "DbHx": .85, "DbHy": .85, "DbHp": .45, "DbHq": .8, "DbHr": .45, "DbHs": .8, "DbHt": .45, "DbHu": .8, "DbHn": .45, "DbHo": .8,
         "VwYc": .4, "VwYb": .4, "VwY9": .4, "VwYa": .4}
TUBS = {"VwYc", "VwYb", "VwY9", "VwYa"}
GONE = ("DbHN", "DbHO", "DbHA", "DbH4", "VwXH")
LOD2 = {"344_5677": [ID + k for k in WALLS]}
C = (-6266.0, -8226.2)
ANCHOR = (C[0], 0.0, C[1])
FLOOR, DECK, EAVE, TOP = 36.1, 37.85, 42.0, 45.7
IRON, ROOF, STONE, GRANITE, GOLD = lin("#22302B"), lin("#2B3431"), lin("#A8A294"), lin("#5F5E5C"), lin("#A58545")
A = np.radians(22.5 + 45 * np.arange(8))


def ring(r):
    return [(C[0] + r * np.cos(a), C[1] - r * np.sin(a)) for a in A]


def pavilion(cx, far):
    m = cx.m
    base = Polygon(ring(3.95))
    for r in rings_of(base):
        for a, b in zip(r, np.roll(r, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            rect(m, "stone", f, 0, L, FLOOR - 1, DECK, 0, STONE)
            box(m, "stone", f, -.05, L + .05, DECK - .22, DECK + .03, -.1, .16, shade(STONE, 1.08), "ftd")
            box(m, "stone", f, -.03, L + .03, FLOOR - 1, FLOOR + .3, 0, .1, shade(STONE, .85), "ft")
            if not far:
                rect(m, "trim", f, L / 2 - .4, L / 2 + .4, FLOOR + .65, FLOOR + 1.2, .02, IRON)
                for t in (.35, L - .35):
                    box(m, "stone", f, t - .22, t + .22, FLOOR + .3, DECK - .22, 0, .07, shade(STONE, 1.04), "flr")
    flat(m, "stone", base, DECK, shade(STONE, .8))
    for p in ring(3.55):
        lathe(m, "trim", (p[0], 0, p[1]), [(.16, DECK), (.13, DECK + .25), (.07, DECK + .35), (.065, 40.6), (.12, 40.75), (.07, 40.9), (.06, 41.9)], IRON, 6 if far else 8)
        if not far:  # brackets that open towards the roof
            q = np.array([p[0] - C[0], p[1] - C[1]]) / 3.55
            for d in (q, np.array([-q[1], q[0]]), np.array([q[1], -q[0]])):
                k = np.linspace(0, np.pi / 2, 5)
                pts = [np.array([p[0] + d[0] * 1.0 * (1 - np.cos(a)), 40.8 + 1.1 * np.sin(a), p[1] + d[1] * 1.0 * (1 - np.cos(a))]) for a in k]
                for u, v in zip(pts, pts[1:]):
                    tube(m, "trim", np.array([u, v]), .035, IRON, 4, False)
    e = ring(3.6)
    railing(m, [*e[0:8]], DECK, .95, IRON, .16, 1.4)  # open towards the east, where the stairs are
    c = (C[0], 0, C[1])
    n = 8
    lower = [(4.75, EAVE), (4.8, EAVE + .16), (4.55, EAVE + .28), (3.7, EAVE + .62), (2.9, EAVE + 1.1), (2.35, EAVE + 1.75)]
    upper = [(2.3, EAVE + 1.75), (2.3, EAVE + 2.25), (2.5, EAVE + 2.3), (2.45, EAVE + 2.45), (2.0, EAVE + 2.85), (1.2, EAVE + 3.1), (.9, EAVE + 3.15)]
    top = [(.9, EAVE + 3.15), (.85, EAVE + 3.3), (.6, EAVE + 3.4), (.01, EAVE + 3.42)]
    for prof, col in ((lower, ROOF), (upper, shade(ROOF, 1.1)), (top, IRON)):
        revolve(m, "slate", c, prof, n, col, 22.5, 382.5)
    flat(m, "trim", Polygon(ring(4.75)), EAVE, lin("#6B5F4C"), up=False)
    revolve(m, "glass", c, [(.35, EAVE - .02), (.01, EAVE - .1)], 8, lin("#E8D9B0"), hue=WARM, power=.8)
    if far:
        return
    for i in range(8):  # ribs of the roof, knobs along the eave, garland on top
        for (r0, y0), (r1, y1) in zip(lower[1:], lower[2:]):
            P = lambda r, y, a=A[i]: np.array([C[0] + r * np.cos(a), y + .02, C[1] - r * np.sin(a)])  # noqa: E731
            tube(m, "trim", np.array([P(r0, y0), P(r1, y1)]), .04, IRON, 4, False)
        a, b = np.array(ring(4.8)[i]), np.array(ring(4.8)[(i + 1) % 8])
        for q in np.linspace(.08, .92, 9):
            p = a + (b - a) * q
            lathe(m, "trim", (p[0], 0, p[1]), [(.01, EAVE - .1), (.05, EAVE - .04), (.05, EAVE + .02)], IRON, 5)
        p, q = np.array(ring(.7)[i]), np.array(ring(.7)[(i + 1) % 8])
        o = (p + q) / 2
        y = EAVE + 3.4
        if i % 2:
            tube(m, "trim", np.array([[p[0], y, p[1]], [o[0], y + .28, o[1]], [C[0], y + .32, C[1]]]), .05, GOLD, 5)


def stairs(cx, far):
    """Flight up to the deck on the east side, between two sloping cheeks."""
    m = cx.m
    f = Frame.edge(np.array([C[0] + 3.6, C[1] + .95]), np.array([C[0] + 3.6, C[1] - .95]), 0)[0]
    n, rise = 10, (DECK - FLOOR) / 10
    if not far:
        for i in range(n):
            box(m, "stone", f, 0, 1.9, FLOOR - .5, DECK - rise * i, 0, .3 * (i + 1), shade(STONE, .8 + .05 * (i % 2)), "ft")
    for t in (-.08, 1.98):
        g = f.at(t, 0, 0)
        for s in (-1, 1):
            tri = g([s * .06] * 6, [FLOOR - .5, FLOOR - .5, FLOOR + .35, FLOOR - .5, FLOOR + .35, DECK + .55], [0, 3.1, 3.1, 0, 3.1, 0])
            m.add("trim", tri if s < 0 else tri[[0, 2, 1, 3, 5, 4]], IRON)
        m.add("trim", g([-.06, -.06, .06, -.06, .06, .06], [DECK + .55, FLOOR + .35, FLOOR + .35, DECK + .55, FLOOR + .35, DECK + .55], [0, 3.1, 3.1, 0, 3.1, 0]), IRON)
    ramp = f([0, 1.9, 1.9, 0, 1.9, 0], [FLOOR - .1, FLOOR - .1, DECK, FLOOR - .1, DECK, DECK], [3.2, 3.2, 0, 3.2, 0, 0])
    cx.col.append(ramp.reshape(-1, 3, 3))


def walls(cx, ground, lod, far):
    m = cx.m
    for k, h in WALLS.items():
        parts = [Polygon(r[0], r[1:]).buffer(0) for r in lod[ID + k]["roofs"] if len(r[0]) > 2]
        shape = unary_union(parts)
        if k in TUBS and shape.geom_type == "Polygon" and not shape.interiors:
            c = shape.centroid
            shape = shape.difference(Point(c.x, c.y).buffer(np.sqrt(shape.area / np.pi) - .35, 6))
        shape = shape.simplify(.06)
        for p in getattr(shape, "geoms", [shape]):
            c = p.centroid
            y = ground(c.x, c.y) + h
            skirt(m, "stone", p, y - h - .6, y, GRANITE)
            flat(m, "stone", p, y, shade(GRANITE, 1.35))
            cx.solid(p, y - h - .6, y)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    cx.m.group, cx.m.eave, cx.m.base = "pavilion", TOP + 3, FLOOR
    pavilion(cx, far)
    stairs(cx, far)
    walls(cx, ground, lod, far)
    cx.solid(Polygon(ring(3.95)), FLOOR - 1, DECK)
    cx.solid(Polygon(ring(4.6)), EAVE, EAVE + .7)
    cx.solid(Polygon(ring(2.4)), EAVE + .7, EAVE + 2.6)
    cx.replaced += [ID + k for k in (*WALLS, *GONE)]
    return cx


NOTES = {"farDistance": 200}
CREDITS = """Music pavilion beside the Carsch-Haus and the low walls round it. Own model, built in code (tools/bake/landmarks/musikpavillon.py).
Plan and roof height: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/carschhaus/CREDITS.txt); no photo is part of the model.
The heights of the low walls are estimated from the photos; the state as before the building site of the 2020s.
"""

"""Josef-Kardinal-Frings-Brücke, once Südbrücke (1951, B 1): the green steel girder that gets deeper over the two river piers, with its
ribs, and the brown stone piers. Nothing stands above this bridge but masts; the deck, its railings and tracks belong to
tools/bake/full_area/decks.py, its thin posts leave the river with river_spans.py."""
import numpy as np
from geom import box, lin, shade
from pylons import frame, pier
from schloss import Ctx

U = np.array([.99255, .12181])  # along the bridge towards Düsseldorf
MID = np.array([-9532.95, -5371.85])  # middle of the river span and of the deck
ANCHOR = (float(MID[0]), 0.0, float(MID[1]))
GREEN, STONE = lin("#5A6B50"), lin("#6E4F3E")
RIVER, SIDE = 103.0, 206.0  # piers from the middle: 103 + 206 + 103 m
EDGE = 10.1  # girder walls
DECK = [(-410, 44.5), (-360, 45.2), (-310, 45.7), (-260, 46.35), (-210, 46.95), (-160, 47.55), (-110, 48.2), (-60, 48.65), (-10, 48.9), (15, 48.85),
        (65, 48.65), (115, 48.15), (165, 47.5), (215, 46.85), (265, 46.35), (315, 45.65), (365, 45.05), (390, 44.75)]
deck = lambda s: float(np.interp(s, *zip(*DECK)))  # noqa: E731


def depth(s):
    """Height of the girder: 3.3 m in the middle of the river, 7.4 m on the river piers, 2.8 m on the banks."""
    a = abs(s)
    if a < RIVER:
        return 3.3 + 4.1 * (a / RIVER) ** 2.2
    return 2.8 + 4.6 * max(0.0, 1 - (a - RIVER) / 70) ** 1.8


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "girder", 48, 28
    s = np.arange(-SIDE, SIDE + .1, 25.75 if far else 5.15)
    for i, (a, b) in enumerate(zip(s, s[1:])):
        f = frame(MID + U * a, U)
        L, ta, tb, ba, bb = b - a, deck(a) - 1.0, deck(b) - 1.0, deck(a) - 1 - depth(a), deck(b) - 1 - depth(b)
        for side in (-1, 1):
            q = [f(0, ta, side * EDGE), f(L, tb, side * EDGE), f(L, bb, side * EDGE), f(0, ba, side * EDGE)]
            q = q if np.cross(q[1] - q[0], q[2] - q[0]) @ f.n * side > 0 else q[::-1]
            m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(GREEN, 1 if i % 2 else .96))
            if far:
                continue
            for t in (0, L / 2):  # ribs
                y0, y1 = ba + (bb - ba) * t / L, ta + (tb - ta) * t / L
                lo, hi = sorted((side * EDGE, side * (EDGE + .28)))
                box(m, "trim", f, t - .08, t + .08, y0, y1, lo, hi, shade(GREEN, .82), "flrb")
            lo, hi = sorted((side * (EDGE - .3), side * (EDGE + .4)))  # flange along the lower edge
            q = [f(0, ba, lo), f(L, bb, lo), f(L, bb, hi), f(0, ba, hi)]
            q = q if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0 else q[::-1]
            m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(GREEN, .6))
        q = [f(0, ba + .5, -EDGE), f(L, bb + .5, -EDGE), f(L, bb + .5, EDGE), f(0, ba + .5, EDGE)]
        q = q if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0 else q[::-1]
        m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(GREEN, .5))
    for p, half, wide, foot in ((-SIDE, 3.0, 12.5, 30), (-RIVER, 4.4, 13.5, 26), (RIVER, 4.4, 13.5, 26), (SIDE, 3.0, 12.5, 29)):
        pier(cx, frame(MID + U * p, U), half, wide, foot, deck(p) - 1 - depth(p), STONE, far)
    return cx


NOTES = {"farDistance": 600, "skyline": True}
CREDITS = """Girder and piers of the Josef-Kardinal-Frings-Brücke, state of 2005. Own model, built in code (tools/bake/landmarks/suedbruecke.py).
Positions and heights: surface model nDOM50, terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape and colour after an open photo from Wikimedia Commons (list: game-data/reference-photos/landmarks/suedbruecke/CREDITS.txt); no photo is part of the model.
"""

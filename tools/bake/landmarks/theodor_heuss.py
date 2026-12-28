"""Theodor-Heuss-Brücke (1957): four slim steel pylons at the edges of the roadway, 260 m apart along the bridge, each with three parallel
cables to both sides; under the deck the two ribbed steel girders and the stone piers they lie on. The deck, its railings and the
paths beside it belong to tools/bake/full_area/decks.py; the thin posts that tool puts into the river go out with river_spans.py."""
import numpy as np
from geom import box, lin, shade
from pylons import cables, frame, pier, pylon
from schloss import Ctx

U = np.array([.75735, -.65301])  # along the bridge towards the town
MID = np.array([-7395.35, -10668.84])  # middle of the river span and of the deck
ANCHOR = (float(MID[0]), 0.0, float(MID[1]))
SPAN, SIDE = 260.0, 108.0
EDGE = 9.1  # cable planes and girders, from the middle of the deck
STEEL, DARK, STONE = lin("#59615D"), lin("#5C6562"), lin("#8F877A")
CABLES = [(36, 13.2), (70, 25.0), (104, 37.8)]  # distance from the pylon, height above the deck on the pylon: from the surface model
TOP = 39.6  # of the pylons above the deck
DECK = [(-240, 44.4), (-190, 44.8), (-130, 44.9), (0, 45.1), (130, 44.9), (190, 44.95), (240, 44.8)]  # road surface along the bridge
deck = lambda s: float(np.interp(s, *zip(*DECK)))  # noqa: E731


def girder(cx, side, far):
    """One of the two girders under the deck: a steel wall 2.7 m high with a rib and a bracket out to the path every 6.5 m."""
    end = SPAN / 2 + SIDE
    s = np.linspace(-end, end, 9 if far else 74)
    for i, (a, b) in enumerate(zip(s, s[1:])):
        f = frame(MID + U * a, U)
        y0, y1 = deck(a), deck(b)
        n0, n1 = side * EDGE - .9, side * EDGE + .9
        p = lambda t, d, n: f(t, (y0 if t == 0 else y1) - d, n)  # noqa: E731
        L = b - a
        for n, flip in ((n0, True), (n1, False)):
            q = [p(0, 3.7, n), p(L, 3.7, n), p(L, .95, n), p(0, .95, n)]
            q = q[::-1] if flip else q
            cx.m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(DARK, 1 if i % 2 else .96))
        q = [p(0, 3.7, n0), p(L, 3.7, n0), p(L, 3.7, n1), p(0, 3.7, n1)]
        cx.m.add("trim", [q[0], q[1], q[2], q[0], q[2], q[3]], shade(DARK, .7))
        if far:
            continue
        out = n1 if side > 0 else n0
        lo, hi = sorted((out, out + side * .22))
        box(cx.m, "trim", f, -.1, .1, y0 - 3.7, y0 - .95, lo, hi, shade(DARK, .85), "flrbd")
        lo, hi = sorted((out, out + side * 2.4))
        box(cx.m, "trim", f, -.12, .12, y0 - 1.35, y0 - .7, lo, hi, shade(DARK, .8), "flrbd")
        if i % 2 == 0 and side > 0:  # cross beams between the girders
            box(cx.m, "trim", f, -.2, .2, y0 - 2.2, y0 - .95, -EDGE + .9, EDGE - .9, shade(DARK, .75), "lrd")


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    cx.m.group, cx.m.eave, cx.m.base = "pylons", 86, 26
    for e in (-1, 1):
        s = e * SPAN / 2
        y = deck(s)
        for side in (-1, 1):
            f = frame(MID + U * s, U)
            f = frame(f(0, 0, side * EDGE)[[0, 2]], U)
            pylon(cx, f, y - 1.2, y + TOP, (1.0, .72), (.88, .66), STEEL, far)
            cables(cx, f, 0, [(k * d, deck(s + k * d) + .5, y + h) for k in (-1, 1) for d, h in CABLES], STEEL, far, r=.2)
        pier(cx, frame(MID + U * s, U), 3.9, 13.6, 24, y - 3.7, STONE, far)
        end = e * (SPAN / 2 + SIDE)
        pier(cx, frame(MID + U * end, U), 3.4, 13.2, 24 if e < 0 else 31, deck(end) - 3.7, STONE, far)
    for side in (-1, 1):
        girder(cx, side, far)
    return cx


NOTES = {"farDistance": 600, "skyline": True}
CREDITS = """Pylons, cables, girders and piers of the Theodor-Heuss-Brücke, state of 2005. Own model, built in code (tools/bake/landmarks/theodor_heuss.py).
Positions and heights: surface model nDOM50, terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape and colour after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/theodor-heuss-bruecke/CREDITS.txt); no photo is part of the model.
"""

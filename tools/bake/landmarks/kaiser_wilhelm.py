"""Kaiser-Wilhelm-Denkmal (1896) on the Martin-Luther-Platz: granite pedestal with rounded ends, bronze rider between two winged
figures. The state's building model has it only as a solid block."""
import numpy as np
from geom import Frame, flat, lin, rect, skirt
from parts import horseman, winged
from schloss import Ctx
from shapely.geometry import Point, Polygon

ANCHOR = (-5892.0, 0.0, -8089.0)
GRANITE, BRONZE = lin("#8E8982"), lin("#54776A")


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m, at = cx.m, np.array([-5892.45, -8088.6])
    f = Frame((at[0], 0, at[1]), (.7071, 0, -.7071))  # rides north-east, away from the ministry
    y0 = float(cx.ground(*at))
    m.group, m.base, m.eave = "kaiser_wilhelm", y0, y0 + 9
    top = y0 + 5.0
    r = lambda a, b: Polygon([f(x, 0, n)[[0, 2]] for x, n in ((-a, -b), (a, -b), (a, b), (-a, b))]).union(  # noqa: E731
        Point(f(a - .2, 0, 0)[[0, 2]]).buffer(b * .72, 6)).union(Point(f(-a + .2, 0, 0)[[0, 2]]).buffer(b * .72, 6))
    for a, b, lo, hi in ((1.75, 1.75, -.4, .45), (1.6, 1.6, .45, 1.15), (1.35, 1.35, 1.15, 4.2), (1.6, 1.6, 4.2, 4.55), (1.0, 1.0, 4.55, 5.0)):
        skirt(m, "stone", r(a, b), y0 + lo, y0 + hi, GRANITE)
        flat(m, "stone", r(a, b), y0 + hi, GRANITE)
    flat(m, "stone", r(1.6, 1.6), y0 + 4.2, GRANITE, up=False)
    for s in (1, -1):  # bronze reliefs and the winged figures beside the rider
        g = Frame(f(0, 0, s * 1.35), f.t * s)
        rect(m, "trim", g, -.85, .85, y0 + 1.8, y0 + 3.5, .04, BRONZE)
        if not far:
            winged(m, Frame(f(-.1, 0, s * 1.2), f.t), y0 + 4.55, BRONZE, .09)
    horseman(m, f, top, BRONZE, .17 if far else .085, "emperor")
    cx.solid(r(1.75, 1.75), y0 - .4, y0 + 5)
    cx.replaced += ["DENW20AL0001hqgp"]
    return cx


NOTES = {"farDistance": 180}
CREDITS = """Kaiser-Wilhelm-Denkmal, Düsseldorf. Own model, built in code (tools/bake/landmarks/kaiser_wilhelm.py).
Plan and height: building model LoD2 and terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0. What stands there: OpenStreetMap, ODbL.
Shape after open photos from Wikimedia Commons, named in CREDITS.md; no photo is part of the model.
"""

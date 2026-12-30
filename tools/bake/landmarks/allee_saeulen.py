"""The steel columns along the Heinrich-Heine-Allee, slim ones in two rows and two thick ones, with rings of louvres at their upper end;
and the planted bed at the corner of the Grabbeplatz. The state's model has the columns as small square houses."""
from city import revolve
from geom import flat, lin, shade, skirt
from schloss import Ctx
from shapely.geometry import Point, Polygon

ID = "DENW20AL0000"
SLIM = {"VwY3": (-6224.5, -8279.6), "VwY2": (-6232.4, -8280.0), "VwY1": (-6223.9, -8292.7), "VwY0": (-6231.8, -8293.1), "VwXZ": (-6223.2, -8306.2), "VwXY": (-6231.1, -8306.6), "VwXX": (-6222.4, -8322.3),
        "VwXW": (-6230.4, -8322.7), "VwVp": (-6219.7, -8375.6), "VwVo": (-6222.5, -8375.7), "VwVn": (-6225.4, -8375.8), "VwVm": (-6228.3, -8376.0), "VwVr": (-6219.2, -8386.0), "VwVq": (-6227.8, -8386.4),
        "VwVt": (-6218.4, -8401.1), "VwVs": (-6227.1, -8401.5), "VwVv": (-6217.6, -8416.1), "VwVu": (-6226.3, -8416.4), "VwVx": (-6216.1, -8445.8), "VwVw": (-6224.8, -8446.1), "VwVz": (-6215.4, -8460.4),
        "VwVy": (-6224.1, -8460.7), "VwVB": (-6214.6, -8475.5), "VwVA": (-6223.3, -8475.8)}
THICK = {"VwY5": (-6210.1, -8339.9), "VwXK": (-6240.3, -8351.8), "VwYE": (-6241.9, -8351.8)}
BED = [(-6242.2, -8499.9), (-6242.4, -8507.7), (-6258.7, -8507.4), (-6258.6, -8499.8), (-6256.5, -8499.8), (-6252.9, -8503.4), (-6251.1, -8503.4), (-6251.2, -8499.9)]
ANCHOR = (-6225.0, 0.0, -8393.0)
STEEL, WALL, EARTH = lin("#8F9294"), lin("#55504E"), lin("#3B3328")


def column(m, x, z, y, r, h, rings, far):
    c = (x, 0, z)
    seg = 6 if far else 14
    if far:
        return revolve(m, "trim", c, [(r, y - .5), (r, y + h), (.01, y + h)], seg, STEEL)
    low = y + h - .12 - rings * .14
    prof = [(r * 1.12, y - .5), (r * 1.12, y + .06), (r, y + .08), (r, low)]
    revolve(m, "trim", c, prof, seg, STEEL)
    revolve(m, "trim", c, [(r * .72, low), (r * .72, y + h - .1)], seg, shade(STEEL, .22))
    for i in range(rings):
        q = low + .14 * i + .05
        revolve(m, "trim", c, [(r * .74, q), (r * 1.08, q), (r * 1.1, q + .045), (r * .74, q + .07)], seg, shade(STEEL, 1.05))
    revolve(m, "trim", c, [(r * .7, y + h - .12), (r * 1.04, y + h - .1), (r * 1.04, y + h), (.01, y + h + .02)], seg, STEEL)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "columns", 60, 36.0
    for group, r, h, rings in ((SLIM, .17, 3.6, 4), (THICK, .62, 4.1, 12)):
        for x, z in group.values():
            y = ground(x, z)
            column(m, x, z, y, r, h, rings, far)
            cx.solid(Point(x, z).buffer(r, 2), y - .5, y + h)
    m.group = "bed"
    whole = Polygon(BED)
    inner = whole.buffer(-.22, join_style=2)
    y = max(ground(x, z) for x, z in BED) + .75
    skirt(m, "stone", whole, y - 2, y, WALL)
    flat(m, "stone", whole.difference(inner), y, shade(WALL, 1.3))
    flat(m, "stone", inner, y - .08, EARTH)
    cx.solid(whole, y - 2, y)
    cx.replaced += [ID + k for k in (*SLIM, *THICK, "ZPBL")]
    return cx


NOTES = {"farDistance": 260}
CREDITS = """Steel columns along the Heinrich-Heine-Allee and the bed at the Grabbeplatz. Own model, built in code (tools/bake/landmarks/allee_saeulen.py).
Places: building model LoD2 and terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape after open photos from Wikimedia Commons (lists: game-data/reference-photos/landmarks/allee/CREDITS.txt and .../kunsthalle/CREDITS.txt); no photo is part of the model.
That every square block of the state's model is such a column is concluded from the ones seen in the photos.
"""

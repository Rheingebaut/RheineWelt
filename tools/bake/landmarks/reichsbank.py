"""Heinrich-Heine-Allee 8-9 and 7, north of the K20: the former Reichsbank of brown sandstone with two portals between banded columns, and
the plain house beside it with a ground floor of stone."""
import numpy as np
from geom import Frame, Op, box, flat, lathe, lin, rect, shade
from house_fronts import cornice, courses, front, gable, surround, window
from schloss import Ctx
from shapely.geometry import Polygon

ANCHOR = (-6243.0, 0.0, -8611.0)
BANK = [(-6236.7, -8589.6), (-6236.0, -8617.0), (-6249.8, -8617.6), (-6250.5, -8590.3)]  # street front first, south to north
HOUSE = [(-6235.6, -8617.0), (-6234.8, -8632.6), (-6247.8, -8633.2), (-6248.7, -8617.6)]
STREET, BANK_TOP, HOUSE_TOP = 37.05, 56.9, 58.0
SAND, DARK, IRON = lin("#A38B6C"), lin("#5C5650"), lin("#2B2E30")
GREY, PLASTER, SLATE = lin("#978B7F"), lin("#DEDCCF"), lin("#77777A")
PORTALS, AXES = (3.2, 24.2), (7.1, 10.4, 13.7, 17.0, 20.3)


def column(m, f, t, y0, y1, far):
    x, _, z = f(t, 0, .5)
    box(m, "stone", f, t - .62, t + .62, STREET - .8, y0, 0, 1.12, shade(SAND, .95), "flrt")
    prof = [(.5, y0), (.5, y0 + .15), (.42, y0 + .3)]
    if not far:
        ys = np.linspace(y0 + .75, y1 - .55, 9)
        for a, b in zip(ys, ys[1:]):  # drums with a groove between
            prof += [(.41, a), (.47, a + .04), (.47, b - .06), (.41, b - .02)]
    prof += [(.4, y1 - .4), (.5, y1 - .2), (.56, y1 - .15), (.56, y1)]
    lathe(m, "stone", (x, 0, z), prof, SAND, 7 if far else 14)


def bank(m, far, rng):
    f, L = Frame.edge(*(np.array(p, float) for p in BANK[:2]), 0)
    low = [Op(t, 2.0, 39.3, 43.2, 1.0) for t in AXES] + [Op(t, 2.0, STREET + .45, 43.3, 1.0) for t in PORTALS]
    axes = sorted([*AXES, *PORTALS])
    mid, high = [Op(t, 1.35, 46.1, 48.6) for t in axes], [Op(t, 1.3, 51.3, 53.3) for t in axes]
    front(m, "stone", f, 0, L, 35.5, BANK_TOP, low + mid + high, shade(SAND, .9), far)
    courses(m, f, 0, L, STREET + 1.2, 44.2, [Op(o.t, o.w + (.6 if o.y1 > 43 else 0), o.y0, o.y1 + .1) for o in low], SAND, rng, far, 1.7, .55, .09, .07)
    courses(m, f, 0, L, 45.2, 55.0, mid + high, SAND, rng, far, 1.5, .7, .015, .015, spread=.05)
    box(m, "stone", f, 0, L, 35.5, STREET + 1.1, 0, .16, shade(SAND, .8), "ft")
    for t in AXES:  # cellar
        rect(m, "trim", f, t - .8, t + .8, STREET + .15, STREET + .65, .17, IRON)
    for o in low[:5]:
        window(m, f, o, rng, far, .45, (3, 3), stone=SAND)
    for o in low[5:]:  # wrought iron before a dark hall
        window(m, f, o, rng, far, .8, (4, 1), IRON, 1, SAND)
        if not far:
            for i in range(9):
                t = o.t - .9 + 1.8 * i / 8
                box(m, "trim", f, t - .018, t + .018, o.y0, o.top(t), -.5, -.46, IRON, "flr")
            for y in (38.2, 40.6, 41.1, 42.2):
                box(m, "trim", f, o.t - 1, o.t + 1, y - .03, y + .03, -.5, -.44, IRON, "ftd")
            for k in range(3):
                box(m, "stone", f, o.t - 1.15, o.t + 1.15, STREET - .5, STREET + .45 - .15 * k, 0, .3 + .32 * k, DARK, "ftlr")
    for o in low if not far else ():  # wedge stones round the arches
        c = o.y1 - 1.0
        for a in np.radians(np.arange(9, 180, 18)):
            r = np.array([1.02, 1.02, 1.62, 1.62])
            v = np.array([a - .13, a + .13, a + .1, a - .1])
            t, y = o.t + r * np.cos(v), c + r * np.sin(v)
            m.add("stone", f(t[[0, 3, 2, 0, 2, 1]], y[[0, 3, 2, 0, 2, 1]], .15), shade(SAND, rng.uniform(.95, 1.1)))
        box(m, "stone", f, o.t - .24, o.t + .24, 43.15, 44.2, 0, .3, shade(SAND, 1.08), "flrtd")
    cornice(m, f, 0, L, 44.25, .55, .4, SAND, far, .5)
    for i, (o, u) in enumerate(zip(mid, high)):
        end = o.t in PORTALS
        window(m, f, o, rng, far, .3, (2, 2), stone=SAND)
        window(m, f, u, rng, far, .3, (2, 2), stone=SAND)
        surround(m, f, o, .28, .12, shade(SAND, 1.05), far)
        surround(m, f, u, .24, .1, shade(SAND, 1.05), far)
        if far:
            continue
        for s in (-1, 1):
            for y in np.arange(46.0, 48.3, .5):  # small banded columns beside the window
                box(m, "stone", f, o.t + s * .98 - .15, o.t + s * .98 + .15, y, y + .42, 0, .24, shade(SAND, 1.04), "flrtd")
        gable(m, f, o.t, 2.7, 49.0, .75, .42, SAND, i % 2 == 1)
        cornice(m, f, u.t - 1.15, u.t + 1.15, 53.6, .4, .36, SAND, far, 0)
        box(m, "stone", f, u.t - 1.0, u.t + 1.0, 50.75, 51.02, 0, .22, SAND, "flrtd")
        if not end:
            box(m, "stone", f, o.t - 1.3, o.t + 1.3, 44.8, 45.75, 0, .14, shade(SAND, 1.03), "flrt")
    for t in PORTALS:
        for s in (-1, 1):
            column(m, f, t + 1.72 * s, 38.5, 43.4, far)
            box(m, "stone", f, t + 1.72 * s - .5, t + 1.72 * s + .5, 43.4, 44.5, 0, 1.0, SAND, "flrd")
        box(m, "stone", f, t - 2.75, t + 2.75, 44.5, 44.85, 0, 1.5, shade(SAND, .92), "flrtd")
        box(m, "stone", f, t - 2.65, t + 2.65, 45.65, 45.85, 1.1, 1.45, SAND, "fbtdlr")
        for s in (-1, 1):
            box(m, "stone", f, t + s * 2.5 - .18, t + s * 2.5 + .18, 44.85, 45.65, 0, 1.4, SAND, "flrb")
        for q in (-1.25, 1.25):
            box(m, "stone", f, t + q - .28, t + q + .28, 44.85, 45.65, 1.12, 1.42, SAND, "fblr")
        if not far:
            for q in np.r_[np.arange(-2.15, -1.6, .27), np.arange(-.8, .9, .27), np.arange(1.7, 2.3, .27)]:
                x, _, z = f(t + q, 0, 1.27)
                lathe(m, "stone", (x, 0, z), [(.06, 44.85), (.11, 45.1), (.05, 45.4), (.08, 45.65)], SAND, 6)
    cornice(m, f, -.05, L + .05, 55.7, 1.2, 1.1, SAND, far, .9)
    if not far:
        for t in np.arange(.3, L, .3):
            box(m, "stone", f, t - .09, t + .09, 55.05, 55.22, 0, .16, shade(SAND, 1.05), "fd")


def plain_house(m, far, rng):
    f, L = Frame.edge(*(np.array(p, float) for p in HOUSE[:2]), 0)
    big = [Op(t, 1.9, 39.7, 42.5) for t in (2.1, 5.8, 9.5)]
    door, over = Op(13.1, 1.35, STREET + .1, 39.7), Op(13.1, 1.0, 41.1, 42.5)
    rows = [Op(t, 1.25, y, y + 1.75) for y in (44.5, 47.5, 50.5, 53.5) for t in (2.1, 5.8, 9.5, 13.1)]
    front(m, "stone", f, 0, L, 35.5, 44.0, [*big, door, over], shade(GREY, .9), far)
    front(m, "render", f, 0, L, 44.0, 56.3, rows, PLASTER, far)
    rect(m, "stone", f, 0, L, 56.3, HOUSE_TOP, 0, GREY)
    courses(m, f, 0, L, STREET + 1.2, 43.9, [*big, door, over], GREY, rng, far, 1.6, .75, .02, .02)
    for a, b in ((0, door.t - .75), (door.t + .75, L)):
        box(m, "stone", f, a, b, 35.5, STREET + 1.15, 0, .08, lin("#4A4A4D"), "ftlr")
    for o in big:
        window(m, f, o, rng, far, .3, (3, 2), stone=GREY)
    window(m, f, door, rng, far, .4, (2, 3), on=1, stone=GREY)
    window(m, f, over, rng, far, .3, (2, 2), stone=GREY)
    box(m, "stone", f, door.t - 1.2, door.t + 1.2, 40.0, 40.35, 0, .5, GREY, "flrtd")
    for o in rows:
        window(m, f, o, rng, far, .3, (2, 2), stone=GREY)
        surround(m, f, o, .36, .1, GREY, far)
    cornice(m, f, 0, L, 43.95, .3, .18, GREY, far)
    cornice(m, f, -.05, L + .05, 57.0, .95, .75, GREY, far)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    rng = np.random.default_rng(1894)
    for ring, top, mat, col, go in ((BANK, BANK_TOP, "render", shade(PLASTER, .85), bank), (HOUSE, HOUSE_TOP, "render", PLASTER, plain_house)):
        m.group, m.eave, m.base = go.__name__, top, STREET
        go(m, far, rng)
        for i in range(1, 4):  # sides and rear, not seen from the street
            f, L = Frame.edge(np.array(ring[i], float), np.array(ring[(i + 1) % 4], float), 0)
            rect(m, mat, f, 0, L, 35.5, top, 0, col)
            for y in (38.5, 42.2, 46.0, 49.6, 53.2) if i == 2 else ():
                for t in np.arange(1.8, L - 1, 3.2):
                    window(m, f, Op(t, 1.3, y, y + 1.9), rng, True)
        flat(m, "slate", Polygon(ring), top - .02, SLATE)
        cx.solid(Polygon(ring), 35.5, top)
    f, _ = Frame.edge(*(np.array(p, float) for p in BANK[:2]), 0)
    for t in PORTALS:
        for s in (-1.72, 1.72):
            q = [f(t + s + a, 0, b) for a, b in ((-.6, 0), (.6, 0), (.6, 1.1), (-.6, 1.1))]
            cx.solid(Polygon([(p[0], p[2]) for p in q]), 35.5, 44.5)
    cx.replaced += ["DENW20AL00009Sl4"]
    return cx


NOTES = {"farDistance": 260}
CREDITS = """Former Reichsbank (Heinrich-Heine-Allee 8-9) and number 7. Own model, built in code (tools/bake/landmarks/reichsbank.py).
Plan and heights: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/allee/CREDITS.txt); no photo is part of the model.
Sides and rear are simplified, carvings and coats of arms are left out.
"""

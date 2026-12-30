"""Heinrich-Heine-Allee 12 and 14, between the Kunsthalle and the avenue: the office house with its grid of pale concrete and round corner,
and the narrow brown stone house beside it."""
import numpy as np
from geom import Frame, Op, box, flat, lin, railing, rect, rings_of, shade, skirt
from house_fronts import PANES, cornice, courses, front, pane, window
from schloss import Ctx
from shapely.geometry import Polygon
from shapely.geometry import box as area

ANCHOR = (-6256.0, 0.0, -8474.0)
TURN = [(-6243.3, -8491.0), (-6243.8, -8492.4), (-6244.8, -8493.8), (-6246.1, -8494.9), (-6247.7, -8495.9), (-6249.6, -8496.5)]
YARD = [(-6258.0, -8457.6), (-6258.0, -8475.3), (-6269.1, -8475.3)]
OFFICE = [(-6243.5, -8457.8), (-6242.9, -8468.9), (-6242.3, -8480.2), (-6243.8, -8480.3), *TURN, (-6269.0, -8496.5), *YARD[::-1]]
STONE14 = [(-6244.0, -8447.5), (-6243.6, -8457.7), (-6269.1, -8457.6), (-6269.1, -8448.3)]
BASE, LEVELS, ROOF = 34.8, (43.7, 50.75, 57.8), 61.3
GRID, FRAME, GLASS_RAIL = lin("#C9CAC8"), lin("#5B6169"), lin("#8FA0AA")
BROWN, TRAVERTINE, SLATE, DARK = lin("#7C7166"), lin("#C2B9AE"), lin("#3B3A3E"), lin("#2F2C2B")


def grid(m, a, b, first, far, rng, low):
    """One side of the office: piers over the whole height, a beam at every second floor, two upright windows in each bay."""
    f, L = Frame.edge(np.array(a, float), np.array(b, float), 0)
    if L < 1.0 or (L < 2 and a[1] == -8480.2):
        return rect(m, "stone", f, 0, L, BASE, LEVELS[-1], 0, GRID)
    k = max(1, round(L / 2.72))
    p = L / k
    y0 = first
    rect(m, "trim", f, 0, L, BASE, LEVELS[-1], -.03 if far else -.5, FRAME)
    for top in LEVELS:
        mid = (y0 + top) / 2 + (.25 if y0 == first else 0)
        for lo, hi in ((y0 + (.1 if y0 == first else .55), mid - .3), (mid + .15, top - .1)):
            for i in range(k):
                for s in (0, 1):
                    t0, t1 = i * p + .28 + s * (p / 2 - .22), i * p + p / 2 - .06 + s * (p / 2 - .22)
                    pane(m, f, [(t0, lo), (t1, lo), (t1, hi), (t0, hi)], -.02 if far else -.44, shade(PANES[rng.integers(4)], 1.15), rng.uniform(.5, 1.0) if rng.random() < .45 else .04)
                    if not far and y0 != first:
                        rect(m, "trim", f, t0, t1, lo + .95, lo + 1.0, -.42, GLASS_RAIL)
        if not far:
            for i in range(k):
                t = (i + .5) * p
                box(m, "trim", f, t - .09, t + .09, y0, top, -.44, -.2, FRAME, "flr")
        y0 = top
    for i in range(k + 1):
        t = np.clip(i * p, .22, L - .22)
        if far:
            rect(m, "stone", f, t - .22, t + .22, BASE, LEVELS[-1], 0, GRID)
        else:
            box(m, "stone", f, t - .22, t + .22, BASE, LEVELS[-1], -.5, 0, GRID, "flr")
    for y in LEVELS:
        box(m, "stone", f, 0, L, y - .12, y + .42, -.5, .02, shade(GRID, 1.03), "ftd")
    box(m, "stone", f, 0, L, BASE, low, -.5, .03, shade(GRID, .7), "ft")


def office(cx, far, rng):
    m = cx.m
    whole = Polygon(OFFICE)
    ring = OFFICE
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        if a == YARD[0]:  # wall towards no. 14
            f, L = Frame.edge(np.array(a, float), np.array(b, float), 0)
            rect(m, "stone", f, 0, L, BASE, LEVELS[-1] + .4, 0, GRID)
        else:
            grid(m, a, b, 36.2 if a[0] < -6250 else 36.7, far, rng, 36.0 if a[0] < -6250 else 36.8)
    flat(m, "slate", whole, LEVELS[-1] + .42, lin("#8B8882"))
    up = whole.buffer(-1.7, join_style=2)
    for r in rings_of(up):
        for a, b in zip(r, np.roll(r, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            rect(m, "trim", f, 0, L, LEVELS[-1], ROOF, 0, FRAME)
            k = max(1, round(L / 1.36))
            for i in range(k):
                pane(m, f, [(L * (i + .1) / k, 58.4), (L * (i + .9) / k, 58.4), (L * (i + .9) / k, 60.75), (L * (i + .1) / k, 60.75)], .03, shade(PANES[rng.integers(4)], 1.15), .8 if rng.random() < .3 else .04)
    lid = up.buffer(.45, join_style=2)
    skirt(m, "trim", lid, ROOF - .3, ROOF + .15, shade(FRAME, 1.15))
    flat(m, "trim", lid.difference(up), ROOF - .3, FRAME, up=False)
    flat(m, "slate", lid, ROOF + .15, lin("#8B8882"))
    if not far:
        edge = [q for q in rings_of(whole.buffer(-.25, join_style=2))[0]]
        railing(m, [*edge, edge[0]], LEVELS[-1] + .42, .95, shade(FRAME, .8), .16, 2.7)
    # screened machines on the roof
    for q, h, col in ((area(-6265.0, -8493.0, -6251.5, -8479.0), 2.2, "#9FA3A6"), (area(-6258.0, -8479.0, -6252.0, -8474.0), 3.6, "#A9A7A2"), (area(-6254.0, -8473.0, -6248.0, -8463.5), 1.9, "#A5A8AA")):
        c = lin(col)
        skirt(m, "trim", q, ROOF, ROOF + h, c)
        flat(m, "slate", q, ROOF + h - .02, shade(c, .8))
        if not far:
            for r in rings_of(q):
                for a, b in zip(r, np.roll(r, -1, 0)):
                    f, L = Frame.edge(a, b, 0)
                    for t in np.arange(.3, L, .6):
                        rect(m, "trim", f, t - .04, t + .04, ROOF + .2, ROOF + h, .02, shade(c, .7))
        cx.solid(q, ROOF, ROOF + h)
    yard = Polygon([YARD[0], (-6269.1, -8457.6), YARD[2], YARD[1]])
    flat(m, "slate", yard, 40.2, lin("#7D7A72"))
    f, L = Frame.edge(np.array(YARD[2], float), np.array([-6269.1, -8457.6]), 0)
    rect(m, "stone", f, 0, L, BASE, 41.2, 0, GRID)
    cx.solid(yard, BASE, 40.2)
    cx.solid(whole, BASE, LEVELS[-1] + .42)
    cx.solid(up, LEVELS[-1], ROOF + .15)


def narrow(cx, far, rng):
    """No. 14: travertine below, brown stone with flat pilasters above, a slated top storey with four dormers."""
    m = cx.m
    f, L = Frame.edge(*(np.array(p, float) for p in STONE14[:2]), 0)
    g, eave, top = 36.75, 50.3, 52.6
    shop = [Op(2.5, 2.95, g + .15, 39.75), Op(5.1, 1.75, g + .1, 39.75), Op(7.8, 2.95, g + .15, 39.75)]
    axes = [L * q for q in (.156, .384, .608, .832)]
    rows = [Op(t, 1.05, y, y + 1.62) for y in (41.7, 44.9, 47.95) for t in axes]
    front(m, "stone", f, 0, L, BASE, 41.45, shop, shade(TRAVERTINE, .92), far)
    front(m, "stone", f, 0, L, 41.45, eave, rows, BROWN, far)
    courses(m, f, 0, L, g + .1, 41.4, shop, TRAVERTINE, rng, far, 1.9, 1.05, .015, .015, spread=.05)
    for i, o in enumerate(shop):
        window(m, f, o, rng, far, .3, (2 if i == 1 else 1, 1), DARK, 1, TRAVERTINE)
    for o in rows:
        window(m, f, o, rng, far, .22, (1, 1), stone=BROWN)
        if not far:
            box(m, "stone", f, o.t - .62, o.t + .62, o.y0 - .14, o.y0, 0, .1, shade(BROWN, 1.05), "flrtd")
            if o.y0 < 47:
                rect(m, "stone", f, o.t - .6, o.t + .6, o.y1 + .3, o.y1 + 1.35, .02, shade(BROWN, .82))
    for q in (.03, .27, .496, .72, .97):
        for s in (-.22, .22) if 0.1 < q < .9 else (0,):
            box(m, "stone", f, L * q + s - .16, L * q + s + .16, 41.6, 47.4, 0, .12, shade(BROWN, 1.08), "flrt")
    cornice(m, f, 0, L, 41.35, .25, .14, BROWN, far)
    cornice(m, f, 0, L, 47.45, .3, .16, BROWN, far)
    cornice(m, f, 0, L, eave - .3, .5, .5, BROWN, far, .35)
    y, n = eave + .2, 1.1
    m.add("slate", f([0, L, L, 0, L, 0], [y, y, top, y, top, top], [0, 0, -n, 0, -n, -n]), SLATE)
    for t in axes:
        front(m, "trim", f, t - .55, t + .55, y + .1, top - .35, [], lin("#C9C7C0"), far)
        box(m, "slate", f, t - .6, t + .6, y, top - .3, -n, .02, SLATE, "lrt")
        pane(m, f, [(t - .42, y + .3), (t + .42, y + .3), (t + .42, top - .5), (t - .42, top - .5)], .04, PANES[1], .5 if rng.random() < .4 else .04)
        if not far:
            m.add("slate", f([t - .75, t + .75, t], [top - .35, top - .35, top + .1], [.08] * 3), shade(SLATE, 1.2))
    ring = Polygon(STONE14)
    for i in (1, 2, 3):
        fr, w = Frame.edge(np.array(STONE14[i], float), np.array(STONE14[(i + 1) % 4], float), 0)
        rect(m, "render", fr, 0, w, BASE, top, 0, lin("#B9B1A4"))
        if i == 2:
            for h in (38, 41.7, 44.9, 47.95):
                for t in np.arange(1.5, w - .5, 2.4):
                    pane(m, fr, [(t - .5, h), (t + .5, h), (t + .5, h + 1.6), (t - .5, h + 1.6)], .03, PANES[2], .5 if rng.random() < .3 else .04)
    flat(m, "slate", ring, top, lin("#6E6B68"))
    cx.solid(ring, BASE, top)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    rng = np.random.default_rng(12)
    m.group, m.eave, m.base = "office", ROOF + 5, 36.5
    office(cx, far, rng)
    m.group, m.eave = "narrow", 52.6
    narrow(cx, far, rng)
    cx.replaced += ["DENW20AL0000ATTt", "DENW20AL0000ATTs", "DENW20AL00009SI0"]
    return cx


NOTES = {"farDistance": 300}
CREDITS = """Heinrich-Heine-Allee 12 and 14. Own model, built in code (tools/bake/landmarks/allee12.py).
Plan and heights: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons (lists: game-data/reference-photos/landmarks/kunsthalle/CREDITS.txt and .../allee/CREDITS.txt); no photo is part of the model.
Yard and rear are simplified; no names of tenants.
"""

"""Kunsthalle on the Grabbeplatz, 1967: closed blocks of rough concrete over a dark ground floor, the glazed entrance between them with its
bronze net, a flight of basalt steps, and rows of pale green skylights on the roof."""
import numpy as np
from city import WHITE, name
from geom import Frame, box, flat, lin, railing, rect, rings_of, shade, skirt, tube
from house_fronts import PANES, pane
from k20 import shed
from schloss import Ctx, steps
from shapely.geometry import Polygon
from shapely.geometry import box as area

ANCHOR = (-6298.7, 0.0, -8469.0)
# seen from above against the clock; the entrance lies back between the two blocks of the north front
BLOCK = [(-6279.4, -8446.8), (-6280.3, -8491.0), (-6291.2, -8491.0), (-6291.2, -8487.5), (-6299.3, -8487.5), (-6299.3, -8490.4), (-6318.0, -8490.4), (-6317.0, -8446.8)]
FRONT = (2, 3, 4)  # sides that belong to the entrance
BASE, UNDER, BEVEL, TOP, ENTRY, LINTEL = 33.8, 39.1, 39.9, 48.9, 36.92, 51.1
CONCRETE, BASALT, DARK, BRONZE = lin("#8E8B85"), lin("#6A6867"), lin("#25282B"), lin("#3A342E")
GREEN, GRAVEL, MACHINE = lin("#BCD6C6"), lin("#8E8B86"), lin("#B4B6B6")


def slab(m, a, b, far, rng):
    """One side of the blocks: concrete cast in boards, a slanting lower edge, tapering spouts along the top."""
    f, L = Frame.edge(np.array(a, float), np.array(b, float), 0)
    rect(m, "stone", f, 0, L, BEVEL, TOP, 0, shade(CONCRETE, .62))
    q = f([0, L, L, 0, L, 0], [UNDER, UNDER, BEVEL, UNDER, BEVEL, BEVEL], [-.45, -.45, 0, -.45, 0, 0])
    m.add("stone", q, shade(CONCRETE, .85))
    if far:
        return rect(m, "stone", f, 0, L, BEVEL, TOP, .02, CONCRETE)
    k = max(1, round(L / 2.72))
    x, ys = np.linspace(0, L, k + 1), np.r_[BEVEL, np.arange(BEVEL + 1.25, TOP - 1.4, 1.25), TOP - 1.25, TOP]
    for i in range(k):
        for y0, y1 in zip(ys, ys[1:]):
            rect(m, "stone", f, x[i] + .02, x[i + 1] - .02, y0 + .02, y1 - .02, .015, shade(CONCRETE, rng.uniform(.92, 1.07)))
    for t in x[:-1] + L / k / 2:  # spouts, wide above and narrow below
        P = lambda u, y, n: f(t + u, y, n)  # noqa: B023, E731
        w, v, n = .55, .3, .28
        m.add("stone", [P(-v, TOP - 1.15, .02), P(v, TOP - 1.15, .02), P(w, TOP - .3, n), P(-v, TOP - 1.15, .02), P(w, TOP - .3, n), P(-w, TOP - .3, n)], shade(CONCRETE, .8))
        for s in (-1, 1):
            tri = [P(s * v, TOP - 1.15, .02), P(s * w, TOP - .3, 0), P(s * w, TOP - .3, n)]
            m.add("stone", tri if s > 0 else tri[::-1], shade(CONCRETE, .7))
    box(m, "stone", f, 0, L, TOP - .3, TOP + .15, -.35, .3, shade(CONCRETE, .95), "flrtdb")


def entrance(m, far, rng):
    a, b = np.array([-6291.2, -8487.5]), np.array([-6299.3, -8487.5])
    f, L = Frame.edge(a, b, 0)
    for y0, y1, n in ((ENTRY, 42.2, 3), (43.95, 47.7, 3)):
        for i in range(n):
            t0, t1 = L * i / n, L * (i + 1) / n
            pane(m, f, [(t0, y0), (t1, y0), (t1, y1), (t0, y1)], .05, shade(PANES[1], .9), .7)
            box(m, "trim", f, t1 - .06, t1 + .06, y0, y1, .05, .2, DARK, "flr")
        if not far:
            for y in (y0 + .05, y1 - .05):
                box(m, "trim", f, 0, L, y - .06, y + .06, .05, .2, DARK, "ftd")
            for k in range(7):  # rows of light tubes inside
                y = y1 - .35 - .24 * k
                for j in range(3):
                    t = .6 + 2.4 * j + (k % 2) * .8
                    box(m, "glass", f, t, t + 1.5, y, y + .04, .055, .06, lin("#F2E3B8"), "f")
    box(m, "trim", f, L * .35, L * .68, ENTRY + 2.5, ENTRY + 2.62, .05, .28, DARK, "ftd")
    for q in (.35, .515, .68):
        box(m, "trim", f, L * q - .05, L * q + .05, ENTRY, ENTRY + 2.5, .05, .28, DARK, "flr")
    box(m, "stone", f, 0, L, 42.2, 43.95, 0, .35, shade(CONCRETE, .9), "ftd")
    # the net of bronze: ribs that meet in irregular knots
    if not far:
        k = 9
        up = [(L * (i + .5 + rng.uniform(-.25, .25)) / k, 43.75 - rng.uniform(0, .25)) for i in range(k)]
        mid = [(L * (i + rng.uniform(-.2, .2)) / k, 43.05 + rng.uniform(-.3, .3)) for i in range(k + 1)]
        low = [(L * (i + .5 + rng.uniform(-.25, .25)) / k, 42.4 + rng.uniform(0, .25)) for i in range(k)]
        lines = [mid, up, low] + [[mid[i], up[i], mid[i + 1], low[i], mid[i]] for i in range(k)] + [[up[i], low[i]] for i in range(k) if i % 3]
        for line in lines:
            for (t, y), (u, v) in zip(line, line[1:]):
                p, q = np.clip([t, u], .1, L - .1)
                tube(m, "trim", np.array([f(p, y, .5 + .12 * np.sin(p * 5)), f(q, v, .5 + .12 * np.sin(q * 5))]), .075, BRONZE, 5, False)
    else:
        rect(m, "trim", f, 0, L, 42.4, 43.8, .4, BRONZE)
    # lintel with three spouts
    g, n = f.at(0, 0, 1.9), .9
    top = area(-6299.6, -8489.4, -6290.9, -8479.5)
    skirt(m, "stone", top, TOP, LINTEL, CONCRETE)
    flat(m, "slate", top, LINTEL, GRAVEL)
    rect(m, "stone", g, 0, L, 47.7, TOP, 0, CONCRETE)
    flat(m, "stone", area(-6299.3, -8489.4, -6291.2, -8487.5), 47.7, shade(CONCRETE, .7), up=False)
    if not far:
        for y in (47.7, 49.0, 50.2):
            rect(m, "stone", g, -.25, L + .25, y - .02, y + .02, .012, shade(CONCRETE, .6))
        for q in (.27, .5, .73):
            t = L * q
            box(m, "stone", g, t - .5, t + .5, 49.35, 50.2, 0, n, shade(CONCRETE, .95), "flrtd")
            rect(m, "stone", g, t - .32, t + .32, 49.5, 50.05, n + .01, shade(DARK, 1.3))


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "kunsthalle", LINTEL + 4, 36.0
    rng = np.random.default_rng(1967)
    whole = Polygon(BLOCK)
    low = whole.buffer(-1.3, join_style=2)
    for r in rings_of(low):  # dark ground floor under the blocks
        for a, b in zip(r, np.roll(r, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            rect(m, "stone", f, 0, L, BASE, UNDER, 0, shade(BASALT, .8))
            if L > 9 and a[1] < -8480 and b[1] < -8480:  # rooms towards the square
                for t in np.arange(1.2, L - 2, 2.1):
                    pane(m, f, [(t, 36.95), (t + 1.9, 36.95), (t + 1.9, 38.9), (t, 38.9)], .03, PANES[1], .5)
    flat(m, "stone", whole.buffer(-.4, join_style=2).difference(low), UNDER, shade(CONCRETE, .7), up=False)
    for i in range(len(BLOCK)):
        if i != 3:
            slab(m, BLOCK[i], BLOCK[(i + 1) % len(BLOCK)], far, rng)
    entrance(m, far, rng)
    for x in (-6291.2, -6299.3):  # the blocks stand on the terrace beside the doors
        f, L = Frame.edge(*((np.array([x, -8490.2]), np.array([x, -8487.5])) if x > -6295 else (np.array([x, -8487.5]), np.array([x, -8489.8]))), 0)
        rect(m, "stone", f, 0, L, BASE, BEVEL, -.02, shade(BASALT, .9))
    name(m, Frame.edge(np.array(BLOCK[5], float), np.array(BLOCK[6], float), 0)[0], 15.2, 46.5, .06, "KUNSTHALLE", .62, lin("#D8D8D4"), power=.5, hue=WHITE)
    # ---- roof: skylights across in two rows of rows, machines between them, a flat part at the back
    flat(m, "slate", whole, TOP - .02, GRAVEL)
    for i in range(5):
        z = -8483.0 + 7.05 * i
        for x0, x1 in ((-6315.6, -6300.9), (-6290.6, -6281.2)):
            shed(m, (x0, z + 3.3), (x1, z + 3.3), TOP - .05, 51.7, 6.4, far, GREEN)
    for x0, x1, z0, z1, h in ((-6299.5, -6297.5, -8482, -8474, 1.6), (-6296.0, -6292.0, -8481, -8478, 1.9), (-6298.8, -6292.2, -8475.6, -8471.6, 1.3), (-6297.5, -6293.5, -8469.8, -8459.6, .7),
                              (-6299, -6295, -8456, -8453, 1.4), (-6289, -6286, -8454, -8451, 1.2)):
        q = area(x0, z0, x1, z1)
        skirt(m, "trim", q, TOP - .1, TOP + h, MACHINE)
        if h == .7:
            for r in rings_of(q.buffer(-.5)):
                flat(m, "stone", Polygon(r), TOP + h + .02, shade(MACHINE, 1.1))
        flat(m, "trim", q, TOP + h, shade(MACHINE, .55 if h == 1.3 else 1))
        cx.solid(q, TOP, TOP + h)
    # ---- terrace and steps of basalt
    landing = area(-6311.0, -8504.2, -6284.6, -8491.0)
    terrace = area(-6313.0, -8499.0, -6291.6, -8486.5)
    cut = area(-6400, -8600, -6291.6, -8487.0)
    steps(cx, landing, 4, .15, .42, 36.17, area(-6330, -8600, -6284.6, -8491.0), col=BASALT)
    steps(cx, terrace, 5, .15, .42, ENTRY, cut, col=BASALT)
    cx.pads.clear()  # the square already rises under them
    b = area(-6291.6, -8500.9, -6291.0, -8490.6)
    skirt(m, "stone", b, 35.2, 37.35, shade(BASALT, 1.1))
    flat(m, "stone", b, 37.35, shade(BASALT, 1.25))
    cx.solid(b, 35.2, 37.35)
    for x in (-6291.3, -6306.0):
        railing(m, [(x, -8499.0), (x, -8501.1)], lambda _x, z: ENTRY - max(0, -8499.0 - z) / .42 * .15, .95, lin("#B9BBBC"), 9, 2.0)
    # plinth beside the steps and the low basin on the landing: the state's model has both as small houses
    for q, y0, y1, col in ((area(-6290.9, -8499.2, -6287.1, -8496.0), 35.2, 37.8, BASALT), (area(-6301.4, -8502.4, -6299.9, -8500.8), 36.0, 36.62, CONCRETE)):
        skirt(m, "stone", q, y0, y1, col)
        flat(m, "stone", q, y1, shade(col, 1.2))
        cx.solid(q, y0, y1)
    # ---- solids
    cx.solid(low, BASE, UNDER)
    cx.solid(whole, UNDER, TOP)
    cx.solid(area(-6299.3, -8489.4, -6291.2, -8487.5), 47.7, TOP)
    cx.solid(area(-6299.6, -8489.4, -6290.9, -8479.5), TOP, LINTEL)
    cx.replaced += ["DENW20AL0000D8oe", "DENW20AL0000D8oc", "DENW20AL0000D8t6", "DENW20AL0000D8t7", "DENW20AL0000ZXVT"]
    return cx


NOTES = {"farDistance": 300}
CREDITS = """Kunsthalle on the Grabbeplatz. Own model, built in code (tools/bake/landmarks/kunsthalle.py).
Plan and heights: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/kunsthalle/CREDITS.txt); no photo is part of the model.
The bronze net over the doors is an own drawing in the manner of the relief, not a copy; no posters, no sculpture, only the plain word KUNSTHALLE.
"""

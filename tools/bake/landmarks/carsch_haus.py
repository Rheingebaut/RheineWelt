"""Carsch-Haus, department store of 1915 between the Heinrich-Heine-Allee and the old town: shell limestone, tall ribbed windows over four
storeys, an attic storey with reliefs and a steep slate roof with round dormers."""
import numpy as np
from city import post
from geom import Frame, Op, Relief, box, flat, lin, place, rect, reveal, shade
from house_fronts import PANES, cornice, courses, front, gable, pane
from schloss import Ctx
from shapely.geometry import Polygon

ANCHOR = (-6292.0, 0.0, -8227.5)
# corners seen from above against the clock: each side runs from its left to its right end seen from outside
RING = [(-6280.4, -8206.4), (-6278.4, -8247.3), (-6302.5, -8248.2), (-6304.8, -8244.1), (-6306.3, -8211.8), (-6304.0, -8207.3)]
SIDES = [(0, 7), (1, 5), (2, 1), (3, 5), (4, 1), (5, 5)]  # side, axes
TOP_RING = [(-6286.6, -8213.2), (-6285.5, -8240.7), (-6295.7, -8241.2), (-6295.9, -8241.0), (-6297.4, -8213.7), (-6297.2, -8213.4)]
BASE, STREET, SHOP, RIBS, EAVE, TOP = 34.6, 35.7, 41.0, 51.6, 56.2, 66.2
STONE, DARK, SLATE, BRONZE = lin("#A1917C"), lin("#33363A"), lin("#4B4C52"), lin("#4A4238")
CARVED = lin("#B5A68F")
_tpl = {}


def carving(name):
    """Carved pieces: a round picture with leaves (portal), a standing figure (attic), leaves of a pediment."""
    if name not in _tpl:
        if name == "medal":
            r = Relief(-.36, .36, -.75, .75, .055)
            k = np.linspace(0, 2 * np.pi, 13)
            r.stroke(np.column_stack([.27 * np.cos(k), .34 + .27 * np.sin(k)]), .045, .045, .08, 40).lump(0, .3, .13, .17, .1).lump(.05, .44, .08, .07, .1)
            for s in (-1, 1):
                r.leaf(0, -.62, np.pi / 2 + s * .5, .5, .26, .09)
            r.leaf(0, -.66, np.pi / 2, .6, .24, .1)
        elif name == "figure":
            r = Relief(-.42, .42, -.75, .75, .07)
            r.putto(0, .12, 1.15, .08)
        else:
            r = Relief(-1.5, 1.5, -.12, .72, .075)
            for s in (-1, 1):
                r.scroll(s * .6, .14, .17, .05, .09, s).leaf(s * .75, .08, np.pi / 2 - s * 1.25, .6, .2, .08)
            r.lump(0, .3, .24, .3, .12)
        _tpl[name] = r.mesh()
    return _tpl[name]


def portal(m, f, t, far, rng):
    w = 2.1
    box(m, "stone", f, t - 3.0, t + 3.0, BASE, SHOP + .45, 0, .45, CARVED, "lr")
    front(m, "stone", f.at(0, 0, .45), t - 3.0, t + 3.0, STREET - 1.1, SHOP + .45, [Op(t, 2 * w - .9, STREET - 1.0, 39.6)], CARVED, far)
    g = f.at(0, 0, .45)
    ring = Op(t, 2 * w - .9, STREET - 1.0, 39.6).ring()
    reveal(m, "stone", g, ring, .9, shade(CARVED, .9))
    n = .48 if far else -.4
    pane(m, f, [(t - w + .45, STREET - 1.0), (t + w - .45, STREET - 1.0), (t + w - .45, 39.6), (t - w + .45, 39.6)], n, shade(PANES[0], .8), .9)
    if far:
        return
    for a, b, c, d in ((-1.65, 1.65, 38.35, 38.5), (-.05, .05, BASE, 38.4), (-1.1, -1.0, BASE, 38.4), (1.0, 1.1, BASE, 38.4), (-1.65, -1.55, BASE, 39.6), (1.55, 1.65, BASE, 39.6)):
        box(m, "trim", f, t + a, t + b, c, d, n, n + .1, DARK, "flrtd")
    rect(m, "stone", g, t - w + .1, t - w + .4, STREET - .5, 40.0, .03, shade(CARVED, .82))
    rect(m, "stone", g, t + w - .4, t + w - .1, STREET - .5, 40.0, .03, shade(CARVED, .82))
    box(m, "stone", g, t - w + .1, t + w - .1, 39.7, 39.95, 0, .08, shade(CARVED, .9), "flrtd")
    for s in (-1, 1):
        for y in (37.2, 38.7, 40.2):
            place(m, g.at(t + s * 2.55, y, .02), carving("medal"), shade(CARVED, 1.08), flip=s < 0)
    box(m, "stone", g, t - 3.1, t + 3.1, SHOP + .3, SHOP + .5, 0, .18, STONE, "flrtd")


def side(m, i, k, far, rng):
    a, b = (np.array(RING[j % 6], float) for j in (i, i + 1))
    f, L = Frame.edge(a, b, 0)
    corner = k == 1
    edge = .35 if corner else 1.0
    p = (L - 2 * edge) / k
    ts = [edge + p * (j + .5) for j in range(k)]
    wide = p - (1.2 if corner else 1.75 if p > 5.2 else 1.5)  # window group between the piers
    gate = k // 2 if k % 2 and not corner else -1
    shops = [Op(t, p - 1.35, STREET + .55, 40.15) for j, t in enumerate(ts) if j != gate]
    tall = [Op(t, wide, SHOP + .75, RIBS) for t in ts]
    attic = [Op(t, wide, 53.55, 55.0) for t in ts]
    holes = ([] if gate < 0 else [Op(ts[gate], 3.4, STREET - 1.0, 39.7)])
    front(m, "stone", f, 0, L, BASE, EAVE, shops + tall + attic + holes, shade(STONE, .9), far)
    courses(m, f, 0, L, STREET + .5, SHOP, shops + holes, STONE, rng, far, 1.1, .75, .02, .025)
    courses(m, f, 0, L, SHOP + .5, 53.0, tall, STONE, rng, far, 1.2, .62, .02, .02, spread=.11)
    for o in shops:
        glow = rng.uniform(.8, 1.3)
        pane(m, f, o.ring(), .04 if far else -.35, shade(PANES[0], 1.1), glow)
        if far:
            continue
        reveal(m, "stone", f, o.ring(), .35, STONE)
        for y in (o.y0 + .06, 38.9):
            box(m, "trim", f, o.t - o.w / 2, o.t + o.w / 2, y - .05, y + .05, -.35, -.24, DARK, "ftd")
        box(m, "trim", f, o.t - o.w / 2, o.t + o.w / 2, 39.65, 40.15, -.35, -.2, DARK, "fd")
        for q in (-.5, .5):
            box(m, "trim", f, o.t + q * (o.w - .1) - .05, o.t + q * (o.w - .1) + .05, o.y0, o.y1, -.35, -.24, DARK, "flr")
        for q in np.linspace(-.5, .5, int(o.w / .42))[1:-1]:  # drops under the lintel
            box(m, "stone", f, o.t + q * o.w - .07, o.t + q * o.w + .07, 40.18, 40.36, 0, .14, STONE, "flrd")
    if not far:  # fluted piers of the shop storey
        for t in [edge + p * j for j in range(k + 1)]:
            for q in (-.42, -.14, .14, .42):
                if .1 < t + q < L - .1:
                    box(m, "stone", f, t + q - .09, t + q + .09, STREET + .5, 40.2, 0, .09, shade(STONE, 1.05), "flr")
            box(m, "stone", f, max(t - .66, 0), min(t + .66, L), 40.2, 40.42, 0, .16, STONE, "flrtd")
    cornice(m, f, -.05, L + .05, SHOP, .5, .32, STONE, far)
    n = 2 if corner else 3
    for g, hi in ((tall, True), (attic, False)):
        for o in g:
            w = o.w / n
            x0 = o.t - o.w / 2
            if not far:
                reveal(m, "stone", f, o.ring(), .55, STONE)
            for c in range(n):
                ys = np.linspace(o.y0, o.y1, 5) if hi else (o.y0, o.y1)
                for y0, y1 in zip(ys, ys[1:]):
                    glow = rng.uniform(.4, .9) if rng.random() < .35 else .04
                    pane(m, f, [(x0 + w * c, y0), (x0 + w * (c + 1), y0), (x0 + w * (c + 1), y1), (x0 + w * c, y1)], .03 if far else -.5, shade(PANES[rng.integers(4)], .9), glow)
                    if hi and not far:
                        box(m, "trim", f, x0 + w * c, x0 + w * (c + 1), y0 - .32, y0 + .1, -.5, -.4, BRONZE, "ftd")
                        box(m, "trim", f, x0 + w * (c + .5) - .03, x0 + w * (c + .5) + .03, y0, y1, -.5, -.43, DARK, "flr")
                if c:
                    r = .2 if hi else .24
                    if far:
                        rect(m, "stone", f, x0 + w * c - r, x0 + w * c + r, o.y0, o.y1, .06, STONE)
                    else:
                        box(m, "stone", f, x0 + w * c - r, x0 + w * c + r, o.y0, o.y1, -.5, -.04, shade(STONE, 1.04), "flr")
                        if hi:
                            box(m, "stone", f, x0 + w * c - .09, x0 + w * c + .09, o.y0, o.y1 - .3, -.04, .05, STONE, "flrt")
    if not far:
        for t in [edge + p * j for j in range(k + 1)]:  # flat pilasters between the groups, figures above them
            for q in (-.46, .46):
                if .25 < t + q < L - .25:
                    box(m, "stone", f, t + q - .2, t + q + .2, SHOP + .5, 51.9, 0, .1, shade(STONE, 1.03), "flrt")
            if .7 < t < L - .7:
                place(m, f.at(t, 54.25, .02), carving("figure"), shade(CARVED, 1.05))
        for t in np.arange(.2, L, .36):
            box(m, "stone", f, t - .1, t + .1, 51.85, 52.02, 0, .15, STONE, "flrd")
    cornice(m, f, -.05, L + .05, 52.0, .5, .4, STONE, far)
    if not corner:
        for j, t in enumerate(ts):
            if j % 2:
                gable(m, f, t, p - .5, 52.5, .72, .3, shade(STONE, 1.04))
                place(m, f.at(t, 52.62, .3 * .6), carving("leaves"), CARVED, s=.75)
    cornice(m, f, -.05, L + .05, 53.05, .3, .2, STONE, far)
    cornice(m, f, -.05, L + .05, 55.3, EAVE - 55.3, .75, STONE, far, .42)
    if gate >= 0:
        portal(m, f, ts[gate], far, rng)
    return f, L, ts


def dormer(m, f, t, back, far, rng, w=3.7, h=1.75, y=57.35):
    """Round window under a small vault that runs back into the roof; back(y) is how far the roof lies behind the wall."""
    k = np.linspace(0, np.pi, 7 if far else 13)
    x, z = t - w / 2 * np.cos(k), y + h * np.sin(k)
    n0 = -back(y) + .25
    e = np.column_stack([x, z])
    c = np.array([t, y])
    s = c + (e - c) * [.88, .84]
    pane(m, f, s, n0 - .12, PANES[1], .5 if rng.random() < .4 else .04)
    for i in range(len(e) - 1):
        (a, p), (b, q) = e[i], e[i + 1]
        m.add("slate", f([a, b, b, a, b, a], [p, q, q, p, q, p], [n0, n0, -back(q) - .1, n0, -back(q) - .1, -back(p) - .1]), shade(SLATE, 1.1))
        (u, v), (r, o) = s[i], s[i + 1]
        m.add("trim", f([a, u, r, a, r, b], [p, v, o, p, o, q], [n0] * 6), shade(SLATE, .75))
    if far:
        return
    box(m, "trim", f, t - w / 2, t + w / 2, y - .12, y + .06, n0 - .3, n0 + .08, shade(SLATE, .8), "ftlr")
    for q in np.linspace(-.8, .8, 6):
        top = y + h * .84 * np.sqrt(max(1 - (q / .88) ** 2, 0))
        box(m, "trim", f, t + q * w / 2 - .035, t + q * w / 2 + .035, y, top, n0 - .12, n0 - .04, shade(DARK, 1.4), "flr")
    box(m, "trim", f, t - w * .4, t + w * .4, y + .72, y + .79, n0 - .12, n0 - .04, shade(DARK, 1.4), "ftd")


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "carsch", EAVE, STREET
    rng = np.random.default_rng(1915)
    V = lambda q, y: (q[0], y, q[1])  # noqa: E731
    out = Polygon(RING).buffer(.7, join_style=2)
    flat(m, "slate", out.difference(Polygon(RING).buffer(-.3, join_style=2)), EAVE, SLATE)
    for i, k in SIDES:
        f, L, ts = side(m, i, k, far, rng)
        a, b, c, d = RING[i], RING[(i + 1) % 6], TOP_RING[(i + 1) % 6], TOP_RING[i]
        m.add("slate", [V(a, EAVE), V(b, EAVE), V(c, TOP), V(a, EAVE), V(c, TOP), V(d, TOP)], SLATE)
        mid = f(L / 2, 0, 0)
        run = abs(float(np.dot(np.array([(c[0] + d[0]) / 2 - mid[0], 0, (c[1] + d[1]) / 2 - mid[2]]), f.n)))
        if k > 1:
            step = 5 if i in (0, 3) else 3
            for j in range(step):
                dormer(m, f, L * (.5 + (j - (step - 1) / 2) * (.155 if step == 5 else .24)), lambda y, r=run: (y - EAVE) / (TOP - EAVE) * r, far, rng)
    flat(m, "slate", Polygon(TOP_RING), TOP, shade(SLATE, .9))
    if not far:
        for x, z, h in ((-6288, -8216, 2.2), (-6290.5, -8219, 1.5), (-6291, -8228, 2.6), (-6294, -8230, 1.4), (-6289, -8238, 1.8)):
            post(m, x, z, TOP, TOP + h, .22, lin("#A9ABAE"), 6)
    cx.solid(Polygon(RING), BASE, EAVE)
    for h in np.arange(0, 1, .25):  # the roof in four steps: something to stand on where the slope is
        q = [np.array(a) * (1 - h - .25) + np.array(b) * (h + .25) for a, b in zip(RING, TOP_RING)]
        cx.solid(Polygon(q).buffer(0), EAVE, EAVE + (h + .25) * (TOP - EAVE))
    cx.replaced += ["DENW20AL00009T4J"]
    return cx


NOTES = {"farDistance": 320}
CREDITS = """Carsch-Haus, department store on the Heinrich-Heine-Allee. Own model, built in code (tools/bake/landmarks/carsch_haus.py).
Plan and heights: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/carschhaus/CREDITS.txt); no photo is part of the model.
The carvings are own simple shapes, not copies; no shop lettering.
"""

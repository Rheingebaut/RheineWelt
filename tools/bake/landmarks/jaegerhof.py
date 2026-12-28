"""Schloss Jägerhof at the east end of the Hofgarten: pink plaster between grey stone, slate mansard roofs, a taller centre with
rounded shoulders, balcony and coat of arms. The front looks west down the avenue. Sides and back follow the front: no open photo shows them."""
import numpy as np
from city import WARM, WHITE, ball, lit_parts
from geom import Clay, Frame, Op, band, box, fill, glazing, lin, oval, railing, rect, reveal, roof, rustic, shade, sweep, wall
from schloss import Ctx, steps
from shapely.geometry import Polygon

O, U, N = np.array([-5464.3, -8827.95]), np.array([0.42195, 0.90662]), np.array([-0.90662, 0.42195])  # middle of the front, along it (southwards), out of it
ANCHOR = (-5456.0, 0.0, -8831.0)
LOD2 = {"345_5677": ["DENW20AL0000qW05"]}
PINK, STONE, SLATE, SLATE2, LEAD, PAINT, IRON, PLINTH = (lin(h) for h in ("#D88E78", "#A39C8D", "#3C3F44", "#34373C", "#8D949B", "#ECEBE6", "#24282A", "#B9B4A8"))
W = lambda p: O + np.asarray(p, float)[..., 0:1] * U + np.asarray(p, float)[..., 1:2] * N  # noqa: E731
# plan of the state's building model, straightened: (along the front, outwards)
FRONT = [(-17.67, -1.42), (-11.58, -1.42), (-11.58, -1.98), (-5.3, -1.98), (-5.3, -1.55), (-4.5, -1.5), (-3.15, -.33), (-2.92, 0), (2.92, 0), (3.15, -.33), (4.5, -1.5),
         (5.3, -1.55), (5.3, -1.98), (11.58, -1.98), (11.58, -1.42), (17.67, -1.42)]
BACK = [(17.67, -15.9), (11.6, -15.9), (11.6, -15.3), (5.3, -15.3), (5.0, -17.3), (4.4, -17.8), (-4.4, -17.8), (-5.0, -17.3), (-5.3, -15.3), (-11.6, -15.3), (-11.6, -15.9), (-17.67, -15.9)]
CENTRE = FRONT[4:12] + [(5.3, -9.5), (-5.3, -9.5)]
EAVE, TOP2, BREAK = 10.9, 14.9, 14.1  # heights above the ground: main cornice, upper cornice of the centre, edge in the mansard roof


def window(m, f, t, y0, y1, w=1.22, rise=.2, d=.22, frame=.2, bars=(4, 6), key=True, transom=True):
    """Tall window with small panes in a stone frame with a keystone. Returns the opening."""
    op = Op(t, w, y0, y1, rise, 6 if rise < w / 2 else 10)
    big = op.grow(frame, down=.16)
    if m.far:
        rect(m, "stone", f, t - w / 2 - frame, t + w / 2 + frame, y0 - .16, y1 + frame, .03, STONE)
    else:
        band(m, "stone", f, op.ring(), big.ring(), 0, .06, STONE, inner=False)
        reveal(m, "stone", f, op.ring(), d, shade(STONE, .85), n=.06)
        if key:
            box(m, "stone", f, t - .13, t + .13, y1 - .02, y1 + frame + .12, .05, .12, STONE)
    glazing(m, f, op, d, PAINT, bars=bars, transom=y0 + (y1 - y0) * .66 if transom else None, frame=.07, mull=w > .9)
    return op


def dormer(m, f, t, y, back, w=1.0, h=1.35):
    """Dormer with a flat arched lead roof on the steep part of the roof; f stands on the wall below, back = how far behind it."""
    g = f.at(t, y, -back)
    op = Op(0, w, 0, h, .16, 6)
    out = op.grow(.17, down=.05)
    if m.far:
        rect(m, "trim", g, -w / 2 - .17, w / 2 + .17, -.05, h + .15, .02, LEAD)
        rect(m, "glass", g, -w / 2, w / 2, 0, h, .05, (0, 0, 0), [(0, 0), (1, 0), (1, 1), (0, 1)])
    else:
        band(m, "trim", g, op.ring(), out.ring(), -.1, .06, LEAD)
        glazing(m, g, op, .06, PAINT, bars=(4, 4), frame=.07)
    r = out.ring()[2:]
    for a, b in zip(r, r[1:]):  # curved lid and cheeks, running back into the slates
        P = [g(a[0], a[1], .16), g(b[0], b[1], .16), g(b[0], b[1], -1.5), g(a[0], a[1], -1.5)]
        m.add("trim", [P[0], P[1], P[2], P[0], P[2], P[3]], LEAD)
    for s in (-1, 1):
        x = s * (w / 2 + .17)
        P = [g(x, -.05, .02), g(x, h, .02), g(x, h, -1.5), g(x, -.05, -.3)]
        P = P if s < 0 else P[::-1]
        m.add("trim", [P[0], P[1], P[2], P[0], P[2], P[3]], SLATE2)


def eye(m, f, t, y, back, r=.36):
    """Round dormer."""
    g = f.at(t, y, -back)
    k = 8 if m.far else 14
    fill(m, "glass", g, [oval(0, 0, r, r, k)], .02, (0, 0, 0), (-r, r, -r, r))
    ro, ri = oval(0, 0, r + .22, r + .22, k), oval(0, 0, r, r, k)
    band(m, "trim", g, ri, ro, -1.7, .1, LEAD)
    if not m.far:
        for a, b in ((.025, r), (r, .025)):
            rect(m, "trim", g, -a, a, -b, b, .05, PAINT)
        box(m, "trim", g, -r - .3, r + .3, -r - .5, -r - .16, -.5, .1, LEAD)


def arms(cx, f):
    """Two shields under a crown between two resting lions; stone without the real bearings."""
    c, p = Clay(.05), lambda x, y, z=0.0: np.array([x, y, z], float)
    for s in (-1, 1):
        c.ball(p(s * .4, 1.12, .05), (.4, .56, .12))  # the two shields, flat, each in a rim
        for a in np.linspace(0, 2 * np.pi, 11)[:-1]:
            d = a + 2 * np.pi / 10
            c.limb(p(s * .42 + .44 * np.cos(a), 1.12 + .62 * np.sin(a), .12), p(s * .42 + .44 * np.cos(d), 1.12 + .62 * np.sin(d), .12), .065)
        for k in range(3):  # folds of the cloth behind the shields
            c.limb(p(s * (.95 + .14 * k), .35, -.02 * k), p(s * (1.02 + .15 * k), 1.55, -.03 * k), .11, .1).limb(p(s * (1.02 + .15 * k), 1.55, -.03 * k), p(s * .45, 2.15 + .05 * k, 0), .1, .07)
        c.ball(p(s * 1.38, 1.72, .05), .17)
        c.limb(p(s * 1.95, .4, .05), p(s * 2.6, .34, .05), .27, .24)  # lion: body, chest, head, paws, tail
        c.limb(p(s * 1.95, .45, .1), p(s * 1.86, .95, .14), .25, .24).ball(p(s * 1.84, 1.22, .2), (.21, .23, .22)).limb(p(s * 1.8, 1.17, .35), p(s * 1.76, 1.13, .46), .1, .07)
        for z in (.05, .38):
            c.limb(p(s * 1.85, .7, z), p(s * 1.68, .14, z + .05), .1, .08).limb(p(s * 1.68, .12, z + .05), p(s * 1.5, .1, z + .07), .085, .07)
        c.limb(p(s * 2.75, .3, .05), p(s * 2.95, .75, .05), .06, .07)
    c.limb(p(-1.2, .16, 0), p(1.2, .16, 0), .2, .2)
    c.limb(p(-.42, 2.36, .05), p(.42, 2.36, .05), .09)  # crown: ring, five bows, ball
    for x in (-.4, -.2, 0, .2, .4):
        c.limb(p(x, 2.38, .1), p(x * 1.2, 2.62, .1), .065).limb(p(x * 1.2, 2.62, .1), p(0, 2.86, .05), .065, .05)
    c.ball(p(0, 2.98, .05), .1)
    V, Nn, soft = c.mesh(.2 if cx.m.far else .085)
    at = f(V[..., 0], V[..., 1], V[..., 2])
    n = Nn[..., 0, None] * f.t + Nn[..., 1, None] * np.array([0, 1.0, 0]) + Nn[..., 2, None] * f.n
    with lit_parts(cx.m, WHITE, .35) as q:
        q.add("x", at, soft[..., None] * np.array(STONE), N=n)
    box(cx.m, "stone", f, -3.1, 3.1, -.25, .12, -.5, .5, STONE)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    ring = W(FRONT + BACK)
    B = max(float(ground(*p)) for p in ring)  # highest ground along the walls
    m.group, m.base, m.eave = "jaegerhof", B, B + EAVE
    main, centre = Polygon(ring), Polygon(W(CENTRE))
    deep = min(float(ground(*p)) for p in ring) - B - .6
    lo, up = (1.55, 4.75), (6.3, 9.4)
    edges = list(zip(ring, np.roll(ring, -1, 0)))
    for i, (a, b) in enumerate(edges):
        f, L = Frame.edge(a, b, B)
        ops = []
        if i in (0, 14):  # corner projections
            ts = [1.95, 4.2] if i == 0 else [L - 4.2, L - 1.95]
            ops = [window(m, f, t, *y) for t in ts for y in (lo, up)]
        elif i in (2, 12):  # wings
            ts = [1.85, 5.0] if i == 2 else [L - 5.0, L - 1.85]
            ops = [window(m, f, t, *y) for t in ts for y in (lo, up)]
        elif i in (5, 9):  # rounded shoulders
            ops = [window(m, f, L / 2, *lo, w=1.0, frame=.16), window(m, f, L / 2, up[0], 9.35, w=1.0, rise=.5, frame=.16)]
        elif i == 7:
            ops = [window(m, f, L / 2, up[0] - .4, 9.7, w=1.8, rise=.9, frame=.3, bars=(6, 7)), window(m, f, L / 2, .95, 4.75, w=1.9, rise=.3, frame=.34, bars=(4, 6), key=False)]
        elif L > 3:  # sides and back
            k = max(1, int(round((L - 1.4) / 2.9)))
            ops = [window(m, f, .7 + (L - 1.4) * (j + .5) / k, *y) for j in range(k) for y in (lo, up)]
        rect(m, "stone", f, 0, L, deep, .75, .05, PLINTH)
        wall(m, "render", f, 0, L, .75, EAVE, ops, PINK)
        # stone strips: at the corners of the projections, of the centre and round the shoulders
        strips = {0: ((0, .95), (L - 1.0, L)), 14: ((0, 1.0), (L - .95, L)), 4: ((0, L),), 10: ((0, L),), 7: ((0, .75), (L - .75, L)), 15: ((0, .9), (L - .9, L)), 27: ((0, .9), (L - .9, L)),
                  16: ((0, .9), (L - .9, L)), 26: ((0, .9), (L - .9, L))}.get(i, ())
        for t0, t1 in strips:
            rustic(m, f, t0, t1, .75, EAVE - .65, STONE, course=.52, proud=.09)
        if i == 7:  # flat pilasters beside the balcony door
            for t in (1.12, L - 1.12):
                box(m, "stone", f, t - .24, t + .24, 6.05, 9.6, 0, .1, STONE)
                box(m, "stone", f, t - .33, t + .33, 9.6, 10.1, 0, .17, STONE)
        if not far and i < 15 and L > 1.7 and i != 7:
            for t in ([o.t for o in ops[::2]] if len(ops) > 2 else [L / 2]):  # cellar windows
                rect(m, "trim", f, t - .32, t + .32, .2, .6, .06, IRON)
    sweep(m, "stone", ring, [(.05, .72), (.1, .72), (.1, .82), (0, .86)], PLINTH, y=B)
    sweep(m, "stone", ring, [(0, 5.35), (.1, 5.38), (.1, 5.78), (.2, 5.84), (.2, 5.96), (0, 6.02)], STONE, y=B)
    sweep(m, "stone", ring, [(0, EAVE - .72), (.08, EAVE - .7), (.08, EAVE - .4), (.28, EAVE - .24), (.46, EAVE - .1), (.5, EAVE + .04), (.4, EAVE + .1)], STONE, y=B)
    roof(m, main.buffer(.42, join_style=2), [(0, EAVE + .06, "slate", SLATE), (.62, EAVE + .5, "slate", SLATE), (1.05, EAVE + 1.4, "slate", SLATE), (1.5, BREAK, "trim", LEAD),
                                             (1.42, BREAK + .02, "trim", LEAD), (1.56, BREAK + .1, "slate", SLATE2), (7.6, 16.9, "slate", SLATE2)], y=B)
    # third storey of the centre with its own mansard roof
    c = W(CENTRE)
    for i, (a, b) in enumerate(zip(c, np.roll(c, -1, 0))):
        f, L = Frame.edge(a, b, B)
        ops = []
        if i == 3:
            ops = [window(m, f, L / 2, 12.0, 13.7, w=1.8, rise=.2, frame=.22, bars=(6, 4), transom=False)]
        elif i in (1, 5):
            ops = [window(m, f, L / 2, 12.0, 13.7, w=.98, rise=.18, frame=.16, bars=(4, 4), transom=False)]
        wall(m, "render", f, 0, L, EAVE - .1, TOP2, ops, PINK)
        for t0, t1 in {3: ((0, .75), (L - .75, L)), 0: ((0, L),), 6: ((0, L),)}.get(i, ()):
            rustic(m, f, t0, t1, EAVE + .1, TOP2 - .5, STONE, course=.52, proud=.09)
        if i == 3:
            for t in (1.12, L - 1.12):
                box(m, "stone", f, t - .22, t + .22, EAVE + .15, TOP2 - .45, 0, .1, STONE)
                if not far:
                    ball(m, tuple(f(t, TOP2 - .75, .16)), .2, STONE, None, 0, 6, 4)
    sweep(m, "stone", c, [(0, TOP2 - .55), (.08, TOP2 - .5), (.08, TOP2 - .3), (.3, TOP2 - .14), (.44, TOP2), (.46, TOP2 + .12), (.36, TOP2 + .16)], STONE, y=B)
    roof(m, centre.buffer(.38, join_style=2), [(0, TOP2 + .12, "slate", SLATE), (.5, TOP2 + .6, "slate", SLATE), (.95, 16.6, "slate", SLATE), (1.3, 17.7, "trim", LEAD), (1.22, 17.72, "trim", LEAD),
                                               (1.36, 17.8, "slate", SLATE2), (4.9, 19.0, "slate", SLATE2)], y=B)
    f = Frame.edge(ring[7], ring[8], B)[0]
    L = 5.84
    box(m, "slate", f, L / 2 - .55, L / 2 + .55, 18.4, 19.5, -5.4, -4.5, SLATE2, "fblrt")
    arms(cx, f.at(L / 2, TOP2 + .3, -.1))
    for i, ts in ((0, (1.95, 4.2)), (2, (1.85, 5.0)), (12, (1.28, 4.43)), (14, (1.9, 4.14))):
        g = Frame.edge(ring[i], ring[i + 1], B)[0]
        for t in ts:
            dormer(m, g, t, EAVE + .75, .45)
        if i in (2, 12):
            for t in ts:
                eye(m, g, t, BREAK + .62, 2.2)
    for i in (5, 9):
        eye(m, Frame.edge(ring[i], ring[i + 1], B)[0], .9, 16.2, .05)
    for i in (15, 27):  # the two sides
        g, L2 = Frame.edge(ring[i], ring[(i + 1) % len(ring)], B)
        k = max(1, int(round((L2 - 1.4) / 2.9)))
        for j in range(k):
            dormer(m, g, .7 + (L2 - 1.4) * (j + .5) / k, EAVE + .75, .45)
    # balcony, door, lamps, steps
    q = Polygon(W([(-2.05, -.2), (-2.05, .55), (-1.5, 1.05), (1.5, 1.05), (2.05, .55), (2.05, -.2)]))
    sweep(m, "stone", np.array(q.exterior.coords)[:-1][::1] if q.exterior.is_ccw is False else np.array(q.exterior.coords)[:-1][::-1], [(-.35, 5.0), (-.05, 5.2), (0, 5.45), (0, 5.62)], STONE, y=B)
    from geom import flat
    flat(m, "stone", q, B + 5.62, STONE)
    railing(m, W([(-1.98, 0), (-1.98, .5), (-1.46, .97), (1.46, .97), (1.98, .5), (1.98, 0)]), B + 5.62, .95, IRON, pitch=.13)
    for s in (-1, 1):
        t = L / 2 + s * 1.45
        box(m, "stone", f, t - .16, t + .16, 4.5, 5.2, .05, .55, STONE)
        with lit_parts(m, WARM, 1.6) as z:
            box(z, "x", f, t + s * .3 - .16, t + s * .3 + .16, 3.45, 4.0, .28, .6, (.75, .66, .45))
        if not far:
            box(m, "trim", f, t + s * .3 - .2, t + s * .3 + .2, 4.0, 4.12, .24, .64, IRON)
            box(m, "trim", f, t + s * .3 - .03, t + s * .3 + .03, 3.0, 3.5, .05, .46, IRON)
    door = Polygon(W([(-1.5, .02), (-1.5, .9), (1.5, .9), (1.5, .02)]))
    half = Polygon(W([(-8, .03), (-8, 8), (8, 8), (8, .03)]))
    steps(cx, door, 5, .17, .36, B + .9, clip=half)
    cx.pads.clear()  # the steps stand on the ground as it is
    if not far:
        for s in (-1, 1):
            railing(m, W([(s * 1.75, .5), (s * 2.6, 2.4)]), lambda x, z: B + .9 - .85 * float(np.clip(((np.array([x, z]) - O) @ N - .5) / 1.9, 0, 1)), .9, IRON, pitch=.9)
    cx.solid(main, B + deep, B + EAVE)
    cx.solid(main.buffer(-1.0), B + EAVE - .2, B + BREAK)  # the roof in steps, for a landing helicopter
    cx.solid(main.buffer(-4.2), B + BREAK - .2, B + 15.7)
    cx.solid(centre, B + EAVE - .2, B + 17.7)
    cx.replaced += LOD2["345_5677"]
    cx.notes = {"clears": {"trees": [[-5467.2, -8833.2], [-5466.7, -8827.3], [-5460.2, -8818.2]]}}  # edges of the front and the steps, taken for trees
    return cx


NOTES = {"farDistance": 260}
CREDITS = """Schloss Jägerhof, Düsseldorf. Own model, built in code (tools/bake/landmarks/jaegerhof.py).
Plan and total height: building model LoD2 and terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours of the front after open photos from Wikimedia Commons, named in CREDITS.md; no photo is part of the model. Sides and back are assumed. The coat of arms carries no real bearings.
"""

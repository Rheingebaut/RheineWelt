"""Ratinger Tor: two white guard houses like small Doric temples, one on each side of the avenue, and the curved wall with a bench beside the southern one."""
import numpy as np
from geom import Frame, box, fill, flat, lin, rect, shade, skirt, sweep
from schloss import Ctx
from shapely.geometry import Point, Polygon

ANCHOR = (-6171.0, 0.0, -8725.0)
LOD2 = {"344_5677": ["DENW20AL00009S81", "DENW20AL00009T6d", "DENW20AL00012gyu"]}
WHITE, WARMW, SLATE, WREATH, DARK, SHADOW = (lin(h) for h in ("#EFEDE6", "#E6E2D7", "#3B3E42", "#7A5A38", "#2A2E31", "#8E8A80"))
E1, S1 = np.array([0.98896, -0.14815]), np.array([0.14815, 0.98896])  # eastwards along the avenue, southwards across it
# middle of the avenue front, direction away from the avenue, half round window in the gable
HOUSES = (("north", np.array([-6171.35, -8733.25]), -1, False), ("south", np.array([-6168.9, -8716.32]), 1, True))
HW, DEPTH = 6.25, 9.1  # half width along the avenue, depth
ORDER, ARCH, FRIEZE, CORN, RIDGE = 4.95, 5.65, 6.4, 7.1, 9.1  # tops of capitals, beam, frieze, cornice, roof
WALL = [(0, 0), (-0.03, 0.43), (-0.21, 1.21), (-0.51, 1.87), (-0.88, 2.41), (-1.26, 2.81), (-1.66, 3.15), (-2.15, 3.44), (-2.74, 3.67), (-3.45, 3.82), (-4.26, 3.83), (-4.77, 3.75), (-5.92, 9.45)]


def column(m, c, y0, y1, r=.53):
    """Fluted Doric column without a base."""
    k = 8 if m.far else 32
    a = np.linspace(0, 2 * np.pi, k, endpoint=False)
    flute = np.ones(k) if m.far else np.where(np.arange(k) % 2, .925, 1.0)
    rows = [(1.0, y0), (.97, y0 + (y1 - y0) * .4), (.8, y1 - .42)]
    P = [np.column_stack([c[0] + r * s * flute * np.cos(a), np.full(k, y), c[1] - r * s * flute * np.sin(a)]) for s, y in rows]
    j = (np.arange(k) + 1) % k
    m.add("stone", np.vstack([np.stack([p, p[j], q[j], p, q[j], q], 1).reshape(-1, 3, 3) for p, q in zip(P, P[1:])]), WHITE)
    b = np.linspace(0, 2 * np.pi, 8 if m.far else 14, endpoint=False)  # round cushion under a square slab
    Q = [np.column_stack([c[0] + r * s * np.cos(b), np.full(len(b), y), c[1] - r * s * np.sin(b)]) for s, y in ((.8, y1 - .42), (.84, y1 - .36), (1.12, y1 - .2))]
    j = (np.arange(len(b)) + 1) % len(b)
    m.add("stone", np.vstack([np.stack([p, p[j], q[j], p, q[j], q], 1).reshape(-1, 3, 3) for p, q in zip(Q, Q[1:])]), WHITE, crease=50)


def house(cx, mid, out, lunette):
    m, B = cx.m, None
    S = S1 * out  # away from the avenue
    P = lambda u, d: mid + E1 * u + S * d  # noqa: E731  u along the avenue, d away from it
    corners = [P(-HW, 0), P(HW, 0), P(HW, DEPTH), P(-HW, DEPTH)]
    G = [float(cx.ground(*c)) for c in corners]
    B = max(G) + .06
    low = min(G) - B - .5
    m.base, m.eave = B, B + CORN
    q = lambda u0, u1, d0, d1: Polygon([P(u0, d0), P(u1, d0), P(u1, d1), P(u0, d1)])  # noqa: E731
    slab = lambda poly, y0, y1, col=WHITE, under=True: (skirt(m, "stone", poly, B + y0, B + y1, col), flat(m, "stone", poly, B + y1, col), under and flat(m, "stone", poly, B + y0, shade(col, .8), up=False))  # noqa: E731
    slab(q(-HW - .1, HW + .1, -.1, DEPTH + .1), low, .1, SHADOW, False)
    # columns: six to the avenue in two groups of three, on each side three more and a corner pillar
    e = HW - .56
    us = [-e, -e + 2.12, -e + 4.24, e - 4.24, e - 2.12, e]
    ds = [.56 + (DEPTH - 1.2) * k / 4 for k in range(1, 4)]
    spots = [P(u, .56) for u in us] + [P(s * e, d) for s in (-1, 1) for d in ds]
    ax = Frame((0, B, 0), (E1[0], 0, E1[1]))
    for c in spots:
        column(m, c, B + .1, B + ORDER)
        f = Frame((c[0], B, c[1]), ax.t)
        box(m, "stone", f, -.62, .62, ORDER - .2, ORDER, -.62, .62, WHITE, "fblrd")
        cx.solid(Point(c).buffer(.5, 2), B + low, B + ORDER, top=False)
    for s in (-1, 1):
        a, b = sorted((s * HW, s * (HW - 1.15)))
        slab(q(a, b, DEPTH - 1.2, DEPTH), .1, ORDER - .25)
        slab(q(a - .06, b + .06, DEPTH - 1.26, DEPTH + .06), ORDER - .25, ORDER)
        cx.solid(q(a, b, DEPTH - 1.2, DEPTH), B + low, B + ORDER, top=False)
    # inner walls of long smooth blocks
    cella = q(-HW + 2.15, HW - 2.15, 2.15, DEPTH - .25)
    ring = np.array(cella.exterior.coords)[:-1]
    if Polygon(ring).exterior.is_ccw:
        ring = ring[::-1]
    cx.solid(cella, B + low, B + ORDER, top=False)
    for a, b in zip(ring, np.roll(ring, -1, 0)):
        f, L = Frame.edge(a, b, B)
        rect(m, "stone", f, 0, L, .1, ORDER, 0, WARMW)
        if m.far:
            continue
        for y in np.arange(.55, ORDER - .1, .45):
            rect(m, "trim", f, 0, L, y - .018, y + .018, .006, SHADOW)
        for t in ((L / 2,) if L < 7 else (L / 2 - 1.9, L / 2 + 1.9)):  # glazed doors
            rect(m, "trim", f, t - .72, t + .72, .1, 2.95, .02, WHITE)
            rect(m, "glass", f, t - .6, t + .6, .75, 2.8, .035, (.25, .17, .08), [(0, 0), (1, 0), (1, 1), (0, 1)])
            for y in (1.4, 2.1):
                rect(m, "trim", f, t - .6, t + .6, y - .025, y + .025, .05, WHITE)
            rect(m, "trim", f, t - .03, t + .03, .1, 2.8, .055, WHITE)
    # beam, frieze and cornice all round
    outer = q(-HW, HW, 0, DEPTH)
    r = np.array(outer.exterior.coords)[:-1]
    if Polygon(r).exterior.is_ccw:
        r = r[::-1]
    flat(m, "stone", outer, B + ORDER, WARMW, up=False)
    for a, b in zip(r, np.roll(r, -1, 0)):
        f, L = Frame.edge(a, b, B)
        rect(m, "stone", f, 0, L, ORDER, FRIEZE, 0, WHITE)
        if m.far:
            continue
        box(m, "stone", f, 0, L, ARCH - .1, ARCH, 0, .06, WHITE, "ftd")
        k = int(round(L / 1.12))
        for i in range(k + 1):
            t = .3 + (L - .6) * i / k
            for o in (-.17, 0, .17):  # triglyph
                box(m, "stone", f, t + o - .06, t + o + .06, ARCH + .02, FRIEZE - .06, 0, .06, WHITE, "flr")
            box(m, "stone", f, t - .26, t + .26, ARCH - .2, ARCH - .12, 0, .05, WHITE, "flrd")
            if i < k:  # wreath, open at the top
                c = t + (L - .6) / k / 2
                w = np.radians(np.linspace(120, 420, 11))
                x, y = c + .19 * np.cos(w), (ARCH + FRIEZE) / 2 + .19 * np.sin(w)
                X, Y = c + .29 * np.cos(w), (ARCH + FRIEZE) / 2 + .29 * np.sin(w)
                V = np.stack([f(x[:-1], y[:-1], .05), f(X[:-1], Y[:-1], .05), f(X[1:], Y[1:], .05), f(x[:-1], y[:-1], .05), f(X[1:], Y[1:], .05), f(x[1:], y[1:], .05)], 1)
                m.add("trim", V.reshape(-1, 3, 3), WREATH)
    sweep(m, "stone", r, [(0, FRIEZE), (.1, FRIEZE + .06), (.1, FRIEZE + .14), (.5, FRIEZE + .2), (.5, FRIEZE + .42), (.62, CORN - .06), (.62, CORN)], WHITE, y=B)
    flat(m, "stone", outer.buffer(.62, join_style=2), B + CORN, WHITE)
    # gable roof with its ridge across the avenue, gables at both ends
    w = HW + .62
    for d, sg in ((-.62, -1), (DEPTH + .62, 1)):
        o = P(0, d)
        f = Frame((o[0], B, o[1]), tuple(np.array([E1[0], 0, E1[1]]) * (-1 if sg * out > 0 else 1)))
        f = f if f.n @ np.array([S[0], 0, S[1]]) * sg > 0 else Frame(f.o, -f.t)
        fill(m, "stone", f, [np.array([(-w + .3, CORN), (w - .3, CORN), (0, RIDGE - .12)])], -.5, WARMW)
        for s in (-1, 1):  # sloping cornice
            T = [f(s * w, CORN, 0), f(0, RIDGE, 0), f(0, RIDGE - .34, 0), f(s * (w - 1.1), CORN, 0)]
            D = [f(s * (w - 1.1), CORN, 0), f(0, RIDGE - .34, 0), f(0, RIDGE - .34, -.52), f(s * (w - 1.1), CORN, -.52)]
            for V in (T, D):
                V = V if s < 0 else V[::-1]
                m.add("stone", [V[0], V[1], V[2], V[0], V[2], V[3]] if s > 0 else [V[2], V[1], V[0], V[3], V[2], V[0]], WHITE)
        if lunette and sg < 0:
            a = np.linspace(0, np.pi, 12)
            fill(m, "glass", f, [np.column_stack([.78 * np.cos(a), CORN + .35 + .78 * np.sin(a)])], -.48, (0, 0, 0), (-.78, .78, CORN, CORN + 1.2))
            if not m.far:
                for x in (-.3, .3):
                    rect(m, "trim", f, x - .035, x + .035, CORN + .35, CORN + 1.03, -.46, WHITE)
    for s in (-1, 1):
        a, b, c, d = P(0, -.66), P(0, DEPTH + .66), P(s * (w + .04), DEPTH + .66), P(s * (w + .04), -.66)
        V = np.array([(a[0], B + RIDGE + .04, a[1]), (b[0], B + RIDGE + .04, b[1]), (c[0], B + CORN + .03, c[1]), (d[0], B + CORN + .03, d[1])])
        T = np.array([V[0], V[1], V[2], V[0], V[2], V[3]])
        m.add("slate", T if np.cross(T[1] - T[0], T[2] - T[0])[1] > 0 else T.reshape(2, 3, 3)[:, ::-1], SLATE)
    for d in (2.6, 6.4):
        p = q(-.65, .65, d, d + .8)
        skirt(m, "slate", p, B + RIDGE - .4, B + RIDGE + .45, DARK)
        flat(m, "slate", p, B + RIDGE + .45, DARK)
    cx.solid(outer.buffer(.5, join_style=2), B + ORDER, B + CORN)
    return B


def bench_wall(cx):
    m = cx.m
    o = np.array([-6175.32, -8706.0])
    p = np.array([o + E1 * a + S1 * b for a, b in WALL])
    from shapely.geometry import LineString
    line = LineString(p)
    body, cap = line.buffer(.26, cap_style=2, join_style=2), line.buffer(.34, cap_style=2, join_style=2)
    g = [float(cx.ground(*c)) for c in p]
    B, H = max(g), 2.35
    skirt(m, "stone", body, min(g) - .5, B + H, WHITE)
    skirt(m, "stone", cap, B + H, B + H + .2, WHITE)
    flat(m, "stone", cap, B + H, WHITE, up=False)
    flat(m, "stone", cap, B + H + .2, WHITE)
    cx.solid(body, min(g) - .5, B + H + .2)
    if not m.far:  # joints and the wooden bench on the hollow side
        for y in (.6, 1.1, 1.6, 2.1):
            skirt(m, "trim", line.buffer(.264, cap_style=2, join_style=2), B + y - .018, B + y + .018, SHADOW)
        arc = LineString(p[2:11])
        side = arc.buffer(.75, cap_style=2, single_sided=True)
        inner = side if side.centroid.distance(Point(o + E1 * -4 + S1 * 1)) < 2.2 else arc.buffer(-.75, cap_style=2, single_sided=True)
        seat = inner.difference(line.buffer(.3))
        skirt(m, "trim", seat, B + .42, B + .5, lin("#5E4630"))
        flat(m, "trim", seat, B + .5, lin("#6B5138"))
        flat(m, "trim", seat, B + .42, lin("#5E4630"), up=False)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    cx.m.group = "ratinger_tor"
    for _name, mid, out, lunette in HOUSES:
        house(cx, mid, out, lunette)
    bench_wall(cx)
    cx.replaced += LOD2["344_5677"]
    return cx


NOTES = {"farDistance": 240}
CREDITS = """Ratinger Tor, Düsseldorf: the two guard houses and the curved wall. Own model, built in code (tools/bake/landmarks/ratinger_tor.py).
Plan and heights: building model LoD2 and terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons, named in CREDITS.md; no photo is part of the model. The sides away from the crossing are assumed. Ornaments over the doors are left out.
"""

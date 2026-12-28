"""Girardetbrücke over the canal of the Königsallee, state of 2005: stone faces for the plain slab of tools/bake/bridges.py with one flat
arch, and at its four corners a stone pylon with a carved head and two iron lanterns. The iron railing between them is the world's own.
Edges and heights are those of the slab in the world."""
import numpy as np
from city import WARM, revolve
from geom import Clay, Frame, box, lin, shade, tube
from schloss import Ctx
from shapely.geometry import Polygon

ANCHOR = (-6095.0, 0.0, -8120.5)
STONE, DARK, IRON = lin("#A39A89"), lin("#7F786B"), lin("#1F2A26")
FOOT, SPRING, CROWN = 33.3, 34.1, 35.05  # the water of the terrain model stands at 34.0
SIDES = (((-6110.3, -8114.1), (-6079.1, -8115.13), 36.34, 36.42), ((-6079.1, -8125.23), (-6110.3, -8128.33), 36.40, 36.06))  # ends, height of the deck's edge there
END, POST = 3.3, 1.5  # from the end of the face to the arch; width of the posts beside it
NOTES = {"farDistance": 200}


class Slope(Frame):
    """Frame whose heights count from the edge of the deck, which rises along the bridge."""

    def __init__(self, o, t, k=0.0):
        super().__init__(o, t)
        self.k = k

    def __call__(self, t, y, n):
        return super().__call__(t, np.asarray(y, float) + self.k * np.asarray(t, float), n)


def arch(L, n):
    """Points (along, height above sea) of the flat arch, a piece of a circle."""
    h, r = L / 2 - END, CROWN - SPRING
    R = (h * h + r * r) / (2 * r)
    a = np.linspace(-np.arcsin(h / R), np.arcsin(h / R), n + 1)
    return L / 2 + R * np.sin(a), CROWN - R + R * np.cos(a), a


def side(cx, a, b, ya, yb, far):
    m, d = cx.m, np.array([b[0] - a[0], 0, b[1] - a[1]])
    L = float(np.linalg.norm(d))
    f, g = Slope((a[0], ya, a[1]), d, (yb - ya) / L), Frame((a[0], 0, a[1]), d)
    top = lambda t: ya + (yb - ya) * t / L  # noqa: E731
    n = 8 if far else 23
    t, y, ang = arch(L, n)
    for i in range(n):  # the face above the arch, with its ring of wedge stones
        p = [g(t[i], y[i], .1), g(t[i + 1], y[i + 1], .1), g(t[i + 1], top(t[i + 1]) - .4, .1), g(t[i], top(t[i]) - .4, .1)]
        m.add("stone", [p[0], p[1], p[2], p[0], p[2], p[3]], STONE)
        if far:
            continue
        key = i == n // 2
        out, up = (.32, .62) if key else (.17, .46)
        q = [(t[i], y[i]), (t[i + 1], y[i + 1]), (t[i + 1] + up * np.sin(ang[i + 1]), y[i + 1] + up * np.cos(ang[i + 1])), (t[i] + up * np.sin(ang[i]), y[i] + up * np.cos(ang[i]))]
        q = [(u, min(v, top(u) - .4)) for u, v in q]
        o, w = [g(u, v, out) for u, v in q], [g(u, v, .0) for u, v in q]
        c = shade(STONE, 1.12 if key else (.88, 1.0, .94)[i % 3])
        m.add("stone", [o[0], o[1], o[2], o[0], o[2], o[3]], c)
        for j in range(4):
            k = (j + 1) % 4
            m.add("stone", [w[j], w[k], o[k], w[j], o[k], o[j]], shade(c, .8))
    for t0, t1 in ((0, END), (L - END, L)):  # abutments in courses
        rows = 1 if far else 6
        if not far:
            box(m, "stone", g, t0, t1, FOOT, top(t0) - .4, -.2, .06, shade(DARK, .6), "f")
        for r in range(rows):
            h0, h1 = (FOOT + (top(t0) - .4 - FOOT) * v / rows for v in (r, r + 1))
            box(m, "stone", g, t0, t1, h0, h1 - (0 if far else .03), -.2, .1, shade(DARK if r < 2 and not far else STONE, 1 - .05 * (r % 2)), "flr")
    box(m, "stone", f, 0, L, -.42, -.24, -.1, .2, shade(STONE, .92), "flrtd")
    box(m, "stone", f, 0, L, -.24, .03, -.1, .34, STONE, "flrtd")
    if not far:  # corbels under the cornice
        for t0 in np.arange(END + .6, L - END, 1.9):
            box(m, "stone", f, t0 - .16, t0 + .16, -.4, -.24, .1, .32, shade(STONE, .85), "flrd")
    posts = [END - POST / 2 - .1, L - END + POST / 2 + .1]
    for s in posts:
        box(m, "stone", g, s - POST / 2, s + POST / 2, FOOT, top(s) - .24, -.1, .38, shade(STONE, .95), "flrt")
        if not far:
            box(m, "stone", g, s - .5, s + .5, FOOT + .9, top(s) - .5, .38, .43, shade(STONE, .84), "flrtd")
        pylon(m, Slope(f(s, 0, -.2), f.t), far)
        cx.solid(Polygon([f(u, 0, v)[[0, 2]] for u, v in ((s - .85, -.75), (s + .85, -.75), (s + .85, .35), (s - .85, .35))]), top(s) - .3, top(s) + 5, top=False)
    for t0, t1 in ((0, posts[0] - .8), (posts[1] + .8, L)):  # solid parapet towards the banks
        box(m, "stone", f, t0, t1, 0, .9, -.42, .12, shade(STONE, .95), "flrb")
        box(m, "stone", f, t0, t1, .9, 1.13, -.48, .18, STONE, "flrbtd")
    return [g(u, v, .1) for u, v in zip(t, y)]


def pylon(m, f, far):
    """One of the four pylons; f: origin at its middle on the deck, first axis along the bridge."""
    def shaft(a, y0, b, y1, c):
        lo, hi = (f(np.array([-1, 1, 1, -1]) * w, y, np.array([1, 1, -1, -1]) * w) for w, y in ((a, y0), (b, y1)))
        for i in range(4):
            j = (i + 1) % 4
            m.add("stone", [lo[i], lo[j], hi[j], lo[i], hi[j], hi[i]], c)
    box(m, "stone", f, -.82, .82, 0, 1.0, -.55, .55, shade(STONE, .92), "flrbt")
    box(m, "stone", f, -.74, .74, 1.0, 1.22, -.62, .62, STONE, "flrbtd")
    x = np.linspace(0, 1, 3 if far else 8)
    curve = np.c_[.5 + .72 * (1 - x) ** 1.7, 1.22 + 1.0 * x]  # scrolls that lean on the shaft along the railing
    for s in (-1, 1):
        for p, q in zip(curve, curve[1:]):
            for n in (-.2, .2):
                t = [f(0, p[1], n), f(s * p[0], p[1], n), f(s * q[0], q[1], n), f(0, q[1], n)]
                t = t if (s > 0) == (n > 0) else t[::-1]
                m.add("stone", [t[0], t[1], t[2], t[0], t[2], t[3]], shade(STONE, .9))
            t = [f(s * p[0], p[1], .2), f(s * p[0], p[1], -.2), f(s * q[0], q[1], -.2), f(s * q[0], q[1], .2)]
            t = t if s > 0 else t[::-1]
            m.add("stone", [t[0], t[1], t[2], t[0], t[2], t[3]], shade(STONE, 1.05))
    box(m, "stone", f, -.52, .52, 1.22, 2.1, -.5, .5, STONE, "flrbt")
    shaft(.46, 2.1, .32, 5.0, STONE)
    if not far:
        for s in (-1, 1):  # plates on the plinth, sunk fields on the shaft
            lo, hi = sorted((s * .5, s * .53))
            box(m, "stone", f, -.32, .32, 1.4, 1.92, lo, hi, shade(DARK, .8), "fblrtd")
            t = [f(-.2, 2.5, s * .452), f(.2, 2.5, s * .452), f(.17, 4.2, s * .372), f(-.17, 4.2, s * .372)]
            t = t if s > 0 else t[::-1]
            m.add("stone", [t[0], t[1], t[2], t[0], t[2], t[3]], shade(STONE, .82))
        box(m, "trim", f, -.4, .4, 4.18, 4.3, -.4, .4, IRON, "fblrtd")
    head = Clay(.03)
    p = lambda x, y, z=0.0: np.array([x, y, z], float)  # noqa: E731
    head.limb(p(0, 4.95), p(0, 5.2), .24, .17).ball(p(0, 5.36), (.25, .32, .26)).ball(p(0, 5.68), (.36, .13, .36))
    if not far:
        for s in (-1, 1):
            head.ball(p(s * .27, 5.36), (.05, .11, .07))
            for u in (-.1, .1):
                head.ball(p(u, 5.42, s * .23), (.055, .04, .05)).limb(p(u * 1.5, 5.5, s * .22), p(u * .3, 5.48, s * .27), .035, .035)
            head.limb(p(0, 5.46, s * .26), p(0, 5.32, s * .33), .03, .05).limb(p(-.08, 5.21, s * .25), p(.08, 5.21, s * .25), .03, .03).ball(p(0, 5.1, s * .22), .07)
        for a in np.arange(0, 6.2, .52):  # wreath
            head.ball(p(.32 * np.cos(a), 5.63 + .04 * np.sin(3 * a), .32 * np.sin(a)), (.09, .07, .09))
    P, N, soft = head.mesh(.14 if far else .04)
    N = N[..., 0, None] * f.t + N[..., 1, None] * np.array([0, 1.0, 0]) + N[..., 2, None] * f.n
    m.add("trim", f(P[..., 0], P[..., 1], P[..., 2]), soft[..., None] * np.array(shade(STONE, .8)), N=N)
    for s in (-1, 1):
        for h, bend in ((4.62, .1),) if far else ((4.68, .1), (4.3, .32)):  # arm and its brace
            k = np.linspace(0, 1, 2 if far else 7)
            tube(m, "trim", [f(s * (.3 + .72 * v), h + (4.68 - h) * v + bend * np.sin(v * np.pi) * (1 if h > 4.5 else -.5), 0) for v in k], .045, IRON, 3 if far else 6, caps=False)
        x, y, z = f(s * 1.0, 3.72, 0)
        n = 6 if far else 8
        revolve(m, "trim", (x, y, z), [(.02, -.14), (.09, -.08), (.13, .0)], n, IRON)
        revolve(m, "glass", (x, y, z), [(.13, .0), (.27, .3), (.24, .58)], n, (.85, .82, .72), hue=WARM, power=2.2, flat=not far)
        revolve(m, "trim", (x, y, z), [(.29, .56), (.29, .61), (.17, .76), (.05, .84), (.03, .98)], n, IRON)
        if not far:
            for a in np.arange(n) * 2 * np.pi / n + np.pi / n * 0:
                c, d = np.cos(a), np.sin(a)
                tube(m, "trim", [(x + r * c, y + h, z + r * d) for r, h in ((.135, 0), (.285, .3), (.255, .58))], .012, IRON, 3, caps=False)
            revolve(m, "trim", (x, y, z), [(.285, .28), (.3, .3), (.285, .32)], n, IRON)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "girardet", 38, FOOT
    s, n = (side(cx, *q, far) for q in SIDES)
    n = n[::-1]
    for i in range(len(s) - 1):  # the vault from face to face, seen from below
        t = [s[i], n[i], n[i + 1], s[i], n[i + 1], s[i + 1]]
        if np.cross(t[1] - t[0], t[2] - t[0])[1] > 0:
            t = t[::-1]
        m.add("stone", t, shade(DARK, .62 + .06 * (i % 2)))
    return cx


CREDITS = """Girardetbrücke on the Königsallee, state of 2005. Own model, built in code (tools/bake/landmarks/girardet.py).
Place: OpenStreetMap contributors, ODbL. Heights: terrain model DGM1 of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/girardet/CREDITS.txt); no photo is part of the model.
"""

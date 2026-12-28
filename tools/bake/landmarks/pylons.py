"""Shared by the bridges over the Rhine: tapered steel pylon, straight cables with their anchors on the deck, stone river pier.
The decks and their railings belong to tools/bake/bridges.py and tools/bake/full_area/decks.py."""
import numpy as np
from city import RED, ball
from geom import Frame, box, lin, shade, tube
from shapely.geometry import Polygon


def pylon(cx, f, y0, y1, along, across, col, far, lamp=True):
    """Pylon in frame f (origin at its middle, first axis along the bridge). along, across: half sizes at the foot and at the top."""
    m = cx.m
    ring = lambda y, k: f(np.array([-1, 1, 1, -1]) * along[k], y, np.array([1, 1, -1, -1]) * across[k])  # noqa: E731
    n = 1 if far else 12
    y = np.linspace(y0, y1, n + 1)
    lo, hi = ring(y0, 0), ring(y1, 1)
    at = lambda v: lo + (hi - lo) * (v - y0) / (y1 - y0)  # noqa: E731
    for i in range(n):
        a, b = at(y[i]), at(y[i + 1])
        for k in range(4):
            j = (k + 1) % 4
            m.add("trim", [a[k], a[j], b[j], a[k], b[j], b[k]], shade(col, (1, .82)[k % 2] * (1 if i % 2 else .97)))
    m.add("trim", [hi[0], hi[1], hi[2], hi[0], hi[2], hi[3]], shade(col, .7))
    if lamp:
        ball(m, f(0, y1 + .9, 0), .7 if far else .3, lin("#8C3B30"), RED, 7.9, 6, 3)
        tube(m, "trim", [f(0, y1, 0), f(0, y1 + .9, 0)], .08, col, 4, caps=False)
    cx.solid(Polygon([p[[0, 2]] for p in lo]), y0, y1, top=False)  # no floor up there: the road reads its deck from the topmost one


def cables(cx, f, n, levels, col, far, pair=.0, r=.11):
    """levels: (distance along the bridge, height on the deck, height on the pylon). n: offset of the cable plane."""
    m = cx.m
    for d, yd, yp in levels:
        for s in (0,) if far or not pair else (-pair, pair):
            tube(m, "trim", [f(0, yp, n + s), f(d, yd, n + s)], r * 1.8 if far else r, col, 3 if far else 6, caps=False)
        if not far:
            k = np.sign(d)
            box(m, "trim", f, min(d - k * 2.6, d + k * .5), max(d - k * 2.6, d + k * .5), yd - .6, yd + .35, n - pair - .22, n + pair + .22, shade(col, .8), "flrbt")
            box(m, "trim", f, -1.2, 1.2, yp - .5, yp + .5, n - pair - .2, n + pair + .2, shade(col, .8), "flrbtd")


def pier(cx, f, half, wide, y0, y1, col, far, lean=.93):
    """Stone pier across the bridge with round ends, slightly narrower at the top. half: along the bridge, wide: across, both from the middle."""
    k = np.radians(np.linspace(-90, 90, 5 if far else 11))
    end = np.c_[half * np.sin(k), wide - half + half * np.cos(k)]
    ring = np.r_[end, -end]
    lo, hi = f(ring[:, 0], y0, ring[:, 1]), f(ring[:, 0] * lean, y1, ring[:, 1] - np.sign(ring[:, 1]) * half * (1 - lean))
    c, n = f(0, y0, 0), 1 if far else 7
    for r in range(n):  # courses of stone, each a little lighter or darker
        A, B = (lo + (hi - lo) * v / n for v in (r, r + 1))
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            t = [A[i], A[j], B[j], A[i], B[j], B[i]]
            if np.cross(t[1] - t[0], t[2] - t[0]) @ ((A[i] + A[j]) / 2 - c) < 0:
                t = t[::-1]
            cx.m.add("stone", t, shade(col, .9 + .1 * ((r * 7 + i) % 3) / 2 - (.18 if r == 0 and not far else 0)))
    top = hi.mean(0)
    for i in range(len(ring)):
        t = [top, hi[i], hi[(i + 1) % len(ring)]]
        cx.m.add("stone", t if np.cross(t[1] - t[0], t[2] - t[0])[1] > 0 else t[::-1], shade(col, .8))
    cx.solid(Polygon(lo[:, [0, 2]]), y0, y1)


def girder(cx, at, u, stations, deck, depth, inner, lo, hi, col, far, slab=.45):
    """Steel box under a deck that decks.py draws: side walls at +-inner (or a pair of offsets) and the slab that sticks out to lo and hi.
    It is part of the far version too, so that the cables hold something while the squares with the deck are not loaded."""
    m = cx.m
    a_, b_ = inner if isinstance(inner, tuple) else (-inner, inner)

    def face(f, L, p, q, out, c):  # p, q: (height under the deck, offset across) of the face's two long edges
        t = [f(0, y0 - p[0], p[1]), f(L, y1 - p[0], p[1]), f(L, y1 - q[0], q[1]), f(0, y0 - q[0], q[1])]
        if np.cross(t[1] - t[0], t[2] - t[0]) @ (f.n * out[0] + np.array([0, 1, 0]) * out[1]) < 0:
            t = t[::-1]
        m.add("trim", [t[0], t[1], t[2], t[0], t[2], t[3]], c)
    for i, (a, b) in enumerate(zip(stations, stations[1:])):
        f, L, y0, y1 = frame(at + u * a, u), b - a, deck(a), deck(b)
        c = shade(col, 1 if i % 2 else .96)
        s0, s1 = slab, slab + .55
        face(f, L, (s0, lo), (s1, lo), (-1, 0), shade(col, 1.9))
        face(f, L, (s0, hi), (s1, hi), (1, 0), shade(col, 1.9))
        if far:
            face(f, L, (s0, lo), (s0, hi), (0, 1), shade(col, .9))
        face(f, L, (s1, lo), (s1 + .5, a_), (0, -1), shade(col, .6))
        face(f, L, (s1, hi), (s1 + .5, b_), (0, -1), shade(col, .6))
        face(f, L, (s1 + .5, a_), (depth, a_), (-1, 0), c)
        face(f, L, (s1 + .5, b_), (depth, b_), (1, 0), c)
        face(f, L, (depth, a_), (depth, b_), (0, -1), shade(col, .55))


def column(cx, f, n, r, y0, y1, col, far):
    """Round column with the light band the high water leaves at its foot."""
    m, k = cx.m, 6 if far else 14
    w = np.linspace(0, 2 * np.pi, k + 1)
    ring = lambda y: f(r * np.cos(w), y, n + r * np.sin(w))  # noqa: E731
    for a, b, c in ((y0, y0 + 3.6, shade(col, 2.6)), (y0 + 3.6, y1, col)):
        p, q = ring(a), ring(b)
        for i in range(k):
            t = [p[i], p[i + 1], q[i + 1], p[i], q[i + 1], q[i]]
            if np.cross(t[1] - t[0], t[2] - t[0]) @ (p[i] - f(0, a, n)) < 0:
                t = t[::-1]
            m.add("trim", t, shade(c, .92 + .08 * (i % 2)))
    cx.solid(Polygon(ring(y0)[:-1][:, [0, 2]]), y0, y1, top=False)


def frame(p, u):
    return Frame((p[0], 0, p[1]), (u[0], 0, u[1]))

"""K20, the state's art collection on the Grabbeplatz (Dissing + Weitling, 1986) with its extension of 2010: a closed front of dark
polished granite that runs straight along the square and swings out to a round corner at the Heinrich-Heine-Allee, bands of white
steel windows in the swing, an open passage to the Paul-Klee-Platz under the house, rows of white skylights on the roof."""
import numpy as np
from city import WARM, WHITE, lit, lit_parts, post
from geom import Frame, box, flat, lin, rect, rings_of, shade
from schloss import Ctx
from scipy.interpolate import CubicSpline
from shapely.geometry import LineString, Point, Polygon

ANCHOR = (-6285.0, 0.0, -8575.0)
BASE, UNDER, BAND0, BAND1, TOP, WHITE_TOP, NEW_TOP, WING_TOP = 34.0, 39.7, 39.7, 43.9, 52.3, 54.9, 51.0, 56.9
# the front from west to east, after the building model and the aerial photo: straight, then the swing
STRAIGHT = [(-6327.3, -8560.7), (-6277.2, -8558.2), (-6268.0, -8557.75)]
SWING = [(-6268.0, -8557.75), (-6264.0, -8556.6), (-6259.6, -8554.75), (-6255.2, -8551.3), (-6251.4, -8547.4), (-6248.4, -8545.0), (-6245.2, -8543.95), (-6241.4, -8543.5)]
# the other sides, from the round corner anticlockwise on the map: north along the avenue, west along the court, south along the Ratinger Mauer
EAST = [(-6241.4, -8543.5), (-6240.1, -8566.4), (-6241.6, -8567.6), (-6238.1, -8570.1), (-6237.5, -8581.6), (-6240.6, -8584.7), (-6239.2, -8588.0), (-6237.4, -8589.6)]
NORTH = [(-6250.6, -8596.1), (-6277.2, -8597.4), (-6294.9, -8598.2), (-6333.4, -8600.1)]
WEST = [(-6333.4, -8600.1), (-6328.2, -8580.0), (-6327.0, -8579.9), (-6327.9, -8574.3), (-6327.3, -8560.7)]
NEW = [(-6277.2, -8597.4), (-6289.9, -8659.5), (-6314.4, -8654.6), (-6302.9, -8598.6)]  # the hall of 2010
LINK = [(-6302.9, -8598.6), (-6305.1, -8609.0), (-6333.4, -8600.6), (-6333.2, -8600.1)]
RAMP = [(-6274.8, -8603.9), (-6280.1, -8629.4), (-6283.6, -8628.7), (-6278.4, -8603.2)]
WING = [(-6236.7, -8589.6), (-6236.0, -8617.0), (-6249.8, -8617.6), (-6250.6, -8596.1), (-6250.5, -8590.3)]  # offices on the avenue
PASSAGE = [(-6278.0, -8556.0), (-6277.0, -8599.0), (-6266.3, -8599.0), (-6267.2, -8556.0)]
GRANITE = [lin(c) for c in ("#242323", "#272524", "#222121", "#2A2726", "#201F20", "#2D2927")]
JOINT, STEEL, CLOTH, PANEL = lin("#3E3B39"), lin("#E6E6DE"), lin("#EDEDE8"), lin("#D6D8D6")
PANES = [lin(c) for c in ("#5F7078", "#4C5B63", "#728288", "#3E4A51")]
ORANGE, GRAVEL, PLASTER, SOCLE = lin("#B4552F"), lin("#8C8880"), lin("#D9B79A"), lin("#C9C6BA")


class Line:
    """A wall line in plan, left to right seen from outside, straight or curved; s = metres along it."""

    def __init__(self, pts):
        self.p = np.asarray(pts, float)
        self.s = np.r_[0, np.cumsum(np.hypot(*np.diff(self.p, axis=0).T))]
        self.long = float(self.s[-1])

    def __call__(self, s, n=0.0):
        s = np.asarray(s, float)
        q = np.stack([np.interp(s, self.s, self.p[:, k]) for k in (0, 1)], -1)
        return q + self.out(s) * np.asarray(n, float)[..., None] if np.any(n) else q

    def out(self, s):
        a, b = (np.stack([np.interp(np.clip(s + d, 0, self.long), self.s, self.p[:, k]) for k in (0, 1)], -1) for d in (-.15, .15))
        t = (b - a) / np.maximum(np.linalg.norm(b - a, axis=-1), 1e-9)[..., None]
        return np.stack([-t[..., 1], t[..., 0]], -1)

    def near(self, x, z):
        return float(LineString(self.p).project(Point(x, z)))


def sheet(m, mat, line, s0, s1, y0, y1, n, col, uv=None, step=None, soft=True):
    """Upright skin along the line; arrays give many pieces at once, each with one colour. soft: normals of the true curve."""
    s0, s1, y0, y1 = (np.atleast_1d(np.asarray(v, float)) for v in np.broadcast_arrays(s0, s1, y0, y1))
    if step:
        parts = [np.linspace(a, b, max(1, int(np.ceil((b - a) / step))) + 1) for a, b in zip(s0, s1)]
        y0, y1 = (np.concatenate([np.full(len(q) - 1, v) for q, v in zip(parts, w)]) for w in (y0, y1))
        s0, s1 = np.concatenate([q[:-1] for q in parts]), np.concatenate([q[1:] for q in parts])
        if np.ndim(col) == 2:
            col = np.repeat(np.asarray(col, float), [len(q) - 1 for q in parts], 0)
    a, b = line(s0, n), line(s1, n)
    P = lambda q, y: np.stack([q[:, 0], y, q[:, 1]], -1)  # noqa: E731
    T = np.stack([P(a, y0), P(b, y0), P(b, y1), P(a, y0), P(b, y1), P(a, y1)], 1).reshape(-1, 3, 3)
    N = None
    if soft:
        na, nb = (np.stack([v[:, 0], np.zeros(len(v)), v[:, 1]], -1) for v in (line.out(s0), line.out(s1)))
        N = np.stack([na, nb, nb, na, nb, na], 1).reshape(-1, 3, 3)
    c = np.asarray(col, float)
    if c.ndim == 2:
        c = np.repeat(c, 6, 0).reshape(-1, 3, 3)
    m.add(mat, T, c, N=N, uv=None if uv is None else lit(len(T) * 3, *uv))


def shelf(m, mat, line, s0, s1, y, n0, n1, col, up, step=.6):
    s = np.linspace(s0, s1, max(1, int(np.ceil((s1 - s0) / step))) + 1)
    a, b = line(s, np.full(len(s), n0)), line(s, np.full(len(s), n1))
    P = lambda q: np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], -1)  # noqa: E731
    a, b = P(a), P(b)
    T = np.stack([b[:-1], b[1:], a[1:], b[:-1], a[1:], a[:-1]], 1).reshape(-1, 3, 3)
    m.add(mat, T if up else T[:, ::-1], col)


def granite(m, line, y0, y1, rng, far, holes=()):
    """Polished slabs, every one a little different, with fine joints. holes: (s0, s1, y0, y1) left open."""
    w, h = (4.5, 3.4) if far else (1.42, .93)
    n = max(1, int(round(line.long / w)))
    S = np.unique(np.round(np.r_[np.linspace(0, line.long, n + 1), [v for q in holes for v in q[:2]]], 3))
    Y = np.unique(np.round(np.r_[np.linspace(y0, y1, max(1, int(round((y1 - y0) / h))) + 1), [v for q in holes for v in q[2:] if y0 < v < y1]], 3))
    a, b = np.meshgrid(np.arange(len(S) - 1), np.arange(len(Y) - 1))
    a, b = a.ravel(), b.ravel()
    ok = (S[a + 1] - S[a] > .02) & (Y[b + 1] - Y[b] > .02)
    for q in holes:
        ms, my = (S[a] + S[a + 1]) / 2, (Y[b] + Y[b + 1]) / 2
        ok &= ~((ms > q[0]) & (ms < q[1]) & (my > q[2]) & (my < q[3]))
    a, b = a[ok], b[ok]
    c = np.array(GRANITE)[rng.integers(0, len(GRANITE), len(a))] * rng.uniform(.93, 1.07, (len(a), 1))
    if far:
        return sheet(m, "glass", line, S[a], S[a + 1], Y[b], Y[b + 1], 0, c * .4 + np.mean(GRANITE, 0) * .6, (WHITE, -.01), step=2.2)
    g = .012
    sheet(m, "trim", line, S[a], S[a + 1], Y[b], Y[b + 1], -.012, JOINT, step=1.5)
    sheet(m, "glass", line, S[a] + g, S[a + 1] - g, Y[b] + g, Y[b + 1] - g, 0, c, (WHITE, -.01))


def windows(m, line, s0, s1, rows, rng, far, wide=1.05, back=.25, on=.5):
    """Band of white steel windows from s0 to s1. rows: heights of the cross bars."""
    k = max(1, int(round((s1 - s0) / (wide * (3 if far else 1)))))
    t = np.linspace(s0, s1, k + 1)
    rr = [rows[0], rows[-1]] if far else rows
    for y0, y1 in zip(rr, rr[1:]):
        c = np.array(PANES)[rng.integers(0, 4, k)] * rng.uniform(.8, 1.15, (k, 1))
        for i in range(k):
            sheet(m, "glass", line, t[i], t[i + 1], y0, y1, -back, c[i:i + 1], (WARM, -(rng.uniform(.4, .9) if rng.random() < on else .04)))
    if far:
        return sheet(m, "trim", line, s0, s1, rows[0], rows[0] + 1.0, -back + .05, shade(STEEL, .8), step=2)
    for q in t:
        q = np.clip(q, s0 + .04, s1 - .04)
        post_on(m, line, q, .07, rows[0], rows[-1], -back, .1 - back + .06)
    for y in rows:
        y = np.clip(y, rows[0] + .05, rows[-1] - .05)
        sheet(m, "trim", line, s0, s1, y - .05, y + .05, -back + .12, STEEL, step=.8)
        shelf(m, "trim", line, s0, s1, y + .05, -back, -back + .12, STEEL, True)
    for y, up in ((rows[0], True), (rows[-1], False)):  # the depth of the wall round the band
        shelf(m, "trim", line, s0, s1, y, -back, 0, shade(STEEL, .7), up)
    for s in (s0, s1):
        o, d = line(np.array([s]))[0], line.out(np.array([s]))[0]
        for k, t in ((1, (-back, 0)), (-1, (0, back))):  # seen from both sides
            rect(m, "trim", Frame((o[0], 0, o[1]), (k * d[0], 0, k * d[1])), *t, rows[0], rows[-1], 0, shade(STEEL, .7))


def post_on(m, line, s, w, y0, y1, n0, n1, col=STEEL):
    o, d = line(np.array([s]))[0], line.out(np.array([s]))[0]
    f = Frame((o[0], 0, o[1]), (d[1], 0, -d[0]))
    box(m, "trim", f, -w / 2, w / 2, y0, y1, n0, n1, col, "flr")


def shed(m, a, b, y0, y1, deep, far):
    """One row of skylights from a (west) to b (east): closed white slope to the south, glass to the north."""
    f, L = Frame.edge(np.array(a, float), np.array(b, float), 0)
    P = lambda t, y, n: f(t, y, n)  # noqa: E731
    lo, hi = y0, y1
    T = [P(0, lo, 0), P(L, lo, 0), P(L, hi, -.55 * deep), P(0, lo, 0), P(L, hi, -.55 * deep), P(0, hi, -.55 * deep)]
    m.add("trim", T, CLOTH)
    T = [P(L, lo, -deep), P(0, lo, -deep), P(0, hi, -.55 * deep), P(L, lo, -deep), P(0, hi, -.55 * deep), P(L, hi, -.55 * deep)]
    m.add("glass", T, PANES[2], uv=lit(6, WHITE, -.12))
    for t, tri in ((0, [(lo, -deep), (lo, 0), (hi, -.55 * deep)]), (L, [(lo, 0), (lo, -deep), (hi, -.55 * deep)])):
        m.add("trim", [P(t, y, n) for y, n in tri], shade(CLOTH, .9))
    if far:
        return
    for t in np.arange(1.2, L - .3, 1.2):  # seams of the sheets
        q = [P(t - .03, lo, .02), P(t + .03, lo, .02), P(t + .03, hi, -.55 * deep + .02), P(t - .03, lo, .02), P(t + .03, hi, -.55 * deep + .02), P(t - .03, hi, -.55 * deep + .02)]
        m.add("trim", q, shade(CLOTH, .72))


def plain(m, ring, y0, y1, far, rng, mat, col, rows=(), wide=2.6, w=1.2, tall=1.7):
    """Walls of the offices: upright windows in even rows."""
    for r in rings_of(Polygon(ring)):
        for a, b in zip(r, np.roll(r, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            rect(m, mat, f, 0, L, y0, y1, 0, col)
            k = int(L / wide)
            for y in rows if k else ():
                for i in range(k):
                    t = L * (i + .5) / k
                    if not far:
                        rect(m, "trim", f, t - w / 2 - .1, t + w / 2 + .1, y - .1, y + tall + .1, .03, STEEL)
                    for u, v in ((t - w / 2, t - .04), (t + .04, t + w / 2)):
                        m.add("glass", f([u, v, v, u, v, u], [y, y, y + tall, y, y + tall, y + tall], .05), PANES[rng.integers(4)], uv=lit(6, WARM, -(rng.uniform(.4, 1) if rng.random() < .3 else .03)))


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "k20", TOP, 36.4
    rng = np.random.default_rng(1986)
    q = np.array(SWING)
    u = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
    curve = CubicSpline(u, q, bc_type=((1, (.999, .05)), (1, (.995, .1))))(np.linspace(0, u[-1], 21 if far else 61))
    front = Line(np.vstack([STRAIGHT[:-1], curve]))
    door, ways, end = front.near(-6277.8, -8558.2), front.near(-6266.8, -8557.4), front.near(-6249.6, -8545.9)
    top0 = front.near(-6257.6, -8553.4)
    # ---- the front
    granite(m, front, BASE, TOP, rng, far, [(door, end, 30, BAND1), (top0, end, BAND1, 48.1)])
    windows(m, front, door, end, [BAND0, 40.35, 41.0, 41.6, BAND1], rng, far)
    windows(m, front, top0, end, [44.6, 45.6, 48.1], rng, far)
    sheet(m, "trim", front, top0, end, BAND1, 44.6, 0, STEEL, step=.8)
    windows(m, front, ways, end, [36.0, 38.6, UNDER], rng, far, wide=1.3, back=1.5, on=.9)
    shelf(m, "stone", front, door, end, UNDER, -1.6, 0, shade(STEEL, .6), False)
    for s in (door, end):  # the ends of the openings
        o, d = front(np.array([s]))[0], front.out(np.array([s]))[0]
        for f, t in ((Frame((o[0], 0, o[1]), (d[0], 0, d[1])), (-1.7, 0)), (Frame((o[0], 0, o[1]), (-d[0], 0, -d[1])), (0, 1.7))):  # seen from both sides
            rect(m, "trim", f, *t, 35.5, 48.1 if s == end else BAND1, 0, shade(np.mean(GRANITE, 0), 2.2))
    # slanted glass before the café
    if not far:
        s0, s1 = front.near(-6264.0, -8556.6), front.near(-6251.6, -8547.6)
        t = np.linspace(s0, s1, 13)
        for i in range(12):
            a, b, c, d = front(t[i:i + 1], np.array([1.3]))[0], front(t[i + 1:i + 2], np.array([1.3]))[0], front(t[i + 1:i + 2])[0], front(t[i:i + 1])[0]
            up = [(a[0], 38.4, a[1]), (b[0], 38.4, b[1]), (c[0], 39.65, c[1]), (d[0], 39.65, d[1])]
            lo = [(a[0], 36, a[1]), (b[0], 36, b[1]), (b[0], 38.4, b[1]), (a[0], 38.4, a[1])]
            for v in (up, lo):
                m.add("glass", [v[0], v[1], v[2], v[0], v[2], v[3]], PANES[i % 4], uv=lit(6, WARM, -.6))
        for s in t:
            post_on(m, front, s, .09, 36, 38.45, 1.2, 1.36)
            o, n = front(np.array([s]))[0], front.out(np.array([s]))[0]
            f = Frame((o[0], 0, o[1]), (n[1], 0, -n[0]))
            m.add("trim", f([-.05, .05, .05, -.05, .05, -.05], [38.45, 38.45, 39.7, 38.45, 39.7, 39.7], [1.36, 1.36, .06, 1.36, .06, .06]), STEEL)
        sheet(m, "trim", front, s0, s1, 38.35, 38.5, 1.37, STEEL, step=.8)
    # ---- the other sides
    east, north, west = Line(EAST), Line(NORTH), Line(WEST)
    gate = (east.near(-6240.7, -8556.0), east.near(-6240.55, -8559.0))
    granite(m, east, BASE, TOP, rng, far, [(*gate, 30, 40.2)])
    windows(m, east, *gate, [36.4, 39.2, 40.2], rng, far, back=.5)
    n0, n1 = north.near(-6266.4, -8596.9), north.near(-6276.9, -8597.4)
    granite(m, north, BASE, TOP, rng, far, [(0, n1, 30, 43.6)])
    windows(m, north, 0, n1, [UNDER, 40.6, 41.4, 43.6], rng, far)
    windows(m, north, 0, n0, [35.8, 38.4, UNDER], rng, far, wide=1.3, back=.6, on=.9)
    granite(m, west, BASE, TOP, rng, far)
    # ---- the passage under the house
    f, L = Frame.edge((-6278.0, -8558.3), (-6277.0, -8597.3), 0)
    f2, L2 = Frame.edge((-6266.4, -8596.9), (-6266.9, -8557.6), 0)
    rect(m, "render", f, 0, L, BASE, UNDER, 0, shade(SOCLE, .7))
    block = [(-6278.0, -8566.0), (-6275.5, -8565.9), (-6275.6, -8574.0), (-6278.0, -8574.1)]  # red wall between square and court
    for a, b in zip(block, block[1:] + block[:1]):
        g, K = Frame.edge(a, b, 0)
        rect(m, "render", g, 0, K, BASE, UNDER, 0, ORANGE)
    cx.solid(Polygon(block), BASE, UNDER, top=False)
    for t in np.arange(0, L2 - .5, 2.4):
        t1 = min(t + 2.3, L2)
        m.add("glass", f2([t, t1, t1, t, t1, t], [36, 36, UNDER, 36, UNDER, UNDER], 0), PANES[int(t) % 4], uv=lit(6, WARM, -rng.uniform(.5, 1)))
        rect(m, "trim", f2, t1 - .02, min(t1 + .12, L2), 36, UNDER, .03, STEEL)  # the bar between two panes
    hall = Polygon([(-6278.0, -8558.25), (-6277.0, -8597.4), (-6266.4, -8596.9), (-6266.9, -8557.5)])
    with lit_parts(m, WARM, .25) as v:
        flat(v, "x", hall, UNDER, shade(CLOTH, .5), up=False)
    for x, z in ((-6271.3, -8559.9), (-6268.2, -8559.3), (-6269.4, -8577), (-6275.5, -8594.6), (-6268.6, -8594.4)):
        post(m, x, z, BASE, UNDER, .62, STEEL, 6 if far else 14)
        cx.solid(Point(x, z).buffer(.32, 2), BASE, UNDER, top=False)
    # ---- roof
    old = Polygon(np.vstack([front.p, EAST[1:], NORTH, WEST[1:-1]])).buffer(0)
    flat(m, "stone", old.simplify(.3 if far else .05), TOP - .5, GRAVEL)
    for ln in (front, east, north, west):
        shelf(m, "trim", ln, 0, ln.long, TOP + .01, -.4, .03, shade(np.mean(GRANITE, 0), 1.3), True, 3 if far else .9)
        if not far:  # thin rail behind the edge
            for h in (.55, 1.0):
                sheet(m, "trim", ln, 0, ln.long, TOP + h, TOP + h + .05, -.5, shade(STEEL, .6), step=1.5)
    # the whole house stands a little turned against north: z is the one at x = -6302
    lean = lambda x, z: (x, z + .05 * (x + 6302))  # noqa: E731
    for x0, x1, rows in ((-6325.0, -6279.8, ((-8562.2, 1), (-8569.4, 1), (-8580.6, 0), (-8587.4, 0), (-8594.0, 0))),
                         (-6276.4, -6243.4, ((-8562.2, 1), (-8568.6, 1), (-8575.2, 0), (-8581.8, 0), (-8588.4, 0), (-8594.4, 0)))):
        for z, high in rows:
            shed(m, lean(x0, z + 1.6), lean(x1, z + 1.6), TOP - .5, WHITE_TOP if high else 54.0, 3.6, far)
    # ---- the hall of 2010: white panels, skylights across
    for ring, y in ((NEW, NEW_TOP), (LINK, 46.8), (RAMP, 43.9)):
        for r in rings_of(Polygon(ring)):
            for a, b in zip(r, np.roll(r, -1, 0)):
                f, L = Frame.edge(a, b, 0)
                rect(m, "trim", f, 0, L, BASE, y, 0, PANEL)
                if not far:
                    for t in np.arange(3.0, L - .5, 3.0):
                        rect(m, "trim", f, t - .025, t + .025, BASE, y, .01, shade(PANEL, .55))
                    for h in np.arange(BASE + 4.3, y - .5, 1.9):
                        rect(m, "trim", f, 0, L, h - .02, h + .02, .01, shade(PANEL, .55))
        flat(m, "stone", Polygon(ring), y - .02, shade(CLOTH, .75))
    d = np.array([-12.7, -62.1]) / np.hypot(12.7, 62.1)
    for i in range(7):
        c = np.array([-6278.4, -8603.6]) + d * (4 + 7.7 * i)
        shed(m, c + np.array([-19.6, 3.9]), c + np.array([-2.6, .4]), NEW_TOP - .05, NEW_TOP + 1.5, 3.2, far)
    # ---- offices on the avenue; their front is assumed
    plain(m, WING, BASE, 40.6, far, rng, "stone", SOCLE, (37.6,))
    plain(m, WING, 40.6, WING_TOP, far, rng, "render", PLASTER, (41.6, 45.0, 48.4, 51.8))
    flat(m, "slate", Polygon(WING), WING_TOP, shade(GRAVEL, .7))
    if not far:
        for r in rings_of(Polygon(WING)):
            for a, b in zip(r, np.roll(r, -1, 0)):
                f, L = Frame.edge(a, b, 0)
                box(m, "stone", f, -.1, L + .1, WING_TOP - .35, WING_TOP + .05, 0, .35, SOCLE, "ftd")
                box(m, "stone", f, 0, L, 40.5, 40.8, 0, .12, SOCLE, "ftd")
    # ---- solids
    cut = Polygon(PASSAGE)
    low = old.difference(cut)
    for g in getattr(low, "geoms", [low]):
        cx.solid(g.simplify(.15), BASE, UNDER)
    cx.solid(old.simplify(.15), UNDER, TOP - .5)
    for ring, y in ((NEW, NEW_TOP), (LINK, 46.8), (RAMP, 43.9), (WING, WING_TOP)):
        cx.solid(Polygon(ring), BASE, y)
    cx.replaced += ["DENW20AL0000" + i for i in ("9SkI", "wEqs", "9Skh", "9SkB")]
    return cx


NOTES = {"farDistance": 320}
CREDITS = """K20, art collection of the state on the Grabbeplatz, with the extension of 2010. Own model, built in code (tools/bake/landmarks/k20.py).
Plan and heights: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/k20/CREDITS.txt); no photo is part of the model.
The front of the office wing on the avenue is assumed. No lettering and no posters of the museum.
"""

"""Old town hall at the Marktplatz with its stair tower and curved gables, and the rider Jan Wellem in front of it; state of 2005,
without the creeper that covered the tower in summer. The wing beside it, the lamps and the paving are in marktplatz.py."""
import numpy as np
from city import WARM, ball, lit, lit_parts, revolve
from geom import Frame, band, box, fill, flat, lin, railing, rect, shade, skirt, tube
from parts import horseman, inscription, planter
from schloss import Ctx
from shapely.geometry import Point, Polygon

A, B = np.array([-6600.0, -8325.1]), np.array([-6557.1, -8331.7])  # the front, west to east
E2, N1, N2 = np.array([-6557.2, -8340.1]), np.array([-6569.8, -8343.3]), np.array([-6602.3, -8336.4])
R1, R2 = np.array([-6601.1, -8330.8]), np.array([-6557.2, -8338.5])  # ridge
OUTLINE = [B, E2, (-6569.0, -8338.2), N1, N2, A]
T, RT = np.array([-6569.25, -8329.75]), 2.75  # stair tower
Q = np.array([-6570.05, -8299.55])  # the rider
ANCHOR = (-6572.0, 0.0, -8318.0)
BASE, EAVE, RIDGE = 34.5, 47.4, 54.6
BRICK, BRICK2, STONE, SLATE, BLUE, WHITE_, COPPER = lin("#746052"), lin("#675448"), lin("#9A9284"), lin("#4C4F53"), lin("#24507A"), lin("#D9D8CF"), lin("#6FA58E")
PATINA = lin("#4A5F54")  # bronze of the rider: old green, darker than the copper on the gables
GLASS_, GOLD, DARK, PLINTH, RAILS = lin("#4E5C64"), lin("#C9A23C"), lin("#25292C"), lin("#B4AFA3"), lin("#3E4649")
GLOW = .55


def window(m, f, t, y0, y1, w, on, far, off=.02, stone=False, box_=False):
    """Many small panes in a blue frame; above it an arch of upright bricks, or (left part of the front) a frame of grey stone."""
    if not far:
        if stone:
            for a, b, c, d in ((-w / 2 - .17, -w / 2, y0, y1), (w / 2, w / 2 + .17, y0, y1), (-w / 2 - .17, w / 2 + .17, y1, y1 + .2), (-w / 2 - .22, w / 2 + .22, y0 - .16, y0)):
                rect(m, "stone", f, t + a, t + b, c, d, off + .05, STONE)
        else:
            n = 9
            for i in range(n):  # flat arch, each brick a little turned
                u0, u1, g = (i / n - .5) * w, ((i + .86) / n - .5) * w, .16 * ((i + .5) / n - .5)
                fill(m, "brick", f, [np.array([(t + u0, y1), (t + u1, y1), (t + u1 + g, y1 + .3), (t + u0 + g, y1 + .3)])], off + .03, shade(BRICK, .8 + .22 * (i * 5 % 3)))
            rect(m, "stone", f, t - w / 2 - .06, t + w / 2 + .06, y0 - .1, y0, off + .06, shade(STONE, .75))
        if box_:
            planter(m, f, t, y0 - .08, w + .1)
    m.add("glass", f([t - w / 2, t + w / 2, t + w / 2, t - w / 2, t + w / 2, t - w / 2], [y0, y0, y1, y0, y1, y1], off), GLASS_, uv=lit(6, WARM, -on))
    if far:
        return
    for x, k, c in ((-w / 2 + .04, .04, BLUE), (w / 2 - .04, .04, BLUE), (0, .017, WHITE_), (-w / 4, .008, WHITE_), (w / 4, .008, WHITE_)):
        rect(m, "trim", f, t + x - k, t + x + k, y0, y1, off + .035, c)
    n = max(4, round((y1 - y0) / .36))
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n
        k, c = (.04, BLUE) if i in (0, n) else (.02 if i == n // 2 else .008, WHITE_)
        rect(m, "trim", f, t - w / 2, t + w / 2, max(y0, y - k), min(y1, y + k), off + .03, c)


def gable(m, f, t, w, far, back):
    """Curved gable with its little roof running back into the main roof."""
    h = w / 2
    # shoulder, step, hollow curve, second step, then an onion line up to the tip
    r = [(h, EAVE), (h, 47.7), (h - .2, 48.35), (h - .6, 48.85), (h - 1.0, 49.1), (h - 1.05, 50.0), (h - 1.3, 50.35), (h - 1.85, 50.95), (h - 2.15, 51.6), (h - 2.2, 52.35), (h - 2.5, 53.0), (h - 3.0, 53.5), (.42, 53.95), (.34, 54.5), (0, 54.6)]
    r = r[::3] + r[-1:] if far else r
    ring = np.array(r + [(-a, y) for a, y in r[:-1]][::-1]) + (t, 0)
    fill(m, "brick", f, [ring], .06, BRICK)
    fill(m, "brick", Frame(f.o, -f.t), [np.column_stack([-ring[:, 0], ring[:, 1]])[::-1]], .3, BRICK2)
    if not far:
        with lit_parts(m, WARM, GLOW) as q:
            tube(q, "x", f(ring[:, 0], ring[:, 1], -.12), .17, STONE, 5)
            rect(q, "x", f, t - h, t + h, EAVE - .02, EAVE + .16, .1, STONE)
        for s in (-1, 1):
            for x, y in ((h - 1.02, 50.0), (h - 2.17, 52.35)):  # copper caps on the steps
                revolve(m, "trim", tuple(f(t + s * x, y, -.12)), [(.17, -.2), (.26, .05), (.26, .12), (.02, .5)], 6, COPPER)
            fill(m, "trim", f, [np.column_stack([t + s * 1.55 + .3 * np.cos(k := np.linspace(0, 2 * np.pi, 9)[:-1]), 49.3 + .3 * np.sin(k)])], .08, STONE)
            fill(m, "trim", f, [np.column_stack([t + s * 1.55 + .2 * np.cos(k), 49.3 + .2 * np.sin(k)])], .1, DARK)
        revolve(m, "trim", tuple(f(t, 54.55, -.12)), [(.3, 0), (.38, .12), (.02, .7)], 6, COPPER)
    window(m, f, t, 48.6, 50.5, 1.35, .7 if back else .04, far, .08)
    k, d = (RIDGE - EAVE) / 6.9, h - .3
    top = EAVE + d * 1.25
    a, b, c = f(t - d, EAVE, -.3), f(t + d, EAVE, -.3), f(t, top, -.3)
    e = f(t, top, -(top - EAVE) / k)
    m.add("slate", [a, c, e], SLATE)
    m.add("slate", [c, b, e], SLATE)


def tower(cx, far):
    m = cx.m
    ang = -np.degrees(np.arctan2(B[1] - A[1], B[0] - A[0])) + 22.5  # one side parallel to the front
    at = (T[0], 0, T[1])
    kw = dict(a0=ang, a1=ang + 360, flat=True)
    revolve(m, "brick", at, [(RT, BASE), (RT, 53.0)], 8, BRICK, **kw)
    with lit_parts(m, WARM, GLOW) as q:
        for y in (39.0, 43.2, 47.4, 49.9):
            revolve(q, "trim", at, [(RT, y - .06), (RT + .11, y), (RT + .11, y + .1), (RT, y + .18)], 8, STONE, **kw)
        revolve(q, "trim", at, [(RT, 52.3), (RT + .25, 52.75), (RT + .3, 53.05)], 8, STONE, **kw)
    revolve(m, "slate", at, [(RT + .75, 52.95), (2.75, 53.9), (1.9, 55.3), (1.1, 56.5)], 8, SLATE, **kw)
    revolve(m, "trim", at, [(RT, 53.0), (RT + .75, 52.95)], 8, DARK, **kw)
    revolve(m, "trim", at, [(.95, 56.4), (.95, 58.0)], 8, lin("#5E8073"), **kw)
    revolve(m, "slate", at, [(1.25, 57.95), (.75, 58.9), (.3, 60.0), (.05, 61.8)], 8, SLATE, **kw)
    tube(m, "trim", [(T[0], 61.6, T[1]), (T[0], 63.4, T[1])], .05, DARK, 4)
    ball(m, (T[0], 62.2, T[1]), .16, GOLD, None, 0, 6, 4)
    u = (B - A) / np.hypot(*(B - A))
    f = Frame((T[0], 0, T[1]), (u[0], 0, u[1]))
    g = f.at(0, 0, RT)
    n = 10 if far else 20
    ring = lambda r: np.column_stack([r * np.cos(k := np.linspace(0, 2 * np.pi, n + 1)[:-1]), 51.2 + r * np.sin(k)])  # noqa: E731
    with lit_parts(m, WARM, 1.1) as q:
        rect(q, "x", g, -.95, .95, 50.25, 52.15, .04, shade(STONE, .9))
        fill(q, "x", g, [ring(.82)], .06, lin("#E6E3D6"))
    if far:
        return
    band(m, "trim", g, ring(.42), ring(.5), .06, .08, DARK, inner=False, outer=False)
    for x in (-1, 1):
        for y in (-1, 1):
            ball(m, tuple(g(x * .8, 51.2 + y * .8, .08)), .1, GOLD, None, 0, 6, 4)
    for k in range(8):  # stone tracery under the roof
        a = np.radians(45 * k)
        s = Frame(f(RT * np.sin(a), 0, RT * np.cos(a)), f.t * np.cos(a) - f.n * np.sin(a))
        for i in range(4):
            x = (i - 1.5) * .54
            rect(m, "stone", s, x - .07, x + .07, 51.95 if k % 8 else 52.2, 52.75, .1, STONE)
            fill(m, "stone", s, [np.array([(x - .27, 52.75), (x - .27, 52.55), (x - .15, 52.68), (x, 52.4), (x + .15, 52.68), (x + .27, 52.55), (x + .27, 52.75)])], .09, STONE)
    for h in range(12):
        d = np.array([np.sin(np.radians(30 * h)), np.cos(np.radians(30 * h))])
        s = np.array([d[1], -d[0]]) * .035
        fill(m, "trim", g, [np.array([(0, 51.2) + d * .55 - s, (0, 51.2) + d * .78 - s, (0, 51.2) + d * .78 + s, (0, 51.2) + d * .55 + s])[::-1]], .08, DARK)
    for a, r in ((325, .42), (60, .72)):
        d = np.array([np.sin(np.radians(a)), np.cos(np.radians(a))])
        s = np.array([d[1], -d[0]]) * .05
        fill(m, "trim", g, [np.array([(0, 51.2) - s, (0, 51.2) + s, (0, 51.2) + d * r])], .1, GOLD)
    window(m, g, 0, 47.9, 49.6, 1.1, .5, far)
    window(m, g, 0, 44.0, 45.8, 1.0, .04, far)
    with lit_parts(m, WARM, .8) as q:  # niche with a figure, stone panel, blue door
        fill(q, "x", g, [np.array([(-.5, 39.6), (.5, 39.6), (.5, 41.9), (.35, 42.25), (0, 42.42), (-.35, 42.25), (-.5, 41.9)])], .03, shade(BRICK, .45))
        rect(q, "x", g, -.8, .8, 37.35, 38.85, .05, STONE)
        rect(q, "x", g, -.62, .62, 37.5, 38.35, .07, shade(STONE, 1.2))
    revolve(m, "stone", tuple(g(0, 39.1, .2)), [(.12, 0), (.3, .35), (.34, .5), (.28, .55), (.2, 1.3), (.26, 1.85), (.24, 2.1), (.09, 2.2), (.14, 2.35), (.12, 2.5), (.02, 2.6)], 9, shade(STONE, 1.15))
    rect(m, "trim", g, -.65, .65, BASE, 37.1, .05, BLUE)
    for k in range(-3, 4):  # stone corners
        a = np.radians(45 * k + 22.5)
        s = Frame(f(RT / np.cos(np.pi / 8) * np.sin(a), 0, RT / np.cos(np.pi / 8) * np.cos(a)), f.t)
        for i, y in enumerate(np.arange(35.2, 52, .75)):
            tube(m, "stone", [s(0, y, 0), s(0, y + .4, 0)], .09 + .05 * (i % 2), shade(STONE, 1.1), 4, caps=False)


def rider(cx, far):
    m = cx.m
    f = Frame((Q[0], 0, Q[1]), (.993, 0, -.115))  # the horse looks east
    r = lambda a, b: Polygon([f(x, 0, n)[[0, 2]] for x, n in ((-a, -b), (a, -b), (a, b), (-a, b))])  # noqa: E731
    slab = lambda a, b, y0, y1, c, mat="stone": (skirt(m, mat, r(a, b), y0, y1, c), flat(m, mat, r(a, b), y1, c))  # noqa: E731
    slab(2.8, 1.95, 34.5, 35.15, PLINTH)
    slab(2.62, 1.77, 35.15, 35.45, PLINTH)
    with lit_parts(m, WARM, .5) as q:
        skirt(q, "x", r(2.35, 1.5), 35.45, 38.2, PLINTH)
    for a, b, y0, y1 in ((2.5, 1.65, 38.2, 38.32), (2.75, 1.9, 38.32, 38.46)):  # dark slab that stands far out
        flat(m, "stone", r(a, b), y0, shade(PLINTH, .5), up=False)
        slab(a, b, y0, y1, shade(PLINTH, .62))
    slab(2.4, 1.42, 38.46, 38.72, shade(PATINA, .7), "trim")
    slab(2.3, 1.32, 38.72, 38.95, shade(PATINA, .9), "trim")
    if not far:
        for side, half, other in ((f.n, 2.35, 1.5), (-f.n, 2.35, 1.5), (f.t, 1.5, 2.35), (-f.t, 1.5, 2.35)):
            g = Frame(f(0, 0, 0) + side * other, np.cross((0, 1, 0), side))
            for x in (-half + .3, half - .3):  # corner pillars with a gold palm branch and a gold capital
                box(m, "stone", g, x - .3, x + .3, 35.45, 38.05, 0, .1, PLINTH)
                box(m, "trim", g, x - .32, x + .32, 38.02, 38.2, 0, .16, GOLD)
                tube(m, "trim", [g(x, 36.05, .13), g(x, 37.75, .13)], .025, GOLD, 4)
                for i in range(9):
                    y, w = 36.25 + .17 * i, .15 - .009 * i
                    for s in (-1, 1):
                        fill(m, "trim", g, [np.array([(x, y), (x + s * w, y + .1), (x + s * w * .7, y + .2), (x, y + .13)])[::s]], .13, GOLD)
            if half > 2:
                box(m, "stone", g, -1.6, 1.6, 36.0, 37.85, 0, .05, shade(PLINTH, .85), "flrtd")
                rect(m, "stone", g, -1.48, 1.48, 36.12, 37.73, .06, shade(PLINTH, 1.05))
                if side is f.n:
                    inscription(m, g, 0, 37.5, .17, .3, ("IOANNI GVILIELMO", "COM PAL RHEN S R I ARCHIDAP ET EL", "BAV IVL CLIV MONT DVCI PRINC OPT", "MERITO VRBIS AMPLIFICATORI", "PINACOTHECAE FVNDATORI"), .07, GOLD)
            else:
                k = np.linspace(0, 2 * np.pi, 15)
                tube(m, "trim", [g(.27 * np.sin(u), 37.1 + .33 * np.cos(u), .1) for u in k], .06, GOLD, 5, caps=False)
                tube(m, "trim", [g(-.42, 36.72, .1), g(0, 36.8, .12), g(.42, 36.72, .1)], .04, GOLD, 4)
    horseman(m, f, 38.93, PATINA, .17 if far else .065, "elector", 1.17)  # as high as the plinth, as in the photos
    cx.solid(r(2.75, 1.9), BASE, 38.9)
    rail = [(-6577.5, -8305.25), (-6565.0, -8306.6), (-6563.6, -8295.5), (-6576.0, -8294.0)]
    for a, b in zip(rail, rail[1:] + rail[:1]):
        L = np.hypot(b[0] - a[0], b[1] - a[1])
        if far:
            tube(m, "trim", [(a[0], 36.4, a[1]), (b[0], 36.4, b[1])], .05, DARK, 3)
            continue
        n = int(L / .22)
        for y in (35.35, 36.3):
            tube(m, "trim", [(a[0], y, a[1]), (b[0], y, b[1])], .03, RAILS, 4, caps=False)
        for i in range(n):
            x, z = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n
            big = i % 11 == 0
            revolve(m, "trim", (x, 0, z), [(.075 if big else .016, 34.4), (.075 if big else .016, 36.55)], 4, RAILS)
            revolve(m, "trim", (x, 0, z), [(.03, 36.3), (.05, 36.38), (.03, 36.46), (.045, 36.54), (.003, 36.74)] if not big else [(.08, 36.5), (.1, 36.6), (.05, 36.7), (.08, 36.78), (.003, 36.95)], 4, GOLD)
            if big:
                for y in (35.05, 35.5):
                    revolve(m, "trim", (x, 0, z), [(.08, y), (.1, y + .04), (.08, y + .08)], 4, GOLD)
    cx.solid(Polygon(rail).buffer(.08).difference(Polygon(rail).buffer(-.08)), BASE, 36.5, top=False)


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "rathaus", 65, BASE
    rng = np.random.default_rng(1573)
    f, L = Frame.edge(A, B, 0)
    rect(m, "brick", f, 0, 18.2, BASE, EAVE, 0, shade(BRICK, 1.12))
    rect(m, "brick", f, 18.2, L, BASE, EAVE, .06, BRICK)
    with lit_parts(m, WARM, GLOW) as q:
        rect(q, "x", f, 0, L, BASE, 35.25, .09, shade(STONE, 1.25))
        for y in (39.05, 43.25):
            rect(q, "x", f, 18.2, L, y, y + .12, .1, STONE)
        rect(q, "x", f, 0, L, EAVE - .22, EAVE, .16, STONE)
    if not far:
        tube(m, "trim", [f(18.2, 35, .14), f(18.2, EAVE - .1, .14)], .06, DARK, 5, caps=False)  # the rain pipe between the two parts
        box(m, "trim", f, 18.05, 18.35, EAVE - .5, EAVE - .1, .05, .3, DARK, "flrtd")
        for y in (39.2, 43.4, 47.0):  # iron anchors of the beams
            for t in (*np.arange(2.7, 17, 2.57), 18.9, 20.9, 25.2, 27.4, 33.4, 36.0, 38.5, 41.2):
                rect(m, "trim", f, t - .025, t + .025, y - .5, y - .02, .13, DARK)
    lamp = lambda: rng.uniform(.4, .9) if rng.random() < .3 else .04  # noqa: E731
    for y0, y1 in ((36.3, 38.5), (40.2, 42.5), (44.4, 46.5)):
        for t in np.linspace(1.4, 16.8, 7):
            window(m, f, t, y0, y1, 1.35, lamp(), far, stone=True, box_=y0 > 40)
        for t in (19.9, 21.9, 26.3, 34.7, 37.2, 39.8):
            window(m, f, t, y0, y1, 1.3, lamp(), far, .09, box_=y0 > 40)
        if y0 > 40:
            window(m, f, 24.1, y0, y1 + (.4 if y0 < 43 else 0), 1.5, .8, far, .12)
    with lit_parts(m, WARM, .8) as q:  # portal with balcony
        rect(q, "x", f, 22.95, 25.25, BASE, 43.4, .1, STONE)
        box(q, "x", f, 22.5, 25.7, 39.0, 39.35, .1, 1.0, STONE, "flrtd")
    rect(m, "trim", f, 23.4, 24.8, BASE, 37.4, .13, BLUE)
    rect(m, "trim", f, 23.4, 24.8, 37.6, 38.5, .13, DARK)
    if not far:
        for s in (-1, 1):  # two lions with a shield, just their outline
            fill(m, "trim", f, [(np.array([(.08, 37.72), (.5, 37.72), (.46, 37.9), (.54, 38.1), (.4, 38.02), (.36, 38.22), (.22, 38.36), (.1, 38.24), (.16, 38.08)]) * (s, 1) + (24.1, 0))[::s]], .15, GOLD)
            rect(m, "trim", f, 24.1 + s * .35 - .02, 24.1 + s * .35 + .02, BASE + .5, 37.2, .15, shade(BLUE, .6))
        rect(m, "trim", f, 24.09, 24.11, BASE, 37.4, .15, shade(BLUE, .5))
        for s in (-1, 1):  # stone frame with a flat pilaster, lanterns
            box(m, "stone", f, 24.1 + s * 1.0 - .16, 24.1 + s * 1.0 + .16, BASE, 38.9, .1, .22, STONE)
            box(m, "trim", f, 24.1 + s * 1.5 - .13, 24.1 + s * 1.5 + .13, 36.9, 37.4, .3, .56, DARK, "lrtd")
    if not far:
        railing(m, np.array([f(t, 0, n)[[0, 2]] for t, n in ((22.6, .1), (22.6, .92), (25.6, .92), (25.6, .1))]), 39.35, .95, DARK)
    gable(m, f, 23.0, 7.4, far, True)
    gable(m, f, 37.2, 7.4, far, False)
    # east end with its half gable
    g, W = Frame.edge(B, E2, 0)
    rect(m, "brick", g, 0, W, BASE, EAVE, 0, BRICK)
    e = [(0, EAVE), (.1, 48.6), (.9, 49.6), (1.6, 50.3), (2.0, 51.6), (3.2, 52.6), (4.4, 53.6), (5.8, 54.4), (6.0, 55.6), (6.9, 56.2), (7.7, 55.6), (7.8, 54.6), (W, 53.2), (W, EAVE)]
    fill(m, "brick", g, [np.array(e)[::-1]], 0, BRICK)
    fill(m, "brick", Frame(g.o, -g.t), [np.array([(-a, y) for a, y in e])], .45, BRICK2)
    tube(m, "stone", g([a for a, _ in e[:-1]], [y for _, y in e[:-1]], -.2), .24, COPPER, 4)
    revolve(m, "trim", tuple(g(6.9, 56.2, -.2)), [(.3, 0), (.24, 1.2), (.4, 1.35), (.03, 2.4)], 6, COPPER)
    for y0, y1 in ((36.3, 38.5), (40.2, 42.5), (44.4, 46.5), (49.0, 50.7)):
        for t in (2.0, 4.4, 6.8) if y0 < 48 else (4.4, 6.6):
            window(m, g, t, y0, y1, 1.2, lamp(), far)
    # back and west end
    for a, b in ((np.array([-6569.0, -8338.2]), N1), (N1, N2), (N2, A)):
        g, W = Frame.edge(a, b, 0)
        rect(m, "brick", g, 0, W, BASE, EAVE - .7, 0, BRICK2)
        if W > 20:
            for y0, y1 in ((36.3, 38.3), (40.2, 42.3), (44.2, 46.0)):
                for t in np.linspace(2, W - 2, 6 if far else 11):
                    window(m, g, t, y0, y1, 1.2, lamp(), far)
    # main roof
    for t in np.array(f(np.array([0, L, L, 0, L, 0]), EAVE - .005, np.array([.1, .1, .36, .1, .36, .36]))).reshape(-1, 3, 3):  # underside of its edge, facing down
        m.add("trim", t if np.cross(t[1] - t[0], t[2] - t[0])[1] < 0 else t[::-1], shade(STONE, .6))
    up = lambda p, y: (p[0], y, p[1])  # noqa: E731
    o = f(np.array([0, L]), EAVE, .35)
    for quad4 in ((tuple(o[0]), tuple(o[1]), up(R2, RIDGE), up(R1, RIDGE)), (up(N1, EAVE - .8), up(N2, EAVE - .8), up(R1, RIDGE), up(R1 + (R2 - R1) * .74, RIDGE)),
                  (up(np.array([-6569.0, -8338.2]), 53.2), up(N1, EAVE - .8), up(R1 + (R2 - R1) * .74, RIDGE)),
                  (up(E2, 52.8), up(np.array([-6569.0, -8338.2]), 53.2), up(R1 + (R2 - R1) * .74, RIDGE), up(R2, RIDGE))):
        p = np.array(quad4)
        for i in range(1, len(p) - 1):
            t = np.array([p[0], p[i], p[i + 1]])
            m.add("slate", t if np.cross(t[1] - t[0], t[2] - t[0])[1] > 0 else t[::-1], SLATE)
    m.add("brick", [up(A, EAVE - .7), up(R1, RIDGE), up(N2, EAVE - .7)], BRICK2)
    tower(cx, far)
    rider(cx, far)
    cx.solid(Polygon(OUTLINE), BASE, EAVE)
    cx.solid(Point(T).buffer(RT + .1, 2), BASE, 53)
    cx.replaced += ["DENW20AL00009Sx9", "DENW20AL0000ZXVL", "DENW20AL0000QP8e"]
    return cx


NOTES = {"farDistance": 240}
CREDITS = """Old town hall and Jan Wellem monument, state of 2005. Own model, built in code (tools/bake/landmarks/rathaus.py).
Plan and heights: building model LoD2, terrain model DGM1, surface model nDOM50, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Proportions, divisions and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/rathaus/CREDITS.txt); no photo is part of the model. The town's coat of arms over the doors is left out.
"""

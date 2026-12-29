"""The opera house on the Heinrich-Heine-Allee (rebuilt 1956): a front of pale stone with three tall windows over an open arcade, a
balcony all round, side walls of salmon plaster with white frames, the round roof of the auditorium, the stage house behind."""
import numpy as np
from city import WARM, ball, lit, lit_parts, name, revolve
from geom import Frame, box, fill, flat, lin, rect, rings_of, shade
from schloss import Ctx
from shapely.geometry import Polygon

ANCHOR = (-6155.0, 0.0, -8463.0)
# corners after the building model, anticlockwise on the map; each wall is seen from outside from its first to its second point
FRONT = [(-6198.0, -8477.2), (-6199.4, -8450.0)]
S_BACK, S_WALL = [(-6199.4, -8450.0), (-6194.5, -8449.8), (-6194.9, -8442.0)], [(-6194.9, -8442.0), (-6159.6, -8440.2)]
N_BACK, N_WALL = [(-6192.7, -8484.8), (-6193.2, -8476.9), (-6198.0, -8477.2)], [(-6157.4, -8482.9), (-6192.7, -8484.8)]
HOUSE = [*FRONT, *S_BACK[1:], S_WALL[1], (-6157.4, -8482.9), *N_BACK]
ENTRY = [(-6193.2, -8476.9), (-6194.5, -8449.8)]  # doors at the back of the arcade
MIDDLE = [(-6159.6, -8440.2), (-6142.9, -8439.4), (-6140.6, -8487.0), (-6157.1, -8487.8)]
STAGE = [(-6159.1, -8449.4), (-6142.2, -8448.6), (-6141.1, -8473.2), (-6157.8, -8474.2)]
REAR = [(-6142.9, -8439.4), (-6125.2, -8438.5), (-6125.1, -8439.8), (-6117.3, -8439.4), (-6116.9, -8447.4), (-6112.2, -8447.1), (-6111.9, -8453.5), (-6110.2, -8453.3), (-6109.5, -8465.0),
        (-6111.3, -8465.0), (-6110.9, -8471.4), (-6115.5, -8471.6), (-6115.2, -8479.6), (-6122.9, -8480.0), (-6122.9, -8481.0), (-6140.8, -8482.0)]
UPPER = [(-6142.2, -8448.6), (-6116.9, -8447.4), (-6115.5, -8471.6), (-6141.1, -8473.2)]
TURNS = [((-6116.9, -8447.4), 4.4, 270, 365), ((-6115.5, -8471.6), 4.4, -5, 90)]  # stairs in glass at the two rear corners
BASE, SLAB, DECK, TOP, SIDE_TOP, STAGE_EAVE, RIDGE, UPPER_TOP = 35.5, 40.7, 41.15, 55.4, 59.8, 63.8, 69.4, 65.1
STONE, SAND, SALMON, WHITE_ = lin("#D8D2C4"), lin("#C2B08E"), lin("#DBB1A0"), lin("#EDEAE2")
RED, IRON, COPPER, ROOF, DARK = lin("#8E2230"), lin("#B9BBB6"), lin("#6FA79B"), lin("#8E9190"), lin("#26282A")
PANES = [lin(c) for c in ("#3B4B55", "#2E3B44", "#4C5F69", "#26313A")]


def dist(a, b):
    return Frame.edge(np.array(a, float), np.array(b, float), 0)


def pane(m, f, t0, t1, y0, y1, n, on, col):
    m.add("glass", f([t0, t1, t1, t0, t1, t0], [y0, y0, y1, y0, y1, y1], n), col, uv=lit(6, WARM, -on))


def window(m, f, t, w, y0, y1, rng, far, cols=2, rows=2, on=.45, deep=.22, frame=WHITE_):
    """White framed window set into the wall (the wall behind stays closed: its dark depth is drawn)."""
    glow = rng.uniform(.5, 1.1) if rng.random() < on else .04
    if far:
        return pane(m, f, t - w / 2, t + w / 2, y0, y1, .03, glow, PANES[rng.integers(4)])
    pw, ph = w / cols, (y1 - y0) / rows
    for i in range(cols):
        for j in range(rows):
            x, y = t - w / 2 + i * pw, y0 + j * ph
            pane(m, f, x, x + pw, y, y + ph, .02, glow, shade(PANES[rng.integers(4)], rng.uniform(.85, 1.15)))
    for i in range(cols + 1):
        box(m, "trim", f, t - w / 2 + i * pw - .04, t - w / 2 + i * pw + .04, y0, y1, .02, .1, frame, "flr")
    for j in range(rows + 1):
        box(m, "trim", f, t - w / 2, t + w / 2, y0 + j * ph - .04, y0 + j * ph + .04, .02, .1, frame, "ftd")
    a, b, c, d, e = t - w / 2 - .16, t + w / 2 + .16, y0 - .16, y1 + .16, deep  # raised frame of stone round it
    for q in ((a, a + .16, c, d), (b - .16, b, c, d), (a, b, c, c + .16), (a, b, d - .16, d)):
        box(m, "trim", f, *q, 0, e, shade(STONE, 1.05), "flrtd")


def cornice(m, ring, y, far, d=.55):
    for r in rings_of(Polygon(ring)):
        for a, b in zip(r, np.roll(r, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            box(m, "trim", f, -d, L + d, y - .1, y + .4, -.1, d, WHITE_, "ftd" if far else "flrtd")


def front(m, far, rng):
    """The pale stone front: stone panels between flat strips, three tall windows with carved heads, small windows under them."""
    f, L = dist(*FRONT)
    rect(m, "stone", f, 0, L, DECK, TOP, 0, STONE)
    mid = [L / 2 + d for d in (-7.7, 0, 7.7)]
    if not far:
        strips = [.45, 3.9] + [c + s * d for c in mid for s in (-1, 1) for d in (1.45,)] + [(a + b) / 2 for a, b in zip(mid, mid[1:])] + [L - 3.9, L - .45]
        for t in strips:
            for k in (-.21, 0, .21) if .5 < t < L - .5 and min(abs(t - c) for c in mid) > 2 else (0,):
                box(m, "stone", f, t + k - .075, t + k + .075, 45.75, TOP - .1, 0, .1, shade(STONE, 1.06), "flr")
        for y in (45.6, 48.7, 51.8):
            for a, b in zip([0] + [c + 1.4 for c in mid], [c - 1.4 for c in mid] + [L]):
                box(m, "stone", f, a, b, y - .12, y + .12, 0, .08, shade(STONE, 1.03), "ftd")
                for t in np.arange(a + .7, b - .5, 1.4):  # stones set apart by their tone
                    rect(m, "stone", f, t - .55, t + .55, y + .3, y + 2.8, .012, shade(STONE, rng.uniform(.9, 1.0)))
    for c in mid:
        window(m, f, c, 2.15, 45.9, 53.2, rng, far, 3, 4, .9)
        for d in (-2.25, 0, 2.25):
            window(m, f, c + d, 1.6, DECK + .1, 44.6, rng, far, 2, 1, .9)
        if not far:  # mask between scrolls
            box(m, "stone", f, c - 1.15, c + 1.15, 53.5, 54.75, 0, .1, shade(STONE, .93), "flrt")
            o = f(c, 54.1, .12)
            ball(m, o, .42, shade(STONE, 1.05), seg=8, rows=5)
            for s in (-1, 1):
                for r, d, h in ((.27, .62, 54.0), (.19, .95, 54.2)):
                    ball(m, f(c + s * d, h, .1), r, shade(STONE, .98), seg=6, rows=4)
    for t in (1.75, L - 1.75):
        window(m, f, t, 1.5, DECK + .1, 44.2, rng, far, 2, 1, .9)


def side(m, ends, far, rng, flip):
    """Long side wall: blank with the name and one window under a relief, then window bays between white strips. flip: the front is on the right."""
    f, L = dist(*ends)
    at = (lambda t: L - t) if flip else (lambda t: t)
    rect(m, "render", f, 0, L, DECK, TOP, 0, SALMON)
    # white edge and strips
    for t in (.3, 17.9, 21.0, 30.3, 33.4) if not far else (.3, 17.9, 33.4):
        box(m, "trim", f, at(t) - .17, at(t) + .17, DECK, TOP, 0, .1, WHITE_, "flr")
    box(m, "trim", f, 0, L, TOP - .45, TOP, 0, .1, WHITE_, "fd")
    t = at(7.2)
    window(m, f, t, 2.0, 43.6, 47.6, rng, far, 2, 1, 1)
    box(m, "stone", f, t - 1.15, t + 1.15, 47.95, 49.8, 0, .16, shade(STONE, .9), "flrtd")
    if not far:
        for x, y, r in ((-.6, 48.7, .32), (0, 48.95, .36), (.6, 48.7, .32), (-.3, 48.4, .25), (.35, 48.4, .25)):  # a plain hint of the relief
            ball(m, f(t + x, y, .12), r, shade(STONE, .86), seg=6, rows=4)
        for s in (-2.6, 2.6):
            with lit_parts(m, WARM, 3.0) as q:
                box(q, "x", f, t + s - .14, t + s + .14, 43.9, 44.7, .1, .38, lin("#D9CFAE"), "flrtd")
    name(m, f, at(9.6), 51.6, .12, "OPERNHAUS", 1.35, RED, .9, WARM, wide=.09, limit=1.6)
    for j in range(4):
        y = DECK + .25 + 3.45 * j
        for c, w, n in ((19.45, 1.55, 1), (23.0, 2.1, 1), (25.65, 2.1, 1), (28.3, 2.1, 1), (31.85, 1.55, 1)):
            window(m, f, at(c), w, y, y + 2.55, rng, far, 2, 1, .8, .12)
            if not far and j and 22 < c < 30:  # low railings before the bays
                for h in (.35, .7, 1.0):
                    box(m, "trim", f, at(c) - w / 2, at(c) + w / 2, y + h - .02, y + h + .02, .12, .16, IRON, "ftd")


def balcony(m, pts, far, wide=1.5):
    """Slab with its railing along the walls pts, dark underneath."""
    p = [np.array(q, float) for q in pts]
    for i, (a, b) in enumerate(zip(p, p[1:])):
        f, L = Frame.edge(a, b, 0)
        turn = lambda q, r, s: (r - q)[0] * (s - r)[1] - (r - q)[1] * (s - r)[0]  # noqa: E731
        t0 = -wide if i and turn(p[i - 1], a, b) < 0 else wide if i else 0
        t1 = L + wide if i < len(p) - 2 and turn(a, b, p[i + 2]) < 0 else L - wide if i < len(p) - 2 else L
        box(m, "stone", f, t0, t1, SLAB, DECK, 0, wide, shade(WHITE_, .85), "flrtd")
        if far:
            continue
        box(m, "trim", f, t0, t1, DECK + .95, DECK + 1.0, wide - .12, wide - .06, IRON, "flrtdb")
        box(m, "trim", f, t0, t1, DECK + .12, DECK + .16, wide - .11, wide - .07, IRON, "ftdb")
        for t in np.arange(t0 + .1, t1, .2):
            rect(m, "trim", f, t - .012, t + .012, DECK + .1, DECK + .95, wide - .08, IRON)
        for t in np.arange(t0 + .06, t1, 2.2):
            box(m, "trim", f, t - .03, t + .03, DECK, DECK + 1.0, wide - .12, wide - .06, IRON, "flrb")


def ground_floor(m, ends, far, posters):
    f, L = dist(*ends)
    rect(m, "stone", f, 0, L, BASE, SLAB, 0, SAND)
    if far:
        return
    for y in np.arange(37.5, SLAB, .8):
        rect(m, "stone", f, 0, L, y - .015, y + .015, .01, shade(SAND, .7))
    for t in posters:
        if 1 < t < L - 1:
            box(m, "trim", f, t - .85, t + .85, 37.7, 39.2, 0, .1, IRON, "flrtd")
            rect(m, "trim", f, t - .75, t + .75, 37.8, 39.1, .11, (lin("#7D2A2A"), lin("#2D4456"), lin("#C9B889"))[int(t) % 3])


def arcade(cx, far, rng):
    """Open passage under the front: square pillars, glass doors at the back, a lit ceiling."""
    m = cx.m
    f, L = dist(*FRONT)
    hall = Polygon([FRONT[0], FRONT[1], ENTRY[1], ENTRY[0]])
    with lit_parts(m, WARM, .55) as q:
        flat(q, "x", hall, SLAB, shade(WHITE_, .8), up=False)
    for t in np.linspace(.5, L - .5, 6):
        box(m, "stone", f, t - .45, t + .45, BASE, SLAB, -.9, 0, SAND, "flrb")
        p = f([t - .5, t + .5, t + .5, t - .5], 0, [0, 0, -1, -1])
        cx.solid(Polygon(p[:, [0, 2]]), BASE, SLAB, top=False)
    g, K = dist(*ENTRY)
    rect(m, "stone", g, 0, K, BASE, SLAB, 0, SAND)
    n = 8
    for i in range(n):
        t = K * (i + .5) / n
        window(m, g, t, 2.3, 36.8, 39.9, rng, far, 2, 1, 1, .1, IRON)


def dome(m, far):
    """Low round roof of the auditorium: horseshoe with a glazed rim."""
    c, r, k = np.array([-6176.5, -8462.6]), 13.2, np.linspace(np.pi / 2, 3 * np.pi / 2, 10 if far else 26)
    arc = np.column_stack([c[0] + r * np.cos(k), c[1] - r * np.sin(k)])
    ring = np.vstack([[(-6158.6, arc[0][1] + .9)], arc, [(-6159.0, arc[-1][1] + .9)]])
    pts = [(p[0], p[1]) for p in ring]
    for r_ in rings_of(Polygon(pts)):
        for a, b in zip(r_, np.roll(r_, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            rect(m, "trim", f, 0, L, TOP, TOP + 1.5, 0, shade(COPPER, .55))
            rect(m, "trim", f, 0, L, TOP + 1.5, TOP + 1.75, .1, shade(ROOF, .7))
    flat(m, "slate", Polygon(pts), TOP + 1.75, shade(ROOF, .72))
    return Polygon(pts)


def rows(m, ring, y0, y1, far, rng, heights, skip=(), w=1.35, tall=2.0, wide=2.7):
    """Rear parts: salmon plaster, white framed windows in even rows. skip: edges that stand against another part."""
    p = np.array(ring, float)
    for i, (a, b) in enumerate(zip(p, np.roll(p, -1, 0))):
        if i in skip:
            continue
        f, L = Frame.edge(a, b, 0)
        rect(m, "render", f, 0, L, y0, y1, 0, SALMON)
        n = int(L / wide)
        for y in heights if n else ():
            for j in range(n):
                window(m, f, L * (j + .5) / n, w, y, y + tall, rng, far, 2, 1, .35, .1)
        if not far and y1 - y0 > 6:
            for t in (.15, L - .15):
                box(m, "trim", f, t - .13, t + .13, y0, y1, 0, .07, WHITE_, "flr")


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    m = cx.m
    m.group, m.eave, m.base = "oper", TOP, 36.6
    rng = np.random.default_rng(1956)
    front(m, far, rng)
    for a, b in (S_BACK[:2], N_BACK[1:]):  # short returns of the stone front
        f, L = dist(a, b)
        rect(m, "stone", f, 0, L, SLAB, TOP, 0, STONE)
    for a, b in (S_BACK[1:], N_BACK[:2]):  # salmon shoulders beside it
        f, L = dist(a, b)
        rect(m, "render", f, 0, L, DECK, TOP, 0, SALMON)
        ground_floor(m, (a, b), far, (2.2, 5.6))
        for t in (.2, L - .2):
            box(m, "trim", f, t - .17, t + .17, DECK, TOP, 0, .1, WHITE_, "flr")
    side(m, S_WALL, far, rng, False)
    side(m, N_WALL, far, rng, True)
    for ends in (S_WALL, N_WALL):
        L = dist(*ends)[1]
        ground_floor(m, ends, far, (4, 7, 10, 13) if ends is S_WALL else (L - 4, L - 7, L - 10, L - 13))
        for c in np.arange(19, 34, 2.9):
            window(m, dist(*ends)[0], c if ends is S_WALL else L - c, 1.6, 37.4, 39.9, rng, far, 2, 1, .5, .08)
    balcony(m, [N_WALL[0], N_WALL[1], N_BACK[1], FRONT[0], FRONT[1], S_BACK[1], S_WALL[0], S_WALL[1]], far)
    arcade(cx, far, rng)
    cornice(m, HOUSE, TOP, far)
    flat(m, "stone", Polygon(HOUSE), TOP + .2, ROOF)
    round_ = dome(m, far)
    # ---- the parts behind
    rows(m, MIDDLE, BASE, SIDE_TOP, far, rng, (37.6, 41.6, 45.1, 48.6, 52.1, 55.8), (1, 3))
    for i in (1, 3):  # above and beside the neighbours
        f, L = dist(MIDDLE[i], MIDDLE[(i + 1) % 4])
        rect(m, "render", f, 0, L, BASE, SIDE_TOP, 0, SALMON)
    cornice(m, MIDDLE, SIDE_TOP, far, .4)
    flat(m, "stone", Polygon(MIDDLE), SIDE_TOP + .2, shade(ROOF, .8))
    eave, m.eave = m.eave, RIDGE + 8  # its high walls keep their pink: streaks of rain only low down
    p = [np.array(q) for q in STAGE]
    for i in range(4):
        a, b = p[i], p[(i + 1) % 4]
        f, L = Frame.edge(a, b, 0)
        if i % 2:  # gable ends
            fill(m, "render", f, [np.array([(0, SIDE_TOP), (L, SIDE_TOP), (L, STAGE_EAVE), (L / 2, RIDGE), (0, STAGE_EAVE)])], 0, SALMON)
        else:
            rect(m, "render", f, 0, L, SIDE_TOP, STAGE_EAVE, 0, SALMON)
    w, e = (p[0] + p[3]) / 2, (p[1] + p[2]) / 2
    V = lambda q, y: (q[0], y, q[1])  # noqa: E731
    for a, b, c, d in ((p[0], p[1], e, w), (p[2], p[3], w, e)):
        m.add("slate", [V(a, STAGE_EAVE), V(b, STAGE_EAVE), V(c, RIDGE), V(a, STAGE_EAVE), V(c, RIDGE), V(d, RIDGE)], shade(DARK, 3))
    m.eave = eave
    rows(m, REAR, BASE, TOP, far, rng, (37.6, 41.6, 45.1, 48.6, 52.1), (len(REAR) - 1,))
    cornice(m, REAR, TOP, far, .4)
    flat(m, "stone", Polygon(REAR), TOP + .2, ROOF)
    # studios on top: copper green, sloping back
    top = Polygon(UPPER)
    for r in rings_of(top):
        for a, b in zip(r, np.roll(r, -1, 0)):
            f, L = Frame.edge(a, b, 0)
            rect(m, "trim", f, 0, L, TOP, TOP + 6.2, 0, COPPER)
            rect(m, "trim", f, 0, L, TOP + 6.2, UPPER_TOP, 0, shade(COPPER, .8))
            k = int(L / 2.4)
            for i in range(k):
                for y in (TOP + 1.0, TOP + 3.9):
                    pane(m, f, L * (i + .12) / k, L * (i + .88) / k, y, y + 1.7, .04, .7 if rng.random() < .3 else .04, PANES[rng.integers(4)])
            if not far:
                for t in np.arange(0, L, .8):
                    rect(m, "trim", f, t - .02, t + .02, TOP, UPPER_TOP, .02, shade(COPPER, .7))
    flat(m, "stone", top, UPPER_TOP, ROOF)
    for c, r, a0, a1 in TURNS:
        for y0, y1 in ((BASE, 38.2), (38.7, 41.9), (42.4, 45.6), (46.1, 49.3), (49.8, 53.0), (53.5, 56.3)):
            revolve(m, "glass", (c[0], 0, c[1]), [(r - .1, y0), (r - .1, y1)], 6 if far else 10, PANES[2], a0, a1, hue=WARM, power=-.35)
            revolve(m, "trim", (c[0], 0, c[1]), [(r - .1, y1), (r, y1), (r, y1 + .5), (r - .1, y1 + .5)], 6 if far else 10, WHITE_, a0, a1)
        revolve(m, "slate", (c[0], 0, c[1]), [(r + .1, 56.7), (.01, 56.9)], 8, ROOF, a0, a1)
        k = np.radians(np.linspace(a0, a1, 7))
        cx.solid(Polygon([c, *[(c[0] + r * np.cos(v), c[1] - r * np.sin(v)) for v in k]]), BASE, 56.7)
    # ---- solids
    house = Polygon(HOUSE)
    cx.solid(house.difference(Polygon([FRONT[0], FRONT[1], ENTRY[1], ENTRY[0]]).buffer(.05)).simplify(.1), BASE, SLAB, top=False)
    cx.solid(house, SLAB, TOP + .2)
    cx.solid(round_, TOP, TOP + 1.75)
    cx.solid(Polygon(MIDDLE), BASE, SIDE_TOP + .2)
    cx.solid(Polygon(STAGE), SIDE_TOP, STAGE_EAVE)
    cx.solid(Polygon(REAR), BASE, TOP + .2)
    cx.solid(top, TOP, UPPER_TOP)
    cx.replaced += ["DENW20AL0000" + i for i in ("9T2S", "D8sl", "D8sc")]
    return cx


NOTES = {"farDistance": 320}
CREDITS = """Opera house on the Heinrich-Heine-Allee. Own model, built in code (tools/bake/landmarks/opernhaus.py).
Plan and heights: building model LoD2, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Divisions and colours after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/oper/CREDITS.txt); no photo is part of the model.
The rear is simplified, reliefs are only hinted at; the lettering is the plain word OPERNHAUS, not the house's own.
"""

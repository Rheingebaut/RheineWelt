"""Shelters of bus and tram stops: `blender -b -noaudio --python tools/assets/props/shelters.py` writes public/models/props/shelters.glb.
Two, three or four fields long: a thin flat roof on slim dark posts, glass at the back and at one end, a lit case for a poster at the
other, four seat shells on one beam, a timetable, a tube light under the roof, and a litter bin on a post of its own.
Front = -z, the road. Mesh names `<look>.<level>.<stuff>`: opaque = parked cars' material, glass = theirs (kind = opacity), pane = the street kit's,
lamp = the street kit's, whose kind 3 shines at night. src/world/dressing/shelter-look.ts puts them together and knows the places here."""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import Part, box, export, lin, loft, rough, turned_on  # noqa: E402

GRIME, SHINES = 4, 3
FIELD, SIDE, BACK, FRONT = 1.34, 0.03, 0.66, -0.36
LEVELS = ('far', 'mid', 'near')
METAL, UNDER, PALE, SHELL, GREEN = lin('#2a2d2f'), lin('#b9bcb9'), lin('#d9dad4'), lin('#74797b'), lin('#1f4a32')
DUST, CLEAR = lin('#8d826c'), lin('#b9cbc6')


def dark(p, n):
    c = 0.9 + 0.16 * rough(p, 7) + 0.1 * rough(p, 31, 4)
    return (*[v * c for v in METAL], 0.42 + 0.1 * rough(p, 12, 2))


def quad(part, corners, normal, colour, kind, rgh=0.06):
    """Four corners in order; `colour` one for all or one for each corner: (r, g, b), `kind` likewise."""
    many = isinstance(colour[0], (tuple, list))
    first = len(part.points)
    for i, p in enumerate(corners):
        c = colour[i] if many else colour
        k = kind[i] if isinstance(kind, (tuple, list)) else kind
        part.points.append((*p, *normal, *c, k / 4, rgh, 0))
    # seen from where the normal points to
    a, b, c = corners[:3]
    u, v = [b[i] - a[i] for i in range(3)], [c[i] - a[i] for i in range(3)]
    turn = (u[1] * v[2] - u[2] * v[1]) * normal[0] + (u[2] * v[0] - u[0] * v[2]) * normal[1] + (u[0] * v[1] - u[1] * v[0]) * normal[2]
    order = [(0, 1, 2), (0, 2, 3)] if turn > 0 else [(0, 2, 1), (0, 3, 2)]
    part.tris += [[first + i for i in t] for t in order]


def pane(sheet, part, along, a, b, at, low, high, q, seed=0):
    """A sheet of safety glass, `along` x or z from a to b, one face for both sides; into `part` go its cut edges, the squares
    that keep people from walking into it, and the crust of dirt that gathers at its foot."""
    spot = lambda s, y, out: (s, y, at + out) if along == 'x' else (at + out, y, s)
    normal = (0, 0, -1) if along == 'x' else (-1, 0, 0)
    quad(sheet, [spot(a, low, 0), spot(b, low, 0), spot(b, high, 0), spot(a, high, 0)], normal, CLEAR, 0)
    if q < 2:
        return
    edge = (0.10, 0.23, 0.18)
    for s in (a, b):
        quad(part, [spot(s, low, -0.004), spot(s, low, 0.004), spot(s, high, 0.004), spot(s, high, -0.004)], (-1 if s == a else 1, 0, 0) if along == 'x' else (0, 0, -1 if s == a else 1), edge, 0, 0.2)
    n = 14
    height = [0.007 + 0.022 * max(0, 0.35 + rough((i * 0.37, seed * 1.7, 0), 1, seed)) + (0.022 if i in (0, n) else 0) for i in range(n + 1)]
    for side in (-1, 1):
        out = tuple(v * -side for v in normal)
        for i in range(n):
            s0, s1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            c = tuple(v * (0.55 + 0.25 * rough((i, seed, side), 1)) for v in DUST)
            quad(part, [spot(s0, low, side * 0.004), spot(s1, low, side * 0.004), spot(s1, low + height[i + 1], side * 0.004), spot(s0, low + height[i], side * 0.004)], out, c, 0, 0.95)
    steps = int((b - a) / 0.09)
    for side in (-1, 1):
        for i in range(steps):
            s = a + (b - a) * (i + 0.5) / steps
            quad(part, [spot(s - 0.016, 1.434, side * 0.003), spot(s + 0.016, 1.434, side * 0.003), spot(s + 0.016, 1.466, side * 0.003), spot(s - 0.016, 1.466, side * 0.003)], tuple(v * -side for v in normal), PALE, 0, 0.7)


def worn(p, n):
    """Sheet steel that people sit on: bright in the middle, dull and a little dirty in the hollow and below. No rain runs down here."""
    hollow = max(0, 1 - abs(p[2] - 0.50) / 0.05) if n[1] > -0.2 else 0.8
    c = 0.95 + 0.1 * rough(p, 9) - 0.22 * hollow * (0.7 + 0.5 * rough(p, 17, 2))
    return (*[v * c + d * 0.06 * hollow for v, d in zip(SHELL, DUST)], 0.32 + 0.1 * rough(p, 20, 1) + 0.2 * hollow)


def seat(part, x, q):
    """One shell of steel sheet: a dished seat that runs up into a low back, every edge round."""
    spine = [(-0.205, -0.022, 0.120), (-0.195, 0.000, 0.168), (-0.150, 0.010, 0.202), (-0.040, -0.002, 0.216), (0.080, -0.006, 0.216), (0.150, 0.012, 0.214), (0.188, 0.060, 0.212), (0.206, 0.140, 0.208), (0.219, 0.230, 0.196), (0.228, 0.285, 0.165), (0.232, 0.302, 0.115)]
    if q == 1:
        spine = [spine[i] for i in (0, 3, 6, 10)]
    across = [-1, -0.8, -0.4, 0, 0.4, 0.8, 1] if q == 2 else [-1, 0, 1]
    rings = []
    for i, (z, y, w) in enumerate(spine):
        a, b = spine[max(0, i - 1)], spine[min(len(spine) - 1, i + 1)]
        dz, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dz, dy)
        nz, ny = -dy / d, dz / d
        lift = lambda s: 0.016 * s * s
        top = [(x + s * w, 0.47 + y + ny * lift(s), 0.33 + z + nz * lift(s)) for s in across]
        low = [(px, py - ny * 0.007, pz - nz * 0.007) for px, py, pz in reversed(top)]
        rings.append(top + low)
    part.put(loft(rings, low=True, high=True), worn, 0, angle=50, metal=0.5)


def paper(part, x, y, z, w, h):
    """A sheet with a heading and columns nobody can read, facing the road."""
    out = (0, 0, -1)
    rect = lambda x0, y0, x1, y1, c, up: quad(part, [(x0, y0, z - up), (x1, y0, z - up), (x1, y1, z - up), (x0, y1, z - up)], out, c, 0, 0.7)
    rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, lin('#e4e2d8'), 0)
    rect(x - w / 2, y + h / 2 - 0.05, x + w / 2, y + h / 2, lin('#8c2323'), 0.001)
    for c in range(3):
        for r in range(11):
            x0 = x - w / 2 + 0.018 + c * w / 3
            rect(x0, y + h / 2 - 0.09 - r * 0.043, x0 + w / 3 - 0.034 - 0.02 * ((r * 7 + c) % 3), y + h / 2 - 0.079 - r * 0.043, lin('#77777a'), 0.001)


def shelter(name, n, q):
    level = LEVELS[q]
    o, sheet, g, lamp = (Part(f'{name}.{level}.{stuff}') for stuff in ('opaque', 'pane', 'glass', 'lamp'))
    half = n * FIELD / 2
    bev = lambda b: b if q == 2 else 0
    bar = lambda size, at, c=dark, b=0.003, kind=GRIME, **k: o.put(box(size, at, bev(b)), c, kind, angle=30, **k)
    # posts at the back, one in front at the open end; the case carries the roof at the other
    for i in range(n + 1 if q else 2):
        x = -half + (i * FIELD if q else i * 2 * half)
        bar((0.06, 2.42, 0.06), (x, 1.15, BACK))
        if q == 2:
            bar((0.14, 0.012, 0.14), (x, 0.006, BACK), b=0.002)
            for s in (-1, 1):
                o.put(turned_on([(0.009, 0), (0.009, 0.01)], 6, (x + s * 0.05, 0.012, BACK - 0.05), 'y'), (*UNDER, 0.4), GRIME, metal=0.7)
    bar((0.06, 2.42, 0.06), (-half, 1.15, FRONT))
    if q == 2:
        bar((0.14, 0.012, 0.14), (-half, 0.006, FRONT), b=0.002)
    # roof: a thin slab with a rim, a pale ceiling, rain pipe at a post
    bar((2 * half + 0.26, 0.07, 1.58), (0, 2.385, -0.05), b=0.012, kind=0)
    if q:
        o.put(box((2 * half + 0.10, 0.012, 1.42), (0, 2.346, -0.05), 0), (*UNDER, 0.6), GRIME, angle=30)
        for s in (-1, 1):
            bar((2 * half + 0.26, 0.022, 0.03), (0, 2.428, -0.05 + s * 0.775), kind=0)
            bar((0.03, 0.022, 1.52), (s * (half + 0.115), 2.428, -0.05), kind=0)
        bar((2 * half, 0.07, 0.05), (0, 2.31, BACK))
        bar((0.05, 0.07, BACK - FRONT), (-half, 2.31, (BACK + FRONT) / 2))
    if q == 2:
        o.put(turned_on([(0.021, 0.12), (0.021, 2.33)], 10, (half - 0.075, 0, BACK + 0.02), 'y'), dark, GRIME)
        dice = random.Random(n)
        for _ in range(8 * n):  # what the trees left up there
            x, z, r = dice.uniform(-half, half), dice.uniform(-0.75, 0.65), dice.uniform(0, 6)
            c, s, w = math.cos(r), math.sin(r), dice.uniform(0.02, 0.045)
            quad(o, [(x + c * w, 2.424, z + s * w), (x - s * w * 0.6, 2.432, z + c * w * 0.6), (x - c * w, 2.424, z - s * w), (x + s * w * 0.6, 2.428, z - c * w * 0.6)], (0, 1, 0), lin(dice.choice(['#6b4a24', '#8a6a35', '#4d3a22', '#7a5a2a'])), 0, 0.9)
    # tube light under the roof
    long = 2 * half - 0.9
    if q:
        bar((long, 0.034, 0.11), (0, 2.325, -0.14), (*UNDER, 0.5))
    lamp.put(box((long - 0.05, 0.014, 0.075), (0, 2.302, -0.14), 0), (0.42, 0.46, 0.42, 0.5), SHINES, angle=30)
    # glass
    if q == 0:
        pane(sheet, o, 'x', -half, half, BACK, 0.16, 2.24, 0)
    else:
        for i in range(n):
            a, b = -half + i * FIELD + 0.05, -half + (i + 1) * FIELD - 0.05
            pane(sheet, o, 'x', a, b, BACK, 0.16, 2.24, q, n * 10 + i)
            if q == 2:
                for x, s in ((a, 1), (b, -1)):
                    for y in (0.34, 2.06):
                        bar((0.055, 0.05, 0.026), (x + s * 0.004, y, BACK), (*UNDER, 0.35), 0.004, metal=0.6)
    pane(sheet, o, 'z', FRONT + 0.05, BACK - 0.05, -half, 0.16, 2.24, q, n)
    if q == 2:
        for z, s in ((FRONT + 0.05, 1), (BACK - 0.05, -1)):
            for y in (0.34, 2.06):
                bar((0.026, 0.05, 0.055), (-half, y, z + s * 0.004), (*UNDER, 0.35), 0.004, metal=0.6)
    # the case for posters: 1.24 by 1.754 m on both sides, middle at 1.30 m (place.ts hangs them)
    bar((0.13, 1.79, 1.28), (half, 1.30, 0), (*PALE, 0.6), 0)
    for s in (-1, 1):
        bar((0.17, 1.97, 0.07), (half, 1.30, s * 0.665), b=0.012)
        bar((0.17, 0.09, 1.28), (half, 1.30 + s * 0.935, 0), b=0.012)
        bar((0.09, 0.45, 0.07), (half, 0.12, s * 0.55))
        if q == 2:
            pane_x = half + s * 0.079
            quad(g, [(pane_x, 0.42, -0.62), (pane_x, 0.42, 0.62), (pane_x, 2.18, 0.62), (pane_x, 2.18, -0.62)], (s, 0, 0), CLEAR, [0.12, 0.12, 0.04, 0.04])
            for z in (-0.45, 0.45):
                bar((0.012, 0.05, 0.10), (half + s * 0.087, 2.235, z), (*UNDER, 0.35), 0.002, metal=0.6)
    if q == 0:
        return [o, sheet, lamp]
    # seats
    mid = 0.16
    bar((2.10, 0.055, 0.055), (mid, 0.425, 0.33), b=0.006)
    for s in (-1, 1):
        bar((0.06, 0.40, 0.06), (mid + s * 0.78, 0.20, 0.33))
        if q == 2:
            bar((0.13, 0.012, 0.20), (mid + s * 0.78, 0.006, 0.33), b=0.002)
    for i in range(4):
        x = mid + (i - 1.5) * 0.52
        seat(o, x, q)
        if q == 2:
            bar((0.10, 0.018, 0.16), (x, 0.458, 0.33), b=0.003)
    # timetable on a post
    x, z = -half + 0.36, 0.52
    bar((0.05, 2.32, 0.05), (x, 1.16, z + 0.05))
    bar((0.50, 0.70, 0.05), (x, 1.52, z), b=0.008, kind=0)
    if q == 2:
        paper(o, x, 1.52, z - 0.0262, 0.42, 0.594)
        quad(g, [(x - 0.22, 1.21, z - 0.032), (x + 0.22, 1.21, z - 0.032), (x + 0.22, 1.83, z - 0.032), (x - 0.22, 1.83, z - 0.032)], (0, 0, -1), CLEAR, 0.08)
        bar((0.02, 0.04, 0.012), (x + 0.236, 1.52, z - 0.028), (*UNDER, 0.35), 0.002)
    else:
        quad(o, [(x - 0.21, 1.22, z - 0.026), (x + 0.21, 1.22, z - 0.026), (x + 0.21, 1.82, z - 0.026), (x - 0.21, 1.82, z - 0.026)], (0, 0, -1), lin('#bdbbb2'), 0, 0.7)
    return [o, sheet, *([g] if q == 2 else []), lamp]


def bin_on_post(q):
    """Green litter bin, hung on its post; the bin towards the road."""
    o = Part(f'bin.{LEVELS[q]}.opaque')
    sides = (6, 10, 24)[q]
    green = lambda p, n: (*[v * (0.88 + 0.2 * rough(p, 8, 3)) for v in GREEN], 0.5)
    o.put(turned_on([(0.03, -0.06), (0.03, 1.16), (0.022, 1.175)], (4, 6, 12)[q], (0, 0, 0.14), 'y'), green, GRIME)
    body = [(0.155, 0.48), (0.168, 0.50), (0.185, 0.96), (0.190, 0.965), (0.190, 0.985), (0.176, 0.985), (0.170, 0.80)]
    o.put(turned_on(body if q == 2 else [body[0], body[3]], sides, (0, 0, -0.085), 'y'), green, GRIME)
    if q == 2:
        o.put(turned_on([(0.172, 0.79), (0.172, 0.80)], sides, (0, 0, -0.085), 'y'), (0.006, 0.006, 0.006, 0.9), 0)
        for s in (-1, 1):  # the lid stands on two straps over the opening
            o.put(box((0.02, 0.16, 0.05), (s * 0.178, 1.045, -0.085), 0.002), green, GRIME)
        o.put(turned_on([(0.198, 1.115), (0.198, 1.13), (0.12, 1.165), (0.0001, 1.175)], sides, (0, 0, -0.085), 'y'), green, GRIME)
        for y in (0.60, 0.88):
            o.put(box((0.09, 0.03, 0.05), (0, y, 0.11), 0.003), (*UNDER, 0.4), GRIME, metal=0.6)
        for k in range(3):  # ash rubbed off on the rim, a sticker without a word
            o.put(box((0.05, 0.012, 0.03), (0.06 * (k - 1), 1.14, -0.26), 0.002), (0.05, 0.05, 0.05, 0.9), GRIME)
    return [o]


parts = []
for q in (2, 1, 0):
    for name, n in (('two', 2), ('three', 3), ('four', 4)):
        parts += shelter(name, n, q)
    parts += bin_on_post(q)
export(os.path.join(HERE, '../../../public/models/props/shelters.glb'), parts)

"""Fixed speed cameras: `blender -b --python tools/assets/props/speed_cameras.py` writes public/models/props/speed-cameras.glb.
`column` = slim grey column with bands of dark glass all round, `box` = housing with two round openings on a post, `tunnel` = the same
housing hung from the ceiling (origin = its plate there). Foot = origin, the lens looks along -z. Form after freely licensed photos
looked at, no maker's marks; the type plates are blank. Names `<look>.<near|mid|far>`.
Fourth colour channel: 4/4 = street dirt per copy (src/world/dressing/grime.ts), 1/4 = the window of the flash, whose colour the copy
brings: dark glass as a rule, white for the moment of the flash."""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import B, Part, _mesh, box, export, lin, loft, mix, rough, turned_on  # noqa: E402

FLASH, GRIME = 1, 4
GREY, OLIVE, STEEL = lin('#838987'), lin('#666b5d'), lin('#8f9494')
GLASS, BLACK, DUST, RUST = lin('#0b0c0f'), lin('#141516'), lin('#7b7263'), lin('#6b3c20')
CONCRETE, PLATE, RUBBER = lin('#85827a'), lin('#a5a9a8'), lin('#232425')
LENS, FILTER = lin('#141b2c'), lin('#5a1208')
LEVELS = (('near', 2), ('mid', 1), ('far', 0))


def lathe(profile, sides, at, axis='z'):
    """A turned ring: the profile [(radius, place along the axis)] closes on itself."""
    def fill(b):
        rows = []
        for r, s in profile:
            row = []
            for k in range(sides):
                u, v = r * math.cos(math.tau * k / sides), r * math.sin(math.tau * k / sides)
                row.append(b.verts.new(B((at[0] + u, at[1] + v, at[2] + s) if axis == 'z' else (at[0] + u, at[1] + s, at[2] + v))))
            rows.append(row)
        for p, q in zip(rows, rows[1:] + rows[:1]):
            for k in range(sides):
                b.faces.new((p[k], p[(k + 1) % sides], q[(k + 1) % sides], q[k]))
    return _mesh(fill)


def outward(mesh, way):
    """An open skin turned so that it is seen from `way`."""
    if sum(f.area * f.normal.dot(B(way)) for f in mesh.polygons) < 0:
        mesh.flip_normals()
    return mesh


def worn(base, seed, top, marks=(), foot=0.45, gloss=0.42):
    """Paint with dust at the foot, streaks below every edge that drips (`marks`, heights), and a tone that is not even."""
    def at(p, n):
        k = 1 + 0.10 * rough(p, 2.2, seed) + 0.08 * rough(p, 13, seed + 2)
        a = math.atan2(p[2], p[0])
        low = max(0, 1 - p[1] / foot) ** 1.5 * (0.45 + 0.35 * rough(p, 9, seed + 3))
        run = 0
        for y in marks:
            if 0 < y - p[1] < 0.55:
                run = max(run, max(0, 0.15 + rough((a * 5, y, 0), 1, seed + 5)) * (1 - (y - p[1]) / 0.55))
        lies = 0.35 * max(0, n[1]) if p[1] > top - 0.1 else 0
        d = min(0.72, low + 1.05 * run + lies)
        return (*mix(tuple(q * k for q in base), tuple(q * 0.42 for q in DUST), d), gloss + 0.35 * d)
    return at


def bolt(part, r, at, axis='y', turned=0.3):
    part.put(turned_on([(r, 0), (r, r * 0.8), (r * 0.8, r)], 6, at, axis, turned), (*mix(STEEL, RUST, 0.25), 0.5), GRIME, angle=25, metal=0.5)


# ------------------------------------------------------------------------------------------------ the column
R, TALL = 0.185, 3.10
BANDS = ((2.66, 2.86), (2.06, 2.26), (1.46, 1.66), (0.86, 1.06))      # dark glass: lens, flash, two empty


def on_round(pts, r):
    """Points (x, y) of the front laid onto the column."""
    return [(r * math.sin(x / r), y, -r * math.cos(x / r)) for x, y in pts]


def sheet(x0, x1, y0, y1, r, n=6):
    rows = [on_round([(x0 + (x1 - x0) * k / n, y) for k in range(n + 1)], r) for y in (y0, y1)]
    return outward(loft(rows, around=False), (math.sin((x0 + x1) / 2 / r), 0, -math.cos((x0 + x1) / 2 / r)))


def disc(x, y, size, r, sides=18):
    return outward(loft([on_round([(x + f * size * math.cos(math.tau * k / sides), y + f * size * math.sin(math.tau * k / sides)) for k in range(sides)], r) for f in (1, 0.5)], high=True), (math.sin(x / r), 0, -math.cos(x / r)))


def column(q):
    part = Part(f"column.{LEVELS[2 - q][0]}")
    sides = (8, 16, 36)[q]
    paint = worn(GREY, 4, TALL, [b[0] for b in BANDS] + [TALL], gloss=0.38)
    stops = [0.0] + [y for b in reversed(BANDS) for y in b] + [TALL]
    for lo, hi in zip(stops[::2], stops[1::2]):                          # painted rings
        n = (1, 2, max(3, round((hi - lo) / 0.075)))[q]
        ys = [lo + (hi - lo) * k / n for k in range(n + 1)]
        prof = [(R, y) for y in ys]
        if q == 2:
            prof = [(R - 0.016, lo), (R - 0.002, lo), (R, lo + 0.002), (R, lo + 0.010)] + prof[1:-1] + [(R, hi - 0.010), (R, hi - 0.002), (R - 0.002, hi), (R - 0.016, hi)]
        part.put(turned_on(prof, sides, (0, 0, 0), 'y'), paint, GRIME, angle=24)
    for k, (lo, hi) in enumerate(BANDS):
        glass = lambda p, n: (*mix(GLASS, DUST, 0.03 + 0.05 * max(0, rough(p, 14, 7)) + (0.10 if p[1] < lo + 0.02 else 0)), 0.07)
        part.put(turned_on([(R - 0.007, y) for y in ((lo, lo + 0.03, hi) if q == 2 else (lo, hi))], sides, (0, 0, 0), 'y'), glass, angle=60)
        if q == 0:
            continue
        r, mid = R - 0.0062, (lo + hi) / 2
        if k == 0:                                                       # what one makes out behind the glass: lens, red filter, second eye
            part.put(sheet(-0.118, 0.032, mid - 0.066, mid + 0.066, r), (*lin('#4a1411'), 0.16))
            part.put(sheet(-0.110, 0.024, mid - 0.058, mid + 0.058, r + 0.0006), (*lin('#1a0708'), 0.09))
            part.put(disc(-0.043, mid, 0.050, r + 0.0012, 20 if q == 2 else 10), (*lin('#3b3d40'), 0.3))
            part.put(disc(-0.043, mid, 0.040, r + 0.0018, 20 if q == 2 else 10), (*lin('#05060a'), 0.05))
            part.put(disc(-0.043, mid, 0.022, r + 0.0022, 14 if q == 2 else 8), (*LENS, 0.05))
            part.put(sheet(0.055, 0.125, mid - 0.040, mid + 0.040, r + 0.0006, 3), (*lin('#22120f'), 0.10))
            if q == 2:
                part.put(disc(-0.056, mid + 0.014, 0.008, r + 0.0028, 8), (*lin('#5b6684'), 0.05))
        if k == 1:                                                       # the flash: a wide window with upright prisms
            part.put(sheet(-0.118, 0.118, mid - 0.068, mid + 0.068, r), (*lin('#30343a'), 0.25))
            part.put(sheet(-0.108, 0.108, mid - 0.058, mid + 0.058, r + 0.0006, 8), (0.9, 0.9, 0.9, 0.12), FLASH)
            if q == 2:
                for i in range(7):
                    x = -0.09 + 0.03 * i
                    part.put(sheet(x - 0.0009, x + 0.0009, mid - 0.056, mid + 0.056, r + 0.0012, 1), (*GLASS, 0.2))
    # cap with an edge to drip from
    if q:
        part.put(turned_on([(R + 0.004, TALL - 0.004), (R + 0.022, TALL - 0.004), (R + 0.024, TALL + 0.002), (R + 0.024, TALL + 0.034), (R + 0.018, TALL + 0.042), (R * 0.5, TALL + 0.056), (0.0001, TALL + 0.060)] if q == 2 else
                           [(R + 0.022, TALL - 0.004), (R + 0.022, TALL + 0.036), (0.0001, TALL + 0.058)], sides, (0, 0, 0), 'y'), worn(tuple(c * 0.92 for c in GREY), 9, TALL), GRIME, angle=35)
    else:
        part.put(turned_on([(R + 0.022, TALL), (R + 0.022, TALL + 0.05)], sides, (0, 0, 0), 'y'), (*GREY, 0.5), GRIME)
        return part
    # one square slab of concrete, a little above the paving, darker where the rain runs off the foot
    part.put(box((0.72, 0.14, 0.72), (0, -0.048, 0), 0.008 if q == 2 else 0), lambda p, n: (*mix(CONCRETE, DUST, 0.45 + 0.3 * rough(p, 7, 2)), 0.93), GRIME)
    if q < 2:
        return part
    part.put(turned_on([(R + 0.020, 0.02), (R + 0.020, 0.040), (R + 0.002, 0.046)], sides, (0, 0, 0), 'y'), (*mix(STEEL, DUST, 0.35), 0.6), GRIME, metal=0.3)
    for k in range(6):
        a = math.tau * (k + 0.5) / 6
        bolt(part, 0.011, ((R + 0.045) * math.cos(a), 0.028, (R + 0.045) * math.sin(a)))
    # doors at the back: a gap all round, two hinges, a round lock with its flap. One below, one behind the lens
    back = lambda x, y: (-(R + 0.0008) * math.sin(x / R), y, (R + 0.0008) * math.cos(x / R))
    for lo, hi in ((0.14, 0.80), (2.30, 2.62)):
        skin = lambda o, d, ys: loft([[tuple(c * (1 + d / R) if i != 1 else c for i, c in enumerate(back(-0.150 + o + (0.300 - 2 * o) * k / 10, y))) for k in range(11)] for y in ys], around=False)
        part.put(outward(skin(0, 0.0002, (lo, hi)), (0, 0, 1)), (*tuple(c * 0.10 for c in GREY), 0.9))
        m = max(2, round((hi - lo) / 0.08))
        part.put(outward(skin(0.0025, 0.0022, [lo + 0.0025 + (hi - lo - 0.005) * k / m for k in range(m + 1)]), (0, 0, 1)), lambda p, n: (*(c * 0.97 for c in paint(p, n)[:3]), paint(p, n)[3]), GRIME)
        for y in (lo + 0.07, hi - 0.07):
            x, _, z = back(0.158, y)
            part.put(turned_on([(0.008, -0.030), (0.008, 0.030)], 8, (x, y, z), 'y'), paint, GRIME)
        x, y, z = back(-0.118, (lo + hi) / 2)
        part.put(turned_on([(0.016, -0.004), (0.016, 0.006), (0.012, 0.009)], 12, (x, y, z), 'z'), (*STEEL, 0.35), GRIME, metal=0.6)
        part.put(box((0.003, 0.016, 0.003), (x, y, z + 0.0085)), (*BLACK, 0.8))
    for i in range(5):                                                   # slots for air under the cap, behind
        part.put(outward(loft([[back(-0.05 + 0.1 * k / 4, 2.93 + 0.022 * i + d) for k in range(5)] for d in (0, 0.008)], around=False), (0, 0, 1)), (*BLACK, 0.95))
    part.put(outward(loft([[tuple(c * 1.02 if i != 1 else c for i, c in enumerate(back(0.035 + 0.07 * k / 3, y))) for k in range(4)] for y in (0.66, 0.70)], around=False), (0, 0, 1)), (*mix(PLATE, DUST, 0.55), 0.5), GRIME, metal=0.4)
    return part


# ------------------------------------------------------------------------------------------------ the box
W, H, D = 0.215, 0.64, 0.225                                             # half width, height, half depth
EYES = ((0.465, 0.082, 'lens'), (0.190, 0.086, 'flash'))                 # height in the housing, radius


def rim(hw, hd, r, y, n, mids):
    """A rounded rectangle, with points between the corners for the wear."""
    full, arc = [], []
    for cx, cz, a0 in ((hw - r, hd - r, 0), (-hw + r, hd - r, 90), (-hw + r, -hd + r, 180), (hw - r, -hd + r, 270)):
        arc.append([(cx + r * math.cos(math.radians(a0 + 90 * k / n)), y, cz + r * math.sin(math.radians(a0 + 90 * k / n))) for k in range(n + 1)])
    for c in range(4):
        a, b = arc[c][-1], arc[(c + 1) % 4][0]
        full += arc[c] + [mix(a, b, (k + 1) / (mids + 1)) for k in range(mids)]
    return full


def housing(part, y0, q):
    """The case with its two eyes, its lower edge at height y0."""
    n, mids = ((1, 0), (1, 1), (3, 5))[q]
    top, wear = y0 + H, worn(OLIVE, 12, y0 + H, (y0 + H, y0 + 0.335), foot=0.01, gloss=0.45)

    def paint(p, n_):
        c = wear(p, n_)
        # soot and rain: below the roof, below the band, and in two runs from the eyes
        h = p[1] - y0
        below = max(0, 1 - (H - h) / 0.10) if h > 0.36 else max(0, 1 - (0.33 - h) / 0.08)
        weep = max((max(0, 1 - abs(p[0]) / 0.07) * max(0, 1 - (e - rr - h) / 0.16) if 0 < e - rr + 0.03 - h else 0) for e, rr, _ in EYES) if n_[2] < -0.5 else 0
        d = min(0.6, 0.45 * below * (0.7 + 0.6 * rough(p, 11, 31)) + 0.45 * weep)
        c = (*mix(c[:3], tuple(q * 0.25 for q in DUST), d), c[3])
        edge = 1 if min(abs(abs(p[0]) - W), 9) < 0.004 and min(abs(abs(p[2]) - D), 9) < 0.016 else 0   # rubbed corners
        chip = edge * max(0, rough(p, 9, 21) - 0.15)
        return (*mix(c[:3], mix(PLATE, RUST, 0.5), min(0.55, chip * 1.6)), c[3])
    hs = ((0.0, H), (0.0, 0.33, H), (0.0, 0.012, 0.08, 0.16, 0.24, 0.322, 0.40, 0.48, 0.56, H))[q]
    part.put(loft([rim(W - (0.006 if q == 2 and h == 0 else 0), D - (0.006 if q == 2 and h == 0 else 0), 0.016, y0 + h, n, mids) for h in hs], low=True, high=True), paint, GRIME, angle=45)
    # roof sheet: stands over, more so in front, and falls a little to the back
    roof = lambda o, f, y, t: [(x * (W + o) / W, y + 0.030 * (-z / D) * t, z * (D + o) / D - (f if z < 0 else 0)) for x, _, z in rim(W, D, 0.014, 0, n, mids)]
    part.put(loft([roof(0.004, 0.004, top - 0.006, 0), roof(0.022, 0.045, top - 0.022, 0.2), roof(0.024, 0.048, top - 0.018, 0.2), roof(0.024, 0.048, top + 0.004, 1), roof(0.022, 0.046, top + 0.007, 1)] if q == 2 else
                  [roof(0.022, 0.046, top - 0.018, 0.2), roof(0.022, 0.046, top + 0.007, 1)], low=True, high=True), worn(tuple(c * 0.94 for c in OLIVE), 15, top, foot=0.01, gloss=0.5), GRIME, angle=35)
    for h, r, what in EYES:
        y, sides = y0 + h, (8, 14, 28)[q]
        z = -D
        if q == 0:
            part.put(turned_on([(r, 0), (r, -0.02)], sides, (0, y, z), 'z'), (*(BLACK if what == 'lens' else FILTER), 0.3))
            continue
        # collar of black rubber, deep enough to throw its own shade
        part.put(lathe([(r + 0.012, 0.0), (r + 0.012, -0.030), (r + 0.008, -0.036), (r + 0.002, -0.036), (r - 0.002, -0.030), (r - 0.002, 0.0)], sides, (0, y, z)),
                 lambda p, n_: (*mix(RUBBER, DUST, 0.10 + 0.25 * max(0, n_[1]) + 0.1 * rough(p, 20, 3)), 0.75), angle=40)
        part.put(turned_on([(r, 0.004), (r, -0.002)], sides, (0, y, z), 'z'), (*tuple(c * 0.4 for c in BLACK), 0.9))
        if what == 'lens':
            # dark glass, and the small lens that sits behind its middle
            part.put(turned_on([(r - 0.002, -0.004), (r * 0.7, -0.0075), (r * 0.35, -0.0095), (0.0001, -0.010)], sides, (0, y, z), 'z'), (*lin('#12151b'), 0.05), angle=80)
            part.put(turned_on([(0.034, -0.0092), (0.034, -0.0108)], sides, (0, y, z), 'z'), (*RUBBER, 0.35))
            part.put(turned_on([(0.024, -0.0100), (0.018, -0.0122), (0.0001, -0.0132)], sides, (0, y, z), 'z'), (*LENS, 0.04), angle=80)
        else:
            # the filter before the flash: pressed rings, a bright reflector behind them
            steps = 9 if q == 2 else 3
            prof = []
            for k in range(steps):
                f0, f1 = 1 - k / steps, 1 - (k + 0.86) / steps
                prof += [((r - 0.002) * f0, -0.006), ((r - 0.002) * f1, -0.0105)]
            part.put(turned_on(prof + [(0.0001, -0.0105)], sides, (0, y, z), 'z'), lambda p, n_, y=y: (*[0.95 * (0.70 + 0.3 * math.cos(70 * math.hypot(p[0], p[1] - y)))] * 3, 0.14), FLASH, angle=20)
    if not q:
        return
    # the band over the joint of the two halves
    part.put(loft([rim(W + o, D + o, 0.016, y0 + y, n, mids) for y, o in ((0.318, -0.001), (0.318, 0.005), (0.356, 0.005), (0.356, -0.001))]), paint, GRIME, angle=40)
    if q < 2:
        return
    shade = (*tuple(c * 0.14 for c in OLIVE), 0.9)
    # the back: a door with its gap, three hinges, a handle with a lock, slots under the roof, a blank plate, a stuffed cable
    z = D + 0.0008
    for h0, h1 in ((0.045, 0.305), (0.372, 0.550)):
        part.put(outward(loft([[(-0.175, y0 + h, z), (0.175, y0 + h, z)] for h in (h0, h1)], around=False), (0, 0, 1)), shade)
        rows = [[(-0.1725 + 0.345 * k / 6, y0 + h0 + 0.0025 + (h1 - h0 - 0.005) * i / 4, z + 0.0025) for k in range(7)] for i in range(5)]
        part.put(outward(loft(rows, around=False), (0, 0, 1)), paint, GRIME)
    for h in (0.09, 0.26, 0.41, 0.51):
        part.put(turned_on([(0.008, -0.024), (0.008, 0.024)], 8, (0.183, y0 + h, z), 'y'), paint, GRIME)
    for h in (0.175, 0.46):
        part.put(box((0.026, 0.074, 0.010), (-0.140, y0 + h, z + 0.004), 0.003), (*RUBBER, 0.5), GRIME)
        part.put(turned_on([(0.008, 0), (0.008, 0.004)], 10, (-0.140, y0 + h - 0.02, z + 0.008), 'z'), (*STEEL, 0.35), metal=0.7)
    for k in range(5):
        part.put(box((0.16, 0.006, 0.004), (0, y0 + 0.575 + 0.011 * k, z), 0), (*BLACK, 0.95))
        part.put(box((0.16, 0.003, 0.010), (0, y0 + 0.5805 + 0.011 * k, z + 0.003), 0), paint, GRIME)
    part.put(box((0.095, 0.045, 0.0015), (0.075, y0 + 0.255, z + 0.0030), 0), lambda p, n_: (*mix(PLATE, DUST, 0.6 + 0.2 * rough(p, 30, 2)), 0.5), metal=0.4)
    # catches and bolts at the sides
    for s in (-1, 1):
        for h in (0.337,):
            part.put(box((0.014, 0.060, 0.036), (s * (W + 0.008), y0 + h, 0.06), 0.003), (*mix(STEEL, OLIVE, 0.4), 0.45), GRIME, metal=0.3)
        for h in (0.05, 0.29, 0.39, 0.58):
            for d in (-0.17, 0.17):
                part.put(turned_on([(0.0065, 0), (0.0055, s * 0.003)], 8, (s * W, y0 + h, d), 'x'), (*mix(STEEL, RUST, 0.35), 0.55), metal=0.4)
    for h in (0.045, 0.60):                                              # rivets beside the eyes
        for x in (-0.185, 0.185):
            part.put(turned_on([(0.0065, 0), (0.005, -0.003)], 8, (x, y0 + h, -D), 'z'), (*mix(STEEL, RUST, 0.35), 0.55), metal=0.4)


LOW, TUBE = 2.18, 0.070                                                  # lower edge of the housing, radius of the post


def steel(p, n):
    c = 0.82 + 0.16 * rough(p, 5, 1) + 0.16 * rough((p[0], p[1] * 0.5, p[2]), 30, 4)
    c *= 0.72 + 0.28 * min(1, p[1] / 0.5)
    rust = max(0, 1 - p[1] / 0.16) * max(0, 0.35 + 0.7 * rough(p, 16, 8))
    return (*mix(tuple(q * c for q in STEEL), RUST, min(0.7, rust)), 0.48 + 0.12 * rough(p, 11, 3) + 0.25 * rust)


def box_(q):
    part = Part(f"box.{LEVELS[2 - q][0]}")
    sides = (6, 12, 24)[q]
    ys = ((-0.1, LOW - 0.1), (-0.1, 0.4, LOW - 0.1), (-0.1, 0.03, 0.10, 0.16, 0.24, 0.35, 0.5, 0.65, 0.8, 0.95, 1.1, 1.25, 1.4, 1.55, 1.7, 1.85, LOW - 0.14))[q]
    part.put(turned_on([(TUBE, y) for y in ys], sides, (0, 0, 0), 'y'), steel, GRIME, metal=0.45)
    # collar and the funnel that carries the housing
    paint = worn(OLIVE, 18, LOW, (LOW,), foot=0.01, gloss=0.45)
    part.put(turned_on([(TUBE + 0.010, LOW - 0.25), (TUBE + 0.014, LOW - 0.245), (TUBE + 0.014, LOW - 0.11), (TUBE + 0.010, LOW - 0.10), (0.125, LOW - 0.012), (0.150, LOW - 0.008), (0.150, LOW + 0.002)] if q == 2 else
                       [(TUBE + 0.012, LOW - 0.25), (TUBE + 0.012, LOW - 0.10), (0.145, LOW)], sides, (0, 0, 0), 'y'), paint, GRIME, angle=40)
    housing(part, LOW, q)
    if q == 0:
        return part
    part.put(turned_on([(0.20, -0.12), (0.195, 0.010), (0.17, 0.020), (0.0001, 0.022)], sides, (0, 0, 0), 'y'), lambda p, n: (*mix(CONCRETE, DUST, 0.4 + 0.3 * rough(p, 9, 2)), 0.92), GRIME, angle=50)
    if q < 2:
        return part
    part.put(box((0.25, 0.016, 0.25), (0, 0.028, 0), 0.002), steel, GRIME, metal=0.45)
    part.put(turned_on([(TUBE + 0.007, 0.035), (TUBE, 0.046)], sides, (0, 0, 0), 'y'), steel, GRIME, metal=0.45)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        bolt(part, 0.012, (0.137 * math.cos(a), 0.036, 0.137 * math.sin(a)))
    for k in range(3):                                                   # screws that hold the collar
        a = math.tau * k / 3 + 0.4
        x, z = math.cos(a), math.sin(a)
        part.put(box((0.016, 0.016, 0.016), ((TUBE + 0.018) * x, LOW - 0.18, (TUBE + 0.018) * z), 0.003), (*mix(STEEL, RUST, 0.3), 0.5), GRIME, metal=0.4)
    # small door for the wires in the post, behind; the conduit that comes out of the ground beside it
    part.put(box((0.082, 0.33, 0.014), (0, 0.66, TUBE - 0.004), 0.002), (*BLACK, 0.85), GRIME)
    part.put(box((0.074, 0.322, 0.020), (0, 0.66, TUBE - 0.004), 0.004), steel, GRIME, metal=0.45)
    part.put(turned_on([(0.010, 0), (0.010, 0.004)], 10, (0, 0.77, TUBE + 0.006), 'z'), (*BLACK, 0.5), GRIME)
    return part


def tunnel(q):
    """Hung from a plate under the ceiling, 0.55 m of tube above the roof of the housing."""
    part = Part(f"tunnel.{LEVELS[2 - q][0]}")
    sides = (6, 12, 20)[q]
    soot = lambda p, n: (*mix(STEEL, BLACK, 0.45 + 0.2 * rough(p, 8, 5)), 0.7)
    part.put(turned_on([(0.045, -0.56), (0.045, 0.0)], sides, (0, 0, 0), 'y'), soot, GRIME, metal=0.3)
    if q:
        part.put(box((0.26, 0.014, 0.26), (0, -0.007, 0), 0.003 if q == 2 else 0), soot, GRIME, metal=0.3)
    if q == 2:
        for x in (-0.1, 0.1):
            for z in (-0.1, 0.1):
                bolt(part, 0.010, (x, -0.024, z))
        part.put(turned_on([(0.085, -0.545), (0.085, -0.530), (0.045, -0.500)], sides, (0, 0, 0), 'y'), soot, GRIME, metal=0.3)
    housing(part, -0.55 - H - 0.02, q)
    return part


def parts():
    return [f(q) for f in (column, box_, tunnel) for _, q in LEVELS]


if __name__ == '__main__':
    export(os.path.join(HERE, '../../../public/models/props/speed-cameras.glb'), parts())

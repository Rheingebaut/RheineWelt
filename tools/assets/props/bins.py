"""The two-wheeled bins that stand at houses, 120 and 240 litres after the common shape (EN 840-1).
  blender -b --python tools/assets/props/bins.py      -> public/models/props/bins.glb
Foot = origin, front = -z, handle and wheels at +z, where the kit's own bins have them; the big one grows to the front, so that
its handle keeps the same distance from the wall. The body is glossy black for every kind of waste. Lid and label frame are white
here (fourth colour channel 1/4) and get their colour copy by copy in the game (src/world/dressing/bin-look.ts).
Names `<look>.<near|far>`, see LOOKS."""
import math
import os
import random
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/models/props/bins.glb')
BLACK, RUBBER, STEEL, DUST, SCUFF = lin('#1b1c1e'), lin('#1f1f20'), lin('#9a9d9e'), lin('#7b7263'), lin('#5a5c5e')
PALE, KRAFT, PAPER = lin('#bfbfb6'), lin('#a7865c'), lin('#cfccc2')
GLOSS = 0.17
LID, BODY = 1, 4  # 4: the shader lays dust, runs and algae over it, copy by copy (src/world/dressing/grime.ts)
SIZES = {
    # half width and front of the tub under its rim, its back, height of the rim, how far the front leans in towards the foot
    120: dict(hw=0.238, front=-0.262, back=0.200, top=0.950, lean=0.062),
    240: dict(hw=0.274, front=-0.415, back=0.200, top=1.035, lean=0.100),
}
FOOT, HANDLE, SIDE, LIP = 0.030, 0.258, 0.018, 0.034


def ring(hw, front, back, r, y, n, mids=0):
    """A rounded rectangle at height y: n steps in each corner, `mids` points more on each straight side."""
    out = []
    corners = ((hw - r, back - r, 0), (-hw + r, back - r, 90), (-hw + r, front + r, 180), (hw - r, front + r, 270))
    for cx, cz, a0 in corners:
        out += [(cx + r * math.cos(math.radians(a0 + 90 * k / n)), y, cz + r * math.sin(math.radians(a0 + 90 * k / n))) for k in range(n + 1)]
    full = []
    step = n + 1
    for c in range(4):
        full += out[c * step:(c + 1) * step]
        a, b = out[(c + 1) * step - 1], out[((c + 1) % 4) * step]
        full += [mix(a, b, (k + 1) / (mids + 1)) for k in range(mids)]
    return full


def bar(rows):
    """A strip with a flat top, given by rows of (left foot, left top, right top, right foot)."""
    return loft(rows, low=True, high=True, around=True)


def plastic(seed, much, top):
    """Glossy black with dust at the foot, runs below the rim, rubbed edges."""
    def at(p, n):
        k = 1 + 0.12 * rough(p, 5, seed)
        foot = max(0, 1 - p[1] / 0.34) ** 1.7 * (0.45 + 0.5 * rough(p, 8, seed + 3))
        run = max(0, rough((p[0] * 26, p[1] * 1.3, p[2] * 26), 1, seed + 5) - 0.15) * max(0, 1 - (top - p[1]) / 0.6)
        lies = max(0, n[1]) * 0.22 if p[1] < top + 0.2 else 0
        d = min(0.6, max(0, foot + 0.5 * run + lies) * much * 0.62)
        rub = 0.5 * much * max(0, rough(p, 17, seed + 9) - 0.12) if p[1] < 0.07 or p[1] > top - 0.09 else 0
        c = mix(mix(tuple(q * k for q in BLACK), SCUFF, min(0.6, rub)), DUST, d)
        return (*c, GLOSS + 0.5 * d + 0.5 * rub)
    return at


def lid_look(seed, much):
    """Factors on the lid's colour: dirt in the corners and along the edge, streaks."""
    def at(p, n):
        d = much * (0.10 + 0.22 * max(0, rough(p, 6, seed)) + 0.20 * max(0, rough((p[0] * 20, 0, p[2] * 3), 1, seed + 2)) + 0.16 * (1 - max(0, n[1])))
        return (*mix((1, 1, 1), (0.50, 0.43, 0.34), min(0.8, d)), 0.42 + 0.2 * min(0.8, d))
    return at


def wheel(part, x, near, seed, cap):
    s, at = math.copysign(1, x), (x, 0.100, 0.152)
    if not near:
        part.put(turned_on([(0.100, -0.024 * s), (0.100, 0.024 * s)], 8, at), (*RUBBER, 0.8), angle=50)
        return
    face = [(0.030, 0.012), (0.013, 0.012), (0.012, 0.020), (0, 0.020)] if not cap else [(0.032, 0.014), (0.030, 0.021), (0.018, 0.0245), (0, 0.0255)]
    profile = [(0, -0.020), (0.080, -0.020), (0.094, -0.024), (0.100, -0.014), (0.100, 0.014), (0.094, 0.024), (0.080, 0.022), (0.075, 0.010), (0.042, 0.008), (0.036, 0.016)] + face

    def look(p, n):
        r = math.hypot(p[1] - at[1], p[2] - at[2])
        out = (p[0] - x) * s > 0.011
        if r > 0.079:
            return (*mix(RUBBER, DUST, 0.10 + 0.12 * rough(p, 14, seed)), 0.8)
        if out and r < 0.014 and not cap:
            return (*STEEL, 0.45)
        if out and r < 0.033 and cap:
            return (*SCUFF, 0.35)
        return (*mix(BLACK, DUST, 0.12), 0.42)
    part.put(turned_on([(r, d * s) for r, d in profile], 14, at), look, angle=35)


def sack(part, s, near, seed, colour, gloss, open_):
    """A full bag that looks out below the lid."""
    rows, sides, steps = [], (13 if near else 8), (6 if near else 4)
    mid = (s['front'] + s['back']) / 2 - 0.03
    deep = (s['back'] - s['front']) / 2
    for i in range(steps + 1):
        a = math.pi * (0.02 + 0.96 * i / steps) - math.pi / 2
        row = []
        for k in range(sides):
            t = math.tau * k / sides
            q = (math.cos(a) * math.cos(t), math.sin(a), math.cos(a) * math.sin(t))
            f = 1 + 0.13 * rough(q, 1.7, seed) + (0.07 * rough(q, 5.0, seed + 4) if near else 0)
            square = 1 + 0.16 * abs(math.sin(2 * t)) * math.cos(a)
            z = mid - 0.02 + q[2] * deep * 0.99 * f * square
            below = s['top'] - 0.004 + (HANDLE - z) * math.sin(math.radians(open_))      # the lid presses it flat
            row.append((q[0] * s['hw'] * 0.88 * f * square, min(below, s['top'] + 0.022 + q[1] * 0.105 * f), z))
        rows.append(row)
    fold = lambda p, n: (*tuple(c * (0.86 + 0.5 * max(-0.3, rough(p, 24, seed))) for c in colour), gloss)
    part.put(loft(rows, low=True, high=True), fold, angle=70)
    if near:                                                       # the tied neck, flopped to the front
        neck = [[(0.03 + (0.013 + 0.030 * abs(h - 0.3)) * math.cos(t) * (1 + 0.3 * math.sin(3 * t)), s['top'] + 0.052 - 0.028 * h, s['front'] + 0.004 - 0.080 * h + (0.013 + 0.030 * abs(h - 0.3)) * math.sin(t) * 0.5)
                 for t in (math.tau * k / 9 for k in range(9))] for h in (0, 0.3, 0.6, 1.0)]
        part.put(loft(neck, low=True, high=True), fold, angle=70)


def cartons(part, s, near, seed):
    """Folded cardboard and a pile of newspapers that keep the lid open."""
    r = random.Random(seed)
    y, z = s['top'], s['front']
    for k, (x, wide, long, tilt, yaw) in enumerate(((-0.075, 0.30, 0.44, 7, 7), (0.085, 0.24, 0.40, 5, -11), (0.0, 0.34, 0.36, 2, 2))[: 3 if near else 2]):
        m = box((wide, 0.006 if k else 0.012, long), (x, y + 0.040 - 0.014 * k, z + long / 2 - 0.030 + 0.03 * k))
        c = KRAFT if k < 2 else PAPER
        k2 = 0.85 + 0.25 * r.random()
        part.put(moved(m, (x, y, z + long), (tilt, yaw, r.uniform(-4, 4))), lambda p, n: (*tuple(q * k2 * (1 if abs(n[1]) > 0.7 else 0.6) for q in c), 0.85), angle=30)


def tub_at(s, y):
    """Half width, front and back of the tub at a height."""
    t = (y - FOOT) / (s['top'] - FOOT)
    back = s['back'] - 0.012 * (1 - t)
    return s['hw'] * (0.80 + 0.20 * t), s['front'] + s['lean'] * (1 - t), back - (0.078 if y < 0.215 else 0)


def bin_(name, size, near, seed, dirt, lid=(0, 0, 0), cap=True, inside=None, label=None):
    part, s = Part(f"{name}.{'near' if near else 'far'}"), SIZES[size]
    H, hw, front, back = s['top'], s['hw'], s['front'], s['back']
    paint = plastic(seed, dirt, H)
    n, mids = (3, 2) if near else (1, 0)
    # ------------------------------------------------ the tub: narrow foot, cut away behind for the wheels
    rows = []
    for y in ((FOOT, 0.050, 0.120, 0.214, 0.250, 0.42, 0.65, H - 0.082) if near else (FOOT, 0.214, 0.255, H - 0.08)):
        a, f, b = tub_at(s, y)
        i = 0.014 if y == FOOT and near else 0
        rows.append(ring(a - i, f + i, b - i, 0.046, y, n, mids))
    part.put(loft(rows, low=True), paint, BODY)
    # ------------------------------------------------ the rim: a band that stands out, more so in front, where the lorry grips
    band = lambda o, l, y: ring(hw + o, front - l, back + o, 0.050, y, n, mids)
    open_ = any(lid) or inside
    if near:
        rim = [band(-0.004, -0.004, H - 0.084), band(SIDE - 0.003, LIP - 0.004, H - 0.076), band(SIDE, LIP, H - 0.070), band(SIDE, LIP, H - 0.006), band(SIDE - 0.005, LIP - 0.005, H), band(-0.012, -0.012, H)]
        part.put(loft(rim), paint, BODY, angle=50)
        if open_:
            part.put(loft([band(-0.012, -0.012, H), band(-0.020, -0.022, H - 0.10)]), (*tuple(c * 0.6 for c in BLACK), 0.6))
            part.put(loft([band(-0.020, -0.022, H - 0.10), band(-0.10, -0.12, H - 0.102)], high=True), (0.002, 0.002, 0.002, 0.95))
    else:
        part.put(loft([band(SIDE, LIP, H - 0.076), band(SIDE, LIP, H)], low=True, high=bool(open_)), paint, BODY, angle=50)
    if near:
        # ribs of the comb under the lip
        for k in range(7):
            x = hw * 0.86 * (k / 3 - 1)
            (_, f0, _), (_, f1, _) = tub_at(s, H - 0.150), tub_at(s, H - 0.080)
            part.put(bar([[(x - 0.004, H - 0.150, f0 + 0.004), (x - 0.003, H - 0.150, f0 - 0.003), (x + 0.003, H - 0.150, f0 - 0.003), (x + 0.004, H - 0.150, f0 + 0.004)],
                          [(x - 0.004, H - 0.074, f1 + 0.004), (x - 0.003, H - 0.074, f1 - LIP + 0.006), (x + 0.003, H - 0.074, f1 - LIP + 0.006), (x + 0.004, H - 0.074, f1 + 0.004)]]), paint)
        # upright ribs: two at the edges of the front, three on each side
        lo, hi = 0.075, H - 0.165
        for u in (-0.68, 0.68):
            r_ = []
            for y, d in ((lo, -0.002), (lo + 0.03, 0.007), (hi - 0.03, 0.007), (hi, -0.002)):      # runs out flat at both ends
                a, f, _ = tub_at(s, y)
                r_.append([(u * a - 0.013, y, f + 0.003), (u * a - 0.008, y, f - d), (u * a + 0.008, y, f - d), (u * a + 0.013, y, f + 0.003)])
            part.put(bar(r_), paint)
        for side in (-1, 1):
            for v in (0.24, 0.50, 0.76):
                r_ = []
                for y, d in ((0.27, -0.002), (0.30, 0.007), (H - 0.14, 0.007), (H - 0.11, -0.002)):
                    a, f, b = tub_at(s, y)
                    z = f + (b - f) * v
                    r_.append([(side * (a - 0.003), y, z - 0.014), (side * (a + d), y, z - 0.009), (side * (a + d), y, z + 0.009), (side * (a - 0.003), y, z + 0.014)])
                part.put(bar(r_), paint)
        # moulded field for a number, left blank
        a, f, _ = tub_at(s, H - 0.205)
        part.put(moved(box((0.120, 0.046, 0.008), (0, H - 0.205, f - 0.001), 0.003), (0, H - 0.205, f), (math.degrees(math.atan(s['lean'] / H)), 0, 0)), paint)
    if label:
        w, h, u, y, skew, tone = label                                 # size, place from the middle and below the rim, how crooked, how dull
        y = H - y
        z = lambda q, off: tub_at(s, q)[1] - off
        def sheet(d, off):
            rows = []
            for v in (-h / 2 + d, h / 2 - d):
                row = [(u + x + skew * v, y + v - skew * x) for x in (-w / 2 + d, w / 2 - d)]
                rows.append([(x, q, z(q, off)) for x, q in row])
            return loft(rows, around=False)
        front_ = lambda m: m if m.polygons[0].normal.y > 0 else (m.flip_normals(), m)[1]    # Blender's +y is the game's -z
        if near and w > 0.12:
            part.put(front_(sheet(0, 0.0020)), (0.7, 0.68, 0.64, 0.45), LID)
        part.put(front_(sheet(0.006 if w > 0.12 else 0, 0.0032)), (*mix(PALE, DUST, tone), 0.5), BODY)
    # ------------------------------------------------ axle, its housing, two wheels
    a = tub_at(s, 0.1)[0]
    if near:
        part.put(turned_on([(0.0105, -a - 0.02), (0.0105, a + 0.02)], 8, (0, 0.100, 0.152)), (*mix(STEEL, DUST, 0.3), 0.45), metal=0.6)
        for x in (-0.62, 0.62):
            part.put(box((0.040, 0.075, 0.085), (x * a, 0.105, 0.136), 0.006), paint)
    for x in (-1, 1):
        wheel(part, x * (a + 0.030), near, seed, cap or x < 0)
    # ------------------------------------------------ handle bar between cheeks; the lid hangs on it
    hy = H - 0.012
    part.put(turned_on([(0.0135, -hw * 0.90), (0.0135, hw * 0.90)], 10 if near else 4, (0, hy, HANDLE), start=math.pi / 4), paint)
    for x in (-0.86, -0.12, 0.12, 0.86) if near else (-0.86, 0.86):
        part.put(box((0.022, 0.046, 0.070), (x * hw, hy - 0.006, HANDLE - 0.026), 0.006 if near else 0), paint)
    # ------------------------------------------------ lid
    look = lid_look(seed + 1, dirt)
    top = lambda i, y: ring(hw + SIDE - 0.004 - i, front - LIP + 0.005 + i, back + SIDE + 0.004 - i, max(0.012, 0.052 - i * 0.5), H + y, n, mids)
    pieces = [loft([top(0.010, 0.003), top(0, 0.003), top(0, 0.019), top(0.006, 0.027), top(0.026, 0.036), top(0.052, 0.041), top(0.060, 0.050), top(0.072, 0.054), top(0.130, 0.059)] if near else
                   [top(0, 0.003), top(0, 0.022), top(0.055, 0.045), top(0.085, 0.057)], low=not near, high=True)]
    if near:
        for x in (-0.70, 0.70):                                            # two grips at the front corners
            pieces.append(box((0.080, 0.013, 0.034), (x * hw, H + 0.012, front - LIP - 0.006), 0.004))
        for x in (-0.48, 0.48):                                            # arms to the bar
            pieces.append(turned_on([(0.0215, x * hw - 0.034), (0.0215, x * hw + 0.034)], 10, (0, hy, HANDLE)))
            pieces.append(box((0.060, 0.016, 0.060), (x * hw, H + 0.012, HANDLE - 0.026), 0.004))
    for m in pieces:
        part.put(moved(m, (0, hy, HANDLE), lid) if any(lid) else m, look, LID, angle=42)
    if inside:
        inside(part, s, near, seed)
    return part


def of(colour, gloss, open_):
    return lambda part, s, near, seed: sack(part, s, near, seed, colour, gloss, open_)


LOOKS = {
    '120': dict(size=120, seed=3, dirt=0.35, label=(0.135, 0.17, 0.0, 0.36, 0.02, 0.25)),
    '120-plain': dict(size=120, seed=7, dirt=0.6),
    '120-small': dict(size=120, seed=9, dirt=0.5, label=(0.085, 0.055, -0.075, 0.27, -0.06, 0.45)),
    '120-worn': dict(size=120, seed=11, dirt=1.25, lid=(2.2, 1.6, 0.9), cap=False, label=(0.10, 0.075, 0.05, 0.42, 0.10, 0.7)),
    '120-sack': dict(size=120, seed=19, dirt=0.7, lid=(15, 0.8, -0.8), inside=of(lin('#2c3138'), 0.33, 15)),
    '240': dict(size=240, seed=29, dirt=0.4, label=(0.16, 0.20, 0.01, 0.41, -0.015, 0.3)),
    '240-plain': dict(size=240, seed=31, dirt=0.6),
    '240-worn': dict(size=240, seed=37, dirt=1.2, lid=(1.6, -1.4, -0.8), cap=False, label=(0.11, 0.08, 0.08, 0.33, 0.07, 0.6)),
    '240-sack': dict(size=240, seed=43, dirt=0.7, lid=(12, -0.8, 0.8), inside=of(lin('#e6d98f'), 0.30, 12)),
    '240-card': dict(size=240, seed=53, dirt=0.6, lid=(11, 0.6, 0.6), inside=cartons, label=(0.14, 0.10, -0.06, 0.38, 0.03, 0.5)),
}
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    export(OUT, [bin_(name, near=near, **look) for name, look in LOOKS.items() for near in (True, False)])

"""The lying lion before the palace of Benrath: `blender -b -noaudio --python tools/assets/props/lion.py` writes
public/models/props/lion.glb (`lion.near|mid|far`). Made by hand from a photo of the work of the 18th century: forelegs crossed, head
raised and turned to the visitor, heavy curls beside the face, a cloth with broad borders over the back, the tail along the side. Origin = middle of the
slab's underside; long side along x, the head at -x and looking to -z. The game mirrors it for the other side.
Not seen in any photo and built like the seen side: the back of the mane, the far flank and the far hind leg."""
import math
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import Part, export, rough  # noqa: E402
from sculpt import Clay, finish  # noqa: E402

S = 0.40  # the slab's top above the origin


def unit(v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


def lion(step=0.0095):
    """Places are read off the photo through its own camera, metres: u to the right, v above the slab's top, w towards the eye."""
    c = Clay((-1.27, -0.01, -0.62), (1.18, 1.68, 0.70), step)
    P = lambda u, v, w=0.0: np.array((u, v + S, w))
    ball = lambda at, r, k=0.03, **o: c.ball(P(*at), r, k, **o)
    limb = lambda pts, r, k=0.03, **o: c.limb([P(*p) for p in pts], r, k, **o)
    # ---- body: the back rises from the rump to the neck
    limb([(-0.62, 0.24, -0.03), (-0.25, 0.27, -0.03), (0.12, 0.35, -0.02)], [0.225, 0.225, 0.265], 0.05)
    ball((0.42, 0.56, -0.02), (0.29, 0.36, 0.21), 0.08)                         # neck under the mane
    ball((0.46, 0.27, 0.05), (0.20, 0.27, 0.19), 0.07)                          # chest
    limb([(-0.60, 0.03, -0.05), (0.45, 0.03, -0.05)], 0.17, 0.05)
    cloth(c)
    ball((-0.60, 0.235, 0.09), (0.345, 0.235, 0.175), 0.02)                     # the great thigh, its fold towards the belly stays sharp
    ball((-0.60, 0.20, -0.15), (0.31, 0.22, 0.14), 0.04)
    limb([(-0.84, 0.09, 0.12), (-0.62, 0.065, 0.24), (-0.36, 0.07, 0.275), (-0.20, 0.07, 0.29)], [0.10, 0.072, 0.066, 0.062], 0.018)
    ball((-0.145, 0.062, 0.295), (0.095, 0.064, 0.075), 0.02)
    for i in range(3):
        ball((-0.085 + 0.006 * i, 0.052, 0.250 + 0.043 * i), (0.055, 0.044, 0.024), 0.006)
    limb([(-0.60, 0.05, -0.25), (-0.15, 0.05, -0.28)], [0.07, 0.055], 0.03)
    # ---- crossed forelegs: the near one lies over the other paw
    limb([(0.40, 0.10, -0.17), (0.62, 0.08, -0.04), (0.76, 0.075, 0.14)], [0.10, 0.08, 0.075], 0.03)
    ball((0.785, 0.078, 0.225), (0.135, 0.080, 0.090), 0.02)
    for u, w, r in ((0.690, 0.292, 0.050), (0.782, 0.305, 0.053), (0.868, 0.285, 0.048)):
        ball((u, 0.074, w - 0.008), (r, 0.074, 0.060), 0.011)
    ball((0.35, 0.27, 0.13), (0.17, 0.22, 0.125), 0.05)                         # shoulder
    limb([(0.33, 0.20, 0.17), (0.34, 0.085, 0.20), (0.52, 0.135, 0.215), (0.70, 0.215, 0.18), (0.84, 0.205, 0.13), (0.925, 0.12, 0.09), (0.945, 0.05, 0.08)],
         [0.125, 0.092, 0.080, 0.078, 0.076, 0.066, 0.050], 0.016)
    # ---- head: s to its left ear in the photo's right, u up from the eyes, d along the look
    f = unit((0.36, -0.08, 0.93))
    side = unit(np.cross((0, 1, 0), f))
    up = np.cross(f, side)
    turn = (side, up, f)
    H = np.array((0.585, 0.775, 0.10))
    on = lambda s, u, d: tuple(H + side * s + up * u + f * d)
    ball(on(0, -0.04, -0.09), (0.285, 0.380, 0.170), 0.05, turn=turn)            # the mass of the mane round the face
    ball(on(0, 0.03, 0.00), (0.185, 0.265, 0.185), 0.03, turn=turn)
    ball(on(0, 0.13, 0.085), (0.135, 0.130, 0.095), 0.03, turn=turn)            # forehead, with its furrow
    for s in (-1, 1):
        ball(on(0.110 * s, -0.080, 0.095), (0.085, 0.120, 0.100), 0.03, turn=turn)
        limb([on(0.034 * s, 0.062, 0.176), on(0.095 * s, 0.082, 0.166), on(0.165 * s, 0.035, 0.100)], [0.028, 0.034, 0.028], 0.02)
    ball(on(0, -0.130, 0.150), (0.128, 0.110, 0.140), 0.05, turn=turn)          # the muzzle, one broad wedge
    limb([on(0, 0.07, 0.140), on(0, -0.03, 0.205), on(0, -0.095, 0.255)], [0.062, 0.062, 0.062], 0.03)
    for s in (-1, 1):
        ball(on(0.054 * s, -0.178, 0.212), (0.086, 0.066, 0.086), 0.022, turn=turn)
    ball(on(0, -0.108, 0.292), (0.062, 0.036, 0.034), 0.012, turn=turn)
    ball(on(0, -0.288, 0.180), (0.112, 0.060, 0.098), 0.014, turn=turn)
    skin = lambda s, u, out=0.0: c.onto(P(*on(s, u, 0.02)), f) + f * out         # a place on the face as it is so far
    eyes = [(s, P(*on(0.100 * s, 0.002, 0.158))) for s in (-1, 1)]
    mouth = [[skin(q * s, v, 0.004) for q, v in ((0.0, -0.236), (0.045, -0.246), (0.095, -0.240), (0.140, -0.212))] for s in (-1, 1)]
    nose = [skin(0.030 * s, -0.124, 0.002) for s in (-1, 1)]
    split = [skin(0, -0.140, 0.002), skin(0, -0.225, 0.002)]
    furrow = [skin(0, 0.215, 0.004), skin(0, 0.075, 0.004)]
    for s, e in eyes:
        c.ball(e + f * 0.040, (0.060, 0.042, 0.046), 0.012, turn=turn, cut=True)
        c.ball(e, (0.044, 0.034, 0.042), 0.003, turn=turn)
        c.limb([e + side * -0.054 * s - up * 0.012 + f * 0.016, e + up * 0.035 + f * 0.030, e + side * 0.058 * s - up * 0.002 + f * 0.000], 0.012, 0.005)
        c.limb([e + side * -0.052 * s - up * 0.014 + f * 0.014, e - up * 0.034 + f * 0.024, e + side * 0.054 * s - up * 0.010 + f * 0.000], 0.010, 0.006)
    for line in mouth:
        c.limb(line, [0.009, 0.010, 0.013, 0.010], 0.008, cut=True)
    for q in nose:
        c.ball(q, (0.015, 0.012, 0.016), 0.005, turn=turn, cut=True)
    c.limb(split, 0.009, 0.007, cut=True)
    c.limb(furrow, [0.016, 0.012], 0.03, cut=True)
    for s in (-1, 1):                                                         # ears: cups that stand off to the side
        out = unit(side * s + up * 0.75)
        across = np.cross(f, out)
        ball(on(0.225 * s, 0.245, 0.00), (0.100, 0.072, 0.048), 0.014, turn=(out, across, f))
        c.ball(P(*on(0.238 * s, 0.252, 0.046)), (0.076, 0.050, 0.046), 0.008, turn=(out, across, f), cut=True)
    # ---- mane: few heavy curls beside the face, a crest of knobs, long flat waves down the neck
    rng = np.random.default_rng(4)
    for s in (-1, 1):
        for (w, d, top, low, phase) in ((0.205, 0.075, 0.15, -0.34, 0.0), (0.262, 0.015, 0.17, -0.37, 1.5), (0.300, -0.065, 0.12, -0.30, 2.6)):
            t = np.linspace(0, 1, 15)
            wave = np.sin(phase + 9.5 * t)
            pts = [P(*on(s * (w - 0.045 * q * q + 0.036 * a), top + (low - top) * q, d - 0.02 * q)) for q, a in zip(t, wave)]
            r = np.interp(t, (0, 0.2, 0.8, 1), (0.030, 0.044, 0.040, 0.012))
            c.limb(pts, r, 0.006)
            c.limb([p + f * (q * 0.86) + side * s * (q * 0.5) for p, q in zip(pts, r)], 0.009, 0.008, cut=True)
    for row, (v, d, reach, count, r) in enumerate(((0.255, 0.095, 0.115, 5, 0.036), (0.310, 0.045, 0.150, 6, 0.046), (0.315, -0.050, 0.150, 5, 0.052))):
        for i in range(count):
            q = (i - (count - 1) / 2) / ((count - 1) / 2)
            a = on(reach * q, v - 0.055 * q * q, d)
            c.limb([P(*a), P(*a) + up * 0.028 + f * 0.030 + side * rng.uniform(-.02, .02)], [r, r * 0.62], 0.007)
    for i in range(13):                                                       # neck and nape
        a = math.radians(108 + 14.5 * i)
        pts = []
        for t in np.linspace(0, 1, 9):
            v = 0.90 - 0.36 * t
            q = a + 0.16 * math.sin(7 * t + i * 1.7)
            axis = P(0.44 - 0.06 * t, v, -0.02)
            pts.append(c.onto(axis, (math.sin(q + 0.37), 0, math.cos(q + 0.37))))
        if all(np.linalg.norm(p[[0, 2]] - np.array((0.42, -0.02))) < 0.36 for p in pts):
            c.limb(pts, np.interp(np.linspace(0, 1, 9), (0, 0.3, 1), (0.020, 0.030, 0.008)), 0.016)
    for i in range(5):                                                        # beard, down on the chest
        q = (i - 2) / 2
        c.limb([P(*on(0.075 * q, -0.315, 0.10)), P(*on(0.085 * q + 0.015, -0.41, 0.075)), P(*on(0.075 * q - 0.01, -0.50 + 0.03 * abs(q), 0.055))], [0.034, 0.032, 0.010], 0.008)
    # ---- the end of the cloth, rolled, hangs over the slab's edge
    limb([(-0.23, 0.13, 0.275), (-0.12, 0.13, 0.315), (0.00, 0.045, 0.34), (0.12, 0.035, 0.32)], [0.022, 0.026, 0.034, 0.034], 0.02)
    limb([(0.125, 0.030, 0.315), (0.130, -0.03, 0.385), (0.130, -0.145, 0.475)], [0.052, 0.062, 0.058], 0.012)
    for i in range(4):
        x = 0.085 + 0.030 * i
        limb([(x, 0.035, 0.385), (x, -0.02, 0.448), (x, -0.10, 0.515)], [0.006, 0.009, 0.009], 0.008, cut=True)
    # ---- the tail lies on the slope of the slab
    limb([(-0.88, 0.26, -0.03), (-1.00, 0.12, 0.01), (-1.085, -0.02, 0.10), (-1.03, -0.075, 0.27), (-0.86, -0.055, 0.375), (-0.68, -0.085, 0.42), (-0.46, -0.085, 0.435), (-0.28, -0.080, 0.445)],
         [0.085, 0.070, 0.062, 0.058, 0.054, 0.050, 0.046, 0.044], 0.014)
    limb([(-0.30, -0.080, 0.445), (-0.16, -0.095, 0.455), (0.02, -0.135, 0.490)], [0.044, 0.070, 0.014], 0.014)  # its tuft
    for i in range(4):
        q = (i - 1.5) / 1.5
        limb([(-0.24, -0.045 - 0.030 * q, 0.488 + 0.012 * q), (-0.12, -0.055 - 0.055 * q, 0.520 + 0.012 * q), (0.00, -0.115 - 0.030 * q, 0.515)], [0.004, 0.010, 0.006], 0.008, cut=True)
    return c


def cloth(c):
    """The cloth over the back: a layer on the body between two hems, each with a broad flat border. Hems as (angle round the body, place along it)."""
    p = np.stack(np.meshgrid(*[c.low[i] + c.step * np.arange(c.n[i]) for i in range(3)], indexing='ij'), -1).astype(np.float32)
    u, v = p[..., 0], p[..., 1] - S
    a = np.degrees(np.arctan2(np.abs(p[..., 2] + 0.03), v - 0.28))               # round the body, 0 = on the spine
    front = np.interp(a, (0, 65, 115, 135), (0.005, 0.134, 0.214, 0.215))
    rear = np.interp(a, (0, 65, 120), (-0.470, -0.262, -0.244))
    fold = 0.007 * np.sin((u - front) * 42 + v * 9) * np.clip((0.45 - v) / 0.3, 0, 1)
    body = c.f.copy()
    for thick, low, high in ((0.017, rear, front), (0.036, front - 0.070, front), (0.034, rear, rear + 0.055)):
        d = np.maximum.reduce([body - thick - (fold if thick < 0.02 else 0), low - u, u - high, 0.03 - v]).astype(np.float32)
        k = 0.006
        h = np.clip(0.5 + 0.5 * (c.f - d) / k, 0, 1)
        c.f = (c.f * (1 - h) + d * h - k * h * (1 - h)).astype(np.float32)


def weathered(p, n, free):
    """White paint on warm grey stone, after the photo of 2017: worn off in patches where rain falls and stands (crown, brow, back,
    the slab's edges), whole on steep and sheltered faces; dirt in the hollows, runs below the worn places."""
    paint, bare, dirt = np.array((0.80, 0.775, 0.70)), np.array((0.235, 0.190, 0.145)), np.array((0.10, 0.095, 0.070))
    low = p[1] < S + 0.004                                                    # the slab: fewer and larger patches, its points lie wider
    patch = 1.25 * rough(p, 4.5, 3) if low else rough(p, 9, 3) + 0.55 * rough(p, 19, 8)
    rain = max(0, n[1]) ** 0.8 * free * (0.62 if low else 1)
    worn = np.clip((0.95 * rain + 0.75 * patch - 0.62) / 0.22, 0, 1)
    edge = np.clip(1 - abs(p[1] - (S - 0.19)) / 0.035, 0, 1) * np.clip(0.7 + 1.6 * patch, 0, 1)   # the slab's rim
    foot = np.clip(1 - p[1] / 0.05, 0, 1) * np.clip(0.6 + patch, 0, 1)
    c = paint * (1 + 0.05 * rough(p, 6, 1))
    c = c + (bare * (1 + 0.35 * rough(p, 14, 5)) - c) * 0.88 * max(worn, 0.8 * edge, 0.7 * foot)
    run = max(0, rough((p[0] * 7, p[1] * 1.4, p[2] * 7), 1, 7) - 0.16) * (1 - abs(n[1])) * 0.9
    c = c + (dirt - c) * min(0.55, run)
    hollow = np.clip((0.80 - free) / 0.62, 0, 1) ** 1.2
    c = c + (dirt - c) * 0.74 * hollow
    return (*c, 0.85)


OUTLINE = ((0.92, 0.32, S), (0.945, 0.352, S - 0.05), (0.985, 0.405, S - 0.10), (1.035, 0.478, S - 0.15), (1.09, 0.55, S - 0.20), (1.092, 0.552, S - 0.22),
           (1.092, 0.552, S - 0.30), (1.092, 0.552, 0.0))  # half length, half depth, height: a slope round the upper edge, then upright


def slab(step):
    """The slab as squares of about `step`: enough corners for the weather to lie in. Returns points and faces, seen from outside."""
    nu, nw = max(2, round(1.95 / step)), max(2, round(0.8 / step))
    pts, faces = [], []

    def sheet(rows):
        base, n = len(pts), len(rows[0])
        pts.extend(q for r in rows for q in r)
        for i in range(len(rows) - 1):
            for k in range(n - 1):
                faces.append((base + i * n + k, base + i * n + k + 1, base + (i + 1) * n + k + 1, base + (i + 1) * n + k))
    line = lambda a, b, n: [tuple(np.array(a) + (np.array(b) - np.array(a)) * t) for t in np.linspace(0, 1, n + 1)]
    sheet([line((-0.92, S, w), (0.92, S, w), nu) for w in np.linspace(-0.32, 0.32, nw + 1)][::-1])
    for s, n, across in ((1, nu, 0), (-1, nu, 0), (1, nw, 1), (-1, nw, 1)):
        rows = [line((-a * s, v, b * s), (a * s, v, b * s), n) if not across else line((a * s, v, b * s), (a * s, v, -b * s), n) for a, b, v in OUTLINE]
        sheet(rows[::-1])
    return np.array(pts), np.array(faces)


if __name__ == '__main__':
    whole = slab(0.05)

    def body(step):
        skin = lion(step).surface()
        keep = (skin[0][skin[1]][:, :, 1] > S - 0.24).any(1)                  # what is deep in the slab goes
        top = skin[0][skin[1]]
        inside = ((np.abs(top[..., 0]) < 0.90) & (np.abs(top[..., 2]) < 0.30) & (top[..., 1] < S - 0.015)).all(1)
        return skin[0], skin[1][keep & ~inside]
    fine, coarse, parts = body(0.0095), body(0.034), []
    for name, budget, step in (('near', 9800, 0.062), ('mid', 3100, 0.16), ('far', 600, 0.5)):
        part, skin = Part(f'lion.{name}'), coarse if name == 'far' else fine
        finish(part, None, budget, weathered, skin, around=[whole])
        finish(part, None, 10 ** 9, weathered, slab(step), around=[skin])
        parts.append(part)
    export(os.path.join(HERE, '../../../public/models/props/lion.glb'), parts)

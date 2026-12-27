"""What traffic signs are made of: `blender -b -noaudio --python tools/assets/props/signs.py` writes public/models/props/signs.glb.
Backs for each outline of a sign (sheet with a rolled edge, one metre square, front at z = 0), rail, clamp, cap, foot, flange, tube and
the frame of a street-name blade. src/world/dressing/sign-kit.ts puts them together; the printed faces stay the game's own pictures.
Red channel = kind of part in eighths (1 sheet, 2 aluminium, 3 zinc, 4 concrete, 5 plastic, 6 bolts), green = shade in corners."""
import math
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import B, Part, box, export, loft, rough, turned_on  # noqa: E402

SHEET, ALU, ZINC, CONCRETE, PLASTIC, BOLT = range(1, 7)
# outlines read off the alpha of public/models/signs/signs.webp
OUTLINES = {
    'up': [(0.4844, -0.4844), (0.4658, -0.4995), (0.3633, -0.5), (-0.4658, -0.4995), (-0.4844, -0.4844), (-0.4995, -0.4658), (-0.4996, -0.4343), (-0.1846, 0.1846), (-0.0337, 0.4818), (-0.0, 0.5), (0.0337, 0.4818), (0.4996, -0.4343), (0.4995, -0.4658)],
    'down': [(-0.4858, 0.4858), (-0.4658, 0.4995), (-0.3633, 0.5), (0.4658, 0.4995), (0.4858, 0.4858), (0.4995, 0.4658), (0.4996, 0.4343), (0.1846, -0.1846), (0.0337, -0.4818), (0.0087, -0.4999), (-0.0087, -0.4999), (-0.0337, -0.4818), (-0.4996, 0.4343), (-0.4995, 0.4658)],
    'octagon': [(0.4998, -0.2019), (0.2019, -0.4998), (-0.2019, -0.4998), (-0.4998, -0.2019), (-0.4998, 0.2019), (-0.2019, 0.4998), (0.2019, 0.4998), (0.4998, 0.2019)],
    'diamond': [(0.0174, -0.4997), (-0.0087, -0.4999), (-0.0339, -0.4848), (-0.4997, -0.0174), (-0.4997, 0.0174), (-0.4724, 0.0497), (-0.0174, 0.4997), (0.0174, 0.4997), (0.034, 0.4858), (0.4997, 0.0174), (0.4999, -0.0087), (0.4848, -0.0339)],
    'rect': [(-0.4844, -0.4844), (-0.4995, -0.4658), (-0.5, -0.3633), (-0.4995, 0.4658), (-0.4844, 0.4844), (-0.4658, 0.4995), (-0.3633, 0.5), (0.4658, 0.4995), (0.4844, 0.4844), (0.4995, 0.4658), (0.5, -0.3633), (0.4981, -0.4644), (0.4837, -0.4837), (0.4658, -0.4995), (0.3633, -0.5), (-0.4658, -0.4995)],
    'round': [(0.5 * math.cos(math.tau * k / 28), 0.5 * math.sin(math.tau * k / 28)) for k in range(28)],
}


def look(kind, shade=0.0):
    return (kind / 8, shade, 0, 0.5)


def inwards(pts, d):
    """The outline moved in by d on every side."""
    p = np.array(pts, float)
    a, b = np.roll(p, 1, 0), np.roll(p, -1, 0)
    side = lambda u, v: (lambda e: np.stack([-e[:, 1], e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None])(v - u)
    n1, n2 = side(a, p), side(p, b)
    m = n1 + n2
    m /= np.linalg.norm(m, axis=1)[:, None]
    area = np.sum(p[:, 0] * b[:, 1] - b[:, 0] * p[:, 1])
    return p + m * np.sign(area) * d / np.maximum(0.6, np.sum(m * n1, 1))[:, None]


def facing(mesh, way):
    """Turns an open skin so that the faces that look along `way` (the game's axes) win over those that look against it."""
    if sum(q.area * q.normal.dot(B(way)) for q in mesh.polygons) < 0:
        mesh.flip_normals()
    return mesh


def back(name, pts):
    part = Part(f'{name}.near')
    # over the edge, down the flange, round the lip and back to the sheet
    rows = [(0.010, 0.0010, 0), (0.004, 0.0035, 0), (0.004, 0.0150, 0), (0.008, 0.0185, 0), (0.024, 0.0185, 0), (0.030, 0.0155, 0.2), (0.030, 0.0030, 0.9), (0.065, 0.0030, 0.15)]
    ring = [inwards(pts, d) for d, _, _ in rows]
    shade = {round(z, 5): s for _, z, s in rows}
    skin = [[(float(x), float(y), z) for x, y in r] for r, (_, z, _) in zip(ring, rows)]
    part.put(facing(loft(skin[:7]), (0, 0, 1)), lambda p, n: look(SHEET, shade.get(round(p[2], 5), 0)), angle=50)
    inner = {tuple(np.round(q[:2], 3)) for q in skin[7]}
    part.put(facing(loft(skin[6:], high=True), (0, 0, 1)), lambda p, n: look(SHEET, 0.15 if tuple(np.round(p[:2], 3)) in inner else 0.9), angle=30)
    return part


def hexagon(r, depth, at):
    return turned_on([(r, 0), (r, depth * 0.8), (r * 0.86, depth)], 6, at, axis='z')


def band(r0, r1, y, high, a0, a1, n=10):
    rows = []
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n
        c, s = math.cos(a), math.sin(a)
        rows.append([(r0 * c, y - high / 2, r0 * s), (r1 * c, y - high / 2, r1 * s), (r1 * c, y + high / 2, r1 * s), (r0 * c, y + high / 2, r0 * s)])
    return loft(rows, low=True, high=True)


def rail():
    """A metre of channel with a slot in its back."""
    prof = [(-0.020, 0.0030), (-0.020, 0.0260), (-0.007, 0.0260), (-0.007, 0.0160), (0.007, 0.0160), (0.007, 0.0260), (0.020, 0.0260), (0.020, 0.0030)]
    return Part('rail.near').put(loft([[(x, y, z) for y, z in prof] for x in (-0.5, 0.5)], low=True, high=True), lambda p, n: look(ALU, 0.8 if abs(p[1]) < 0.008 and p[2] < 0.017 else 0), angle=30)


def clamp():
    """Two halves round a tube of 60 mm, ears at both sides, bolted through; the front one sits on the rail."""
    p = Part('clamp.near')
    p.put(band(0.0302, 0.0345, 0, 0.032, 0.10, math.pi - 0.10), look(ALU))
    p.put(band(0.0302, 0.0345, 0, 0.032, -math.pi + 0.10, -0.10), look(ALU, 0.2))
    p.put(box((0.034, 0.036, 0.012), (0, 0, -0.0345), 0.002), look(ALU, 0.35), angle=30)
    for s in (-1, 1):
        for z in (0.0055, -0.0055):
            p.put(box((0.024, 0.032, 0.0045), (s * 0.0445, 0, z), 0.001), look(ALU, 0.1), angle=30)
        p.put(turned_on([(0.0085, 0), (0.0085, 0.0016)], 10, (s * 0.047, 0, 0.0078), axis='z'), look(BOLT))
        p.put(hexagon(0.0068, 0.0055, (s * 0.047, 0, 0.0092)), look(BOLT), angle=25)
        p.put(turned_on([(0.0036, 0), (0.0036, 0.012)], 6, (s * 0.047, 0, 0.012), axis='z'), look(BOLT, 0.3))
        p.put(hexagon(0.0068, -0.0055, (s * 0.047, 0, -0.0078)), look(BOLT, 0.3), angle=25)
    return p


def tube(sides, name):
    return Part(name).put(turned_on([(1, 0), (1, 1)], sides, (0, 0, 0), axis='y'), look(ZINC), angle=80)


def cap():
    return Part('cap.near').put(turned_on([(1.10, -0.55), (1.10, 0.10), (1.02, 0.28), (0.70, 0.42), (0.0001, 0.48)], 14, (0, 0, 0), axis='y'), look(PLASTIC), angle=40)


def foot():
    """Mortar round a sleeve with a screw, for a tube of 60 mm."""
    p = Part('foot.near')
    prof = [(0.155, -0.06), (0.150, 0.004), (0.125, 0.012), (0.060, 0.016), (0.040, 0.022)]
    rows = []
    for r, y in prof:
        rows.append([(r * f * math.cos(a), y + 0.004 * rough((math.cos(a) * 3, r * 20, math.sin(a) * 3), 1, 2), r * f * math.sin(a)) for a in np.linspace(0, math.tau, 18, endpoint=False) for f in [1 + (0.16 * rough((math.cos(a), 0, math.sin(a)), 2.2, 5) if r > 0.1 else 0)]])
    p.put(facing(loft(rows), (0, 1, 0)), lambda q, n: look(CONCRETE, 0.6 if math.hypot(q[0], q[2]) < 0.05 else 0), angle=70)
    p.put(turned_on([(0.0355, 0.0), (0.0355, 0.085), (0.0335, 0.090), (0.0302, 0.090)], 14, (0, 0, 0), axis='y'), look(ZINC, 0.15), angle=40)
    p.put(hexagon(0.0075, 0.008, (0, 0.060, 0.035)), look(BOLT), angle=25)
    return p


def flange():
    """A block of concrete with a bolted plate and stiffeners, for a mast of 120 mm."""
    p = Part('flange.near')
    p.put(box((0.62, 0.50, 0.62), (0, -0.13, 0), 0.02), look(CONCRETE), angle=30)
    p.put(box((0.36, 0.022, 0.36), (0, 0.135, 0), 0.002), look(ZINC), angle=30)
    for a in range(4):
        c, s = round(math.cos(a * math.pi / 2)), round(math.sin(a * math.pi / 2))
        tri = lambda w: [(c * r - s * w, y, s * r + c * w) for r, y in ((0.058, 0.146), (0.150, 0.146), (0.058, 0.290))]
        p.put(loft([tri(-0.005), tri(0.005)], low=True, high=True), look(ZINC, 0.1), angle=20)
        x, z = 0.135 * (1 if a in (0, 3) else -1), 0.135 * (1 if a < 2 else -1)
        p.put(turned_on([(0.017, 0), (0.017, 0.015), (0.0145, 0.018)], 6, (x, 0.146, z), axis='y'), look(BOLT), angle=25)
        p.put(turned_on([(0.0085, 0), (0.0085, 0.045)], 6, (x, 0.146, z), axis='y'), look(BOLT), angle=40)
    return p


def blade():
    """Lips above and below a street-name plate one metre long, from the post outwards, and its end."""
    p = Part('blade.near')
    for s in (-1, 1):
        prof = [(0.0835, -0.0095), (0.0835, -0.0135), (0.0905, -0.0135), (0.0935, -0.0070), (0.0935, 0.0070), (0.0905, 0.0135), (0.0835, 0.0135), (0.0835, 0.0095)]
        p.put(loft([[(x, s * y, z) for y, z in prof] for x in (0.0, 1.0)], low=True, high=True), look(ALU), angle=30)
    p.put(box((0.004, 0.184, 0.024), (1.001, 0, 0), 0.001), look(ALU), angle=30)
    return p


def grip():
    """Holds a blade to a tube of 70 mm: two bands and the tongues at both sides of the plate."""
    p = Part('grip.near')
    for y in (-0.055, 0.055):
        p.put(band(0.0352, 0.0390, y, 0.022, 0.32, math.tau - 0.32, 14), look(ALU))
        for s in (-1, 1):
            p.put(box((0.036, 0.022, 0.004), (0.051, y, s * 0.0125), 0.001), look(ALU), angle=30)
            p.put(hexagon(0.0060, s * 0.005, (0.059, y, s * 0.0145)), look(BOLT), angle=25)
    return p


if __name__ == '__main__':
    parts = [back(n, p) for n, p in OUTLINES.items()] + [rail(), clamp(), tube(14, 'tube.near'), tube(5, 'tube.far'), cap(), foot(), flange(), blade(), grip()]
    export(os.path.join(HERE, '../../../public/models/props/signs.glb'), parts)

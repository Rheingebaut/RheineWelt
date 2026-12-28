"""The traffic light on its post, as in Düsseldorf: `blender -b -noaudio --python tools/assets/props/signals.py`
writes public/models/props/signals.glb. Form after photos (housing fir green, rounded back, a door and a deep sloped visor for each lamp,
the head beside the post on two brackets, three lamps for people, two-step galvanised post): made by hand, nothing copied in.
Vehicles see -z; people see +x, for they come over the road, which lies at +x. The lit lamps are drawn by src/signals/lamp-look.ts, which has the same places."""
import math
import os
import sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import B, Part, box, export, lin, loft, mix, rough, turned_on  # noqa: E402

GREEN, STEEL, BLACK = lin('#27352a'), lin('#8c9190'), lin('#0b0c0c')
GRIME = 4  # the shader adds dust, rain marks, algae and sticker remains to this kind (materials.ts)
LOW, STEP, SIDE, DOOR = 2.3, 0.3, 0.25, 0.083  # lower edge of the heads, height of a chamber, post to head, front of the doors


class Head:
    """Puts pieces that are modelled facing -z around the origin at their place on the post."""

    def __init__(self, part, at, yaw):
        self.part, self.at, self.c, self.s = part, at, round(math.cos(yaw)), round(math.sin(yaw))
        self.m = Matrix.Translation(B(at)) @ Matrix.Rotation(yaw, 4, 'Z')

    def put(self, mesh, colour, kind=GRIME, angle=40, metal=0.0):
        mesh.transform(self.m)

        def own(p, n):
            x, z = p[0] - self.at[0], p[2] - self.at[2]
            return colour((x * self.c - z * self.s, p[1] - self.at[1], x * self.s + z * self.c), n)
        self.part.put(mesh, own if callable(colour) else colour, kind, angle, metal)


def around_z(profile, sides, y, z):
    rows = [[(r * math.cos(math.tau * k / sides), y + r * math.sin(math.tau * k / sides), z + s) for k in range(sides)] for r, s in profile]
    return loft(rows, high=True)


def chamber(y, q):
    """One of the three boxes: straight in front, round at the back."""
    n = (2, 5, 9)[q]

    def ring(yy, k):
        back = [(0.13 * math.cos(math.pi * i / n) * k, yy, (0.105 * math.sin(math.pi * i / n)) * k) for i in range(n + 1)]
        return back + [(-0.13 * k, yy, -0.06), (0.13 * k, yy, -0.06)]
    if q == 0:
        return loft([ring(y, 1), ring(y + STEP, 1)], low=True, high=True)
    return loft([ring(y + 0.001, 0.95), ring(y + 0.009, 1), ring(y + STEP - 0.009, 1), ring(y + STEP - 0.001, 0.95)], low=True, high=True)


def dome(y, q):
    """Dark glass, bent outwards, with the small prisms pressed into it."""
    rings, sides = ((1, 6), (3, 12), (7, 22))[q]
    rows = []
    for i in range(rings + 1):
        r = 0.1 * (1 - i / rings) + 0.002
        z = -DOOR - 0.024 * (1 - (r / 0.102) ** 2)
        rows.append([(r * math.cos(math.tau * (k + i / 2) / sides), y + r * math.sin(math.tau * (k + i / 2) / sides), z - (0.0016 if (k + i) % 2 and q == 2 and 0 < i < rings else 0)) for k in range(sides)])
    return loft(rows, high=True)


def visor(y, q):
    """Round the top and the sides, open below, cut back in a slope. Inside black with soot."""
    n, r0, r1 = (3, 7, 14)[q], 0.121, 0.115
    rows = []
    for i in range(n + 1):
        a = math.radians(-38 + 256 * i / n)
        reach = 0.075 + 0.15 * ((1 + math.sin(a)) / 2) ** 0.8
        c, s = math.cos(a), math.sin(a)
        rows.append([(r * c, y + r * s, -DOOR + 0.004 - d) for r, d in ((r0, 0), (r0 * 0.985, reach), (r1 * 0.985, reach), (r1, 0))])
    return loft(rows, low=True, high=True)


def shell(p, n):
    c = 0.82 + 0.16 * rough(p, 5)
    c -= 0.25 * max(0, 1 - abs((p[1] / STEP) % 1 - 0.5 - 0.5) * 30)  # dirt in the seams
    return (*[v * c for v in GREEN], 0.46 + 0.1 * rough(p, 9, 2))


def head(part, at, yaw, lenses, q):
    h = Head(part, at, yaw)
    for i, colour in enumerate(lenses):
        y = STEP * (2 - i)
        mid = y + STEP / 2
        h.put(chamber(y, q), shell, angle=35)
        if q:
            h.put(box((0.246, 0.284, 0.024), (0, mid, -0.07), 0.007 if q == 2 else 0), shell)

        def hood(p, n, mid=mid):
            inside = math.hypot(p[0], p[1] - mid) < 0.1175
            if inside:
                return (*mix(BLACK, (0.03, 0.028, 0.025), 0.4 + 0.4 * rough(p, 14)), 0.8)
            soot = max(0, min(1, (-p[2] - 0.17) / 0.1)) * 0.6  # black from exhaust towards the front edge
            return (*mix(shell(p, n)[:3], BLACK, soot), 0.5)
        h.put(visor(mid, q), hood, angle=50)
        c = lin(colour)
        h.put(dome(mid, q), lambda p, n, c=c, mid=mid: (*[v * (0.75 + 0.5 * (1 - math.hypot(p[0], p[1] - mid) / 0.1)) for v in c], 0.09), kind=0, angle=12 if q == 2 else 60)
        if q == 2:
            h.put(around_z([(0.112, 0.0), (0.112, -0.006), (0.101, -0.006), (0.101, -0.001)], 22, mid, -DOOR + 0.001), (*BLACK, 0.7))
            for s in (-1, 1):  # catches of the door
                h.put(box((0.014, 0.03, 0.012), (s * 0.127, mid + 0.07, -0.066), 0.003), (*STEEL, 0.5), metal=0.6)
    if q == 2:
        h.put(box((0.002, 0.03, 0.055), (0.1295, 2.55 * STEP, -0.012), 0), (*lin('#b9bbb2'), 0.6))
    if q:
        for y in (-0.03, 3 * STEP + 0.03):
            h.put(turned_on([(0.05, -0.032), (0.05, 0.032)], 6 if q == 1 else 14, (0, y, 0.005), 'y'), shell)


def on_post(part, side, q):
    """Brackets with steel straps between post and head. `side` = where the head hangs, as (x, z)."""
    for y in (LOW - 0.035, LOW + 3 * STEP + 0.035):
        size = (abs(side[0]) or 0.045, 0.034, abs(side[1]) or 0.045)
        part.put(box(size, (side[0] / 2, y, side[1] / 2), 0.004 if q == 2 else 0), (*[v * 0.9 for v in GREEN], 0.5), GRIME)
        if q == 2:
            for d in (-0.02, 0.02):
                part.put(turned_on([(0.0575, -0.006), (0.0575, 0.006)], 14, (0, y + d, 0), 'y'), (*lin('#a8acaa'), 0.35), GRIME, metal=0.7)
            part.put(box((0.03, 0.05, 0.03), (-math.copysign(0.062, side[0]) if side[0] else 0, y, -math.copysign(0.062, side[1]) if side[1] else 0), 0.004), (*lin('#a8acaa'), 0.35), GRIME, metal=0.7)


def cable(part, a, b, sag):
    rows = []
    for i in range(8):
        t = i / 7
        p = [u + (v - u) * t for u, v in zip(a, b)]
        p[1] -= sag * math.sin(math.pi * t)
        along = Vector((b[0] - a[0], b[1] - a[1] - sag * math.pi * math.cos(math.pi * t), b[2] - a[2])).normalized()
        u = along.cross(Vector((0.3, 0.2, 0.9))).normalized()
        v = along.cross(u)
        rows.append([tuple(Vector(p) + (u * math.cos(k * math.tau / 5) + v * math.sin(k * math.tau / 5)) * 0.008) for k in range(5)])
    part.put(loft(rows, low=True, high=True), (*BLACK, 0.6), GRIME)


def steel(p, n):
    c = 0.86 + 0.13 * rough(p, 7) + 0.1 * rough(p, 22, 4)
    if p[1] < 0.5:
        c *= 0.8 + 0.4 * p[1]
    return (*[v * c for v in STEEL], 0.5 + 0.12 * rough(p, 11, 3))


def post(part, q):
    sides = (5, 10, 20)[q]
    foot = [(0.085, -0.1), (0.085, 0.3), (0.085, 0.62), (0.085, 0.95), (0.055, 1.09)]
    tube = [(0.055, y) for y in ((3.52,) if q < 2 else (1.6, 2.1, 2.6, 3.1, 3.52))]
    part.put(turned_on(foot + tube, sides, (0, 0, 0), 'y'), steel, GRIME, metal=0.45)
    if q:
        part.put(turned_on([(0.06, 3.515), (0.06, 3.54), (0.045, 3.55)], sides, (0, 0, 0), 'y'), (*lin('#5d6160'), 0.5), GRIME)
    if q < 2:
        return
    # service door with its gap and two locks, away from the road; a weld seam where the cone begins
    part.put(box((0.084, 0.54, 0.02), (0, 0.6, 0.074), 0.003), (*BLACK, 0.8), GRIME)
    part.put(box((0.076, 0.532, 0.026), (0, 0.6, 0.0745), 0.004), steel, GRIME, metal=0.45)
    for y in (0.4, 0.8):
        part.put(around_z([(0.012, 0.0), (0.012, 0.004), (0.005, 0.005)], 8, y, 0.0875), (*BLACK, 0.5), GRIME)
    part.put(turned_on([(0.085, 0.94), (0.088, 0.95), (0.085, 0.962)], sides, (0, 0, 0), 'y'), steel, GRIME, metal=0.45)
    part.put(turned_on([(0.13, -0.02), (0.125, 0.012), (0.085, 0.02)], sides, (0, 0, 0), 'y'), (*lin('#4b4a46'), 0.9), GRIME)


def button(part, q):
    """The unit to be touched, above the cone: the box takes its colour from the copy (black, sometimes yellow)."""
    y, z = 1.27, -0.108
    part.put(box((0.105, 0.254, 0.1), (0, y, z), 0.016 if q == 2 else 0, 2), (0.9, 0.9, 0.9, 0.45), kind=1)
    if q < 2:
        return
    part.put(box((0.07, 0.05, 0.004), (0, y + 0.07, z - 0.0505), 0.001), (0.055, 0.006, 0.005, 0.15))
    part.put(around_z([(0.032, 0.0), (0.03, -0.005), (0.012, -0.007)], 18, y - 0.035, z - 0.05), (*lin('#3b3e40'), 0.3), metal=0.4)
    for s in (-1, 1):
        part.put(box((0.003, 0.17, 0.012), (s * 0.053, y, z - 0.02), 0.001), (0.09, 0.012, 0.01, 0.2))
    part.put(box((0.05, 0.2, 0.03), (0, y, -0.056), 0), (*BLACK, 0.6))
    for d in (-0.08, 0.08):
        part.put(turned_on([(0.0575, -0.006), (0.0575, 0.006)], 14, (0, y + d, 0), 'y'), (*lin('#a8acaa'), 0.35), GRIME, metal=0.7)
    part.put(box((0.09, 0.14, 0.085), (0, 2.02, -0.097), 0.01), (*lin('#17191a'), 0.5), GRIME)  # sound for the blind
    for k in range(4):
        part.put(box((0.06, 0.006, 0.003), (0, 1.985 + k * 0.018, -0.14), 0), (*BLACK, 0.9))


RED, AMBER, GO = '#2c0807', '#2f1c05', '#06241a'
parts = []
for name, q in (('light.near', 2), ('light.mid', 1), ('light.far', 0)):
    p = Part(name)
    post(p, q)
    head(p, (-SIDE, LOW, 0), 0, (RED, AMBER, GO), q)
    head(p, (0, LOW, SIDE), -math.pi / 2, ('#140605', '#120b04', '#04110d'), q)
    if q:
        on_post(p, (-SIDE, 0), q)
        on_post(p, (0, SIDE), q)
        button(p, q)
    if q == 2:
        people = Head(p, (0, LOW, SIDE), -math.pi / 2)
        people.put(box((0.125, 0.06, 0.004), (0, 1.5 * STEP, -DOOR - 0.022), 0.001), (0.07, 0.035, 0.006, 0.25), kind=0)  # the unlit bar
        cable(p, (-0.05, 2.17, 0), (-SIDE, LOW - 0.055, 0.01), 0.07)
        cable(p, (0, 2.17, 0.05), (0.01, LOW - 0.055, SIDE), 0.06)
    parts.append(p)
export(os.path.join(HERE, '../../../public/models/props/signals.glb'), parts)

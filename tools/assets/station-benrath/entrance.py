"""The way below Benrath station: the green entrance in the east with its folded roof, the neutral tunnel under the tracks, the
stairs, the doors of the lifts below, the rise to the hall and the ramp. Rooms and heights come from benrath-ways.json.
  blender -b --python tools/assets/station-benrath/entrance.py"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import GALV, Part, V, part_of, rgb, save  # noqa: E402
from machines import validator  # noqa: E402
from shell import Side  # noqa: E402
from lifts import CLEAR, DARK, INOX, SIGN, cabin, leaves  # noqa: E402
from rooms import BASE, OX, OZ, ROOMS, WAY, concrete_uv, fields, here, lamplight, tone, walls  # noqa: E402

GREEN, MINT, PALE, GREY, WHITE = 0x2c8049, 0xcbdfae, 0xeae0cb, 0x9d9e9b, 0xf1f0ea
STONE, STONE_EDGE, YELLOW = 0xa89f90, 0x9a9182, 0xd2a01e
STEPS, STEPS_EDGE, NOSE = 0xbab5a9, 0xb0ab9f, 0xe6e3d7
TUBE, LAMP, CASE, AMBER = 0xa9adae, 0xc4dcff, 0xc9cccb, 0xffb14a
TOP, D = (716.6, -1032.3), (-.863, .505)
rnd = random.Random(8)


def spot(s, n, y):
    """s towards the tracks, n to the north of the axis of the green entrance, y above the sea."""
    return here(TOP[0] + D[0] * s - D[1] * n, y, TOP[1] + D[1] * s + D[0] * n)


def along(x, z):
    return (x - TOP[0]) * D[0] + (z - TOP[1]) * D[1]


#: from here on the walls are green
is_green = lambda x, z: x > 696.5 and along(x, z) < 22.98 and z < -1019.5  # noqa: E731
#: metres along the middle of the tunnel from the landing below the building, as in the draft of the architect
AXIS, T = (669.0, -1004.7), (.8675, -.4975)
through = lambda x, z: (x - AXIS[0]) * T[0] + (z - AXIS[1]) * T[1]  # noqa: E731
is_mint = lambda x, z: through(x, z) > 22.48 and x < 698.5  # noqa: E731
in_hall = lambda room: room.mid[0] < 664.5  # building.py draws it  # noqa: E731
is_ramp = lambda room: not room.roof and room.mid[0] < 681 and room.mid[1] > -1002.4 and room.f[0] < 43.4  # noqa: E731
GROUPS = {}
#: so far thin things lie over a floor: the floors are drawn a little towards the eye
LIFT = .022


def paint(kind, m):
    """One colour for each large field: no two boards of formwork come out alike."""
    if (kind, m) not in GROUPS:
        colour = {'green': GREEN, 'mint': MINT, 'pale': PALE, 'grey': GREY, 'white': WHITE, 'roof': GREEN}[kind]
        GROUPS[kind, m] = tone(rnd, rgb(colour), {'green': .1, 'mint': .035, 'pale': .035, 'grey': .06, 'white': .03, 'roof': .03}[kind])
        if kind == 'green' and rnd.random() < .25:
            GROUPS[kind, m] = [c * k for c, k in zip(GROUPS[kind, m], (1.3, 1.08, 1.2))]
    return GROUPS[kind, m]


def clad(part, a, b, low, high, kind, out, size=(1.2, 1.1), dim=1.0):
    """An upright wall from a to b (x, z), its foot and head at both ends."""
    long = math.dist(a, b)
    if long < .02:
        return
    d = ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
    whole = (3.6, 3.3)
    if kind in ('mint', 'pale'):  # smooth, a joint every three metres
        size, whole = (1.5, 2.64), (3.0, 5.28)
    start = a[0] * d[0] + a[1] * d[1]
    for piece, uv, m in fields([(0, low[0]), (long, low[1]), (long, high[1]), (0, high[0])], size, whole, shift=(start % whole[0], -BASE)):
        pts = [here(a[0] + d[0] * s, y, a[1] + d[1] * s) for s, y in piece]
        part.face(pts, paint(kind, (round(a[0] * d[1] - a[1] * d[0], 1), m)), ('to', out), uv=concrete_uv(uv), dim=dim)


def slab(part, ring, kind, out, size=1.2, dim=1.0):
    """A flat piece of three or four corners (points of the frame), seen from `out`."""
    pts = [V(p) for p in ring]
    n = max(1, round(max((pts[1] - pts[0]).length, (pts[2] - pts[-1]).length) / size))
    m = max(1, round(max((pts[-1] - pts[0]).length, (pts[2] - pts[1]).length) / size))
    c = pts if len(pts) == 4 else [pts[0], pts[1], pts[2], pts[2]]
    at = lambda i, j: (c[0].lerp(c[1], i / n)).lerp(c[3].lerp(c[2], i / n), j / m)  # noqa: E731
    for i in range(n):
        for j in range(m):
            q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            q = [p for k, p in enumerate(q) if (p - q[k - 1]).length > 1e-4]
            if len(q) < 3:
                continue
            u, v = (i % 3) / 3, (j % 3) / 3
            uv = concrete_uv([(u, v), (u + 1 / 3, v), (u + 1 / 3, v + 1 / 3), (u, v + 1 / 3)][:len(q)])
            part.face(q, paint(kind, (round(pts[0].x, 1), i // 3, j // 3)), ('to', out), uv=uv, dim=dim)


def rail(part, points, posts=True, high=.92, sides=6):
    """A tube along these places at the foot, with posts every metre and a half and both ends bent down."""
    pts = [V(p) + V((0, high, 0)) for p in points]
    for p, q in zip(pts, pts[1:]):
        part.tube(p, q, .024, .024, sides, TUBE)
    for p in pts[1:-1]:
        part.ball(p, .0245, sides, 3, TUBE)
    for p in (pts[0], pts[-1]):
        part.ball(p, .0245, sides, 3, TUBE)
        part.tube(p - V((0, high, 0)), p, .021, .021, sides, TUBE)
    if posts:
        for p, q in zip(pts, pts[1:]):
            n = max(1, round((q - p).length / 1.5))
            for i in range(1, n):
                m = p.lerp(q, i / n)
                part.tube(m - V((0, high, 0)), m, .019, .019, sides, TUBE)


def wall_rail(part, a, b, off):
    """On a wall: a tube on brackets; off = from the wall into the room."""
    a, b, off = V(a) + V((0, .9, 0)), V(b) + V((0, .9, 0)), V(off)
    part.tube(a, b, .021, .021, 5, TUBE)
    n = max(2, round((b - a).length / 1.6))
    for i in range(n):
        m = a.lerp(b, (i + .5) / n)
        part.tube(m - V((0, .03, 0)), m - off - V((0, .06, 0)), .009, .009, 3, TUBE)


def bar(part, mid, direction, normal, lamps, strength=1.0, long=1.2, wide=.16):
    """A strip lamp on a ceiling or a wall."""
    m, d, n = V(mid), V(direction).normalized(), V(normal).normalized()
    d = (d - n * d.dot(n)).normalized()
    a, b = m - d * long / 2 + n * .035, m + d * long / 2 + n * .035
    part.beam(a, b, wide, .07, CASE, up=n, skip='b')
    s = d.cross(n) * (wide / 2 - .025)
    e = d * .05
    o = n * .037
    part.face([a + e - s + o, b - e - s + o, b - e + s + o, a + e + s + o], LAMP, ('to', n), glow=6)
    lamps.append((tuple(m + n * .2), strength))


def flight(part, row, green):
    ax, az, bx, bz, wide, ya, yb, n = row
    n = int(n)
    long = math.dist((ax, az), (bx, bz))
    e = ((bx - ax) / long, (bz - az) / long)
    o = (-e[1], e[0])
    w = wide / 2 + (.0 if green else .02)
    cuts = max(1, math.floor(wide / 2.2))
    tread, edge = (STONE, STONE_EDGE) if green else (STEPS, STEPS_EDGE)

    def at(f, side, y):
        return here(ax + e[0] * long * f + o[0] * w * side, y, az + e[1] * long * f + o[1] * w * side)
    back = ('to', (-e[0], 0, e[1]))
    below = ya
    for i in range(n + 1):
        f = i / n
        y = yb if i == n else ya + (yb - ya) * (i + .5) / n
        for k in range(cuts):
            s0, s1 = -1 + 2 * k / cuts, -1 + 2 * (k + 1) / cuts
            shade = tone(rnd, rgb(edge), .07)
            part.face([at(f, s0, below), at(f, s1, below), at(f, s1, y), at(f, s0, y)], shade, back, uv=concrete_uv([(s0 / 2 + .5, .3), (s1 / 2 + .5, .3), (s1 / 2 + .5, .36), (s0 / 2 + .5, .36)]))
            if i == n:
                continue
            g, nose = (i + 1) / n, f + .04 / long
            mark = (YELLOW if i in (0, n - 1) else tread) if green else NOSE
            part.face([at(f, s0, y), at(f, s1, y), at(nose, s1, y), at(nose, s0, y)], mark, ('to', (0, 1, 0)))
            u, v = rnd.random() * .6, .32 + rnd.random() * .5
            part.face([at(nose, s0, y), at(nose, s1, y), at(g, s1, y), at(g, s0, y)], tone(rnd, rgb(tread), .06), ('to', (0, 1, 0)), uv=concrete_uv([(u, v), (u + .35, v), (u + .35, v + .1), (u, v + .1)]))
        below = y
    return at, e, o, long


class Turned:
    """Pieces round a place: x to the right, z away from the eye."""

    def __init__(self, part, mid, away):
        self.part, self.mid, self.z = part, V(mid), V(away).normalized()
        self.x = V((self.z.z, 0, -self.z.x))

    def dir(self, p):
        return self.x * p[0] + V((0, p[1], 0)) + self.z * p[2]

    def at(self, p):
        return self.mid + self.dir(p)

    def face(self, pts, colour, out, **more):
        self.part.face([self.at(p) for p in pts], colour, ('to', self.dir(out)), **more)

    def box(self, m, size, colour, skip='', glow=0):
        a, b = (m[0], m[1], m[2] - size[2] / 2), (m[0], m[1], m[2] + size[2] / 2)
        self.part.beam(self.at(a), self.at(b), size[0], size[1], colour, skip=skip, glow=glow)

    def beam(self, a, b, *more, **named):
        self.part.beam(self.at(a), self.at(b), *more, **named)

    def tube(self, a, b, *more, **named):
        self.part.tube(self.at(a), self.at(b), *more, **named)


def edge(s, n):
    """x, z in the tunnel: s along its middle, n to the north."""
    return AXIS[0] + T[0] * s + T[1] * n, AXIS[1] + T[1] * s - T[0] * n


def green_edge(s, n):
    return TOP[0] + D[0] * s - D[1] * n, TOP[1] + D[1] * s + D[0] * n


def rooms(part):
    for room, a, b, l0, l1, h0, h1 in walls():
        if in_hall(room) or is_ramp(room):
            continue
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        d = (b[0] - a[0], b[1] - a[1])
        out = V((d[1], 0, d[0]))
        inward = here(room.mid[0], BASE, room.mid[1])
        if (V(inward) - V(here(m[0], BASE, m[1]))).dot(out) < 0:
            out = -out
        kind = 'green' if is_green(*m) else 'mint' if is_mint(*m) and room.f[0] < BASE + .1 and max(room.f) < BASE + .1 else 'pale'
        clad(part, a, b, (l0, l1), (h0, h1), kind, tuple(out))
        if kind != 'green' and room.roof and abs(l0 - l1) < .05 and max(l0, l1) < BASE + .3 and h0 - l0 > 2:
            # a skirting of dark tiles
            off = out.normalized() * .012
            q = [V(here(*p)) + off for p in ((a[0], l0, a[1]), (b[0], l1, b[1]), (b[0], l1 + .16, b[1]), (a[0], l0 + .16, a[1]))]
            part.face(q, 0x4b4c4d, ('to', out))
            # and a dark strip on the floor before it, where water runs off
            n = out.normalized()
            q = [V(here(p[0], l0 + .04 + LIFT, p[1])) + n * k for p, k in ((a, .0), (b, .0), (b, .15), (a, .15))]
            part.face(q, 0x5c5b58, ('to', (0, 1, 0)))
    for k, room in enumerate(ROOMS):
        if not room.roof or in_hall(room):
            continue
        kind = 'green' if is_green(*room.mid) else 'white'
        up = .003 * (k % 7)
        if len(room.ring) == 4:
            slab(part, [here(x, y + up, z) for (x, z), y in zip(room.ring, room.t)], kind, (0, -1, 0), size=1.7, dim=.95)
        else:
            for piece, uv, m in fields(room.ring, (1.8, 1.65), shift=(0, 0)):
                part.face([here(x, room.t[0] + up, z) for x, z in piece], paint(kind, m), ('to', (0, -1, 0)), uv=concrete_uv(uv), dim=.95)
    # strips of steel where the colour changes
    mint = next(r for r in ROOMS if is_mint(*r.mid) and r.roof)
    for x, z in (mint.ring[0], mint.ring[3], green_edge(23.0, 2.37), green_edge(23.0, -2.57)):
        part.beam(here(x, BASE, z), here(x, 44.5, z), .03, .03, 0xc9cbc8, up=(T[0], 0, -T[1]), skip='se')
    for ax, az, bx, bz, foot, ya, yb in WAY['fronts']:
        for s in (-1, 1):
            clad(part, (ax, az), (bx, bz), (foot, foot), (ya, yb), 'grey', (s * (bz - az), 0, s * (bx - ax)))
    for ax, az, bx, bz, foot, ya, yb in WAY['sills']:
        for s in (-1, 1):
            q = [here(ax, foot - .1, az), here(bx, foot - .1, bz), here(bx, yb, bz), here(ax, ya, az)]
            part.face(q, GREY, ('to', (s * (bz - az), 0, s * (bx - ax))))


def green(part, lamps, solid):
    start, street, mid, deep = -2.2, next(r for r in ROOMS if not r.roof).f[0], 41.325, 39.1
    north, south = 2.75, -3.55
    # channels for bicycles: smooth slopes on both sides of the narrow steps
    for a, b, ya, yb in ((start, 2.2, street, mid), (3.8, 8.2, mid, deep)):
        rise = (ya - yb) / 15 * .55
        for n0, n1 in ((south, -3.01), (-2.39, -1.85)):
            for k in range(4):
                f, g = k / 4, (k + 1) / 4 - .004
                p, q = a + (b - a) * f, a + (b - a) * g
                yp, yq = ya + (yb - ya) * f + rise * min(1, k), ya + (yb - ya) * g + rise
                part.face([spot(p, n0, yp), spot(q, n0, yq), spot(q, n1, yq), spot(p, n1, yp)], tone(rnd, rgb(0x8f8c84), .06), ('to', (0, 1, 0)), uv=concrete_uv([(.1, .4), (.45, .4), (.45, .55), (.1, .55)]))
            for n in (n0, n1):
                s = 1 if n == n1 else -1
                p = [spot(a, n, ya - .16), spot(b, n, yb - .16), spot(b, n, yb + rise), spot(a + (b - a) / 4, n, ya + (yb - ya) / 4 + rise), spot(a, n, ya)]
                part.face(p, STONE_EDGE, ('to', tuple(V(spot(0, s, 0)) - V(spot(0, 0, 0)))))
            part.face([spot(b, n0, yb - .1), spot(b, n1, yb - .1), spot(b, n1, yb + rise), spot(b, n0, yb + rise)], STONE_EDGE, ('to', tuple(V(spot(1, 0, 0)) - V(spot(0, 0, 0)))))
    # hand rails: between stair and channel, and in the middle of the upper flight
    rail(part, [spot(start - .45, -1.85, street), spot(start, -1.85, street + .05), spot(2.2, -1.85, mid + .05), spot(3.8, -1.85, mid + .05), spot(8.2, -1.85, deep + .05), spot(8.6, -1.85, deep)])
    rail(part, [spot(start - .3, .75, street), spot(start, .75, street + .05), spot(2.2, .75, mid + .05), spot(2.6, .75, mid)])
    # a glowing strip sunk into the tall wall, with a kink at the landing
    y = lambda s: street + .88 if s < start else street + .88 + (mid - street) * (s - start) / 4.4 if s < 2.2 else mid + .88 if s < 3.8 else mid + .88 + (deep - mid) * (s - 3.8) / 4.4  # noqa: E731
    into = V(spot(0, -1, 0)) - V(spot(0, 0, 0))
    stops = [start - .8, start, 2.2, 3.8, 8.2]
    for a, b in zip(stops, stops[1:]):
        for lo, hi, off, colour, glow in ((-.02, .2, .006, 0x0d3d1c, 0), (.0, .085, .014, AMBER, 4)):
            m = 3 if glow else 1
            for k in range(m):
                p, q = a + (b - a) * k / m, a + (b - a) * (k + 1) / m
                part.face([spot(p, north - off, y(p) + lo), spot(q, north - off, y(q) + lo), spot(q, north - off, y(q) + hi), spot(p, north - off, y(p) + hi)], colour, ('to', into), glow=glow)
        part.beam(spot(a, north - .02, y(a) + .095), spot(b, north - .02, y(b) + .095), .05, .02, TUBE, skip='se')
        lamps.append((spot((a + b) / 2, north - .3, y((a + b) / 2)), .25))

    # above the street: a parapet in the south, a tall wall in the north, the wall over the mouth, the wall in the west
    under = lambda s, n: roof_at(s, n)  # noqa: E731
    head = lambda s: street + 1.02 + .5 * max(0, (s - 1) / 9)  # noqa: E731
    thick = .3

    def upright(p, q, low, high, both=thick, caps=True):
        """A wall of concrete from p to q (s, n): its inner face there, `both` thick to the other side."""
        w = lambda s, n: (TOP[0] + D[0] * s - D[1] * n, TOP[1] + D[1] * s + D[0] * n)  # noqa: E731
        a, b = w(*p), w(*q)
        d = V((b[0] - a[0], b[1] - a[1], 0)).normalized()
        side = (-d.y, d.x)
        for k in (0, 1):
            m = [(c[0] + side[0] * both * k, c[1] + side[1] * both * k) for c in (a, b)]
            clad(part, *m, low, high, 'green', (side[0] * (1 if k else -1), 0, -side[1] * (1 if k else -1)))
            q = [here(m[0][0], low[0], m[0][1]), here(m[1][0], low[1], m[1][1]), here(m[1][0], high[1], m[1][1]), here(m[0][0], high[0], m[0][1])]
            solid.face(q, GREEN, ('to', (0, 1, .01)))
        ring = [here(*[(a, b, b, a)[i][0] + side[0] * both * (i > 1), high[(0, 1, 1, 0)[i]], (a, b, b, a)[i][1] + side[1] * both * (i > 1)]) for i in range(4)]
        part.face(ring, 0x3d8f52, ('to', (0, 1, 0)), uv=concrete_uv([(.1, .5), (.8, .5), (.8, .56), (.1, .56)]))
        for i, j, s in ((0, 3, -1), (1, 2, 1)):
            k = 0 if i == 0 else 1
            foot = [(ring[i][0], low[k] - BASE, ring[i][2]), (ring[j][0], low[k] - BASE, ring[j][2])]
            part.face([foot[0], foot[1], ring[j], ring[i]], GREEN, ('to', (d.x * s, 0, -d.y * s)))
    ground = street - .35
    # (side of the thickness: to the left of the way from p to q, seen from above with z to the south)
    for a, b in ((start - .25, 4.0), (4.0, 10.0)):
        upright((a, south), (b, south), (ground, ground), (head(a), head(b)), both=thick * SIDE)
    for a, b in ((-3.4, 1.0), (1.0, 5.5), (5.5, 9.98)):
        upright((b, north), (a, north), (ground, ground), (under(b, north) + .02, under(a, north) + .02), both=thick * SIDE)
    upright((10.0, 2.75), (10.0, -3.55), (41.75, 41.75), (44.25, 45.35), both=thick * -SIDE)
    for a, b in ((-3.55, -5.5), (-5.5, -7.35)):
        upright((9.7, a), (9.7, b), (ground, ground), (under(9.7, a) + .02, under(9.7, b) + .02), both=thick * -SIDE)

    # the folded roof
    P = ROOF
    ring, tris = ['A', 'B', 'C', 'D', 'E', 'F'], (('A', 'B', 'F'), ('B', 'D', 'F'), ('B', 'C', 'D'), ('F', 'D', 'E'))
    for t in tris:
        q = [spot(*P[k]) for k in t]
        solid.face(q, GREEN, ('to', (0, 1, 0)))
        for piece in split(q, 1.7):
            part.face(piece, paint('roof', t), ('to', (0, -1, 0)), dim=.8)
        part.face([(x, y + .34, z) for x, y, z in q], 0x6f726c, ('to', (0, 1, 0)))
    centre = V(spot(3, -2.4, 46))
    for k, a in enumerate(ring):
        p, q = spot(*P[a]), spot(*P[ring[(k + 1) % len(ring)]])
        up = V((0, .34, 0))
        m = (V(p) + V(q)) / 2 - centre
        part.face([p, q, V(q) + up, V(p) + up], 0x2f8a48, ('to', (m.x, 0, m.z)))
    turn = random.Random(4)
    taken = []
    while len(taken) < 19:
        s, n = turn.uniform(-2.9, 9.4), turn.uniform(-6.9, 2.2)
        if any((s - a) ** 2 + (n - b) ** 2 < 1.75 ** 2 for a, b in taken) or abs(crease(s, n)) < .35:
            continue
        taken.append((s, n))
        e = .2
        y0 = roof_at(s, n)
        nrm = V((1, 0, 0)).cross(V((0, 0, 1)))
        u, v = V(spot(s + e, n, roof_at(s + e, n))) - V(spot(s, n, y0)), V(spot(s, n + e, roof_at(s, n + e))) - V(spot(s, n, y0))
        nrm = u.cross(v)
        nrm = -nrm if nrm.y > 0 else nrm
        a = turn.uniform(-.9, .9)
        bar(part, spot(s, n, y0), V(spot(math.cos(a), math.sin(a), 0)) - V(spot(0, 0, 0)), nrm, lamps, 1.6)
    back = tuple(V(spot(-1, 0, 0)) - V(spot(0, 0, 0)))
    for n, y0, a in ((-3.0, 44.4, 1.1), (-2.5, 43.1, 1.45), (-.6, 43.2, -.6)):
        bar(part, spot(10.0, n, y0), V(spot(0, math.cos(a), math.sin(a))) - V(spot(0, 0, 0)), back, lamps, 1.2)
    # in the tunnel behind it
    for s, n, a in ((11.6, -.6, 1.3), (14.2, .5, .5), (16.8, -.9, -.3)):
        bar(part, spot(s, n, 41.8), V(spot(math.cos(a), math.sin(a), 0)) - V(spot(0, 0, 0)), (0, -1, 0), lamps, 1.5)
    rise = V(spot(1, 0, 2.7 / 4.8)) - V(spot(0, 0, 0))
    for s0, n0, a in ((19.4, .9, .5), (20.7, -.9, 1.3), (22.0, .6, -.4)):
        across = V(spot(0, 1, 0)) - V(spot(0, 0, 0))
        bar(part, spot(s0, n0, 41.8 + 2.7 * (s0 - 18.2) / 4.8), rise * math.cos(a) + across * math.sin(a), -rise.cross(across) if rise.cross(across).y > 0 else rise.cross(across), lamps, 1.2)
    rail(part, [spot(17.9, -.1, deep), spot(18.2, -.1, deep), spot(23.0, -.1, BASE), spot(23.3, -.1, BASE)])
    for n in (-2.6, 2.4):
        wall_rail(part, spot(18.2, n * .97, deep), spot(23.0, n * .97, BASE), V(spot(0, -.07 if n > 0 else .07, 0)) - V(spot(0, 0, 0)))
    # who comes in from the east never sees the hall: a post to stamp the ticket, beside the way before the second stair
    p, q = green_edge(16.4, 1.95), green_edge(16.4, .95)
    post = Side(p, q, (-D[0], -D[1]))
    validator(part, post, 0, 0, deep, seed=8)
    post.box(solid, -.11, .11, deep, deep + 1.3, -.1, .09, GREEN, skip='b')
    # hoops for bicycles, on the ground beside the stair
    for k in range(6):
        s, n = -1.6 + k * 1.75, -5.6
        a, b = V(spot(s, n - .42, street)), V(spot(s, n + .42, street))
        up = V((0, .8, 0))
        for p, q in ((a, a + up), (a + up, b + up), (b + up, b)):
            part.tube(p, q, .024, .024, 7, GALV)
        for p in (a + up, b + up):
            part.ball(p, .0245, 7, 4, GALV)
        solid.face([a, b, b + up, a + up], GREEN, ('to', (1, 0, 0)))
    # drain at the foot
    for k in range(38):
        n = -1.8 + k * .12
        part.face([spot(8.32, n, deep + .008), spot(8.46, n, deep + .008), spot(8.46, n + .07, deep + .008), spot(8.32, n + .07, deep + .008)], 0x1a1b1b, ('to', (0, 1, 0)))


#: corners of the roof: s, n, underside; F-D is its fold
ROOF = {'A': (-3.5, -7.4, 46.85), 'B': (-3.5, 2.73, 46.9), 'C': (9.95, 2.73, 45.0), 'D': (9.95, -2.6, 45.55), 'E': (9.9, -7.4, 46.35), 'F': (1.2, -7.4, 46.25)}
SIDE = 1


def crease(s, n):
    (a, b, _), (c, d, _) = ROOF['F'], ROOF['D']
    return ((c - a) * (n - b) - (d - b) * (s - a)) / math.hypot(c - a, d - b)


def roof_at(s, n):
    for t in (('A', 'B', 'F'), ('B', 'D', 'F'), ('B', 'C', 'D'), ('F', 'D', 'E')):
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = (ROOF[k] for k in t)
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        u, v = ((by - cy) * (s - cx) + (cx - bx) * (n - cy)) / det, ((cy - ay) * (s - cx) + (ax - cx) * (n - cy)) / det
        if u >= -.03 and v >= -.03 and u + v <= 1.03:
            return u * az + v * bz + (1 - u - v) * cz
    return 45.0


def split(tri, size):
    """A triangle in halves until no side is longer than `size`."""
    p = [V(q) for q in tri]
    k = max(range(3), key=lambda i: (p[i] - p[(i + 1) % 3]).length)
    a, b, c = p[k], p[(k + 1) % 3], p[(k + 2) % 3]
    if (a - b).length < size:
        return [[tuple(a), tuple(b), tuple(c)]]
    m = (a + b) / 2
    return split((a, m, c), size) + split((m, b, c), size)


def lift_doors(part, panes, lamps):
    e, q = (.8686, -.4954), (.4954, .8686)
    for x, z, *_ in WAY['lifts']:
        # the door stands at the end of its recess, .45 m from the middle of the shaft
        o = (x + q[0] * .45, z + q[1] * .45)
        it, clear = (Turned(p, here(o[0], BASE, o[1]), (-q[0], 0, q[1])) for p in (part, panes))
        leaves(it, clear, -.68, .68, .0, 2.2, CLEAR)
        cabin(it, -.62, .62, .1, 1.35, 2.14, 0x8aa6b8)
        for s in (-1, 1):
            it.box((s * .76, 1.15, .0), (.16, 2.3, .12), INOX, skip='b')
        it.box((0, 2.27, 0), (1.68, .14, .12), INOX)
        # a sign without a word over the recess, the pillar with the button, the post for help
        it.box((0, 2.12, -1.12), (2.3, .3, .06), SIGN, glow=.5)
        it.tube((1.25, 0, -1.35), (1.25, 1.08, -1.35), .07, .07, 12, INOX, cap=True)
        it.box((1.25, .98, -1.423), (.07, .07, .012), DARK)
        # the column for help, red and blue, and a green door of steel, on the wall beside the recess
        if x > 685:
            for u, colour in ((-2.6, 0xc9202a), (-2.25, 0x1d2f7c)):
                it.box((u, 1.225, -.78), (.35, 2.45, .16), colour, skip='b')
                it.box((u, 1.15, -.865), (.07, .07, .01), INOX)
            it.box((-3.75, 1.02, -.72), (1.0, 2.04, .05), 0x3f9b3a, skip='b')
            it.box((-3.36, 1.02, -.765), (.03, .13, .05), DARK)
        lamps.append((tuple(it.at((0, 1.9, -.5))), .5))
        lamps.append((tuple(it.at((0, 1.9, .7))), .4))


def board(part, mid, across, aim):
    """A blank board hung from the ceiling, with an arrow on both sides that points along `aim`."""
    m, a = V(mid), V(across).normalized()
    part.beam(m - a * .8, m + a * .8, .07, .35, SIGN, glow=.5)
    for k in (-.6, .6):
        part.beam(m + a * k + V((0, .17, 0)), m + a * k + V((0, .29, 0)), .02, .02, INOX, up=a, skip='se')
    n, to = a.cross(V((0, 1, 0))), a * (1 if a.dot(V(aim)) > 0 else -1)
    up = V((0, 1, 0))
    for s in (-1, 1):
        o = m + n * s * .037 + to * .5
        for shape in (((-.12, -.022), (.06, -.022), (.06, .022), (-.12, .022)), ((.02, .1), (.02, .045), (.1, 0), (.14, 0)), ((.02, -.1), (.02, -.045), (.1, 0), (.14, 0))):
            part.face([o + to * u + up * v for u, v in shape], 0xf2f4f5, ('to', n * s), glow=.6)


def tunnel(part, lamps):
    e, north = (T[0], 0, -T[1]), (T[1], 0, T[0])
    # one row of lamps, not quite in the middle
    for i in range(9):
        x, z = edge(2.9 + 3 * i, .85)
        bar(part, here(x, 44.5, z), e, (0, -1, 0), lamps, 1.9, wide=.2)
    for s in (8.0, 24.4):
        x, z = edge(s, 0)
        board(part, here(x, 44.09, z), north, tuple(-V(north)))
    # a pilaster where a corner of the old retaining wall behind it would come through
    x, z = edge(through(672.86, -1003.95), 0)
    k = (672.86 - x) * T[1] - (-1003.95 - z) * T[0]
    x, z = edge(through(672.86, -1003.95), k + .04)
    part.beam(here(x, BASE, z), here(x, 44.5, z), .3, .16, PALE, up=north, skip='se')
    # a strip of steel over the joint between the tunnel and the landing before the stair
    a, b = (669.93, -1008.08), (672.47, -1003.7)
    k = math.dist(a, b)
    u = (-(b[1] - a[1]) / k * .05, (b[0] - a[0]) / k * .05)
    part.face([here(a[0] - u[0], BASE + LIFT, a[1] - u[1]), here(b[0] - u[0], BASE + LIFT, b[1] - u[1]), here(b[0] + u[0], BASE + LIFT, b[1] + u[1]), here(a[0] + u[0], BASE + LIFT, a[1] + u[1])], 0x77797a, ('to', (0, 1, 0)))
    # rails on both walls of the stairs to the platforms, over the landing too
    for low, high in (WAY['stairs'][-4:-2], WAY['stairs'][-2:]):
        d = V((low[2] - low[0], 0, low[1] - low[3])).normalized()
        across = V((d.z, 0, -d.x))
        pts = [V(here(r[i], r[j], r[i + 1])) for r in (low, high) for i, j in ((0, 5), (2, 6))]
        for s in (-1, 1):
            q = [p + across * s * (low[4] / 2 - .07) for p in pts]
            for a, b in zip([q[0] - d * .3, *q], [*q, q[-1] + d * .3]):
                wall_rail(part, a, b, across * s * -.07)
        lamps.append((tuple(pts[0].lerp(pts[1], .7) + V((0, 2.5, 0))), 1.0))
    # up to the passage: rails on both walls and in the middle, two lamps, a board (the paving for the blind: guide.ts of the game)
    row = next(r for r in WAY['stairs'] if r[7] == 9)
    foot, end = V(here(row[0], row[5], row[1])), V(here(row[2], row[6], row[3]))
    on = V((.3, 0, 0))
    for s in (-1, 1):
        for a, b in ((foot + on, foot), (foot, end), (end, end - on)):
            wall_rail(part, a + V((0, 0, s * 2.03)), b + V((0, 0, s * 2.03)), (0, 0, s * -.07))
    rail(part, [foot + on, foot, end, end - on])
    for x, z in ((668.6, -1004.4), (665.3, -1004.1)):
        bar(part, here(x, 46.02, z), (0, 0, 1), (0, -1, 0), lamps, 2.4, wide=.2)
    x, z = edge(1.2, 0)
    board(part, here(x, 45.2, z), north, tuple(-V(north)))


RAILING = 0x4a5a50


def ramp(part, solid):
    """Four runs and three landings between two walls of concrete; a railing of flat bars on the walls, hand rails, a kerb for wheels."""
    rim = WAY['rim']
    half = .8
    for s, ground in ((1, 3), (-1, 4)):
        u = [(r[5] * s / half, r[6] * s / half) for r in rim]
        at = lambda i, k, y: here(rim[i][0] + u[i][0] * k, y, rim[i][1] + u[i][1] * k)  # noqa: E731, B023
        raw = [max(r[ground], r[2]) + .12 for r in rim]
        tops = [max(raw[i], sum(raw[max(0, i - 1):i + 2]) / len(raw[max(0, i - 1):i + 2])) for i in range(len(raw))]
        d = 0
        for i in range(len(rim) - 1):
            j = i + 1
            long = math.dist(rim[i][:2], rim[j][:2])
            mid = V(here((rim[i][0] + rim[j][0]) / 2, 43, (rim[i][1] + rim[j][1]) / 2))
            way = V(at(i, half, 43)) - mid
            way.y = 0
            n = max(1, round(long / 2.4))
            for k in range(n):
                f, g = k / n, (k + 1) / n
                p = lambda t, o, y0, y1: tuple(V(at(i, o, y0)).lerp(V(at(j, o, y1)), t))  # noqa: E731, B023
                u0, u1 = ((d + long * f) / 3.6) % 1, ((d + long * f) / 3.6) % 1 + long / n / 3.6
                u0, u1 = (u0, u1) if u1 <= 1 else (u0 - (u1 - 1), 1)
                shade = tone(rnd, rgb(GREY), .04)
                for o, lo, hi, out in ((half, (rim[i][2] - .05, rim[j][2] - .05), (tops[i], tops[j]), -way), (half + .25, (rim[i][ground] - .5, rim[j][ground] - .5), (tops[i], tops[j]), way)):
                    q = [p(f, o, *lo), p(g, o, *lo), p(g, o, *hi), p(f, o, *hi)]
                    part.face(q, shade, ('to', out), uv=concrete_uv([(u0, .02), (u1, .02), (u1, .5), (u0, .5)]))
                q = [p(f, half, tops[i], tops[j]), p(g, half, tops[i], tops[j]), p(g, half + .25, tops[i], tops[j]), p(f, half + .25, tops[i], tops[j])]
                part.face(q, 0xadaeaa, ('to', (0, 1, 0)), uv=concrete_uv([(u0, .6), (u1, .6), (u1, .67), (u0, .67)]))
            d += long
            # kerb for the wheels
            a, b = [V(at(k, half - .05, rim[k][2] + .05)) for k in (i, j)]
            part.beam(a, b, .1, .1, 0x8c8d89, skip='bse')
            # hand rail; its brackets reach back to the wall or to the railing above it
            a, b = [V(at(k, half - .07, rim[k][2] + .88)) for k in (i, j)]
            part.tube(a, b, .021, .021, 5, TUBE)
            for t in (.25, .75):
                q = a.lerp(b, t)
                deep = .07 if tops[i] + (tops[j] - tops[i]) * t - BASE > q.y - .06 else .19
                part.tube(q - V((0, .03, 0)), q + way.normalized() * deep - V((0, .06, 0)), .009, .009, 3, TUBE)
            # the railing on the wall
            a, b = [V(at(k, half + .125, tops[k])) for k in (i, j)]
            up = V((0, .95, 0))
            part.beam(a + up, b + up, .06, .025, RAILING, skip='se')
            part.beam(a + V((0, .1, 0)), b + V((0, .1, 0)), .03, .015, RAILING, skip='seb')
            bars = max(1, round(long / .135))
            e = (b - a).normalized() * .006
            m = way.normalized()
            for k in range(bars):
                q = a.lerp(b, k / bars)
                if k == 0 or bars > 20 and k == bars // 2:
                    part.beam(q, q + up, .05, .03, RAILING, up=m, skip='se')
                    continue
                for w in (-1, 1):
                    part.face([q - e * 1.6 + V((0, .1, 0)), q + e * 1.6 + V((0, .1, 0)), q + e * 1.6 + up, q - e * 1.6 + up], RAILING, ('to', m * w))
        # both ends of the wall
        for i, k in ((0, 1), (len(rim) - 1, len(rim) - 2)):
            q = [at(i, half, rim[i][2] - .4), at(i, half + .25, rim[i][2] - .4), at(i, half + .25, tops[i]), at(i, half, tops[i])]
            part.face(q, GREY, ('to', V(at(i, half, 43)) - V(at(k, half, 43))))


def grate(part, a, b, y, wide=.16):
    """A channel with a grating from a to b (x, z): water stops here."""
    long = math.dist(a, b)
    d = ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
    at = lambda s, n, o: here(a[0] + d[0] * s - d[1] * n, y + LIFT + o, a[1] + d[1] * s + d[0] * n)  # noqa: E731
    part.face([at(0, -wide / 2, 0), at(long, -wide / 2, 0), at(long, wide / 2, 0), at(0, wide / 2, 0)], 0x85898a, ('to', (0, 1, 0)))
    n = round(long / .11)
    for k in range(n):
        s = long * (k + .2) / n
        part.face([at(s, -wide * .36, .003), at(s + .06, -wide * .36, .003), at(s + .06, wide * .36, .003), at(s, wide * .36, .003)], 0x151616, ('to', (0, 1, 0)))


def by_reason(part, lamps):
    """What belongs there because of what happens there."""
    # rain runs down the ramp: a channel across it before the tunnel
    grate(part, (670.02, -1001.8), (668.8, -1001.07), BASE)
    # one walks down the ramp at night too: a lamp in the wall at each level landing
    rim = WAY['rim']
    for x, z in ((679.25, -984.4), (677.75, -991.4), (673.1, -997.0)):
        i = min(range(1, len(rim) - 1), key=lambda k: math.dist(rim[k][:2], (x, z)))
        q, out = rim[i], (rim[i][5], rim[i][6])
        long = math.hypot(*out)
        out = (out[0] / long, out[1] / long)
        along_ = V(here(rim[i + 1][0], 43, rim[i + 1][1])) - V(here(rim[i - 1][0], 43, rim[i - 1][1]))
        bar(part, here(q[0] - out[0] * .79, q[2] + .42, q[1] - out[1] * .79), along_, (out[0], 0, -out[1]), lamps, 1.6, long=.6, wide=.12)


if __name__ == '__main__':
    body, panes, solid, lamps = Part('entrance'), Part('paneentrance'), Part('entrancesolid'), []
    rooms(body)
    for row in WAY['stairs']:
        flight(body, row, is_green((row[0] + row[2]) / 2, (row[1] + row[3]) / 2))
    green(body, lamps, solid)
    lift_doors(body, panes, lamps)
    tunnel(body, lamps)
    ramp(body, solid)
    by_reason(body, lamps)
    body.shade(reach=1.6, least=.45, rays=32)
    # the ramp lies under the open sky
    lamplight(body, lamps, share_at=lambda p: .15 if 668.5 < p[0] + OX < 681.5 and OZ - p[2] > -1001.6 else 1)
    # the tunnel with the stairs to the platforms shows from near only; the green entrance and the ramp lie open
    below = part_of(body, 'tunnel', lambda i, f: all(c[0][0] + OX < 699.4 for c in f) and not all(668 < c[0][0] + OX < 681.5 and OZ - c[0][2] > -1001.7 for c in f))
    save('entrance.glb', [body, below, panes, solid])

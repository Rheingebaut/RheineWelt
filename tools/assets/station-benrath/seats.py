"""Kit for halls and platforms: seating as it stands at railway stations, each piece bolted to the floor.
  slat_bench(m, long, legs, fine, seed)   hardwood slats on cast legs with arm rests: the hall, and the far ends of the platforms
  mesh_row(m, seats, fine, seed)          seats of perforated steel on a beam: under the canopy, where many wait and rain is no matter
`m` is a Stand (machines.py): s along the seat, y up, n to the front, 0 = behind the back. fine: from near; if not, the same
outline with a tenth of the triangles.
  blender -b --python tools/assets/station-benrath/seats.py   writes seats.glb: a row, and both kinds back to back"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Part, V, cell, rgb, save  # noqa: E402
from machines import Stand  # noqa: E402
from rooms import tone  # noqa: E402

IRON, BOLT, STEEL_SEAT, FRAME = 0x2e3336, 0xa9adae, 0xa3abae, 0x4b5358
WOOD = 0xa06c40
#: metres from the back of one row to that of the other when they stand back to back
BACK = .05


class Free:
    """The frame of a model of its own: s, y, n as they are."""

    def at(self, s, y, n=0):
        return (s, y, n)

    def dir(self, s, y, n):
        return (s, y, n)

    def box(self, part, a, b, c, d, n0, n1, colour, glow=0, skip=''):
        for key, pts, to in (('f', ((a, c, n1), (b, c, n1), (b, d, n1), (a, d, n1)), (0, 0, 1)), ('k', ((a, c, n0), (b, c, n0), (b, d, n0), (a, d, n0)), (0, 0, -1)),
                             ('l', ((a, c, n0), (a, c, n1), (a, d, n1), (a, d, n0)), (-1, 0, 0)), ('r', ((b, c, n0), (b, c, n1), (b, d, n1), (b, d, n0)), (1, 0, 0)),
                             ('t', ((a, d, n0), (b, d, n0), (b, d, n1), (a, d, n1)), (0, 1, 0)), ('b', ((a, c, n0), (b, c, n0), (b, c, n1), (a, c, n1)), (0, -1, 0))):
            if key not in skip:
                part.face(pts, colour, ('to', to), glow=glow)


class Turned(Free):
    """The same, looking the other way."""

    def at(self, s, y, n=0):
        return (-s, y, -n)

    dir = at

    def box(self, part, a, b, c, d, n0, n1, colour, glow=0, skip=''):
        super().box(part, -b, -a, c, d, -n1, -n0, colour, glow, skip.translate(str.maketrans('fklr', 'kfrl')))


def strap(m, points, wide, high, colour, s=0):
    """A flat bar through points (n, y) at s."""
    across = m.side.dir(1, 0, 0)
    last = len(points) - 2
    for i, ((a, b), (c, d)) in enumerate(zip(points, points[1:])):
        way = V(m.at(s, d, c)) - V(m.at(s, b, a))
        m.part.beam(m.at(s, b, a), m.at(s, d, c), wide, high, colour, up=tuple(way.cross(V(across))), skip=('' if i == 0 else 's') + ('' if i == last else 'e'))


def bolt(m, s, y, n):
    a, b = V(m.at(s, y, n)), V(m.at(s, y + .014, n))
    m.part.tube(a, a + (b - a) * .25, .017, .017, 6, BOLT, cap=True)
    m.part.tube(a, b, .0095, .009, 6, BOLT, cap=True)


#: middle (n, y) of each slat and where its outer side looks to, degrees from the front upwards
SEAT = ((.135, .422, 98), (.215, .416, 92), (.295, .419, 88), (.375, .427, 82), (.449, .423, 62))
REST = ((.082, .528, 16), (.057, .608, 18), (.031, .688, 19), (.003, .768, 21))


def slat(m, long, n, y, turn, colours, fine, wide=.069, thick=.03):
    a = math.radians(turn)
    out, up = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    w, t, r = wide / 2, thick / 2, .009
    # outline from below round the outer side: place across, place outwards, normal
    line = [(-w, -t, (-1, 0)), (-w, t - r, (-1, .3)), (-w + r, t, (-.3, 1)), (w - r, t, (.3, 1)), (w, t - r, (1, .3)), (w, -t, (1, 0))]
    if not fine:
        line = [line[0], (-w, t, (-.5, 1)), (w, t, (.5, 1)), line[5]]
    place = lambda c, d: (n + up[0] * c + out[0] * d, y + up[1] * c + out[1] * d)  # noqa: E731
    way = lambda c, d: (0, up[1] * c + out[1] * d, up[0] * c + out[0] * d)  # noqa: E731
    # colours at equal steps along it, running into each other
    k = max(1, len(colours) - 1)
    v = m.part.rnd.random() * .3
    for i in range(k):
        s0, s1 = long * i / k, long * (i + 1) / k
        for j in range(len(line)):
            (c, d, p), (e, f, q) = line[j], line[(j + 1) % len(line)]
            if not fine and j == len(line) - 1:
                continue
            (n0, y0), (n1, y1) = place(c, d), place(e, f)
            back = j == len(line) - 1
            normals = [way(0, -1)] * 4 if back else [way(*p), way(*p), way(*q), way(*q)]
            u0, u1, h0, h1 = v + i / k * .7, v + (i + 1) / k * .7, j / 6, (j + 1) / 6
            m.face([(s0, y0, n0), (s1, y0, n0), (s1, y1, n1), (s0, y1, n1)], colours[0], way((c + e) / 2, (d + f) / 2 or -.01) if not back else way(0, -1), normals=normals,
                   uv=[cell('wood', u0, h0), cell('wood', u1, h0), cell('wood', u1, h1), cell('wood', u0, h1)])
            if k > 1:
                ends = [V(m.at(s, y0, n0)) for s in (s0, s1)]
                on = m.part.faces[-1]
                for q, (p_, n_, uv, _, g) in enumerate(on):
                    left = abs((V(p_) - ends[0]).dot(ends[1] - ends[0])) < 1e-6
                    on[q] = (p_, n_, uv, colours[i] if left else colours[i + 1], g)
    if fine:
        for s, to in ((0, -1), (long, 1)):
            m.face([(s, *reversed(place(c, d))) for c, d, _ in line], [q * .7 for q in colours[0]], (to, 0, 0), uv=[cell('wood', .02 + c, .5 + d * 4) for c, d, _ in line])


def slat_bench(m, long, legs=2, fine=True, seed=1):
    rnd = random.Random(seed)
    for i, (n, y, turn) in enumerate((*SEAT, *REST)):
        base = tone(rnd, rgb(WOOD), .16)
        # where people sit the varnish is gone and the wood is grey and smooth
        seat = i < len(SEAT)
        bare = [q * .55 + g * .45 for q, g in zip(base, rgb(0xb9a58a))]
        colours = [base, bare, [q * rnd.uniform(.9, 1.05) for q in bare], base] if seat and fine else [base]
        slat(m, long, n, y, turn, colours, fine)
    at = [.22 + (long - .44) * k / (legs - 1) for k in range(legs)]
    for s in at:
        if not fine:
            m.box((s - .02, s + .02, 0, .4), .05, .1, IRON, skip='tb')
            m.box((s - .02, s + .02, 0, .4), .38, .43, IRON, skip='tb')
            continue
        # a cast leg: back leg that goes on as the support of the back, front leg, a bar between them under the slats
        strap(m, [(.0, .012), (.045, .1), (.085, .24), (.1, .39), (.052, .53), (-.022, .79)], .045, .032, IRON, s)
        strap(m, [(.47, .012), (.425, .1), (.4, .24), (.43, .385)], .045, .032, IRON, s)
        strap(m, [(.09, .392), (.21, .386), (.33, .39), (.445, .392)], .045, .028, IRON, s)
        strap(m, [(.07, .19), (.24, .235), (.41, .19)], .03, .02, IRON, s)
        for n in (.0, .47):
            m.box((s - .035, s + .035, 0, .013), n - .055, n + .055, IRON, skip='b')
            bolt(m, s, .013, n + (.036 if n else -.036))
        # a screw in each slat
        for n, y, turn in (*SEAT, *REST):
            a = math.radians(turn)
            o = (math.cos(a) * .0165, math.sin(a) * .0165)
            m.face([(s + math.cos(q / 6 * math.tau) * .009, y + o[1] + math.cos(a) * math.sin(q / 6 * math.tau) * .009, n + o[0] - math.sin(a) * math.sin(q / 6 * math.tau) * .009) for q in range(6)], BOLT, (0, math.sin(a), math.cos(a)))
    for s in (at[0], at[-1]):
        strap(m, [(.03, .60), (.1, .645), (.25, .66), (.4, .645), (.462, .59), (.45, .48), (.43, .39)] if fine else [(.03, .62), (.42, .65), (.43, .4)], .05 if fine else .04, .022, IRON, s)


#: a seat of one sheet from under its front edge to behind its head: n, y
SHELL = ((.505, .385), (.525, .405), (.528, .428), (.505, .447), (.45, .452), (.385, .445), (.32, .436), (.255, .431), (.195, .435), (.15, .452), (.122, .485), (.108, .54), (.096, .60), (.08, .665), (.062, .73), (.044, .79), (.022, .83), (.0, .826))
WIDE, STEP = .5, .56


def shell(m, s, k, fine, colour, worn):
    pts = SHELL if fine else [SHELL[i] for i in (2, 4, 9, 15, 17)]
    way = [(b[1] - a[1], a[0] - b[0]) for a, b in zip(pts, pts[1:])]  # outwards: up on the seat, to the front on the back
    turn = [(-x, -y) for x, y in way]
    lay = lambda i: tuple(sum(q) for q in zip(turn[max(0, i - 1)], turn[min(len(turn) - 1, i)]))  # noqa: E731
    for i in range(len(pts) - 1):
        (a, b), (c, d) = pts[i], pts[i + 1]
        n0, n1 = lay(i), lay(i + 1)
        uv = [cell('holes', (k % 3 + e) / 3, f) for e, f in ((.03, 0), (.97, 0), (.97, 1), (.03, 1))] if fine else None
        lit = worn if fine and 3 <= i <= 8 else colour
        shade = lit if fine else [q * .62 for q in lit]
        for to, f in ((1, 1.0), (-1, .6)):
            # the sheet is 4 mm thick
            (p, q), (v, w) = [(x * .004 / math.hypot(*o) * (to < 0), y * .004 / math.hypot(*o) * (to < 0)) for o in (n0, n1) for x, y in [(-o[0], -o[1])]]
            m.face([(s, b + q, a + p), (s + WIDE, b + q, a + p), (s + WIDE, d + w, c + v), (s, d + w, c + v)], [q * f for q in shade], (0, to * turn[i][1], to * turn[i][0]),
                   normals=[(0, to * n0[1], to * n0[0])] * 2 + [(0, to * n1[1], to * n1[0])] * 2, uv=uv)
    if fine:
        # the rolled edge to both sides
        rim = [pts[i] for i in (0, 2, 3, 6, 9, 11, 15, 17)]
        for x in (s, s + WIDE):
            strap(m, rim, .02, .02, [q * 1.12 for q in colour], x)


def mesh_row(m, seats=4, fine=True, seed=1):
    rnd = random.Random(seed)
    long = seats * STEP
    other = rnd.randrange(seats)
    for k in range(seats):
        # one of them is newer than the others
        c = [q * (1.25 if k == other else rnd.uniform(.92, 1.02)) for q in rgb(STEEL_SEAT)]
        s = k * STEP + (STEP - WIDE) / 2
        shell(m, s, k, fine, c, [q * 1.15 for q in c])
        if fine:
            for x in (s + .1, s + WIDE - .1):
                strap(m, [(.2, .395), (.36, .43)], .035, .012, FRAME, x)
                strap(m, [(.2, .395), (.112, .45), (.075, .57)], .035, .012, FRAME, x)
    a, b = m.at(.06, .365, .22), m.at(long - .06, .365, .22)
    m.part.beam(a, b, .06, .06, FRAME, skip='' if fine else 'sebt')
    for s in (STEP * .75, long - STEP * .75):
        m.box((s - .03, s + .03, .012, .336), .19, .25, FRAME, skip='tb')
        if fine:
            m.box((s - .06, s + .06, 0, .012), .06, .38, FRAME, skip='b')
            for n in (.09, .35):
                for x in (s - .04, s + .04):
                    bolt(m, x, .012, n)
            m.box((s - .045, s + .045, .322, .334), .17, .27, FRAME)
    for k in range(0, seats + 1, 1 if seats < 4 else 2):
        s = min(long - .012, max(.012, k * STEP))
        strap(m, [(.205, .38), (.2, .5), (.16, .625), (.2, .655), (.4, .655), (.445, .635), (.46, .605)] if fine else [(.2, .4), (.18, .64), (.44, .65)], .042, .014, IRON, s)
    if fine:
        # what is left of a sticker on one back
        x = other * STEP + .12
        m.face([(x, .605, .0985), (x + .11, .605, .0985), (x + .105, .660, .085), (x + .03, .660, .085), (x + .004, .64, .090)], 0xd9d2bd, (0, .2, 1))


if __name__ == '__main__':
    parts = []
    for fine, more in ((True, ''), (False, 'far')):
        row, pair, slats = Part('seatrow' + more), Part('seatpair' + more), Part('slatpair' + more)
        half = 4 * STEP / 2
        mesh_row(Stand(row, Free(), -half, 0, 0), 4, fine, 5)
        for i, side in enumerate((Free(), Turned())):
            mesh_row(Stand(pair, side, -1.5 * STEP, 0, BACK), 3, fine, 11 + i)
            slat_bench(Stand(slats, side, -.95, 0, BACK), 1.9, 2, fine, 21 + i)
        for p in (row, pair, slats):
            parts.append(p.shade(reach=.6, least=.45) if fine else p)
    save('seats.glb', parts)

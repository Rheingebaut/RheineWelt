"""Kit for halls and platforms: a ticket machine as it stands at railway stations (red front with an arched head, light grey
cabinet, a screen that leans back in a dark recess, column for cards, tray with a flap) and a post that stamps tickets. Boards
and screen are blank fields: no word, no sign of a company.
Both stand on any wall-like frame that has `at(s, y, n)` and `dir(s, y, n)` (shell.py, Side): s along the wall to the right as
one looks at it, y up, n out of it.
  ticket_machine(part, screen, side, s, floor, seed)   .95 m wide from s on, .72 m deep, 1.92 m high; its screen goes to the
                                                       mesh `screen`, whose places in the picture are 0 ... 1 over the whole screen
  validator(part, side, s, n, floor, fine)             a post at s, n that looks along n; fine: from near"""
import math
import random

from kit import GALV
from shell import tiles

RED, GREY, PLINTH, DARK, BLACK, STEEL = 0xc41e1c, 0xb9bdbf, 0x565b5e, 0x24282b, 0x111416, 0x8f9598
WIDE, DEEP = .95, .70
#: height of the edge between head and front, of the ends of the arch and of its middle
HEAD, ENDS, CROWN = 1.735, 1.835, 1.92
SPLIT = .825


class Stand:
    """Pieces in metres from the lower left corner of a thing."""

    def __init__(self, part, side, s, y, n=0):
        self.part, self.side, self.o = part, side, (s, y, n)

    def at(self, s, y, n):
        return self.side.at(self.o[0] + s, self.o[1] + y, self.o[2] + n)

    def face(self, pts, colour, to, normals=None, part=None, **more):
        d = self.side.dir
        (part or self.part).face([self.at(*p) for p in pts], colour, ('to', d(*to)), normals=[d(*q) for q in normals] if normals else None, **more)

    def flat(self, box, n, colour, **more):
        a, b, c, d = box
        self.face([(a, c, n), (b, c, n), (b, d, n), (a, d, n)], colour, (0, 0, 1), **more)

    def box(self, box, n0, n1, colour, skip='k', glow=0):
        a, b, c, d = box
        s, y, n = self.o
        self.side.box(self.part, a + s, b + s, c + y, d + y, n0 + n, n1 + n, colour, skip=skip, glow=glow)

    def panel(self, box, n, colour, holes=(), r=.012):
        """A plate with holes whose edges are rounded: one slanting strip each, bright as a round one."""
        a, b, c, d = box
        for q in tiles(a + r, b - r, c + r, d - r, holes):
            self.flat(q, n, colour, even=True, dim=.94)
        outer, inner = [(a, c), (b, c), (b, d), (a, d)], [(a + r, c + r), (b - r, c + r), (b - r, d - r), (a + r, d - r)]
        for i, (x, y) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
            j = (i + 1) % 4
            self.face([(*outer[i], n - r), (*outer[j], n - r), (*inner[j], n), (*inner[i], n)], colour, (x, y, 1), normals=[(x, y, .3)] * 2 + [(0, 0, 1)] * 2)

    def recess(self, box, n, back, colour, floor=None):
        """The sides of a hole from the front to a back wall whose lower and upper edge lie at `back`; its slanting back too."""
        a, b, c, d = box
        lo, hi = back
        self.face([(a, c, n), (a, d, n), (a, d, hi), (a, c, lo)], colour, (1, 0, 0))
        self.face([(b, c, n), (b, d, n), (b, d, hi), (b, c, lo)], colour, (-1, 0, 0))
        self.face([(a, d, n), (b, d, n), (b, d, hi), (a, d, hi)], colour, (0, -1, 0))
        self.face([(a, c, n), (b, c, n), (b, c, lo), (a, c, lo)], floor or colour, (0, 1, 0))
        self.face([(a, c, lo), (b, c, lo), (b, d, hi), (a, d, hi)], colour, (0, .3, 1))

    def rim(self, box, n, wide, proud, colour):
        a, b, c, d = box
        for q in ((a - wide, b + wide, d, d + wide), (a - wide, b + wide, c - wide, c), (a - wide, a, c, d), (b, b + wide, c, d)):
            self.box(q, n, n + proud, colour, skip='k')

    def slot(self, box, n, frame=DARK, lip=None):
        self.box(box, n, n + .012, frame)
        a, b, c, d = box
        m = (c + d) / 2
        self.flat((a + .016, b - .016, m - .007, m + .009), n + .0145, BLACK)
        if lip:
            self.box((a + .012, b - .012, m - .02, m - .009), n + .012, n + .032, lip)


def arch(n=8):
    """The outline of the head from its lower left corner over the top to the lower right one: s, y, normal."""
    rise = CROWN - ENDS
    big = (WIDE ** 2 / 4 + rise ** 2) / (2 * rise)
    out, r = [(0, HEAD, -1, 0)], .045
    out += [(0, ENDS - r, -1, 0), (r * .3, ENDS - r * .25, -.72, .7)]
    for i in range(n + 1):
        s = r + (WIDE - 2 * r) * i / n
        x = s - WIDE / 2
        out.append((s, CROWN - big + math.sqrt(big ** 2 - x ** 2), x / big, 1))
    return out + [(WIDE - r * .3, ENDS - r * .25, .72, .7), (WIDE, ENDS - r, 1, 0), (WIDE, HEAD, 1, 0)]


def ticket_machine(part, screen, side, s, floor, seed=1):
    m, F = Stand(part, side, s, floor), DEEP
    # cabinet: sides with one seam and slits for air, a door frame round the front, a plinth that stands back
    m.box((0, WIDE, .19, HEAD), 0, F - .02, GREY, skip='ktbf')
    m.box((.012, WIDE - .012, 0, .19), 0, F - .015, PLINTH, skip='ktb')
    for x, k in ((0, -1), (WIDE, 1)):
        m.face([(x + k * .002, .2, .43), (x + k * .002, .2, .436), (x + k * .002, HEAD, .436), (x + k * .002, HEAD, .43)], DARK, (k, 0, 0))
        for i in range(5):
            y = 1.5 + i * .026
            m.face([(x + k * .002, y, .12), (x + k * .002, y, .32), (x + k * .002, y + .01, .32), (x + k * .002, y + .01, .12)], DARK, (k, 0, 0))
        a, b = (0, .045) if k < 0 else (WIDE - .045, WIDE)
        e, i = (a, a + .016) if k < 0 else (b, b - .016)
        m.face([(e, .19, F - .02), (e, HEAD, F - .02), (i, HEAD, F - .002), (i, .19, F - .002)], GREY, (k, 0, 1), normals=[(k, 0, .2)] * 2 + [(0, 0, 1)] * 2)
        m.flat((*((i, b) if k < 0 else (a, i)), .19, HEAD), F - .002, GREY)
    m.flat((.045, WIDE - .045, .19, HEAD), F - .19, BLACK)
    # what shows in the joints between the doors
    L, R = .05, .702
    for q in ((.045, WIDE - .045, SPLIT - .012, SPLIT + .012), (R - .012, R + .02, .19, HEAD), (.045, .066, .19, HEAD), (.888, WIDE - .045, .19, HEAD)):
        m.flat(q, F - .013, BLACK)
    # head: an arched red cap, behind it the grey lid of the cabinet
    line, r = arch(), .018
    small = [(a + (WIDE / 2 - a) * 2 * r / WIDE, max(HEAD, b - (r if b > HEAD + .02 else 0))) for a, b, *_ in line]
    lid = [(a, HEAD + (b - HEAD) * .985) for a, b, *_ in line]
    for i in range(len(line) - 1):
        p, q, to = line[i], line[i + 1], (line[i][2] + line[i + 1][2], line[i][3] + line[i + 1][3], 0)
        n0, n1 = (*p[2:], 0), (*q[2:], 0)
        m.face([(*p[:2], F - .13), (*q[:2], F - .13), (*q[:2], F + .012 - r), (*p[:2], F + .012 - r)], RED, to, normals=[n0, n1, n1, n0])
        m.face([(*p[:2], F + .012 - r), (*q[:2], F + .012 - r), (*small[i + 1], F + .012), (*small[i], F + .012)], RED, (*to[:2], 2), normals=[(*p[2:], .4), (*q[2:], .4), (0, 0, 1), (0, 0, 1)])
        m.face([(*lid[i], 0), (*lid[i + 1], 0), (*lid[i + 1], F - .13), (*lid[i], F - .13)], GREY, to, normals=[n0, n1, n1, n0])
    m.face([(*u, F + .012) for u in small], RED, (0, 0, 1))
    m.face([(0, HEAD, F - .02), (WIDE, HEAD, F - .02), (WIDE, HEAD, F + .012), (0, HEAD, F + .012)], RED, (0, -1, 0))
    m.box((.14, .63, 1.765, 1.86), F + .012, F + .017, DARK)
    m.flat((.147, .623, 1.772, 1.853), F + .019, 0xe9e7dd, glow=1.3)
    # red front in two doors; the column for cards stays grey
    hole, tray = (.098, .655, 1.22, 1.695), (.112, .642, .58, .765)
    m.panel((L, R, SPLIT + .004, HEAD - .004), F, RED, [hole])
    m.panel((L, R, .196, SPLIT - .004), F, RED, [tray])
    for c, d in ((SPLIT + .004, HEAD - .004), (.196, SPLIT - .004)):
        m.panel((R + .008, .9, c, d), F, GREY, r=.008)
    # the screen leans back in its recess
    lo, hi = F - .045, F - .17
    m.recess(hole, F, (lo, hi), DARK)
    m.rim(hole, F - .012, .012, .018, 0x3a3f42)
    k = (hi - lo) / (hole[3] - hole[2])
    for (a, b, c, d), out, colour, on, more in (((.150, .603, 1.262, 1.652), .004, BLACK, None, {}), ((.168, .585, 1.280, 1.634), .008, 0xffffff, screen, {'glow': 1.7, 'uv': [(0, 0), (1, 0), (1, 1), (0, 1)]})):
        m.face([(x, y, lo + (y - hole[2]) * k + out) for x, y in ((a, c), (b, c), (b, d), (a, d))], colour, (0, .3, 1), part=on, **more)
    # below it: slot for notes, mouth for cards with a lip, a blank label
    m.slot((.133, .40, .952, 1.005), F, lip=STEEL)
    m.flat((.47, .65, 1.168, 1.192), F + .003, 0xdedcd2)
    m.box((.485, .625, .998, 1.115), F, F + .014, DARK)
    m.flat((.505, .605, 1.03, 1.095), F + .016, BLACK)
    m.box((.512, .598, 1.03, 1.056), F + .016, F + .046, STEEL)
    m.slot((.488, .622, .935, .963), F)
    # tray: a deep hole with a steel floor, over it a flap of smoky plastic that hangs in from above
    m.recess(tray, F, (F - .15, F - .12), DARK, floor=0x6d7376)
    m.rim(tray, F - .01, .016, .024, 0x34393c)
    a, b, c, d = tray
    m.face([(a + .008, d - .004, F - .012), (b - .008, d - .004, F - .012), (b - .008, c + .075, F - .055), (a + .008, c + .075, F - .055)], 0x4b5357, (0, -.3, 1))
    m.box((a + .008, b - .008, c + .066, c + .078), F - .062, F - .046, STEEL)
    # column: locks, slot for coins, blank label, pad with keys, long label, slot below
    for y in (1.672, .872):
        m.face([(.852 + math.cos(q / 8 * math.tau) * .015, y + math.sin(q / 8 * math.tau) * .015, F + .004) for q in range(8)], STEEL, (0, 0, 1))
        m.flat((.850, .854, y - .008, y + .008), F + .006, BLACK)
    m.slot((.732, .872, 1.545, 1.612), F, lip=GALV)
    m.flat((.735, .869, 1.472, 1.53), F + .003, 0xdad5c4)
    m.box((.736, .868, 1.228, 1.41), F, F + .035, DARK)
    m.flat((.750, .834, 1.355, 1.395), F + .038, 0x9fb7a4, glow=.8)
    for i in range(12):
        x, y = .750 + i % 3 * .029, 1.328 - i // 3 * .026
        m.flat((x, x + .022, y - .018, y), F + .039, {9: 0xb03a30, 10: 0xc9a13a, 11: 0x3f8a4c}.get(i, 0xaeb3b5))
    m.box((.846, .860, 1.245, 1.395), F + .035, F + .047, BLACK)
    m.box((.790, .860, .975, 1.19), F, F + .004, STEEL)
    m.flat((.797, .853, .983, 1.182), F + .006, 0xe2ddca)
    m.slot((.745, .862, .655, .71), F, frame=0x3a3f42)
    wear(m, F, L, R, random.Random(seed))


def wear(m, F, L, R, rnd):
    """Chipped paint at the edges, scuffs of shoes on door and plinth, what is left of stickers."""
    for i in range(16):
        if i < 6:
            x, y, w, h = rnd.choice((L + .016, R - .026)) + rnd.uniform(-.003, .006), rnd.uniform(.25, 1.65), rnd.uniform(.004, .011), rnd.uniform(.012, .05)
        elif i < 11:
            x, y, w, h = rnd.uniform(L + .03, R - .08), rnd.uniform(.215, .5), rnd.uniform(.01, .05), rnd.uniform(.003, .009)
        else:
            x, y, w, h = rnd.uniform(.08, .44), rnd.uniform(.85, .92), rnd.uniform(.006, .02), rnd.uniform(.006, .016)
        j = [rnd.uniform(-.3, .3) for _ in range(6)]
        m.face([(x + j[0] * w, y + j[1] * h, F + .002), (x + w, y + j[2] * h, F + .002), (x + w + j[3] * w, y + h, F + .002), (x + j[4] * w, y + h * (1 + j[5]), F + .002)],
               rnd.choice((0xd9bdb4, 0x8a2422, 0xcfc8c0, 0x7d2422)), (0, 0, 1))
    for i in range(5):
        x, y = rnd.uniform(.05, .8), rnd.uniform(.03, .15)
        m.flat((x, x + rnd.uniform(.03, .1), y, y + rnd.uniform(.003, .008)), F - .012, rnd.choice((0x767b7d, 0x33373a)))


def ring(wide, deep, r, k=2):
    """Outline of a box with round corners, seen from above: s, n and where it looks to."""
    out = []
    for q, (x, z) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(k + 1):
            a = (q + i / k) * math.pi / 2
            out.append((x * (wide / 2 - r) + math.cos(a) * r, z * (deep / 2 - r) + math.sin(a) * r, math.cos(a), math.sin(a)))
    return out


def validator(part, side, s, n, floor, colour=0xdb6418, fine=True, seed=1):
    """A post that stamps tickets: a cast housing with round edges on a tube, a foot plate with four bolts; a mouth like a
    funnel at 1.18 m, where a hand comes to, a small display, two keys, the rest of a label. fine: from near."""
    m, rnd = Stand(part, side, s, floor, n), random.Random(seed)
    up = lambda y: m.at(0, y, -.01)  # noqa: E731
    if not fine:
        part.tube(up(0), up(.9), .045, .045, 6, 0x8a9194)
        m.box((-.115, .115, .87, 1.30), -.09, .09, colour, skip='')
        m.flat((-.088, .088, 1.07, 1.27), .092, 0x8f979b)
        return
    # foot plate with cut corners, bolts with washers, the weld round the tube
    e, c = .115, .022
    plate = [(e - c, e), (e, e - c), (e, c - e), (e - c, -e), (c - e, -e), (-e, c - e), (-e, e - c), (c - e, e)]
    m.face([(a, .012, b - .01) for a, b in plate], GALV, (0, 1, 0))
    for (a, b), (d, f) in zip(plate, plate[1:] + plate[:1]):
        m.face([(a, 0, b - .01), (d, 0, f - .01), (d, .012, f - .01), (a, .012, b - .01)], GALV, (a + d, 0, b + f))
    for x in (-.085, .085):
        for z in (-.095, .075):
            p = lambda y, x=x, z=z: m.at(x, y, z)  # noqa: E731
            part.tube(p(.012), p(.016), .019, .019, 8, STEEL, cap=True)
            part.tube(p(.016), p(.03), .0125, .0125, 6, GALV, cap=True)
            part.tube(p(.03), p(.04), .006, .006, 5, STEEL, cap=True)
    part.tube(up(.012), up(.024), .062, .052, 12, 0x7b8285)
    part.tube(up(.02), up(.87), .049, .049, 10, 0x8d9497)
    part.tube(up(.835), up(.866), .066, .066, 12, 0x6f767a, cap=True)
    # housing: outlines one above the other, the lower and upper edges round
    W, D, R = .232, .176, .026
    rows = [(.866, .020, -1), (.870, .008, -.7), (.884, 0, -.1), (1.268, 0, .1), (1.288, .006, .5), (1.298, .017, .9)]
    rings = []
    for y, off, tilt in rows:
        # it leans back a little towards the top
        lean = -(y - .866) * .035
        rings.append([(m_s, y, m_n + lean, nx, nz, tilt) for m_s, m_n, nx, nz in ring(W - 2 * off, D - 2 * off, max(.008, R - off * .6))])
    size = len(rings[0])
    for lo, hi in zip(rings, rings[1:]):
        for i in range(size):
            j = (i + 1) % size
            q = [lo[i], lo[j], hi[j], hi[i]]
            to = (lo[i][3] + lo[j][3], lo[i][5] + hi[i][5], lo[i][4] + lo[j][4])
            m.face([v[:3] for v in q], colour, to, normals=[(v[3], v[5], v[4]) for v in q])
    m.face([v[:3] for v in rings[-1]], colour, (0, 1, 0), normals=[(v[3] * .3, 1, v[4] * .3) for v in rings[-1]])
    m.face([v[:3] for v in rings[0]], 0x7a3a14, (0, -1, 0))
    # the joint between its two halves, a lock on the right side
    front = lambda y, o: D / 2 - (y - .866) * .035 + o  # noqa: E731
    for k in (-1, 1):
        x = k * (W / 2 + .0008)
        m.face([(x, .885, -.03), (x, .885, -.027), (x, 1.268, -.041), (x, 1.268, -.044)], 0x5e2a10, (k, 0, 0))
    m.face([(W / 2 + .002, 1.02 + math.cos(q / 8 * math.tau) * .011, .02 + math.sin(q / 8 * math.tau) * .011) for q in range(8)], STEEL, (1, 0, 0))
    # places on the front that leans
    f = lambda box, o, col, **more: m.face([(box[0], box[2], front(box[2], o)), (box[1], box[2], front(box[2], o)), (box[1], box[3], front(box[3], o)), (box[0], box[3], front(box[3], o))], col, (0, .04, 1), **more)  # noqa: E731

    def plate_(box, o, r, col):
        a, b, c, d = box
        f((a + r, b - r, c + r, d - r), o, col, even=True)
        outer, inner = [(a, c), (b, c), (b, d), (a, d)], [(a + r, c + r), (b - r, c + r), (b - r, d - r), (a + r, d - r)]
        for i, (x, y) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
            j = (i + 1) % 4
            m.face([(*outer[i], front(outer[i][1], .0005)), (*outer[j], front(outer[j][1], .0005)), (*inner[j], front(inner[j][1], o)), (*inner[i], front(inner[i][1], o))], col, (x, y, 1), normals=[(x, y, .4)] * 2 + [(x * .2, y * .2, 1)] * 2)
    plate_((-.086, .086, 1.045, 1.272), .006, .007, 0x949ca0)
    # the funnel: a cast collar, slanting inwards to a slot that is dark
    A, B = (-.066, .066, 1.196, 1.252), (-.047, .047, 1.219, 1.230)
    plate = [(A[0], A[2]), (A[1], A[2]), (A[1], A[3]), (A[0], A[3])]
    lip = [(A[0] + .008, A[2] + .008), (A[1] - .008, A[2] + .008), (A[1] - .008, A[3] - .008), (A[0] + .008, A[3] - .008)]
    slot = [(B[0], B[2]), (B[1], B[2]), (B[1], B[3]), (B[0], B[3])]
    for i, (x, y) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
        j = (i + 1) % 4
        P = lambda q, o: (*q, front(q[1], o))  # noqa: E731
        m.face([P(plate[i], .006), P(plate[j], .006), P(lip[j], .026), P(lip[i], .026)], 0x3b4144, (x, y, .5), normals=[(x, y, .1)] * 2 + [(x, y, 1)] * 2)
        # where every ticket rubs the paint is off, most of all below
        m.face([P(lip[i], .026), P(lip[j], .026), P(slot[j], .009), P(slot[i], .009)], 0xb9bec0 if i == 0 else 0x7f878a, (-x, -y, 1), even=True)
    f(B, .0095, BLACK, even=True)
    # scratches of tickets and coins that missed it
    for i in range(7):
        x, y, w = rnd.uniform(-.082, .045), rnd.choice((rnd.uniform(1.184, 1.194), rnd.uniform(1.254, 1.263))), rnd.uniform(.008, .034)
        f((x, x + w, y, y + .0014), .0066, rnd.choice((0xd9dddd, 0x5d6468)), even=True)
    # display behind a small pane, two keys
    plate_((-.066, .066, 1.122, 1.182), .010, .004, DARK)
    f((-.054, .054, 1.131, 1.173), .0105, 0x7f9277, glow=.8, even=True)
    for i in range(3):
        f((-.046, -.046 + (.07, .052, .083)[i], 1.160 - i * .012, 1.165 - i * .012), .0112, 0x2d3a2c, even=True)
    for x in (-.05, .014):
        plate_((x, x + .036, 1.066, 1.100), .013, .004, 0xdedfd9)
    # a field for a label: lines and a coloured edge, one corner gone
    y0, y1 = .955, 1.012
    m.face([(-.078, y0, front(y0, .0015)), (.062, y0, front(y0, .0015)), (.078, y0 + .019, front(y0 + .019, .0015)), (.078, y1, front(y1, .0015)), (-.078, y1, front(y1, .0015))], 0xe6e0cf, (0, 0, 1), even=True)
    f((-.078, .078, y1 - .012, y1), .0022, 0x3f6f9a, even=True)
    for i, w in enumerate((.12, .098, .108)):
        f((-.068, -.068 + w, y1 - .023 - i * .010, y1 - .020 - i * .010), .0022, 0x8b8a84, even=True)
    # worn paint: bare metal and primer round the mouth and at the edges, scratches of keys, scuffs of shoes at the tube
    for i in range(22):
        if i < 9:
            a = rnd.uniform(0, math.tau)
            x, y, w, h = math.cos(a) * .096 * rnd.uniform(.93, 1.02), 1.16 + math.sin(a) * .118, rnd.uniform(.003, .010), rnd.uniform(.004, .014)
        elif i < 15:
            x, y, w, h = rnd.choice((-.106, .098)), rnd.uniform(.89, 1.26), rnd.uniform(.002, .006), rnd.uniform(.01, .035)
        else:
            x, y, w, h = rnd.uniform(-.09, .06), rnd.uniform(.885, .945), rnd.uniform(.012, .04), rnd.uniform(.0012, .003)
        # only on the flat part of the front, not on the grey plate
        if x < -.09 or x + w > .09 or 1.04 < y < 1.275:
            continue
        j = [rnd.uniform(-.3, .3) for _ in range(5)]
        q = [(x + j[0] * w, y), (x + w, y + j[1] * h), (x + w * (1 + j[2]), y + h), (x + j[3] * w, y + h * (1 + j[4]))]
        m.face([(a, b, front(b, .001)) for a, b in q], rnd.choice((0xa9aeae, 0xe8b48e, 0x8f4416)), (0, 0, 1), even=True)

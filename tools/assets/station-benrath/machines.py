"""Kit for halls and platforms: a ticket machine as it stands at railway stations (red front with an arched head, light grey
cabinet, a screen that leans back in a dark recess, column for cards, tray with a flap) and a post that stamps tickets. Boards
and screen are blank fields: no word, no sign of a company.
Both stand on any wall-like frame that has `at(s, y, n)` and `dir(s, y, n)` (shell.py, Side): s along the wall to the right as
one looks at it, y up, n out of it.
  ticket_machine(part, screen, side, s, floor, seed)   .95 m wide from s on, .72 m deep, 1.92 m high; its screen goes to the
                                                       mesh `screen`, whose places in the picture are 0 ... 1 over the whole screen
  validator(part, side, s, n, floor)                   a post at s, n that looks along n"""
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


def validator(part, side, s, n, floor, colour=0xdb6418):
    """Round post on a plate with bolts, a box of 23 x 42 cm with a grey field, a small display, two keys and a mouth."""
    m = Stand(part, side, s, floor, n)
    m.box((-.12, .12, 0, .012), -.12, .12, GALV, skip='b')
    for x in (-.09, .09):
        for z in (-.09, .09):
            m.box((x - .012, x + .012, .012, .03), z - .012, z + .012, STEEL, skip='b')
    part.tube(m.at(0, .012, 0), m.at(0, 1.0, 0), .05, .05, 10, 0x8a9194)
    a, b, c, d, f = -.115, .115, .98, 1.40, .1
    m.box((a, b, c, d), -.1, f - .014, colour, skip='f')
    m.panel((a, b, c, d), f, colour, r=.014)
    m.box((-.09, .09, 1.165, 1.385), f, f + .006, 0x9aa1a4)
    m.slot((-.055, .055, 1.335, 1.368), f + .006, frame=0x6b7174)
    m.flat((-.06, .06, 1.255, 1.31), f + .009, 0x6f7f6a, glow=.7)
    for x in (-.05, .012):
        m.box((x, x + .038, 1.19, 1.23), f + .006, f + .012, 0xe4e4de)
    m.flat((-.07, .07, 1.07, 1.105), f + .003, 0xe9e2d4)

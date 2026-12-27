"""Upright walls with windows for the station building: a wall is a plane with holes; bricks go to a mesh of their own whose
places in the picture are metres (load.ts gives it the clinker of the houses)."""
import math

from kit import GLOW_MOST, V
from rooms import BASE, here

CREAM, REVEAL = 0xe3d59f, 0xc9bc8c
#: one unit of the stored picture place in metres of brickwork
METRES = 64


def tiles(x0, x1, y0, y1, holes):
    """The rectangle without its holes (x0, x1, y0, y1), as rectangles."""
    xs = sorted({x0, x1, *(min(x1, max(x0, v)) for h in holes for v in h[:2])})
    out = []
    for a, b in zip(xs, xs[1:]):
        if b - a < 1e-4:
            continue
        m, y = (a + b) / 2, y0
        for h in sorted((h for h in holes if h[0] < m < h[1]), key=lambda h: h[2]):
            if h[2] > y + 1e-4:
                out.append((a, b, y, min(y1, h[2])))
            y = max(y, h[3])
        if y1 > y + 1e-4:
            out.append((a, b, y, y1))
    return out


class Side:
    """One wall: s along it from p to q (x, z), y above the sea, n out of the wall."""

    def __init__(self, p, q, out):
        self.p, self.long = p, math.dist(p, q)
        self.d = ((q[0] - p[0]) / self.long, (q[1] - p[1]) / self.long)
        n = (self.d[1], -self.d[0])
        self.n = n if n[0] * out[0] + n[1] * out[1] > 0 else (-n[0], -n[1])
        self.out = self.dir(0, 0, 1)

    def xz(self, s, n=0):
        return self.p[0] + self.d[0] * s + self.n[0] * n, self.p[1] + self.d[1] * s + self.n[1] * n

    def at(self, s, y, n=0):
        x, z = self.xz(s, n)
        return here(x, y, z)

    def dir(self, s, y, n):
        return (self.d[0] * s + self.n[0] * n, y, -(self.d[1] * s + self.n[1] * n))

    def flat(self, part, box, n, colour, **more):
        a, b, c, d = box
        part.face([self.at(a, c, n), self.at(b, c, n), self.at(b, d, n), self.at(a, d, n)], colour, ('to', self.out), **more)

    def box(self, part, a, b, c, d, n0, n1, colour, glow=0, skip=''):
        """skip: f(ront) k (back) l r t b"""
        for key, pts, to in (('f', ((a, c, n1), (b, c, n1), (b, d, n1), (a, d, n1)), (0, 0, 1)), ('k', ((a, c, n0), (b, c, n0), (b, d, n0), (a, d, n0)), (0, 0, -1)),
                             ('l', ((a, c, n0), (a, c, n1), (a, d, n1), (a, d, n0)), (-1, 0, 0)), ('r', ((b, c, n0), (b, c, n1), (b, d, n1), (b, d, n0)), (1, 0, 0)),
                             ('t', ((a, d, n0), (b, d, n0), (b, d, n1), (a, d, n1)), (0, 1, 0)), ('b', ((a, c, n0), (b, c, n0), (b, c, n1), (a, c, n1)), (0, -1, 0))):
            if key not in skip:
                part.face([self.at(*q) for q in pts], colour, ('to', self.dir(*to)), glow=glow)

    def bricks(self, part, box, n, colour, eave, holes=(), dim=1.0):
        """Brickwork; its fourth colour part says how far below the eaves a point lies (streaks of rain)."""
        for a, b, c, d in tiles(*box, holes):
            pts = [(a, c), (b, c), (b, d), (a, d)]
            part.face([self.at(s, y, n) for s, y in pts], colour, ('to', self.out), dim=dim, uv=[((s + 1) / METRES, (y - 38) / METRES) for s, y in pts],
                      glow=[min(1, max(0, (eave - y) / 20)) * GLOW_MOST for _, y in pts])

    def reveal(self, part, hole, deep, colour):
        """The four sides of a hole, `deep` into the wall."""
        a, b, c, d = hole
        for p, q, to in (((a, c), (b, c), (0, 1, 0)), ((a, d), (b, d), (0, -1, 0)), ((a, c), (a, d), (1, 0, 0)), ((b, c), (b, d), (-1, 0, 0))):
            part.face([self.at(*p, 0), self.at(*q, 0), self.at(*q, -deep), self.at(*p, -deep)], colour, ('to', self.dir(*to)))

    def frame(self, part, hole, wide, proud, colour, foot=True):
        a, b, c, d = hole
        for box in ((a - wide, a, c, d), (b, b + wide, c, d), (a - wide, b + wide, d, d + wide), *([(a - wide, b + wide, c - wide, c)] if foot else [])):
            self.box(part, *box, 0, proud, colour, skip='k')

    def window(self, part, glass, hole, light, bars=(2, 3), grid=False, wide=.15, colour=CREAM):
        """Frame, reveal, bars and a pane of the houses' window glass; light = colour of its room at night."""
        a, b, c, d = hole
        self.frame(part, hole, wide, .05, colour)
        self.reveal(part, hole, .16, REVEAL)
        glass.face([self.at(a, c, -.16), self.at(b, c, -.16), self.at(b, d, -.16), self.at(a, d, -.16)], light, ('to', self.out), uv=[(0, 0), (1, 0), (1, 1), (0, 1)], glow=GLOW_MOST)
        f = .06
        for box in ((a, a + f, c, d), (b - f, b, c, d), (a + f, b - f, c, c + f), (a + f, b - f, d - f, d)):
            self.box(part, *box, -.16, -.1, colour, skip='k')
        for i in range(1, bars[0]):
            s = a + (b - a) * i / bars[0]
            self.box(part, s - .03, s + .03, c + f, d - f, -.16, -.11, colour, skip='ktb')
        for i in range(1, bars[1]):
            y = c + (d - c) * i / bars[1]
            self.box(part, a + f, b - f, y - .015, y + .015, -.16, -.125, colour, skip='klr')
        if grid:
            for y in (c + .25, d - .25):
                self.box(part, a - .1, b + .1, y - .015, y + .015, .09, .115, 0xd8d8d2, skip='')
            n = round((b - a) / .13)
            for i in range(n + 1):
                s = a + (b - a) * i / n
                self.box(part, s - .008, s + .008, c - .05, d + .05, .1, .116, 0xd8d8d2, skip='tb')


def flat_roof(part, ring, y, colour, up=True):
    """A flat polygon at height y, cut into triangles."""
    from mathutils.geometry import tessellate_polygon
    pts = [V((x, z, 0)) for x, z in ring]
    for t in tessellate_polygon([pts]):
        part.face([here(ring[i][0], y, ring[i][1]) for i in t], colour, ('to', (0, 1 if up else -1, 0)))


def grown(ring, by):
    """The outline moved outwards by so much (corners mitred)."""
    n = len(ring)
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    k = by if area > 0 else -by
    out = []
    for i in range(n):
        a, b, c = ring[i - 1], ring[i], ring[(i + 1) % n]
        u = [((q[0] - p[0]) / math.dist(p, q), (q[1] - p[1]) / math.dist(p, q)) for p, q in ((a, b), (b, c))]
        m = [(v[1], -v[0]) for v in u]
        s = (m[0][0] + m[1][0], m[0][1] + m[1][1])
        f = k / max(.35, (s[0] ** 2 + s[1] ** 2) / 2)
        out.append((b[0] + s[0] * f, b[1] + s[1] * f))
    return out

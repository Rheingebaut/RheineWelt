"""The two platform canopies of Benrath: wings that rise to both edges over one middle row of riveted steel columns; where the
stairs lie in the middle, a pair of columns stands beside them. Pale boards on battens, dark beams, glass screens.
  blender -b --python tools/assets/station-benrath/canopy.py"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import FIT, GALV, PLATFORMS, STEEL, Part, V, cell, save, top  # noqa: E402

BOARD, BATTEN, SHEET, FASCIA = 0xf0f2f8, 0xbab8b2, 0x6c7072, 0xb4b8b9
LAMP, STRIPE, FRAME, SEAT = 0xfff4dc, 0xc3d2cd, 0x444c53, 0x59636a
#: height of the boards over the platform in the middle and at the edge
LOW, HIGH = 3.45, 4.02
#: metres between two battens
STEP = .72
#: the dark beams along the platform, as shares of a wing
BEAMS = (.07, .36, .66, .955)


class Roof:
    def __init__(self, p, fit):
        self.p, self.fit = p, fit
        self.t0, self.l0, self.r0, self.t1, self.l1, self.r1 = fit['canopy']

    def ends(self, t):
        f = (t - self.t0) / (self.t1 - self.t0)
        return self.l0 + (self.l1 - self.l0) * f, self.r0 + (self.r1 - self.r0) * f

    def mid(self, t):
        a, b = self.ends(t)
        return (a + b) / 2

    def at(self, t, d, up=0.0):
        """d = -1 … 1: from the left edge over the middle to the right one."""
        a, b = self.ends(t)
        return (self.mid(t) + d * (b - a) / 2, top(self.p, t) + LOW + (HIGH - LOW) * abs(d) + up, t)

    def height(self, t, u):
        a, b = self.ends(t)
        return top(self.p, t) + LOW + (HIGH - LOW) * min(1, abs(u - self.mid(t)) / ((b - a) / 2))


def lamps(fit):
    """t and share of the wing of every hanging lamp."""
    return [(f[0], d) for f in fit['frames'] for d in (-.52, .52)]


def boards(part, r):
    n = round((r.t1 - r.t0) / STEP)
    step = (r.t1 - r.t0) / n
    glows = [V(r.at(t, d)) for t, d in lamps(r.fit)]

    def lit(q):
        return .5 * max(math.exp(-(V(q) - g).length / 1.3) for g in glows)
    cuts = [0, *BEAMS, 1]
    for s in (-1, 1):
        for i in range(n):
            a, b = r.t0 + i * step, r.t0 + (i + 1) * step
            tone = part.rnd.uniform(.86, 1.06)
            name = f'boards{part.rnd.randrange(2)}'
            flip = part.rnd.random() < .5
            for k in range(len(cuts) - 1):
                c, d = cuts[k] * s, cuts[k + 1] * s
                q = [r.at(a, c), r.at(a, d), r.at(b, d), r.at(b, c)]
                x = [(1 - cuts[k + j]) if flip else cuts[k + j] for j in (0, 1)]
                part.face(q, BOARD, ('to', (0, -1, 0)), uv=[cell(name, x[0], 0), cell(name, x[1], 0), cell(name, x[1], 1), cell(name, x[0], 1)], glow=[lit(v) for v in q], dim=tone)
            if i:
                part.beam(r.at(a, 0, -.045), r.at(a, s * .985, -.045), .07, .09, BATTEN, skip='tse', glow=.04)
        for d in BEAMS:
            deep = .2 if d > .1 else .24
            part.beam(r.at(r.t0 + .05, d * s, -.09 - deep / 2), r.at(r.t1 - .05, d * s, -.09 - deep / 2), .11, deep, STEEL, skip='t')
        # tie rods, one across each bay
        f = [q[0] for q in r.fit['frames']]
        for i, (a, b) in enumerate(zip(f, f[1:])):
            c, d = (.12, .9) if i % 2 else (.9, .12)
            part.tube(r.at(a + .15, c * s, -.3), r.at(b - .15, d * s, -.3), .012, .012, 4, STEEL)


def skin(part, r, seams=True):
    """Roof sheet with its seams, and the pale edge."""
    up = .13
    n = max(1, round((r.t1 - r.t0) / 4.3))
    for s in (-1, 1):
        for i in range(n):
            a, b = [r.t0 + (r.t1 - r.t0) * (i + k) / n for k in (0, 1)]
            part.face([r.at(a, 0, up), r.at(a, s, up), r.at(b, s, up), r.at(b, 0, up)], SHEET, ('to', (0, 1, 0)), dim=part.rnd.uniform(.92, 1.06))
        if seams:
            m = round((r.t1 - r.t0) / 1.2)
            for i in range(1, m):
                t = r.t0 + (r.t1 - r.t0) * i / m
                part.beam(r.at(t, s * .03, up + .02), r.at(t, s, up + .02), .035, .04, SHEET, skip='bse')
        a, b = r.at(r.t0, s), r.at(r.t1, s)
        for off, low, high, colour in ((.02, -.05, .2, FASCIA), (0, -.16, -.05, STEEL)):
            q = [(a[0] + s * off, a[1] + low, a[2]), (b[0] + s * off, b[1] + low, b[2]), (b[0] + s * off, b[1] + high, b[2]), (a[0] + s * off, a[1] + high, a[2])]
            part.face(q, colour, ('to', (s, 0, 0)))
            if colour == FASCIA:
                c, d = (a[0] - s * .1, a[1] + high, a[2]), (b[0] - s * .1, b[1] + high, b[2])
                part.face([q[2], q[3], c, d], colour, ('to', (0, 1, 0)))
                part.face([c, d, (d[0], b[1] + .12, d[2]), (c[0], a[1] + .12, c[2])], colour, ('to', (-s, 0, 0)))
        for t, out in ((r.t0, -1), (r.t1, 1)):
            part.face([r.at(t, 0, -.2), r.at(t, s, -.2), r.at(t, s, .2), r.at(t, 0, .2)], FASCIA, ('to', (0, 0, out)))
            part.face([r.at(t - out * .03, 0, -.2), r.at(t - out * .03, s, -.2), r.at(t - out * .03, s, 0), r.at(t - out * .03, 0, 0)], STEEL, ('to', (0, 0, -out)))
    part.tube(r.at(r.t0, 0, up), r.at(r.t1, 0, up), .06, .06, 5, FASCIA)


def frame(part, r, t, columns):
    """Columns and the girder over them, which bends down into each column in a quarter round."""
    ground = top(r.p, t)
    mid = r.mid(t)
    a, b = r.ends(t)
    us = columns or [mid]
    half, reach = .13, .62

    def under(u):
        return r.height(t, u) - .1

    def low(u):
        d = abs(u - mid) / ((b - a) / 2)
        inner = len(us) > 1 and us[0] < u < us[1]
        y = under(u) - (.4 if inner else .4 - .24 * max(0, d - .1) / .9)
        s = min(max(0, abs(u - c) - half) for c in us)
        if s < reach:
            y -= reach - math.sqrt(reach ** 2 - (reach - s) ** 2)
        return y
    stops = {a + .12, b - .12, mid}
    for c in us:
        stops |= {c, *(c + s * (half + reach * k) for s in (-1, 1) for k in (0, .06, .2, .42, .7, 1))}
    stops = sorted(x for x in stops if a + .1 < x < b - .1)
    for x, y in zip(stops, stops[1:]):
        if y - x < .004:
            continue
        lx, ly = low(x), low(y)
        for s in (-1, 1):
            part.face([(x, lx, t + s * .02), (y, ly, t + s * .02), (y, under(y), t + s * .02), (x, under(x), t + s * .02)], STEEL, ('to', (0, 0, s)))
        if any(abs((x + y) / 2 - c) < half for c in us):
            continue
        part.beam((x, lx, t), (y, ly, t), .2, .035, STEEL, skip='se')
        part.beam((x, under(x) - .02, t), (y, under(y) - .02, t), .2, .035, STEEL, skip='tse')
    for u in (stops[0], stops[-1]):
        part.beam((u, low(u), t), (u, under(u), t), .2, .03, STEEL, up=(1, 0, 0), skip='se')
    for c in us:
        h = under(c)
        for s in (-1, 1):
            part.beam((c + s * half, ground, t), (c + s * half, h - .02, t), .22, .03, STEEL, up=(1, 0, 0), skip='se')
        part.beam((c, ground, t), (c, h, t), .03, half * 2, STEEL, up=(1, 0, 0), skip='setb')
        part.box((c, ground + .02, t), (.46, .04, .4), STEEL, skip='b')
        for k in range(12):
            y = ground + .25 + k * .235
            for s in (-1, 1):
                for z in (-.07, .07):
                    x = c + s * (half + .015)
                    ring = [(x, y + m, t + z + n) for m, n in ((-.016, -.016), (.016, -.016), (.016, .016), (-.016, .016))]
                    for m in range(4):
                        part.face([ring[m], ring[(m + 1) % 4], (x + s * .012, y, t + z)], STEEL, ('to', (s, 0, 0)))


def lighting(part, r):
    for t, d in lamps(r.fit):
        u, y, _ = r.at(t, d, -.12)
        part.tube((u, y, t + .16), (u, y - .62, t + .16), .012, .012, 4, GALV)
        part.tube((u, y - .7, t + .16), (u, y - .6, t + .16), .06, .03, 8, STEEL)
        part.ball((u, y - .79, t + .16), .11, 10, 6, LAMP, glow=3.2)
    f = [q[0] for q in r.fit['frames']]
    for i, (a, b) in enumerate(zip(f, f[1:])):
        for s in (-1, 1):
            m = (a + b) / 2 + (.9 if i % 2 else -.9) * s
            u, y, _ = r.at(m, .8 * s, -.16)
            part.box((u, y, m), (.16, .06, 1.5), FASCIA, skip='b')
            part.box((u, y - .05, m), (.07, .05, 1.42), LAMP, glow=2.4)


def screen(part, r, a, b):
    """A spine along the platform and cross walls, open to both tracks: frames with striped glass, seats on both sides."""
    high = 2.25

    def pane(p, q):
        p, q = V(p), V(q)
        ground = top(r.p, p.z)
        for e in (p, q):
            part.box((e.x, ground + high / 2, e.z), (.07, high, .07), FRAME, skip='b')
        for y in (.14, high - .03):
            part.beam(p + V((0, ground + y, 0)), q + V((0, ground + y, 0)), .05, .06, FRAME, skip='se')
        n = 22
        side = (q - p).cross(V((0, 1, 0))).normalized()
        for k in range(n):
            y = ground + .24 + k * (high - .36) / n
            c = [p + V((0, y, 0)), q + V((0, y, 0)), q + V((0, y + .052, 0)), p + V((0, y + .052, 0))]
            for s in (-1, 1):
                part.face([v + side * s * .004 for v in c], STRIPE, ('to', side * s), glow=.05)
    m = (a + b) / 2
    u = r.mid(m)
    for t0, t1 in ((a, m), (m, b)):
        pane((u, 0, t0 + .04), (u, 0, t1 - .04))
    for t in (a, m, b):
        for s in (-1, 1):
            pane((u + s * .07, 0, t), (u + s * 1.35, 0, t))
    ground = top(r.p, m)
    for t0, t1 in ((a, m), (m, b)):
        for s in (-1, 1):
            part.beam((u + s * .42, ground + .4, t0 + .15), (u + s * .42, ground + .4, t1 - .15), .05, .05, FRAME)
            for k in range(3):
                t = t0 + (t1 - t0) * (k + .5) / 3
                part.box((u + s * .44, ground + .45, t), (.42, .03, .5), SEAT)
                part.beam((u + s * .22, ground + .47, t), (u + s * .15, ground + .86, t), .5, .025, SEAT, up=(1, 0, 0))
            for t in (t0 + .35, t1 - .35):
                part.box((u + s * .42, ground + .19, t), (.05, .38, .05), FRAME, skip='tb')


def far(name, r):
    part = Part(name)
    for s in (-1, 1):
        part.face([r.at(r.t0, 0, -.1), r.at(r.t0, s, -.1), r.at(r.t1, s, -.1), r.at(r.t1, 0, -.1)], BATTEN, ('to', (0, -1, 0)), dim=.5, glow=.1)
    skin(part, r, seams=False)
    for t, *columns in r.fit['frames']:
        ground, c = top(r.p, t), r.mid(t)
        for u in columns or [c]:
            part.beam((u, ground, t), (u, r.height(t, u), t), .22, .24, STEEL, up=(1, 0, 0), skip='se')
        for e in r.ends(t):
            part.beam((c, r.height(t, c) - .3, t), (e, r.height(t, e) - .2, t), .1, .28, STEEL, skip='tse')
    return part


if __name__ == '__main__':
    parts = []
    for key, fit in FIT.items():
        roof = Roof(PLATFORMS[key], fit)
        near = Part(f"near{fit['name']}")
        boards(near, roof)
        skin(near, roof)
        for t, *columns in fit['frames']:
            frame(near, roof, t, columns)
        lighting(near, roof)
        for a, b in fit['screens']:
            screen(near, roof, a, b)
        parts += [near.shade(least=.62), far(f"far{fit['name']}", roof)]
    save('canopy.glb', parts)

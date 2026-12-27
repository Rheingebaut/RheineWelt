"""The housings of the two lifts on the platforms of Benrath. `lift.kind` in benrath.json chooses the shape: `concrete` = pale
concrete, folded, wider at the foot, with a glass door and a slanting window on both sides; `glass` = a steel frame with panes.
  blender -b --python tools/assets/station-benrath/lifts.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import FIT, PLATFORMS, Part, V, cell, save, top  # noqa: E402

CONCRETE, INOX, GLASS, PANE, SIGN, DARK = 0xbab6ab, 0x8c8f8b, 0x2b403c, 0x8aa39f, 0x1b2c63, 0x23282b
HIGH = 3.3
#: corners from the front left (door side, seen from it) round: foot, fold, top, as x, height, z from the middle of the lift
FOOT = ((-1.72, 0, -1.52), (1.5, 0, -1.62), (1.76, 0, 1.6), (-1.6, 0, 1.55))
FOLD = ((-1.42, .95, -1.44), (1.44, .42, -1.54), (1.45, .85, 1.38), (-1.38, .8, 1.36))
TOP = ((-1.36, HIGH, -1.38), (1.5, HIGH, -1.5), (1.4, HIGH, 1.3), (-1.32, HIGH, 1.3))
DOOR = (-.68, .68, 2.2)


def mix(a, b, f):
    return tuple(p + (q - p) * f for p, q in zip(a, b))


def leaves(face, z, high):
    """Frame and two panes of a door at depth z."""
    a, b = DOOR[0], DOOR[1]
    face([(a, 0, z), (b, 0, z), (b, high, z), (a, high, z)], INOX, (0, 0, -1))
    for s in (-1, 1):
        x0, x1 = (a + .08, -.035) if s < 0 else (.035, b - .08)
        q = [(x0, .1, z - .012), (x1, .1, z - .012), (x1, high - .08, z - .012), (x0, high - .08, z - .012)]
        face(q, GLASS, (0, 0, -1), glow=[.12, .12, .34, .34])
        face([(x0, 1.0, z - .02), (x1, 1.0, z - .02), (x1, 1.03, z - .02), (x0, 1.03, z - .02)], INOX, (0, 0, -1))


def concrete(put, face):
    def skin(pts, out, flat):
        k = 0 if flat == 'x' else 2
        face(pts, CONCRETE, out, uv=[cell('concrete', min(1, max(0, (q[k] + 1.8) / 3.6)), min(1, q[1] / HIGH)) for q in pts])
    # sides and back, folded: flat triangles
    for i, j, out, flat in ((1, 2, (1, 0, 0), 'z'), (2, 3, (0, 0, 1), 'x'), (3, 0, (-1, 0, 0), 'z')):
        for low, up in ((FOOT, FOLD), (FOLD, TOP)):
            skin([low[i], low[j], up[j]], out, flat)
            skin([low[i], up[j], up[i]], out, flat)
    # the front, round its door
    rows = []
    for h in (0, None, DOOR[2], HIGH):
        ends = []
        for i in (0, 1):
            if h is None:
                ends.append(FOLD[i])
            elif h == 0 or h == HIGH:
                ends.append((FOOT if h == 0 else TOP)[i])
            else:
                ends.append(mix(FOLD[i], TOP[i], (h - FOLD[i][1]) / (HIGH - FOLD[i][1])))
        a, b = ends
        rows.append([a, *(mix(a, b, (x - a[0]) / (b[0] - a[0])) for x in DOOR[:2]), b])
    out = (0, 0, -1)
    for low, up in zip(rows, rows[1:]):
        for k in (0, 1, 2):
            if k == 1 and up is not rows[3]:
                continue
            skin([low[k], low[k + 1], up[k + 1]], out, 'x')
            skin([low[k], up[k + 1], up[k]], out, 'x')
    back = -1.2
    for low, up in ((rows[0], rows[1]), (rows[1], rows[2])):
        for k, s in ((1, 1), (2, -1)):
            face([low[k], up[k], (up[k][0], up[k][1], back), (low[k][0], low[k][1], back)], CONCRETE, (s, 0, 0), dim=.8)
    a, b = rows[2][1:3]
    face([a, b, (b[0], b[1], back), (a[0], a[1], back)], CONCRETE, (0, -1, 0), dim=.7)
    leaves(face, back, DOOR[2])
    face(TOP, CONCRETE, (0, 1, 0), dim=.8)
    # a tall window that leans, on both sides
    for i, j, s in ((1, 2, 1), (0, 3, -1)):
        def on(f, h, off):
            low, up = mix(FOLD[i], FOLD[j], f), mix(TOP[i], TOP[j], f)
            x, y, z = mix(low, up, (h - low[1]) / (HIGH - low[1]))
            return (x + s * off, y, z)
        shape = ((.4, .98), (.62, 1.2), (.72, 2.72), (.47, 2.8))
        inner = ((.425, 1.1), (.595, 1.27), (.69, 2.64), (.49, 2.71))
        face([on(f, h, .03) for f, h in shape], INOX, (s, 0, 0))
        for m in range(4):
            n = (m + 1) % 4
            p, q = on(*shape[m], .03), on(*shape[n], .03)
            edge = V(q) - V(p)
            mid = V(on(.55, 1.95, .03))
            away = (V(p) + V(q)) / 2 - mid
            face([p, q, on(*shape[n], -.03), on(*shape[m], -.03)], INOX, tuple(away - edge * (away.dot(edge) / edge.dot(edge))))
        face([on(f, h, .036) for f, h in inner], GLASS, (s, 0, 0), glow=[.12, .12, .34, .34])


def glass(put, face):
    w = 1.2
    for x in (-w, w):
        for z in (-w, w):
            put.box((x, HIGH / 2, z), (.12, HIGH, .12), INOX, skip='b')
    for y in (.08, 2.3, HIGH - .06):
        for s in (-1, 1):
            put.beam((s * w, y, -w), (s * w, y, w), .08, .1, INOX, skip='se')
            put.beam((-w, y, s * w), (w, y, s * w), .08, .1, INOX, skip='se')
    for s in (-1, 1):
        face([(s * w, 0, -w), (s * w, 0, w), (s * w, HIGH, w), (s * w, HIGH, -w)], PANE, (s, 0, 0), glow=.3)
    face([(-w, 0, w), (w, 0, w), (w, HIGH, w), (-w, HIGH, w)], PANE, (0, 0, 1), glow=.3)
    face([(-w, 0, -w), (w, 0, -w), (w, HIGH, -w), (-w, HIGH, -w)], PANE, (0, 0, -1), glow=.3)
    leaves(face, -w - .05, 2.2)
    face([(-w, HIGH, -w), (w, HIGH, -w), (w, HIGH, w), (-w, HIGH, w)], INOX, (0, 1, 0))


class Local:
    """Pieces round the middle of the lift: x to the right, z along the platform."""

    def __init__(self, part, mid):
        self.part, self.mid = part, V(mid)

    def face(self, pts, colour, out, **more):
        self.part.face([V(q) + self.mid for q in pts], colour, ('to', out), **more)

    def box(self, m, *more, **named):
        self.part.box(V(m) + self.mid, *more, **named)

    def beam(self, a, b, *more, **named):
        self.part.beam(V(a) + self.mid, V(b) + self.mid, *more, **named)

    def tube(self, a, b, *more, **named):
        self.part.tube(V(a) + self.mid, V(b) + self.mid, *more, **named)


if __name__ == '__main__':
    parts = []
    for key, fit in FIT.items():
        lift = fit['lift']
        mid = (lift['u'], top(PLATFORMS[key], lift['t']), lift['t'])
        near, far = Part(f"near{fit['name']}"), Part(f"far{fit['name']}")
        it = Local(near, mid)
        (concrete if lift['kind'] == 'concrete' else glass)(it, it.face)
        # a sign without a word, and the pillar with the button
        it.box((0, 2.72, -1.78), (1.9, .56, .07), SIGN, glow=.12)
        for x in (-.62, .62):
            it.tube((x, 3.0, -1.78), (x, 3.42, -1.78), .022, .022, 6, INOX)
        it.tube((-1.25, 0, -2.05), (-1.25, 1.08, -2.05), .075, .075, 12, INOX, cap=True)
        it.box((-1.25, .98, -2.128), (.07, .07, .012), DARK)
        a = Local(far, mid)
        colour = CONCRETE if lift['kind'] == 'concrete' else PANE
        for i, out in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
            j = (i + 1) % 4
            a.face([FOOT[i], FOOT[j], TOP[j], TOP[i]], colour, out)
        a.face([(-.6, 0, -1.6), (.6, 0, -1.6), (.6, 2.1, -1.6), (-.6, 2.1, -1.6)], GLASS, (0, 0, -1), glow=.4)
        parts += [near.shade(reach=1.1, least=.5), far]
    save('lifts.glb', parts)

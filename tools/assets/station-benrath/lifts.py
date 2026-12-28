"""The housings of the two lifts on the platforms of Benrath. `lift.kind` in benrath.json chooses the shape: `concrete` = pale
concrete, folded, wider at the foot, with a glass door and a slanting window on both sides; `glass` = a steel frame with panes.
Both have a cabin or a shaft inside; the panes are a mesh of their own (`pane34`, `pane12`), see-through in the game.
  blender -b --python tools/assets/station-benrath/lifts.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import FIT, GLOW_MOST, PLATFORMS, Part, V, cell, save, top  # noqa: E402

CONCRETE, INOX, SIGN, DARK, SEAL = 0xbab6ab, 0x8c8f8b, 0x1b2c63, 0x23282b, 0x111514
#: from afar: what one sees of glass and shaft together
GLASS, PANE = 0x2b403c, 0x5d706c
#: tint and cover of the panes: deep green on the concrete housing, almost clear on the steel one
DEEP, CLEAR = (0x12523f, .4), (0x2f6a5a, .2)
#: walls and lamp of a cabin; the lamp of the game's night is warm, this blue makes it white
CABIN, LAMP = 0x7f9b9e, 0x9cc6ff
HIGH = 3.3
#: corners from the front left (door side, seen from it) round: foot, fold, top, as x, height, z from the middle of the lift
FOOT = ((-1.72, 0, -1.52), (1.5, 0, -1.62), (1.76, 0, 1.6), (-1.6, 0, 1.55))
FOLD = ((-1.42, .95, -1.44), (1.44, .42, -1.54), (1.45, .85, 1.38), (-1.38, .8, 1.36))
TOP = ((-1.36, HIGH, -1.38), (1.5, HIGH, -1.5), (1.4, HIGH, 1.3), (-1.32, HIGH, 1.3))
DOOR = (-.68, .68, 2.2)


def mix(a, b, f):
    return tuple(p + (q - p) * f for p, q in zip(a, b))


def pane(clear, pts, out, kind, both=True):
    """A pane; seen from within too. The fourth part of its colour is how much it covers."""
    tint, cover = kind
    clear.face(pts, tint, out, glow=cover * GLOW_MOST)


def leaves(put, clear, x0, x1, z, high, kind):
    """A sliding door of two leaves at depth z: frame, two panes with their seals, the gap between them."""
    face = put.face
    for x in (x0 + .035, x1 - .035):
        put.box((x, high / 2, z), (.07, high, .09), INOX, skip='b')
    put.box(((x0 + x1) / 2, high - .035, z), (x1 - x0 - .14, .07, .09), INOX)
    put.box(((x0 + x1) / 2, .012, z - .02), (x1 - x0, .024, .16), INOX, skip='b')
    m = (x0 + x1) / 2
    for a, b, depth in ((x0 + .07, m - .004, z), (m + .004, x1 - .07, z)):
        for x in (a + .022, b - .022):
            put.box((x, high / 2, depth), (.044, high - .1, .04), INOX, skip='tb')
        for y, h in ((.075, .11), (high - .1, .06)):
            put.box(((a + b) / 2, y, depth), (b - a - .088, h, .04), INOX, skip='lr')
        q = [(a + .044, .13, depth - .008), (b - .044, .13, depth - .008), (b - .044, high - .13, depth - .008), (a + .044, high - .13, depth - .008)]
        pane(clear, q, (0, 0, -1), kind)
        # marks at the height of the eye, so that nobody walks into it
        for y in (1.02, 1.5):
            face([(a + .06, y, depth - .014), (b - .06, y, depth - .014), (b - .06, y + .022, depth - .014), (a + .06, y + .022, depth - .014)], 0xc9cfcc, (0, 0, -1))
    face([(m - .004, .02, z - .005), (m + .004, .02, z - .005), (m + .004, high - .07, z - .005), (m - .004, high - .07, z - .005)], SEAL, (0, 0, -1))


def cabin(put, x0, x1, z0, z1, high, back):
    """The cabin behind the door, open to the front: walls of brushed steel with joints, rail, buttons, lamps. back: colour of its rear wall."""
    face = put.face
    walls = [([(x0, 0, z1), (x1, 0, z1)], (0, 0, -1), back), ([(x0, 0, z0), (x0, 0, z1)], (1, 0, 0), CABIN), ([(x1, 0, z0), (x1, 0, z1)], (-1, 0, 0), CABIN)]
    for (a, b), out, colour in walls:
        n = 3
        for k in range(n):
            p, q = mix(a, b, k / n + .006), mix(a, b, (k + 1) / n - .006)
            face([p, q, (q[0], high, q[2]), (p[0], high, p[2])], colour, out, glow=[.3, .3, .95, .95], dim=(.9, 1, .84)[k])
        o = V(out) * -.004
        face([tuple(V(a) + o), tuple(V(b) + o), tuple(V((b[0], high, b[2])) + o), tuple(V((a[0], high, a[2])) + o)], SEAL, out)
    face([(x0, .015, z0), (x1, .015, z0), (x1, .015, z1), (x0, .015, z1)], 0x3b3f40, (0, 1, 0), glow=.10)
    face([(x0, high, z0), (x1, high, z0), (x1, high, z1), (x0, high, z1)], 0xb9bdbb, (0, -1, 0), glow=.3)
    for x in (x0 + .22, x1 - .22):
        face([(x - .05, high - .01, z0 + .15), (x + .05, high - .01, z0 + .15), (x + .05, high - .01, z1 - .15), (x - .05, high - .01, z1 - .15)], LAMP, (0, -1, 0), glow=5)
    put.tube((x0 + .1, .92, z1 - .07), (x1 - .1, .92, z1 - .07), .02, .02, 8, 0xb4b8b6, glow=.12)
    put.box((x1 - .015, 1.12, (z0 + z1) / 2 - .1), (.03, .8, .22), 0xa9adab, glow=.12)
    for k in range(3):
        put.box((x1 - .034, .95 + k * .13, (z0 + z1) / 2 - .1), (.012, .05, .05), LAMP if k == 1 else DARK, glow=2.5 if k == 1 else 0)


def concrete(put, clear):
    face = put.face
    def skin(pts, out, flat):
        k = 0 if flat == 'x' else 2
        face(pts, CONCRETE, out, uv=[cell('concrete', min(1, max(0, (q[k] + 1.8) / 3.6)), min(1, q[1] / HIGH)) for q in pts])
    # sides and back, folded: flat triangles
    for i, j, out, flat in ((1, 2, (1, 0, 0), 'z'), (2, 3, (0, 0, 1), 'x'), (3, 0, (-1, 0, 0), 'z')):
        for low, up in ((FOOT, FOLD), (FOLD, TOP)):
            if low is FOLD and flat == 'z':
                continue  # the window is there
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
    leaves(put, clear, DOOR[0], DOOR[1], back, DOOR[2], DEEP)
    cabin(put, -.62, .62, back + .12, 1.0, 2.14, 0x6f9c90)
    face(TOP, CONCRETE, (0, 1, 0), dim=.8)
    # a tall window that leans, on both sides, and the shaft behind it
    for i, j, s in ((1, 2, 1), (0, 3, -1)):
        def on(f, h, off):
            low, up = mix(FOLD[i], FOLD[j], f), mix(TOP[i], TOP[j], f)
            x, y, z = mix(low, up, (h - low[1]) / (HIGH - low[1]))
            return (x + s * off, y, z)
        out = (s, 0, 0)
        shape = ((.4, .98), (.62, 1.2), (.72, 2.72), (.47, 2.8))
        inner = ((.425, 1.1), (.595, 1.27), (.69, 2.64), (.49, 2.71))
        ring = [on(*q, 0) for q in shape]
        for a, b, c, d in ((FOLD[i], FOLD[j], ring[1], ring[0]), (FOLD[j], TOP[j], ring[2], ring[1]), (TOP[j], TOP[i], ring[3], ring[2]), (TOP[i], FOLD[i], ring[0], ring[3])):
            skin([a, b, c], out, 'z')
            skin([a, c, d], out, 'z')
        for m in range(4):
            n = (m + 1) % 4
            edge = V(on(*shape[n], 0)) - V(on(*shape[m], 0))
            away = (V(on(*shape[m], 0)) + V(on(*shape[n], 0))) / 2 - V(on(.55, 1.95, 0))
            away = away - edge * (away.dot(edge) / edge.dot(edge))
            face([on(*shape[m], .03), on(*shape[n], .03), on(*inner[n], .03), on(*inner[m], .03)], INOX, out)
            face([on(*shape[m], .03), on(*shape[n], .03), on(*shape[n], -.03), on(*shape[m], -.03)], INOX, tuple(away))
            # its reveal, and the wall of the shaft that goes on behind it
            face([on(*inner[m], .03), on(*inner[n], .03), on(*inner[n], -.1), on(*inner[m], -.1)], INOX, tuple(-away), dim=.6)
            face([on(*inner[m], -.1), on(*inner[n], -.1), on(*inner[n], -.4), on(*inner[m], -.4)], 0x54645f, tuple(-away), glow=.9, dim=.8)
        face([on(f, h, -.4) for f, h in inner], 0x6fa08f, out, glow=[1, 1, 2.6, 2.6])
        # rail and cable of the lift
        put.beam(on(.56, 1.15, -.34), on(.56, 2.68, -.34), .07, .05, 0x3a4240, skip='se')
        put.tube(on(.52, 1.1, -.28), on(.52, 2.7, -.28), .012, .012, 5, DARK)
        put.beam(on(.45, 2.0, -.36), on(.7, 2.0, -.36), .06, .1, 0x4a5552, skip='se')
        pane(clear, [on(f, h, 0) for f, h in inner], out, DEEP)


def glass(put, clear):
    """Posts and rails of brushed steel with panes between them; the door on the left, a fixed field beside it."""
    face = put.face
    w, foot, over = 1.18, .26, 2.32
    door = (-1.1, .3)
    for x in (-w, w):
        for z in (-w, w):
            put.box((x, HIGH / 2, z), (.14, HIGH, .14), INOX, skip='b')
    put.box((door[1] + .05, HIGH / 2, -w), (.1, HIGH, .12), INOX, skip='b')
    # rails: over the plinth, at the height of the door's head, at the top
    for y, h in ((foot, .07), (over, .12), (HIGH - .07, .14)):
        for s in (-1, 1):
            put.beam((s * w, y, -w), (s * w, y, w), .1, h, INOX, skip='se')
        put.beam((-w, y, w), (w, y, w), .1, h, INOX, skip='se')
        if y > 1:
            put.beam((-w, y, -w), (w, y, -w), .1, h, INOX, skip='se')
    put.beam((door[1] + .1, foot, -w), (w, foot, -w), .1, .07, INOX, skip='se')
    for s in (-1, 1):
        put.box((s * w, (foot + HIGH) / 2, 0), (.06, HIGH - foot, .06), INOX, skip='tb')
        face([(s * w, 0, -w), (s * w, 0, w), (s * w, foot, w), (s * w, foot, -w)], 0x8f918c, (s, 0, 0))
    put.box((0, (foot + HIGH) / 2, w), (.06, HIGH - foot, .06), INOX, skip='tb')
    face([(-w, 0, w), (w, 0, w), (w, foot, w), (-w, foot, w)], 0x8f918c, (0, 0, 1))
    face([(door[1], 0, -w), (w, 0, -w), (w, foot, -w), (door[1], foot, -w)], 0x8f918c, (0, 0, -1))
    # panes: each field its own, a hair apart in depth as real ones are
    rows = ((foot + .035, over - .06), (over + .06, HIGH - .14))
    for k, (a, b) in enumerate(rows):
        for s in (-1, 1):
            for z0, z1 in ((-w + .07, -.03), (.03, w - .07)):
                pane(clear, [(s * w, a, z0), (s * w, a, z1), (s * w, b, z1), (s * w, b, z0)], (s, 0, 0), CLEAR)
                pane(clear, [(z0, a, w), (z1, a, w), (z1, b, w), (z0, b, w)], (0, 0, 1), CLEAR) if s == 1 else None
        if k == 0:
            pane(clear, [(door[1] + .1, a, -w), (w - .07, a, -w), (w - .07, b, -w), (door[1] + .1, b, -w)], (0, 0, -1), CLEAR)
        else:
            pane(clear, [(-w + .07, a, -w), (door[1], a, -w), (door[1], b, -w), (-w + .07, b, -w)], (0, 0, -1), CLEAR)
            pane(clear, [(door[1] + .1, a, -w), (w - .07, a, -w), (w - .07, b, -w), (door[1] + .1, b, -w)], (0, 0, -1), CLEAR)
    leaves(put, clear, *door, -w + .02, over - .06, CLEAR)
    # what one sees through them: floor, cabin of steel, rails, buffers and cables of the shaft over it
    face([(-w, .02, -w), (w, .02, -w), (w, .02, w), (-w, .02, w)], 0x4a4d4d, (0, 1, 0))
    cabin(put, -.98, .52, -w + .16, .98, 2.16, CABIN)
    for x in (-1.0, .54):
        s = 1 if x > 0 else -1
        face([(x, .05, -w + .16), (x, .05, .98), (x, 2.24, .98), (x, 2.24, -w + .16)], 0x7a807e, (s, 0, 0), dim=.8)
    face([(-1.0, .05, 1.0), (.54, .05, 1.0), (.54, 2.24, 1.0), (-1.0, 2.24, 1.0)], 0x7a807e, (0, 0, 1), dim=.8)
    put.box((-.23, 2.27, 0), (1.56, .1, 1.98), 0x5c6361)
    put.box((-.23, 2.42, .1), (.5, .22, .4), 0x343a39, skip='b')
    for z in (-.62, .62):
        put.box((.86, HIGH / 2, z), (.09, HIGH - .1, .07), 0x4b5250, skip='tb')
    for z in (-.09, 0, .09):
        put.tube((.80, .1, z), (.80, HIGH, z), .009, .009, 5, DARK)
    put.box((.72, 1.2, 0), (.1, 1.1, .7), 0x3d4442)
    # flat roof with an edge
    put.box((0, HIGH + .04, 0), (2 * w + .3, .1, 2 * w + .3), INOX)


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
        panes = Part(f"pane{fit['name']}")
        it = Local(near, mid)
        (concrete if lift['kind'] == 'concrete' else glass)(it, Local(panes, mid))
        # a sign without a word, and the pillar with the button
        if lift['kind'] == 'concrete':
            it.box((0, 2.72, -1.78), (1.9, .56, .07), SIGN, glow=.12)
            for x in (-.62, .62):
                it.tube((x, 3.0, -1.78), (x, 3.42, -1.78), .022, .022, 6, INOX)
        else:
            it.box((-.4, 2.55, -1.3), (1.34, .26, .06), SIGN, glow=.12)
        it.tube((-1.25, 0, -2.05), (-1.25, 1.08, -2.05), .075, .075, 12, INOX, cap=True)
        it.box((-1.25, .98, -2.128), (.07, .07, .012), DARK)
        a = Local(far, mid)
        colour = CONCRETE if lift['kind'] == 'concrete' else PANE
        w = 1.25
        foot, head = (FOOT, TOP) if lift['kind'] == 'concrete' else ([(x, y, z) for x, z in ((-w, -w), (w, -w), (w, w), (-w, w))] for y in (0, HIGH))
        for i, out in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
            j = (i + 1) % 4
            a.face([foot[i], foot[j], head[j], head[i]], colour, out, glow=0 if lift['kind'] == 'concrete' else .2)
        z = foot[0][2] - .1
        a.face([(-.6, 0, z), (.6, 0, z), (.6, 2.1, z), (-.6, 2.1, z)], GLASS, (0, 0, -1), glow=.4)
        parts += [near.shade(reach=1.1, least=.42), far, panes]
    save('lifts.glb', parts)

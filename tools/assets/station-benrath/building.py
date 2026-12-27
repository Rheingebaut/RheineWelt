"""The building of Benrath station: dark clinker, a high hall towards the forecourt with a band of windows and a clock over a
flat canopy, a lower wing of two storeys with a corner window towards the tracks, a low brick wing on the left, the low passage
to the trains. Inside the open hall and the entrance of a restaurant (invented, blank boards); the kiosk is kiosk.py.
Outlines: Geobasis NRW; what is seen on photographs from the forecourt and from platform 3/4 is built after them.
  blender -b --python tools/assets/station-benrath/building.py"""
import json
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import GALV, GLOW_MOST, RAILS, STEEL, Part, V, cell, part_of, rgb, save  # noqa: E402
from entrance import LIFT, bar, in_hall  # noqa: E402
from machines import Stand, ticket_machine, validator  # noqa: E402
from rooms import BASE, ROOMS, here, lamplight, tone, walls  # noqa: E402
from seats import slat_bench  # noqa: E402
from shell import CREAM, Side, flat_roof, grown, tiles  # noqa: E402

BRICK, SOCKET = 0x6a5a56, 0x55443f
COPPER, SOFFIT, STONE, DOORS, ROOF = 0x7c8f86, 0xd8d0b0, 0x8b8781, 0x2f3638, 0x74767a
FLOOR, GROUND = 43.42, 43.35
HALL_EAVE, WING_EAVE, LOW, LOW_TOP, PASSAGE = 55.1, 53.85, 47.35, 48.6, 46.55
#: board, wall and lamp colours of the restaurant
OWN, OWN_LIGHT = 0x27785a, 0xf0e6cc
SHOP = 0x9c3a30
#: on the front and in the hall
CLOCKS = json.loads((RAILS / 'benrath.json').read_text())['building_clocks']
rnd = random.Random(31)
#: lit windows in the evening
LIGHTS = [(0, 0, 0), (0, 0, 0), (.55, .4, .22), (.42, .34, .24)]
night = lambda: rnd.choice(LIGHTS)  # noqa: E731

A, B, C, D = (649.0, -1007.2), (648.7, -982.0), (659.3, -981.83), (659.3, -1006.95)
HALL = [A, B, C, D]
WING = [(659.3, -981.83), (673.7, -981.5), (673.8, -989.3), (673.5, -990.4), (672.7, -990.9), (671.8, -990.9), (670.7, -990.1), (670.6, -988.8), (667.3, -988.8), (667.6, -1001.3), (665.3, -1006.7), (659.3, -1006.95)]
WAY_OUT = [(667.6, -1001.3), (670.2, -1002.4), (672.7, -1003.8), (670.0, -1008.4), (667.7, -1007.1), (665.3, -1006.7)]
LOW_WING = [(650.3, -1007.25), (650.3, -1009.2), (639.5, -1028.9), (651.0, -1035.3), (661.4, -1016.2), (662.5, -1013.8), (663.2, -1011.6), (663.6, -1009.3), (663.7, -1006.9)]


class Made:
    def __init__(self):
        self.body, self.inside, self.bricks, self.glass, self.clear, self.solid = (Part(n) for n in ('building', 'hall', 'brickwalls', 'window', 'panehall', 'buildingsolid'))
        self.screens = Part('ticketscreen')
        # benches and stamping posts, from near and from further off
        self.near, self.far = Part('hallnear'), Part('hallfar')
        self.lamps, self.outer = [], []


def edges(ring):
    mid = [sum(q[k] for q in ring) / len(ring) for k in (0, 1)]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        n = (b[1] - a[1], a[0] - b[0]) if area > 0 else (a[1] - b[1], b[0] - a[0])
        yield Side(a, b, n)


def eaves(m, ring, y, by=.42):
    """A cream slab that stands out over the wall, flat roof on it, a zinc edge."""
    rim = grown(ring, by)
    for a, b in zip(rim, rim[1:] + rim[:1]):
        s = next(edges([a, b, tuple(sum(q[k] for q in ring) / len(ring) for k in (0, 1))]))
        s.box(m.body, 0, s.long, y, y + .26, -.02, 0, CREAM, skip='klrtb')
        s.box(m.body, 0, s.long, y + .26, y + .34, -.3, .03, COPPER, skip='klr')
    flat_roof(m.body, rim, y, 0xd9cda4, up=False)
    flat_roof(m.body, rim, y + .33, ROOF)


def wall(m, side, low, high, holes=(), solid=True, colour=BRICK):
    side.bricks(m.bricks, (0, side.long, low, high), 0, colour, high, holes)
    if solid:
        for a, b, c, d in tiles(0, side.long, low, high, [h for h in holes if h[2] < FLOOR + .3]):
            m.solid.face([side.at(a, c), side.at(b, c), side.at(b, d), side.at(a, d)], 0xffffff, ('to', side.out))


def slit(m, side, s, y, w=.26, h=.62):
    """One of the small openings under the eaves."""
    hole = (s - w / 2, s + w / 2, y, y + h)
    side.reveal(m.body, hole, .14, 0x4a3733)
    side.flat(m.glass, hole, -.14, (0, 0, 0), uv=[(.4, .4), (.6, .4), (.6, .6), (.4, .6)], glow=GLOW_MOST)
    return hole


def front(m):
    side = Side(A, B, (-1, 0))
    t = lambda z: (z - A[1])  # along the front, from the left  # noqa: E731
    holes = [slit(m, side, 5.0 + i * 2.47, HALL_EAVE - 1.75) for i in range(8)]
    # five windows, brickwork with the clock, five windows, in one cream frame
    y0, y1, left, field = 47.62, 51.05, 4.5, 2.5
    pitch = (16.2 - field) / 10
    band = []
    for i in range(10):
        s = left + pitch * (i + .5) + (field if i > 4 else 0)
        band.append((s - pitch / 2 + .16, s + pitch / 2 - .16, y0, y1))
    holes += band
    right = left + 16.2
    side.box(m.body, left - .12, right + .12, y1, y1 + .24, 0, .22, CREAM, skip='k')
    side.box(m.body, left - .12, right + .12, y0 - .2, y0, 0, .22, CREAM, skip='k')
    for k, (a, b, c, d) in enumerate(band):
        for s0, s1 in ((a - .16, a), (b, b + .16)):
            side.box(m.body, s0, s1, c, d, 0, .16, CREAM, skip='ktb')
        side.reveal(m.body, (a, b, c, d), .3, CREAM)
        # panes one above the other between flat bars; one sees into the hall
        n = 7
        for i in range(n + 1):
            y = c + (d - c) * i / n
            side.box(m.body, a, b, y - .02, y + .02, -.2, -.15, 0xb9b08c, skip='lr')
        for s in (a + .025, b - .025):
            side.box(m.body, s - .025, s + .025, c, d, -.2, -.14, 0xb9b08c, skip='tb')
        m.clear.face([side.at(a, c, -.17), side.at(b, c, -.17), side.at(b, d, -.17), side.at(a, d, -.17)], 0x3c4a4c, ('to', side.out), glow=.42 * GLOW_MOST)
    face = CLOCKS[0]
    clock(m.body, side, face['z'] - A[1], face['y'])
    # three doors between pillars of brick
    for z, wide in ((-1001.85, 2.3), (-994.65, 2.3), (-987.35, 1.3)):
        s = t(z)
        holes.append((s - wide / 2, s + wide / 2, GROUND - 1, 46.1))
        door(m, side, s, wide)
        for o in (-1.85, 1.85):
            p = [(s + o - .24, s + o + .24)]
            for a, b in p:
                pillar(m, side, a, b, GROUND - .4, 46.85, .85)
        # step of stone over the whole bay
        side.box(m.body, s - 1.6, s + 1.6, GROUND - .3, FLOOR - .005, 0, .5, STONE, skip='kb')
    wall(m, side, GROUND - .8, HALL_EAVE, holes)
    side.box(m.body, 0, side.long, GROUND - .5, GROUND + .3, 0, .03, SOCKET, skip='kb')
    canopy(m, side)


def pillar(m, side, a, b, low, high, deep):
    for (p, q, to) in (((a, deep), (b, deep), None), ((a, 0), (a, deep), -1), ((b, 0), (b, deep), 1)):
        pts = [(*p, low), (*q, low), (*q, high), (*p, high)]
        out = side.out if to is None else side.dir(to, 0, 0)
        m.bricks.face([side.at(s, y, n) for s, n, y in pts], BRICK, ('to', out), dim=.92, glow=.5, uv=[((s + n + 1) / 64, (y - 38) / 64) for s, n, y in pts])
        m.solid.face([side.at(s, y, n) for s, n, y in pts], 0xffffff, ('to', out))


def clock(part, side, s, y, big=1.0, n=40):
    rim = [(math.cos(k / n * math.tau), math.sin(k / n * math.tau)) for k in range(n)]
    at = lambda q, r, o: side.at(s + q[0] * r, y + q[1] * r, o)  # noqa: E731
    for q, r in zip(rim, rim[1:] + rim[:1]):
        part.face([at(q, big, .0), at(r, big, .0), at(r, big, .2), at(q, big, .2)], 0x24458f, ('to', side.dir(q[0], q[1], 0)))
        part.face([at(q, big, .2), at(r, big, .2), at(r, big * .89, .17), at(q, big * .89, .17)], 0x2c52a5, ('to', side.out))
    part.face([at(q, big * .89, .16) for q in rim], 0xe9edf0, ('to', side.out), uv=[cell('clock', .5 + q[0] * .48, .5 + q[1] * .48) for q in rim], glow=.7)
    # its hands run: src/world/stations/index.ts, place in benrath.json


def door(m, side, s, wide):
    """Cream frame, dark steel, the leaves pushed aside: the hall is open."""
    a, b, c, d = s - wide / 2, s + wide / 2, FLOOR, 46.1
    side.frame(m.body, (a, b, c, d), .17, .06, CREAM, foot=False)
    side.reveal(m.body, (a, b, c, d), .7, 0xc3b78c)
    z = -.42
    for s0, s1 in ((a, a + .06), (b - .06, b)):
        side.box(m.body, s0, s1, c, d, z - .05, z + .05, DOORS, skip='tb')
    top = c + 2.15
    side.box(m.body, a, b, top, top + .1, z - .06, z + .06, DOORS, skip='lr')
    side.box(m.body, a, b, d - .06, d, z - .05, z + .05, DOORS, skip='lrt')
    m.clear.face([side.at(a, top + .1, z), side.at(b, top + .1, z), side.at(b, d, z), side.at(a, d, z)], 0x4a5b5c, ('to', side.out), glow=.2 * GLOW_MOST)
    leaf = .5 if wide > 2 else .18
    for s0, s1 in ((a + .06, a + .06 + leaf), (b - .06 - leaf, b - .06)):
        for o in (0, .05):
            side.box(m.body, s0, s1, c, c + .12, z - .02 + o, z + o, DOORS, skip='b')
            side.box(m.body, s0, s1, top - .05, top, z - .02 + o, z + o, DOORS)
        for e in (s0, s1):
            side.box(m.body, e - .02, e + .02, c, top, z - .02, z + .05, DOORS, skip='tb')
        m.clear.face([side.at(s0, c + .12, z), side.at(s1, c + .12, z), side.at(s1, top, z), side.at(s0, top, z)], 0x4a5b5c, ('to', side.out), glow=.22 * GLOW_MOST)
        m.solid.face([side.at(s0, c, z), side.at(s1, c, z), side.at(s1, top, z), side.at(s0, top, z)], 0xffffff, ('to', side.out))


def canopy(m, side):
    """A thin slab over the whole front: copper edge, cream fields below with flat round lamps."""
    a, b, y, deep = 1.5, 25.6, 46.85, 3.1
    n = 9
    for i in range(n):
        s0, s1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        side.box(m.body, s0 + .03, s1 - .03, y - .02, y + .02, .2, deep - .18, tone(rnd, rgb(SOFFIT), .05), skip='t')
        q = [side.at((s0 + s1) / 2 + math.cos(k / 14 * math.tau) * .2, y - .05, deep / 2 + math.sin(k / 14 * math.tau) * .2) for k in range(14)]
        m.body.face(q, 0xc4d4ff, ('to', (0, -1, 0)), glow=5)
        m.body.tube(side.at((s0 + s1) / 2, y - .048, deep / 2), side.at((s0 + s1) / 2, y, deep / 2), .22, .22, 14, GALV)
        m.outer.append((side.at((s0 + s1) / 2, y - .5, deep / 2), 1.3))
    side.box(m.body, a, b, y, y + .3, 0, deep, 0x9c9a8c, skip='kft')
    side.box(m.body, a, b, y - .05, y + .22, deep - .02, deep + .04, CREAM, skip='klr')
    for s0, s1 in ((a - .06, a), (b, b + .06)):
        side.box(m.body, s0, s1, y - .05, y + .22, 0, deep + .04, CREAM)
    side.box(m.body, a - .1, b + .1, y + .22, y + .32, 0, deep + .1, COPPER, skip='k')
    m.solid.face([side.at(a, y, 0), side.at(b, y, 0), side.at(b, y, deep), side.at(a, y, deep)], 0xffffff, ('to', (0, 1, 0)))
    # boards without a word on the edge: the restaurant's over the left and the middle door, the kiosk's at the right end
    for s0, s1, colour in ((6.1, 9.7, OWN), (19.4, 23.4, SHOP)):
        side.box(m.body, s0, s1, y + .36, y + .84, deep - .2, deep - .08, colour, glow=1.0)
        side.box(m.body, s0, s1, y + .34, y + .36, deep - .2, deep - .06, STEEL)
        for s in (s0 + .3, s1 - .3):
            side.box(m.body, s - .02, s + .02, y + .32, y + .9, deep - .3, deep - .22, STEEL)


def hall_sides(m):
    # south: five slim windows in one frame, a board below
    side = Side(B, C, (0, 1))
    y0, y1, s0, w = 48.2, 51.8, 1.35, 1.08
    holes = []
    for i in range(5):
        a = s0 + i * w
        holes.append((a + .15, a + w - .15, y0, y1))
        side.reveal(m.body, holes[-1], .3, CREAM)
        for s in (a, a + w - .15):
            side.box(m.body, s, s + .15, y0, y1, 0, .14, CREAM, skip='ktb')
        for k in range(8):
            y = y0 + (y1 - y0) * k / 7
            side.box(m.body, a + .15, a + w - .15, y - .02, y + .02, -.2, -.15, 0xe9e2c6, skip='lr')
        m.clear.face([side.at(a + .15, y0, -.17), side.at(a + w - .15, y0, -.17), side.at(a + w - .15, y1, -.17), side.at(a + .15, y1, -.17)], 0x3c4a4c, ('to', side.out), glow=.42 * GLOW_MOST)
    side.box(m.body, s0 - .12, s0 + 5 * w + .12, y1, y1 + .22, 0, .2, CREAM, skip='k')
    side.box(m.body, s0 - .12, s0 + 5 * w + .12, y0 - .2, y0, 0, .2, CREAM, skip='k')
    side.box(m.body, .9, 3.3, 44.4, 47.2, 0, .09, 0x2a5c86, skip='k')
    wall(m, side, GROUND - 1, HALL_EAVE, holes)
    side = Side(D, A, (0, -1))
    wall(m, side, GROUND - 1, HALL_EAVE, [slit(m, side, 1.6 + i * 2.0, HALL_EAVE - 1.75) for i in range(4)] + [(659.3 - 658.6, 659.3 - 653.4, 40, 46.3)])
    side = Side(C, D, (1, 0))
    side.bricks(m.bricks, (0, side.long, WING_EAVE, HALL_EAVE), 0, BRICK, HALL_EAVE)
    m.solid.face([side.at(0, WING_EAVE), side.at(side.long, WING_EAVE), side.at(side.long, HALL_EAVE), side.at(0, HALL_EAVE)], 0xffffff, ('to', side.out))
    eaves(m, HALL, HALL_EAVE)


def wing(m):
    up, down = (48.75, 50.75), (44.15, 46.5)
    for i, side in enumerate(edges(WING)):
        if i == len(WING) - 1:
            continue
        L, holes = side.long, []
        if i == 0:  # south, towards the small car park
            for k in range(5):
                s = 2.3 + k * 1.95
                holes.append((s - .5, s + .5, *up))
                side.window(m.body, m.glass, holes[-1], night(), (2, 2))
                holes.append(slit(m, side, s, WING_EAVE - 1.45))
                holes.append((s - .5, s + .5, *down))
                side.window(m.body, m.glass, holes[-1], night(), (2, 4), grid=True)
            # corner window, its other half is on the next side; door
            holes.append((L - 2.35, L - .16, *up))
            side.window(m.body, m.glass, holes[-1], LIGHTS[2], (3, 1))
            holes.append((L - 2.2, L - 1.2, GROUND, 46.1))
            side.frame(m.body, holes[-1], .15, .05, CREAM, foot=False)
            side.reveal(m.body, holes[-1], .14, CREAM)
            side.flat(m.body, holes[-1], -.13, 0xe6e4da)
            side.box(m.body, L - 1.36, L - 1.32, 44.35, 44.5, -.13, -.07, STEEL)
            for s in (.12, L - .12):
                pipe(m, side, s)
        elif i == 1:  # towards the tracks
            holes.append((.16, 2.6, *up))
            side.window(m.body, m.glass, holes[-1], LIGHTS[2], (3, 1))
            holes += [slit(m, side, s, WING_EAVE - 1.45) for s in (1.6, 4.0, 6.4)]
            holes.append((4.6, 5.3, 48.95, 50.15))
            side.window(m.body, m.glass, holes[-1], night(), (1, 1), wide=.05, colour=0xe6e4da)
            holes.append((.75, 1.85, *down))
            side.window(m.body, m.glass, holes[-1], night(), (2, 4), grid=True)
            # windows boarded up with three panels
            for k in range(3):
                side.box(m.body, 3.1 + k * 1.28, 4.35 + k * 1.28, 44.3, 46.9, 0, .06, tone(rnd, rgb(0xb9b6aa), .05), skip='k')
            side.box(m.body, 3.0, 7.02, 46.9, 47.02, 0, .12, CREAM, skip='k')
            pipe(m, side, L - .2)
        elif i == 8:
            for s in (2.4, 6.2, 9.8):
                holes.append((s - .5, s + .5, *up))
                side.window(m.body, m.glass, holes[-1], night(), (2, 2))
                holes.append((s - .5, s + .5, *down))
                side.window(m.body, m.glass, holes[-1], night(), (2, 4), grid=True)
                holes.append(slit(m, side, s, WING_EAVE - 1.45))
        elif i == 10:
            holes = [slit(m, side, 1.3 + k * 1.7, WING_EAVE - 1.45) for k in range(3)]
            for s in (1.6, 4.6):
                holes.append((s - .5, s + .5, 49.4, 51.1))
                side.window(m.body, m.glass, holes[-1], night(), (2, 2))
        low = PASSAGE - .2 if i == 9 else GROUND - 1.2
        wall(m, side, low, WING_EAVE, holes)
    eaves(m, WING, WING_EAVE)
    # on the roof: a housing for air, a chimney of brick
    block(m, 663.0, -990.5, 2.0, 1.8, WING_EAVE + .3, 2.3, GALV)
    block(m, 663.4, -996.8, 4.6, 2.6, WING_EAVE + .3, 1.0, 0x8d8f90)
    chimney(m, 660.4, -985.2, .8, WING_EAVE + .3, 1.5)


def pipe(m, side, s, high=WING_EAVE):
    m.body.tube(side.at(s, GROUND, .09), side.at(s, high - .1, .09), .05, .05, 7, GALV)
    side.box(m.body, s - .12, s + .12, high - .45, high - .1, .02, .22, GALV)


def block(m, x, z, w, d, y, h, colour):
    ring = [(x - w / 2, z - d / 2), (x + w / 2, z - d / 2), (x + w / 2, z + d / 2), (x - w / 2, z + d / 2)]
    for side in edges(ring):
        side.box(m.body, 0, side.long, y, y + h, -.05, 0, colour, skip='kbt')
        side.box(m.body, 0, side.long, y + h - .12, y + h, 0, .05, colour, skip='k')
    flat_roof(m.body, ring, y + h, colour)


def chimney(m, x, z, w, y, h):
    ring = [(x - w / 2, z - w / 2), (x + w / 2, z - w / 2), (x + w / 2, z + w / 2), (x - w / 2, z + w / 2)]
    for side in edges(ring):
        side.bricks(m.bricks, (0, w, y, y + h), 0, BRICK, y + h)
    flat_roof(m.body, grown(ring, .06), y + h + .1, STONE)
    for side in edges(grown(ring, .06)):
        side.box(m.body, 0, side.long, y + h, y + h + .1, -.05, 0, STONE, skip='klr')


def low_wing(m):
    """The low brick wing on the left: a band of windows in a cream frame, a set-back upper part."""
    lamp = (.95, .66, .34)
    for i, side in enumerate(edges(LOW_WING)):
        L, holes = side.long, []
        if i == 1:
            n, w, s0, y0, y1 = 7, 2.02, 3.3, 44.65, 45.95
            for k in range(n):
                a = s0 + k * w
                holes.append((a + .2, a + w - .2, y0, y1))
                side.reveal(m.body, holes[-1], .16, CREAM)
                side.window(m.body, m.glass, holes[-1], lamp, (2, 1), wide=0)
                side.box(m.body, a, a + .2, y0, y1, 0, .1, CREAM, skip='ktb')
                side.box(m.body, a + w - .2, a + w, y0, y1, 0, .1, CREAM, skip='ktb')
            side.box(m.body, s0 - .1, s0 + n * w + .1, y1, y1 + .24, 0, .14, CREAM, skip='k')
            side.box(m.body, s0 - .1, s0 + n * w + .1, y0 - .2, y0, 0, .14, CREAM, skip='k')
            pipe(m, side, .3, LOW)
        elif i == 2:
            for s in (3.0, 6.5, 10.0):
                holes.append((s - .6, s + .6, 44.9, 46.1))
                side.window(m.body, m.glass, holes[-1], night(), (2, 1))
        elif i == 3:
            for k in range(5):
                holes.append((2.5 + k * 3.9, 3.7 + k * 3.9, 45.75, 46.5))
                side.window(m.body, m.glass, holes[-1], night(), (2, 1), wide=.1)
        elif i == len(LOW_WING) - 1:
            continue
        wall(m, side, GROUND - 1, LOW, holes)
    # its eaves end at the wall of the hall
    eaves(m, [(650.3, -1007.65), *LOW_WING[1:-1], (663.7, -1007.65)], LOW, .3)
    top = grown(LOW_WING, -1.6)
    top[0], top[-1] = (652.2, -1007.25), (662.0, -1007.0)
    for i, side in enumerate(edges(top)):
        if i < len(top) - 1:
            wall(m, side, LOW + .2, LOW_TOP, solid=False)
    eaves(m, top, LOW_TOP, .22)
    chimney(m, 656.8, -1019.5, 1.1, LOW_TOP + .3, 4.2)


#: head of the opening in the wall where the ramp comes in
MOUTH = 44.2


def way_out(m):
    """The low passage to the trains with a blank blue board; the ramp arrives below it."""
    for i, side in enumerate(edges(WAY_OUT)):
        if i == 5:
            continue
        side.box(m.body, 0, side.long, MOUTH if i in (0, 1) else 44.62 if i == 2 else 42.9, PASSAGE, -.02, 0, 0xddd2a6, skip='klrb')
        m.solid.face([side.at(0, MOUTH), side.at(side.long, MOUTH), side.at(side.long, PASSAGE), side.at(0, PASSAGE)], 0xffffff, ('to', side.out))
        if i == 0:
            side.box(m.body, .35, 2.6, 44.3, 44.95, 0, .1, 0x1b2c63, skip='k', glow=.6)
        if i in (0, 1):  # beside the mouth of the ramp down to the ground
            for a, b in tiles_beside(side):
                side.box(m.body, a, b, 41.6, MOUTH, -.02, 0, 0xddd2a6, skip='ktblr')
    eaves(m, WAY_OUT, PASSAGE, .3)


def tiles_beside(side):
    """What the ramp leaves of this wall."""
    room = [r for r in ROOMS if 668 < r.mid[0] < 680 and r.mid[1] > -1002.4 and r.f[0] < 43]
    n, out, start = 60, [], None
    for i in range(n + 1):
        x, z = side.xz(side.long * min(i, n - .5) / n)
        free = i < n and not any(r.holds(x, z) for r in room) and not any(r.holds(x + (669 - x) * .02, z + (-1004 - z) * .02) for r in room)
        if free and start is None:
            start = i
        if not free and start is not None:
            out.append((side.long * start / n, side.long * i / n))
            start = None
    return out


def inside(m):
    """The hall: plaster over a dado of dark tiles, a ceiling with beams, round lamps, benches, timetables."""
    part = m.inside
    wall_c, tile_c = 0xe6dfc9, 0x74524a
    gaps = []
    # the windows of the front and of the south side as holes in the plaster
    west = [(z0, z1, 47.62, 51.05) for z0, z1 in ((-1002.7, -995.85), (-993.35, -986.5))]
    south = [(650.2, 655.3, 48.2, 51.8)]
    for room, a, b, l0, l1, h0, h1 in walls():
        if not in_hall(room):
            continue
        big = room.t[0] > 50
        side = Side(a, b, (room.mid[0] - (a[0] + b[0]) / 2, room.mid[1] - (a[1] + b[1]) / 2))
        n = (round(side.n[0]), round(side.n[1]))
        holes = []
        if big and n in ((1, 0), (0, -1)):
            for p, q, c, d in west if n == (1, 0) else south:
                k = 1 if n == (1, 0) else 0
                s = sorted(((v - a[k]) / (b[k] - a[k]) * side.long) for v in (p, q))
                holes.append((s[0], s[1], c, d))
                side.reveal(part, holes[-1], .35, wall_c)
        eat = room.mid[1] < -1006.8
        high = 44.6 if eat else FLOOR + 11 * COURSES
        for lo, hi, colour in ((l0, min(h0, high), OWN if eat else tile_c), (high, h0, OWN_LIGHT if eat else wall_c)):
            if hi - lo < .02 or (lo == l0 and l0 > high):
                continue
            lo = max(lo, l0)
            for q in tiles(0, side.long, lo, hi, holes):
                if colour == tile_c:
                    brick(part, side, q, colour)
                    continue
                for f in split(q, 2.0):
                    side.flat(part, f, 0, colour)
            if hi == high:
                side.box(part, 0, side.long, high - .02, high + .05, 0, .03, OWN if eat else 0x6b4a40, skip='klr')
        if not eat and abs(l0 - FLOOR) < .1:  # one dark row of slabs along the wall
            q = [side.at(s, FLOOR + LIFT, n) for s, n in ((0, 0), (side.long, 0), (side.long, .4), (0, .4))]
            part.face(q, 0x6a635a, ('to', (0, 1, 0)))
    for room in ROOMS:
        if not in_hall(room):
            continue
        (x0, z0), (x1, z1) = room.ring[0], room.ring[2]
        y = room.t[0]
        nx, nz = max(1, round((x1 - x0) / 2)), max(1, round((z1 - z0) / 2))
        for i in range(nx):
            for j in range(nz):
                x = [x0 + (x1 - x0) * (i + k) / nx for k in (0, 1)]
                z = [z0 + (z1 - z0) * (j + k) / nz for k in (0, 1)]
                part.face([here(x[0], y, z[0]), here(x[1], y, z[0]), here(x[1], y, z[1]), here(x[0], y, z[1])], 0xe9e6da, ('to', (0, -1, 0)))
        if y > 50:
            for k in range(3):
                z = z0 + (z1 - z0) * (k + .5) / 3
                part.box(here((x0 + x1) / 2, y - .15, z), (x1 - x0, .3, .5), 0xe0d8bf, skip='tlr')
    # six globes of glass on thin rods
    for x, z in json.loads((RAILS / 'benrath.json').read_text())['hall_lamps']:
        c = V(here(x, FLOOR + 4.2 + .225, z))
        part.ball(c, .225, 10, 6, 0xffe9c8, glow=3.2)
        part.tube(c + V((0, .2, 0)), c + V((0, 51.98 - FLOOR - 4.425, 0)), .012, .012, 5, STEEL)
        part.tube(c + V((0, .19, 0)), c + V((0, .29, 0)), .07, .05, 10, 0x8d8470)
        m.lamps += [(tuple(c - V((0, .4, 0))), 4.0), (tuple(c + V((0, .5, 0))), 2.0)]
    for x in (660.4, 662.9):
        bar(part, here(x, 46.02, -1004.1), (0, 0, 1), (0, -1, 0), m.lamps, 1.8, long=1.4, wide=.2)
    # wet shoes: a mat of ribs sunk into the floor of both doorways
    for z0, z1 in ((-1002.95, -1000.75), (-995.75, -993.55)):
        n = 9
        for k in range(n):
            a, b = 648.78 + .78 * k / n, 648.78 + .78 * (k + .72) / n
            part.face([here(a, FLOOR + LIFT, z0), here(b, FLOOR + LIFT, z0), here(b, FLOOR + LIFT, z1), here(a, FLOOR + LIFT, z1)], 0x2c2d2e if k % 2 else 0x37393a, ('to', (0, 1, 0)))
    # over the passage a dark board for departures without a word
    over = Side((658.98, -1005.3), (658.98, -1002.9), (-1, 0))
    over.box(part, 0, 2.4, 46.4, 47.6, 0, .14, 0x14264f, glow=.25, skip='k')
    for k in range(5):
        for a, b in ((.12, .5), (.62, 1.7), (1.95, 2.28)):
            over.box(part, a, b, 46.52 + k * .21, 46.59 + k * .21, .14, .145, 0x9fb4de, glow=.5, skip='klrtb')
    # who waits in the hall wants to know how long: a clock over the passage to the trains
    face = CLOCKS[1]
    clock(part, over, face['z'] + 1005.3, face['y'], face['radius'] / .89, 24)
    m.things = len(part.faces)
    # along the east wall: the machines for tickets (benrath.json), a bin, two benches
    east = Side((658.98, -1002.0), (658.98, -990.6), (-1, 0))
    for i, q in enumerate(json.loads((RAILS / 'benrath.json').read_text())['ticket_machines']):
        c = math.radians(q['facing'])
        out = (math.sin(c), -math.cos(c))
        wall = Side((q['x'], q['z']), (q['x'] + out[1], q['z'] - out[0]), out)
        ticket_machine(part, m.screens, wall, -.475, q['floor'], seed=i + 1)
        solid_box(m, wall, -.475, .475, q['floor'], q['floor'] + 1.92, 0, .7)
    bin_(m, (658.72, -998.15))
    bin_(m, (649.92, -999.65))
    # along the wall, out of the way of who goes to the trains, with the clock and the board in sight
    for i, s in enumerate((4.6, 7.4)):
        for on, fine in ((m.near, True), (m.far, False)):
            slat_bench(Stand(on, east, s, FLOOR, .06), 2.2, 3, fine, 41 + i)
        solid_box(m, east, s, s + 2.2, FLOOR, 44.3, .05, .55)
    # what somebody left: a newspaper on one seat, a cup under the other
    for k, (a, b, c, d, lift) in enumerate(((5.86, 6.16, .2, .43, 0), (5.93, 6.21, .24, .46, .006))):
        turn = .12 - k * .3
        q = [((a + b) / 2 + x * (b - a) / 2 - z * turn * .15, (c + d) / 2 + z * (d - c) / 2 + x * turn * .15) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        m.near.face([east.at(x, FLOOR + .443 + lift + .006 * (i % 2), z + .06) for i, (x, z) in enumerate(q)], 0xd8d5c9, ('to', (0, 1, 0)), uv=[cell('papers', *e) for e in (((.0, 1), (.25, 1), (.25, .5), (.0, .5)) if k else ((.75, .5), (1, .5), (1, 0), (.75, 0)))])
    m.near.tube(east.at(8.1, FLOOR, .3), east.at(8.1, FLOOR + .095, .3), .028, .038, 9, 0xe4dccb)
    m.near.tube(east.at(8.1, FLOOR + .05, .3), east.at(8.1, FLOOR + .075, .3), .034, .037, 9, 0x8a4a32)
    # two orange posts that stamp tickets, a machine for cash, a board with a map that has no words
    for i, z in enumerate((-1005.7, -1002.5)):
        for on, fine in ((m.near, True), (m.far, False)):
            validator(on, Side((659.75, z), (659.75, z + 1), (-1, 0)), 0, 0, FLOOR, fine=fine, seed=i + 3)
        solid_box(m, Side((659.75, z), (659.75, z + 1), (-1, 0)), -.11, .11, FLOOR, FLOOR + 1.3, -.1, .09)
    west = Side((649.62, -1004.9), (649.62, -1004.1), (1, 0))
    west.box(part, 0, .8, FLOOR, 45.2, 0, .6, 0x3b4f8f, skip='kb')
    west.box(part, .1, .7, 44.5, 44.9, .6, .61, 0x7fa9d6, glow=1.2, skip='k')
    west.box(part, .1, .7, 44.2, 44.32, .6, .68, 0xb9bcbd, skip='k')
    solid_box(m, west, 0, .8, FLOOR, 45.2, 0, .6)
    info = Side((651.4, -1006.68), (652.9, -1006.68), (0, 1))
    info.box(part, 0, 1.5, 44.32, 45.42, 0, .06, 0x2b4f98, skip='k')
    info.box(part, .08, 1.42, 44.4, 45.34, .06, .065, 0xdfe5ea, skip='klrtb')
    for a, b, c, d, colour in ((.2, .7, 44.5, 44.85, 0xc9d9b4), (.8, 1.3, 44.55, 45.0, 0xe2d3b0), (.2, .55, 44.95, 45.25, 0xb4cde0), (.7, 1.3, 45.08, 45.25, 0xc9d9b4)):
        info.box(part, a, b, c, d, .065, .068, colour, skip='klrtb')
    restaurant(m)


#: three courses of brick, metres: the height of the strip in the picture
COURSES = .2145


def brick(part, side, q, colour):
    """Brickwork inside, from the picture of the stations: it takes the light of the lamps."""
    a, b, c, d = q
    n = max(1, math.ceil((b - a) / 2.2))
    for i in range(n):
        s0, s1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        u = (s0 % 2.22) / 6.66
        y = c
        while y < d - 1e-3:
            k = math.floor((y - FLOOR) / COURSES + 1e-3)
            top = min(d, FLOOR + (k + 1) * COURSES)
            v0, v1 = ((h - FLOOR) / COURSES - k for h in (y, top))
            part.face([side.at(s0, y), side.at(s1, y), side.at(s1, top), side.at(s0, top)], colour, ('to', side.out), uv=[cell('brick', *p) for p in ((u, v0), (u + (s1 - s0) / 6.66, v0), (u + (s1 - s0) / 6.66, v1), (u, v1))])
            y = top


def bin_(m, at):
    m.inside.tube(here(at[0], FLOOR, at[1]), here(at[0], FLOOR + .9, at[1]), .2, .22, 12, 0x4a4e50)
    m.inside.tube(here(at[0], FLOOR + .9, at[1]), here(at[0], FLOOR + .96, at[1]), .23, .12, 12, GALV, cap=True)


def solid_box(m, side, a, b, c, d, n0, n1):
    side.box(m.solid, a, b, c, d, n0, n1, 0xffffff, skip='b')


def split(q, size):
    a, b, c, d = q
    n, k = max(1, math.ceil((b - a) / size - .01)), max(1, math.ceil((d - c) / size - .01))
    return [(a + (b - a) * i / n, a + (b - a) * (i + 1) / n, c + (d - c) * j / k, c + (d - c) * (j + 1) / k) for i in range(n) for j in range(k)]


def restaurant(m):
    """Its front in the wall to the left: a blank board, two panes, an open middle; behind it a counter, lit blank menus, tables."""
    part = m.inside
    side = Side((658.6, -1006.7), (653.4, -1006.7), (0, 1))  # seen from the hall
    side.box(part, .1, 5.1, 45.62, 46.12, -.12, .1, OWN, glow=.7)
    side.box(part, 0, 5.2, 46.12, 46.22, -.12, .04, 0x3d4742, skip='klr')
    for a, b in ((.1, 1.6), (3.6, 5.1)):
        for s in (a, b):
            side.box(part, s - .04, s + .04, FLOOR, 45.62, -.12, 0, 0x3d4742, skip='tb')
        side.box(part, a, b, FLOOR, 43.55, -.1, -.02, 0x3d4742, skip='b')
        m.clear.face([side.at(a, 43.55, -.06), side.at(b, 43.55, -.06), side.at(b, 45.62, -.06), side.at(a, 45.62, -.06)], 0x5b7476, ('to', side.out), glow=.14 * GLOW_MOST)
        m.solid.face([side.at(a, FLOOR, -.05), side.at(b, FLOOR, -.05), side.at(b, 45.6, -.05), side.at(a, 45.6, -.05)], 0xffffff, ('to', side.out))
    # counter of 9.2 m, tills, over the back wall four lit menus with coloured fields, a kitchen of steel under them
    side.box(part, -3.0, 6.2, FLOOR, 44.42, -4.3, -3.7, OWN, skip='kb')
    side.box(part, -3.05, 6.25, 44.42, 44.47, -4.35, -3.62, 0xd9d2c2, skip='')
    solid_box(m, side, -3.9, 7.1, FLOOR, 44.7, -4.3, -3.7)
    for i in range(4):
        a = -2.9 + i * 2.3
        side.box(part, a, a + 2.1, 45.2, 46.1, -6.25, -6.15, OWN_LIGHT, glow=1.5, skip='k')
        for k, colour in enumerate((0xd98a3a, 0x9fbf6a, 0xc75a3a, 0xe3bd55)):
            u = a + .12 + k * .5
            side.box(part, u, u + .38, 45.55 if (i + k) % 3 else 45.4, 46.0, -6.15, -6.14, colour, glow=1.2, skip='klrtb')
        side.box(part, a + .9, a + 1.25, 44.47, 44.8, -4.0, -3.95, 0x24282a, glow=.2)
    side.box(part, -3.4, 6.6, FLOOR, 44.75, -6.28, -5.7, 0xaeb4b6, skip='kb')
    # six tables with two chairs each
    for s in (-2.7, -.95, 6.05):
        for n in (-1.5, -2.8):
            side.box(part, s - .35, s + .35, 44.13, 44.17, n - .35, n + .35, 0xc49a63, skip='')
            part.tube(side.at(s, FLOOR, n), side.at(s, 44.13, n), .035, .035, 6, STEEL)
            solid_box(m, side, s - .35, s + .35, FLOOR, 44.17, n - .35, n + .35)
            for o in (-.6, .6):
                side.box(part, s + o - .19, s + o + .19, 43.82, 43.87, n - .19, n + .19, OWN)
                e = s + o + (.17 if o > 0 else -.19)
                side.box(part, e, e + .02, 43.87, 44.3, n - .19, n + .19, OWN)
                part.tube(side.at(s + o, FLOOR, n), side.at(s + o, 43.82, n), .03, .03, 5, STEEL)
    for s in (-2.2, 1.6, 5.4):
        for n in (-2.2, -4.9):
            c = V(side.at(s, 46.4, n))
            part.face([c + V((math.cos(k / 12 * math.tau) * .16, 0, math.sin(k / 12 * math.tau) * .16)) for k in range(12)], 0xffe2b8, ('to', (0, -1, 0)), glow=5)
            m.lamps.append((tuple(c - V((0, .3, 0))), 1.3))
    # the pillar on the forecourt that points to it: three blank arrows
    post = Side((644.4, -1011.2), (645.6, -1011.75), (-1, 1))
    post.box(m.body, 0, 1.3, 43.2, 46.5, -.3, 0, OWN, glow=.5, skip='b')
    post.box(m.body, -.04, 1.34, 46.5, 46.56, -.34, .04, GALV)
    for i in range(3):
        a = .22 + i * .28
        for d in (-1, 1):
            q = [(a, 44.6 + d * .22), (a + .12, 44.6 + d * .22), (a + .3, 44.6), (a + .18, 44.6)]
            m.body.face([post.at(s, y, .008) for s, y in q], OWN_LIGHT, ('to', post.out), glow=.8)
    solid_box(m, post, 0, 1.3, 43.2, 46.5, -.3, 0)


if __name__ == '__main__':
    m = Made()
    front(m)
    hall_sides(m)
    wing(m)
    low_wing(m)
    way_out(m)
    inside(m)
    m.body.shade(reach=1.2, least=.6, rays=20)
    lamplight(m.body, m.outer, reach=5, base=0)
    m.inside.shade(reach=1.6, least=.5, rays=24)
    lamplight(m.inside, m.lamps, reach=12, base=.05)
    # what stands in it shows from near only
    for q in (m.near, m.far):
        q.shade(reach=.6, least=.5)
        lamplight(q, m.lamps, reach=12, base=.05)
    things = part_of(m.inside, 'hallthings', lambda i, f: i >= m.things)
    save('building.glb', [m.body, m.inside, things, m.near, m.far, m.screens, m.bricks, m.glass, m.clear, m.solid])

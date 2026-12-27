"""The large kiosk in the hall of Benrath station: a model with parameters of its own, so that later it can also be run down or
belong to somebody (PARAMS). Invented, blank boards.
Frame: a along the front from the left as a customer sees it, y above the floor, b into the shop.
  blender -b --python tools/assets/station-benrath/kiosk.py"""
import json
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import GLOW_MOST, RAILS, Part, V, cell, rgb, save  # noqa: E402
from rooms import OX, OZ, lamplight, tone  # noqa: E402
from rooms import BASE  # noqa: E402

PLACE = json.loads((RAILS / 'benrath.json').read_text())['kiosk']
PARAMS = {
    'wide': PLACE['wide'], 'deep': PLACE['deep'], 'high': PLACE['high'],
    #: from the left: what the front consists of, and how wide it is
    'bays': (('wall', .51), ('counter', 3.2), ('door', 2.0), ('window', 3.1), ('wall', .51)),
    'board': 0x9c3a30, 'stripe': 0xe9dfc4, 'plaster': 0xd9c69c, 'frame': 0x3a4043, 'wood': 0xa9835a, 'shelf': 0xd9d6cc,
    #: 1 = shelves full and all lamps on, 0 = empty and dark (for the state "run-down")
    'full': 1.0, 'lit': 1.0,
}
WARES = (0xb0483a, 0xcfa24a, 0x4a6f96, 0x5b8560, 0xe8e2d2, 0x73536f, 0xc07a52, 0x33363d, 0xb9c4c9, 0xd6c27a, 0x7d3f45, 0x6f9aa0, 0xd9d2c4, 0xe9e7e0)
SWEETS = (0xd63b3b, 0xf0b429, 0x3fa34d, 0x26201f, 0xf08cae, 0xf5efe0, 0xe5732a, 0x7ac0d8)
LAMP = 0xd8e2ff
rnd = random.Random(12)


def put(a, y, b):
    """The front looks north, into the hall; seen from there the left end lies in the east."""
    x, z = PLACE['x'] - a, PLACE['z'] + b
    return (x - OX, PLACE['floor'] - BASE + y, -(z - OZ))


def box(part, a, b, c, d, e, f, colour, glow=0, skip=''):
    """a … b along the front, c … d up, e … f into the shop. skip: f(ront) k (back) l r t b"""
    for key, pts, to in (('f', ((a, c, e), (b, c, e), (b, d, e), (a, d, e)), (0, 0, 1)), ('k', ((a, c, f), (b, c, f), (b, d, f), (a, d, f)), (0, 0, -1)),
                         ('l', ((a, c, e), (a, c, f), (a, d, f), (a, d, e)), (1, 0, 0)), ('r', ((b, c, e), (b, c, f), (b, d, f), (b, d, e)), (-1, 0, 0)),
                         ('t', ((a, d, e), (b, d, e), (b, d, f), (a, d, f)), (0, 1, 0)), ('b', ((a, c, e), (b, c, e), (b, c, f), (a, c, f)), (0, -1, 0))):
        if key not in skip:
            part.face([put(*q) for q in pts], colour, ('to', to), glow=glow)


def pane(clear, a, b, c, d, e, cover=.12):
    clear.face([put(a, c, e), put(b, c, e), put(b, d, e), put(a, d, e)], 0x5b7476, ('to', (0, 0, 1)), glow=cover * GLOW_MOST)


def wares(part, a, b, y, e, high, facing='f'):
    """Goods side by side on a shelf, from a to b at depth e (facing f), or along the depth on a side wall (l, r)."""
    s = a
    while s < b - .05 and rnd.random() < 1:
        colour, w, h, n = rnd.choice(WARES), rnd.uniform(.1, .24), rnd.uniform(.5, .92) * high, rnd.randint(1, 2)
        for _ in range(n):
            if s + w > b:
                break
            if rnd.random() < PARAMS['full']:
                g = tone(rnd, rgb(colour), .12)
                if facing == 'f':
                    box(part, s, s + w - .012, y, y + h, e, e + .16, g, skip='kb')
                elif facing == 'l':
                    box(part, e, e + .16, y, y + h, s, s + w - .012, g, skip='lb')
                else:
                    box(part, e - .16, e, y, y + h, s, s + w - .012, g, skip='rb')
            s += w
        s += .02


def shop(part, clear, solid):
    p, W, D, H = PARAMS, PARAMS['wide'], PARAMS['deep'], PARAMS['high']
    lamps = []
    head = 2.5
    # side walls and back stand before the walls of the hall; lid with a rim
    box(part, 0, .06, 0, H, 0, D, 0xd9d3c2, skip='kb')
    # the door from the forecourt comes through the right one
    c, d = PLACE['side_door']
    for e, f, g in ((0, c, 0), (d, D, 0), (c, d, 2.62)):
        box(part, W - .06, W, g, H, e, f, 0xd9d3c2, skip='b' if not g else '')
    box(part, 0, W, 0, H, D - .06, D, 0xd9d3c2, skip='kb')
    box(part, 0, W, H - .08, H, 0, D, 0xe4e2da)
    # board over the whole front: blank, lit from within, with a stripe below
    box(part, .42, W - .42, head + .1, head + .6, -.12, .0, p['board'], glow=.45 * p['lit'], skip='k')
    box(part, 0, W, head, H, 0, .06, p['plaster'], skip='lr')
    # the box of the shutter
    box(part, .51, W - .51, head, head + .1, -.1, .0, p['frame'], skip='k')
    # front
    a = 0
    for kind, wide in p['bays']:
        b = a + wide * (W / sum(w for _, w in p['bays']))
        for s in (a, b):
            box(part, s - .035, s + .035, 0, head, -.03, .07, p['frame'], skip='tb')
        if kind == 'wall':
            box(part, a, b, 0, head, 0, .06, p['plaster'], skip='lrtb')
            solid.face([put(a, 0, 0), put(b, 0, 0), put(b, head, 0), put(a, head, 0)], 0xffffff, ('to', (0, 0, 1)))
        elif kind == 'window':
            box(part, a, b, 0, .5, -.02, .06, p['plaster'], skip='kb')
            box(part, (a + b) / 2 - .03, (a + b) / 2 + .03, .5, head, -.02, .05, p['frame'], skip='tb')
            box(part, a, b, .5, .55, -.03, .3, p['frame'])
            pane(clear, a + .035, b - .035, .55, head, .02)
            for y in (.55, 1.05, 1.55):
                if y > .6:
                    box(part, a + .1, b - .1, y - .02, y, .1, .36, 0xb9c4c2)
                wares(part, a + .12, b - .12, y, .14, .36)
            solid.face([put(a, 0, 0), put(b, 0, 0), put(b, head, 0), put(a, head, 0)], 0xffffff, ('to', (0, 0, 1)))
        elif kind == 'counter':
            box(part, a, b, 0, .98, -.06, .5, p['wood'], skip='b')
            box(part, a - .02, b + .02, .98, 1.03, -.12, .56, 0x51453a)
            # tall jars of sweets, eight kinds, sold by the piece
            n = 8
            for i in range(n):
                s = a + .2 + (b - a - .4) * (i + .5) / n
                sweet = SWEETS[i]
                if p['full']:
                    box(part, s - .085, s + .085, 1.04, 1.04 + rnd.uniform(.13, .2), .08, .25, sweet, skip='b')
                    for _ in range(4):
                        u, v = s + rnd.uniform(-.06, .06), .165 + rnd.uniform(-.06, .06)
                        box(part, u - .018, u + .018, 1.17, 1.235, v - .018, v + .018, tone(rnd, rgb(sweet), .25), skip='b')
                box(part, s - .1, s + .1, 1.03, 1.04, .06, .27, 0xc9d4d6)
                pane(clear, s - .1, s + .1, 1.04, 1.3, .06, .15)
                box(part, s - .105, s + .105, 1.3, 1.325, .055, .275, 0x8b2f2a)
            # till
            box(part, b - .62, b - .3, 1.03, 1.2, .32, .52, 0x2b2f33)
            solid.face([put(a, 0, 0), put(b, 0, 0), put(b, 1.4, 0), put(a, 1.4, 0)], 0xffffff, ('to', (0, 0, 1)))
            # racks with papers below the counter
            for i in range(5):
                s = a + .15 + (b - a - .3) * i / 5
                for k in range(3):
                    y = .16 + k * .26
                    box(part, s, s + (b - a - .3) / 5 - .05, y, y + .22, -.1 - .012 * (2 - k), -.075, tone(rnd, rgb(rnd.choice((0xe9e6dc, 0xd8dde0, 0xe9d9a0, 0xc7443a, 0x5d86ad))), .08), skip='kb')
        else:
            # leaves of the sliding door, open
            for s0, s1 in ((a + .035, a + .4), (b - .4, b - .035)):
                pane(clear, s0, s1, .1, head - .06, .04)
                box(part, s0, s1, 0, .1, .02, .06, p['frame'], skip='b')
                solid.face([put(s0, 0, 0), put(s1, 0, 0), put(s1, head, 0), put(s0, head, 0)], 0xffffff, ('to', (0, 0, 1)))
        a = b
    # shelves on the walls: back, and both sides beyond the front
    for y in (.12, .5, .88, 1.26, 1.64, 2.02):
        box(part, .1, W - 2.3, y - .025, y, D - .4, D - .06, p['shelf'], skip='k')
        wares(part, .14, W - 2.34, y, D - .36, .33)
        box(part, .06, .36, y - .025, y, 1.5, D - .5, p['shelf'], skip='l')
        wares(part, 1.54, D - .55, y, .14, .33, 'l')
    # fridges with drinks, bright
    for i in range(3):
        s = W - 2.2 + i * .7
        box(part, s, s + .68, 0, 2.15, D - .66, D - .06, 0x33383b, skip='kfb')
        box(part, s + .04, s + .64, .1, 2.0, D - .12, D - .1, 0xe6eef0, glow=1.1 * p['lit'], skip='klrtb')
        for y in (.14, .5, .86, 1.22, 1.58):
            box(part, s + .04, s + .64, y - .015, y, D - .55, D - .12, 0xcfd6d8)
            for k in range(5):
                if rnd.random() < p['full']:
                    c = put(s + .09 + k * .11, y, D - .5)
                    colour = rnd.choice((0x7a2a1f, 0x2f7a3e, 0xd9822b, 0xcfe0e6, 0x3a2418, 0xd9c22f))
                    part.tube(c, V(c) + V((0, .2, 0)), .036, .036, 5, colour, glow=.12)
                    part.tube(V(c) + V((0, .2, 0)), V(c) + V((0, .28, 0)), .036, .013, 5, colour, glow=.12)
        pane(clear, s + .04, s + .64, .1, 2.05, D - .66, .1)
        box(part, s + .6, s + .62, .8, 1.4, D - .7, D - .67, 0xb8bec0)
    # an island of shelves in the middle, both sides
    m = W * .6
    for y in (.12, .5, .88):
        box(part, m, m + 1.5, y - .025, y, 2.7, 3.3, p['shelf'])
        wares(part, m + .04, m + 1.46, y, 2.74, .3)
    box(part, m, m + 1.5, 0, 1.3, 2.97, 3.03, p['frame'])
    solid.face([put(m, 0, 2.7), put(m + 1.5, 0, 2.7), put(m + 1.5, 1.4, 2.7), put(m, 1.4, 2.7)], 0xffffff, ('to', (0, 0, 1)))
    solid.face([put(m, 0, 3.3), put(m + 1.5, 0, 3.3), put(m + 1.5, 1.4, 3.3), put(m, 1.4, 3.3)], 0xffffff, ('to', (0, 0, 1)))
    # strip lamps under the lid
    for i in range(3):
        for b in (1.8, 5.6):
            s = W * (i + .5) / 3
            box(part, s - .6, s + .6, H - .14, H - .08, b - .07, b + .07, 0xc9cccb)
            q = [put(s - .57, H - .145, b - .05), put(s + .57, H - .145, b - .05), put(s + .57, H - .145, b + .05), put(s - .57, H - .145, b + .05)]
            part.face(q, LAMP, ('to', (0, -1, 0)), glow=6 * p['lit'])
            lamps.append((put(s, H - .35, b), 1.5 * p['lit']))
    return lamps


if __name__ == '__main__':
    body, clear, solid = Part('kiosk'), Part('panekiosk'), Part('kiosksolid')
    lamps = shop(body, clear, solid)
    body.shade(reach=.8, least=.5, rays=16)
    lamplight(body, lamps, reach=6, base=.12)
    save('kiosk.glb', [body, clear, solid])

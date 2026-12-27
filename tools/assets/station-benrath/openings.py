"""On the platforms of Benrath: railings of upright bars round the stairs, hanging round clocks, lamp masts on the open ends.
  blender -b --python tools/assets/station-benrath/openings.py"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from canopy import Roof  # noqa: E402
from kit import FIT, GALV, PLATFORMS, STEEL, Part, V, cell, save, top  # noqa: E402

BARS, RAIL, PLINTH = 0x4b5054, 0x453a37, 0x7d8182
HEAD, LIGHT = 0xdfe2e2, 0xfff4e0
#: height of a mast, as MAST in src/world/stations/benrath/plan.ts
MAST = 5.0


def railing(part, p, ring):
    """Round three sides; open where the stairs arrive, at the end with the smaller t."""
    ts, us = ring[::2], ring[1::2]
    t0, t1, left, right = min(ts), max(ts) + .09, min(us) - .09, max(us) + .09
    for a, b in (((right, t0), (right, t1)), ((left, t0), (left, t1)), ((left, t1), (right, t1))):
        (u, t), (v, w) = a, b
        long = math.hypot(v - u, w - t)
        at = lambda f, h: (u + (v - u) * f, top(p, t + (w - t) * f) + h, t + (w - t) * f)  # noqa: E731
        # a plate at the foot, a hand's breadth over the paving
        part.beam(at(0, .15), at(1, .15), .03, .2, PLINTH)
        part.beam(at(0, .3), at(1, .3), .04, .03, BARS, skip='se')
        part.beam(at(0, 1.0), at(1, 1.0), .045, .03, BARS, skip='se')
        d = (V(at(1, 0)) - V(at(0, 0))).normalized()
        over = d * .05
        part.tube(V(at(0, 1.07)) - over, V(at(1, 1.07)) + over, .032, .032, 7, RAIL, cap=True)
        n = max(2, round(long / 1.5))
        for i in range(n + 1):
            part.beam(at(i / n, 0), at(i / n, 1.04), .05, .05, BARS, up=(1, 0, 0), skip='se')
        m = round(long / .115)
        for i in range(m):
            f = (i + .5) / m
            part.beam(at(f, .3), at(f, 1.0), .022, .022, BARS, up=(1, 0, 0), skip='se')


def clock(part, r, t, u, high):
    """Round, a face to both sides; the hands are the game's."""
    y, big = top(r.p, t) + high, .33
    n = 22
    rim = [(math.cos(k / n * math.tau), math.sin(k / n * math.tau)) for k in range(n)]
    for k in range(n):
        (a, b), (c, d) = rim[k], rim[(k + 1) % n]
        part.face([(u + a * big, y + b * big, t - .09), (u + c * big, y + d * big, t - .09), (u + c * big, y + d * big, t + .09), (u + a * big, y + b * big, t + .09)], STEEL, (u, y, t))
        for s in (-1, 1):
            part.face([(u + a * big, y + b * big, t + s * .09), (u + c * big, y + d * big, t + s * .09), (u + c * .3, y + d * .3, t + s * .08), (u + a * .3, y + b * .3, t + s * .08)], STEEL, ('to', (0, 0, s)))
    for s in (-1, 1):
        part.face([(u + a * .3, y + b * .3, t + s * .08) for a, b in rim], 0xffffff, ('to', (0, 0, s)), uv=[cell('clock', .5 - s * a * .48, .5 + b * .48) for a, b in rim], glow=.7)
    part.tube((u, y + big - .01, t), (u, r.height(t, u) - .1, t), .02, .02, 6, STEEL)


def mast(part, p, t, u):
    """A zinc pole with one flat head across the platform, light below."""
    y = top(p, t)
    part.tube((u, y, t), (u, y + .5, t), .085, .08, 8, GALV)
    part.tube((u, y + .5, t), (u, y + MAST - .1, t), .058, .045, 8, GALV)
    part.box((u, y + MAST, t), (1.5, .13, .36), HEAD, skip='b')
    part.box((u, y + MAST - .075, t), (1.5, .02, .36), HEAD, skip='tlrse')
    part.box((u, y + MAST - .09, t), (1.36, .012, .24), LIGHT, skip='t', glow=3.5)


def help_post(part, p, t, u):
    """Where one can call for help: a red and blue column without a word between stair and lift, for who comes from either."""
    y = top(p, t)
    part.box((u, y + .75, t), (.34, 1.5, .2), 0x1d2f7c, skip='b')
    part.box((u, y + 1.8, t), (.34, .6, .2), 0xc9202a, skip='b')
    for s in (-1, 1):
        part.box((u, y + 1.2, t + s * .105), (.2, .3, .012), GALV)
        part.box((u, y + 1.12, t + s * .114), (.06, .06, .01), 0xd8d8d2)


if __name__ == '__main__':
    parts = []
    for key, fit in FIT.items():
        p = PLATFORMS[key]
        near, far = Part(f"near{fit['name']}"), Part(f"far{fit['name']}")
        for ring in p['holes']:
            if max(ring[::2]) - min(ring[::2]) > 4:  # the other ones are lifts
                railing(near, p, ring)
        for c in fit['clocks']:
            clock(near, Roof(p, fit), *c)
        help_post(near, p, *fit['help'])
        for part in (near, far):
            for kind, t, u, _ in p['items']:
                if kind == 'lamp':
                    mast(part, p, t, u)
        parts += [near.shade(reach=.8, least=.5), far]
    save('openings.glb', parts)

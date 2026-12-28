"""The post of a bus or tram stop as in Düsseldorf: `blender -b -noaudio --python tools/assets/props/stops.py` writes
public/models/props/stops.glb. Slim galvanised post, a framed board beside it (away from the road, at -x), a case for the timetable
below. The prints come from tools/signs/flags.py and are laid on by src/world/dressing/stop-look.ts, which has the same places."""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import Part, box, export, lin, rough, turned_on  # noqa: E402

GRIME = 4
STEEL, FRAME, DARK = lin('#92979a'), lin('#a9adae'), lin('#1a1b1c')
R = 0.038
FLAG = (0.50, 0.86, -0.318, 2.78)  # width, height, middle x and y of the prints
CASE = (0.30, 0.517, -0.218, 1.46)


def steel(p, n):
    c = 0.88 + 0.12 * rough(p, 8) + 0.09 * rough(p, 24, 4)
    return (*[v * c for v in STEEL], 0.5 + 0.1 * rough(p, 11, 3))


def frame(part, w, h, x, y, deep, edge, q):
    """Four bars round a plate."""
    part.put(box((w + 0.004, h + 0.004, deep - 0.012), (x, y, 0), 0), (*lin('#c9cccb'), 0.5), GRIME)
    if q == 0:
        return
    b = 0.004 if q == 2 else 0
    for s in (-1, 1):
        part.put(box((edge, h + 2 * edge, deep), (x + s * (w + edge) / 2, y, 0), b), (*FRAME, 0.42), GRIME, metal=0.4)
        part.put(box((w, edge, deep), (x, y + s * (h + edge) / 2, 0), b), (*FRAME, 0.42), GRIME, metal=0.4)


parts = []
for name, q in (('stop.near', 2), ('stop.mid', 1), ('stop.far', 0)):
    p = Part(name)
    sides = (4, 8, 18)[q]
    ys = (-0.1, 0.3, 0.8, 1.3, 1.8, 2.3, 2.8, 3.26) if q == 2 else (-0.1, 3.26)
    p.put(turned_on([(R, y) for y in ys], sides, (0, 0, 0), 'y'), steel, GRIME, metal=0.45)
    p.put(turned_on([(R + 0.003, 3.255), (R + 0.003, 3.275), (R * 0.6, 3.288)], sides, (0, 0, 0), 'y'), (*DARK, 0.5), GRIME)
    frame(p, *FLAG, 0.036, 0.016, q)
    frame(p, *CASE, 0.046, 0.02, q)
    if q == 2:
        p.put(turned_on([(0.085, -0.02), (0.08, 0.012), (R, 0.02)], sides, (0, 0, 0), 'y'), (*lin('#55534d'), 0.9), GRIME)
        for y in (FLAG[3] + 0.3, FLAG[3] - 0.3, CASE[3] + 0.17, CASE[3] - 0.17):
            p.put(turned_on([(R + 0.004, y - 0.016), (R + 0.004, y + 0.016)], sides, (0, 0, 0), 'y'), (*lin('#a8acaa'), 0.35), GRIME, metal=0.7)
            p.put(box((0.03, 0.03, 0.02), (-R - 0.008, y, 0), 0.003), (*lin('#a8acaa'), 0.35), GRIME, metal=0.7)
            p.put(box((0.022, 0.022, 0.02), (R + 0.01, y, 0), 0.003), (*lin('#a8acaa'), 0.35), GRIME, metal=0.7)
        for y in (-0.16, 0.16):  # hinges and lock of the case
            p.put(box((0.012, 0.05, 0.012), (CASE[2] - CASE[0] / 2 - 0.02, CASE[3] + y, -0.022), 0.002), (*DARK, 0.5), GRIME)
        p.put(box((0.014, 0.014, 0.004), (CASE[2] + CASE[0] / 2 + 0.01, CASE[3], -0.025), 0.002), (*DARK, 0.4), GRIME)
    parts.append(p)
export(os.path.join(HERE, '../../../public/models/props/stops.glb'), parts)

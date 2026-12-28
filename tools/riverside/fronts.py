#!/usr/bin/env python3
"""Walls of houses that look at the river bank: outline, foot and top of each, for src/world/riverside/fronts/.

    python3 tools/riverside/fronts.py <world folder> <id of a section> [house ...]

Prints the walls; they go into content/riverside/fronts.json. Of the houses named, all free walls are printed, whichever way they look and from 0.6 m on (a church with its apse).

Everything is measured in the world folder (state building data and heights). Styles and signs are chosen by hand in fronts.json.
A wall counts when it is at least 2.5 m long, looks to the river line of the region's bank, and no other house stands right before it.
"""
import json, math, struct, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BANK = ROOT / 'regions/de-0211-duesseldorf/content/riverside'
SECTIONS = {
    'old-town': ['casemates', 'old-harbour-bank', 'rathausufer-south'],
    'north': ['castle-steps', 'promenade-north', 'beuys-ufer', 'north-bank-south', 'north-bank'],
    'mannesmann': ['mannesmann-bank', 'mannesmann-bank-south', 'bank-at-the-bridge', 'parliament-bank'],
    'harbour': ['marina-south', 'marina-south-west', 'trade-harbour', 'trade-harbour-west'],
}
# metres inland from the line; the great houses behind the lawn stand farther back
FAR = {'mannesmann': 130}.get(sys.argv[2] if len(sys.argv) > 2 else '', 62)


def heights(world, tile):
    raw = (world / 'tiles' / tile / 'height.bin').read_bytes()
    return struct.unpack(f'<{251 * 251}f', raw)


def main():
    world, section, whole = Path(sys.argv[1]), sys.argv[2], sys.argv[3:]
    lines = [json.loads((BANK / f'{i}.json').read_text())['line'] for i in SECTIONS[section]]
    pts = [p for l in lines for p in l]
    tiles = sorted({(math.floor((p[0] + dx) / 500), math.floor((p[1] + dz) / 500)) for p in pts for dx in (-70, 0, 70) for dz in (-70, 0, 70)})
    names = [f'{i}_{j}' for i, j in tiles if (world / 'tiles' / f'{i}_{j}').exists()]
    H = {t: heights(world, t) for t in names}

    def ground(x, z):
        t = f'{math.floor(x / 500)}_{math.floor(z / 500)}'
        if t not in H: return float('nan')
        u, v = (x % 500) / 2, (z % 500) / 2
        i, j = min(249, int(u)), min(249, int(v))
        u, v, a = u - i, v - j, H[t]
        return (a[j * 251 + i] * (1 - u) + a[j * 251 + i + 1] * u) * (1 - v) + (a[(j + 1) * 251 + i] * (1 - u) + a[(j + 1) * 251 + i + 1] * u) * v

    houses, solid = [], {}
    for t in names:
        for b in json.loads((world / 'tiles' / t / 'data.json').read_text())['buildings']:
            r = b['ring']
            ring = list(zip(r[::2], r[1::2]))
            houses.append((b, t, ring, (min(r[::2]), max(r[::2]), min(r[1::2]), max(r[1::2]))))
        raw = (world / 'tiles' / t / 'buildings_col.bin').read_bytes()
        nv, nt = struct.unpack_from('<II', raw)
        v = struct.unpack_from(f'<{nv * 3}f', raw, 8)
        k = struct.unpack_from(f'<{nt * 3}I', raw, 8 + nv * 12)
        solid[t] = (v, k)

    def inside(x, z, ring):
        c = False
        for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
            if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax: c = not c
        return c

    def at_house(x, z, but=None):
        return any(b is not but and lo <= x <= hi and l2 <= z <= h2 and b.get('h', 9) > 3.5 and inside(x, z, ring) for b, _, ring, (lo, hi, l2, h2) in houses)

    def nearest(x, z):
        best = None
        for l in lines:
            for p, q in zip(l, l[1:]):
                dx, dz = q[0] - p[0], q[1] - p[1]
                n2 = dx * dx + dz * dz or 1
                s = max(0, min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / n2))
                d = math.hypot(x - p[0] - dx * s, z - p[1] - dz * s)
                if best is None or d < best[0]: best = (d, p[0] + dx * s, p[1] + dz * s)
        return best

    def top(t, a, u, long, n):
        """Upper edge of the solid wall at some places along it."""
        v, k = solid[t]
        tops = [None] * 9
        for f in range(0, len(k), 3):
            P = [(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]) for i in k[f:f + 3]]
            S = []
            for x, y, z in P:
                dx, dz = x - a[0], z - a[1]
                if abs(dx * n[0] + dz * n[1]) > 0.25: break
                S.append((dx * u[0] + dz * u[1], y))
            if len(S) < 3: continue
            for i in range(9):
                s = long * (i + 0.5) / 9
                ys = [p[1] + (q[1] - p[1]) * (s - p[0]) / (q[0] - p[0]) for p, q in zip(S, S[1:] + S[:1]) if (p[0] - s) * (q[0] - s) < 0]
                if ys and (tops[i] is None or max(ys) > tops[i]): tops[i] = max(ys)
        return [y for y in tops if y is not None]

    out = []
    for b, t, ring, box in houses:
        if b.get('h', 0) < 6: continue
        mid = ((box[0] + box[1]) / 2, (box[2] + box[3]) / 2)
        if min(math.dist(mid, p[:2]) for p in pts) > FAR + 100: continue
        turn = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ring, ring[1:] + ring[:1]))
        # the wall runs so that its outside is on the left hand seen from above with z down: outward = (-uz, ux)
        sides = list(zip(ring, ring[1:] + ring[:1]))
        if turn > 0: sides = [(q, p) for p, q in sides]
        # straight on over corners of less than four degrees
        for a, c in sides:
            long = math.dist(a, c)
            if long < (0.6 if b['id'] in whole else 2.5): continue
            u = ((c[0] - a[0]) / long, (c[1] - a[1]) / long)
            n = (-u[1], u[0])
            m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
            d, rx, rz = nearest(*m)
            if b['id'] not in whole and (d > FAR or ((rx - m[0]) * n[0] + (rz - m[1]) * n[1]) / (d or 1) < 0.35): continue
            free = [i for i in range(10) if not any(at_house(a[0] + u[0] * long * (i + .5) / 10 + n[0] * o, a[1] + u[1] * long * (i + .5) / 10 + n[1] * o, b if o < 1 else None) for o in (0.6, 4, 9))]
            if len(free) < 6: continue
            s0, s1 = long * free[0] / 10, long * (free[-1] + 1) / 10
            feet = [ground(a[0] + u[0] * s + n[0] * 1.2, a[1] + u[1] * s + n[1] * 1.2) for s in (s0 + .3, (s0 + s1) / 2, s1 - .3)]
            tops = top(t, a, u, long, n)
            if not tops: continue
            out.append({
                'house': b['id'], 'a': [round(a[0] + u[0] * s0, 2), round(a[1] + u[1] * s0, 2)], 'b': [round(a[0] + u[0] * s1, 2), round(a[1] + u[1] * s1, 2)],
                'ground': [round(feet[0], 2), round(feet[2], 2)], 'top': round(min(tops), 1), **({'gable': round(max(tops), 1)} if max(tops) - min(tops) > 0.9 else {}),
                'wall': '#' + ''.join(f'{round(255 * v):02x}' for v in b.get('wall', [.8, .78, .74])),
            })
    # where a tunnel is cut into the heights close to a wall, the street lies as high as before the rest of the house
    measured = [{'house': o['house'], 'ground': list(o['ground'])} for o in out]
    for w in out:
        street = sorted(max(o['ground']) for o in measured if o['house'] == w['house'])
        street = street[len(street) // 2]
        if min(min(o['ground']) for o in measured if o['house'] == w['house']) < street - 4: w['ground'] = [g if g > street - 1.2 else street for g in w['ground']]
    out.sort(key=lambda w: w['a'][1])
    for w in out: print(json.dumps(w))


main()

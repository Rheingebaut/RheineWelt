# /// script
# dependencies = ["osmium>=4", "pillow"]
# ///
"""Lays out the long-term pitches of the two camp sites at the Unterbach lake: content/camp/pitches.json.

  uv run regions/de-0211-duesseldorf/tools/camp/pitches.py <area.osm.pbf> <world folder> [picture.png]

Outline, lanes and houses are those of OpenStreetMap; trunks, heights and more houses those of the baked world. The pitches themselves are laid out
by rule: rows along both sides of every lane, further rows behind them over a grass way. Nobody's real pitch is copied.
The ids are kept by place in the row, so a new run with the same map gives the same ids.
"""
import json
import math
import re
import struct
import sys
from pathlib import Path

import osmium

HERE = Path(__file__).resolve().parents[2]
OUT = HERE / 'content/camp/pitches.json'
# names, gate, kiosk and wash house, set by hand
HAND = {s['id']: s for s in json.loads((HERE / 'content/camp/residents.json').read_text())['sites']}
E0, N0 = 351000, 5669000
# a pitch: width along the lane, depth away from it; the way between two rows
W, D, WAY = 9.6, 10.2, 2.6
HALF = 1.75  # half a lane

# `free`: circles (x, z, radius) without a pitch: gate, turning place, slipway, the yard of the wash house
SITES = [
    dict(id='sued', way=24597647, rows=1, share=0.93, free=[[868, -4578, 6.5], [874.4, -4588.4, 4], [827, -4533, 9]]),
    dict(id='nord', way=24535784, rows=2, share=0.95, free=[[1447.4, -5085.7, 9], [1341, -5118, 11], [1405, -5030, 7], [1545, -4981, 8]]),
]
# where the player pitches his own tent, and its way to the next lane: nothing of ours
OWN = json.loads((HERE / 'content/camp/sites.json').read_text())


def utm(lon, lat):
    a, f, k = 6378137.0, 1 / 298.257222101, 0.9996
    e2 = f * (2 - f)
    ep = e2 / (1 - e2)
    la, dl = math.radians(lat), math.radians(lon - 9)
    s, c, t = math.sin(la), math.cos(la), math.tan(la)
    n = a / math.sqrt(1 - e2 * s * s)
    T, C, A = t * t, ep * c * c, c * dl
    m = a * ((1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * la - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * la)
             + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * la) - 35 * e2**3 / 3072 * math.sin(6 * la))
    e = 500000 + k * n * (A + (1 - T + C) * A**3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * A**5 / 120)
    nn = k * (m + n * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A**4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * A**6 / 720))
    return e - E0, -(nn - N0)


class Ways(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways = {}

    def way(self, w):
        t = w.tags
        if not (w.id in {s['way'] for s in SITES} or t.get('highway') or t.get('building')):
            return
        p = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
        if p and any(6.87 < x < 6.895 and 51.19 < y < 51.203 for x, y in p):
            self.ways[w.id] = (dict(t), [utm(*q) for q in p])


def inside(p, ring):
    r = False
    for (a, b), (c, e) in zip(ring, ring[1:] + ring[:1]):
        if (b > p[1]) != (e > p[1]) and p[0] < (c - a) * (p[1] - b) / (e - b) + a:
            r = not r
    return r


def dist(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1])


def corners(x, z, h, u0, u1, w0, w1):
    s, c = math.sin(h), math.cos(h)
    return [(x + c * u + s * w, z - s * u + c * w) for u, w in ((u0, w0), (u1, w0), (u1, w1), (u0, w1))]


def grid(x, z, h, u0, u1, w0, w1, step=1.0):
    n, m = max(1, math.ceil((u1 - u0) / step)), max(1, math.ceil((w1 - w0) / step))
    s, c = math.sin(h), math.cos(h)
    return [(x + c * u + s * w, z - s * u + c * w) for u in (u0 + (u1 - u0) * i / n for i in range(n + 1)) for w in (w0 + (w1 - w0) * j / m for j in range(m + 1))]


def apart(a, b):
    """Two convex outlines do not touch."""
    for q in (a, b):
        for i in range(len(q)):
            (x0, z0), (x1, z1) = q[i], q[(i + 1) % len(q)]
            nx, nz = z1 - z0, x0 - x1
            pa, pb = [p[0] * nx + p[1] * nz for p in a], [p[0] * nx + p[1] * nz for p in b]
            if max(pa) <= min(pb) + 1e-6 or max(pb) <= min(pa) + 1e-6:
                return True
    return False


class World:
    def __init__(self, folder):
        self.folder, self.heights, self.trees, self.houses = Path(folder), {}, [], []
        for ix in (1, 2, 3):
            for iz in (-11, -10, -9):
                t = self.folder / 'tiles' / f'{ix}_{iz}'
                if not (t / 'height.bin').exists():
                    raise SystemExit(f'{t} is missing: this world does not hold the lake')
                self.heights[ix, iz] = struct.unpack('<63001f', (t / 'height.bin').read_bytes())
                for o in json.loads((t / 'data.json').read_text())['buildings']:
                    self.houses.append(list(zip(o['ring'][::2], o['ring'][1::2])))
                b = (t / 'trees.bin').read_bytes()
                for i in range(struct.unpack_from('<I', b)[0]):
                    x, z, _, h, _ = struct.unpack_from('<HHfHH', b, 4 + 16 * i)
                    # what is lower was a caravan or a hedge when the heights were measured; it is cleared away where a pitch lies
                    if h >= 500:
                        self.trees.append((ix * 500 + x / 100, iz * 500 + z / 100))

    def y(self, x, z):
        ix, iz = math.floor(x / 500), math.floor(z / 500)
        i, j = min(249, int((x - ix * 500) / 2)), min(249, int((z - iz * 500) / 2))
        return self.heights[ix, iz][j * 251 + i]


def main():
    pbf, folder = sys.argv[1:3]
    ways = Ways()
    ways.apply_file(pbf, locations=True)
    world = World(folder)
    out, seen, wrong = [], [], []
    for s in SITES:
        _, ring = ways.ways[s['way']]
        ring = ring[:-1] if ring[0] == ring[-1] else ring
        near = {k: v for k, v in ways.ways.items() if k != s['way'] and any(inside(p, ring) for p in v[1])}
        lanes = {k: v[1] for k, v in near.items() if v[0].get('highway')}
        main_lanes = {k: l for k, l in lanes.items() if near[k][0]['highway'] == 'service'}
        # as mapped, and as measured for the world that is drawn
        houses = [v[1][:-1] for v in near.values() if v[0].get('building')] + [q for q in world.houses if any(inside(p, ring) for p in q)]
        free = s['free'] + [[o['x'], o['z'], 11.5] for o in OWN]
        pitches, taken = [], []

        def fits(x, z, h):
            spots = grid(x, z, h, -W / 2, W / 2, 0, D)
            if not all(inside(p, ring) for p in spots):
                return False
            for k, l in lanes.items():
                gap = (HALF if near[k][0]['highway'] == 'service' else 1.0) + 0.2
                if any(dist(p, a, b) < gap for a, b in zip(l, l[1:]) for p in spots):
                    return False
            if any(math.hypot(p[0] - f[0], p[1] - f[1]) < f[2] for f in free for p in spots):
                return False
            me = corners(x, z, h, -W / 2, W / 2, 0, D)
            if any(not apart(me, q) for q in taken):
                return False
            small = corners(x, z, h, -W / 2 + 0.3, W / 2 - 0.3, 0.3, D - 0.3)
            if any(abs(t[0] - x) < 12 and abs(t[1] - z) < 12 and inside(t, small) for t in world.trees):
                return False
            if any(inside(p, q) or min(dist(p, a, b) for a, b in zip(q, q[1:] + q[:1])) < 1.2 for q in houses if min(math.dist(o, (x, z)) for o in q) < 40 for p in spots):
                return False
            ys = [world.y(*p) for p in spots]
            return max(ys) - min(ys) < 0.55

        # the first row of all lanes before the second row of any
        for row in range(s['rows'] + 1):
            off = HALF + 0.35 + row * (D + WAY)
            for k, line in sorted(main_lanes.items()):
                for side in (1, -1):
                    n = 0
                    for (ax, az), (bx, bz) in zip(line, line[1:]):
                        long = math.hypot(bx - ax, bz - az)
                        if long < W * 0.8:
                            continue
                        tx, tz = (bx - ax) / long, (bz - az) / long
                        # away from the lane; the pitch's own frame: -z looks to the lane
                        nx, nz = -tz * side, tx * side
                        h = math.atan2(nx, nz)
                        at = W / 2 - 3
                        while at < long - W / 2 + 3:
                            x, z = ax + tx * at + nx * off, az + tz * at + nz * off
                            if fits(x, z, h):
                                taken.append(corners(x, z, h, -W / 2 - 0.05, W / 2 + 0.05, 0, D))
                                n += 1
                                pitches.append((f'{s["id"]}-{k}-{row}{"a" if side > 0 else "b"}{n}', x, z, h))
                                at += W + 0.15
                            else:
                                at += 0.6
        lamps = []
        for k, line in sorted(main_lanes.items()):
            run = 9.0
            for (ax, az), (bx, bz) in zip(line, line[1:]):
                long = math.hypot(bx - ax, bz - az)
                while run < long:
                    tx, tz = (bx - ax) / long, (bz - az) / long
                    for side in (1, -1):
                        x, z = ax + tx * run - tz * side * (HALF + 0.12), az + tz * run + tx * side * (HALF + 0.12)
                        if inside((x, z), ring) and all(math.hypot(x - l[0], z - l[1]) > 19 for l in lamps) and all(dist((x, z), a, b) > HALF + 0.08 for l in main_lanes.values() for a, b in zip(l, l[1:])) \
                                and all(math.hypot(x - t[0], z - t[1]) > 1.2 for t in world.trees) and not any(inside((x, z), q) for q in houses + taken):
                            lamps.append([round(x, 1), round(z, 1)])
                            break
                    run += 24
                run -= long
        # what is set by hand must stand clear as well
        hand = HAND[s['id']]
        for what, (x, z, *_), r in [('board', hand['board'], 1.4)] + [('flag', f, 0.4) for f in hand['flags']] + [(k, hand[k], r) for k, r in (('kiosk', 1.9), ('wash', 4.6)) if k in hand]:
            to_lane = min(dist((x, z), a, b) for l in main_lanes.values() for a, b in zip(l, l[1:]))
            to_house = min(dist((x, z), a, b) for q in houses for a, b in zip(q, q[1:] + q[:1]))
            to_tree = min(math.hypot(x - t[0], z - t[1]) for t in world.trees)
            print(s['id'], what, 'lane %.1f house %.1f trunk %.1f' % (to_lane, to_house, to_tree))
            if not (to_lane > HALF + r and to_house > r and to_tree > r):
                wrong.append(f'{s["id"]} {what} does not stand clear')
        # some are left empty: a lawn, somebody has given up his pitch
        kept = [p for i, p in enumerate(pitches) if math.modf(math.sin(i * 12.9898 + 4.1) * 43758.5453)[0] % 1 < s['share']]
        seen.append((ring, lanes, houses, taken, lamps, s))
        out.append({
            'id': s['id'], 'lamps': lamps,
            'ways': [[[round(x, 1), round(z, 1)] for x, z in l if inside((x, z), ring)] for k, l in sorted(main_lanes.items())],
            'pitches': [[i, round(x, 2), round(z, 2), round(-math.degrees(h) % 360, 1)] for i, x, z, h in kept],
        })
        out[-1]['ways'] = [w for w in out[-1]['ways'] if sum(math.dist(a, b) for a, b in zip(w, w[1:])) > 45]
        print(s['id'], 'pitches', len(kept), 'of', len(pitches), 'lamps', len(lamps), 'ways', len(out[-1]['ways']))
    # compass = where a pitch opens to, its x, z = the middle of that edge
    text = json.dumps({'credit': '© OpenStreetMap contributors, ODbL 1.0; Geobasis NRW (dl-de/zero-2-0); the pitches are laid out by rule', 'size': [W, D], 'sites': out}, ensure_ascii=False, indent=1)
    text = re.sub(r'\[\s+([^\[\]{}]*?)\s+\]', lambda m: '[' + re.sub(r'\s*\n\s*', ' ', m.group(1)) + ']', text)
    OUT.write_text(text + '\n')
    if len(sys.argv) > 3:
        from PIL import Image, ImageDraw
        k = 5
        x0, x1, z0, z1 = 655, 1605, -5165, -4425
        im = Image.new('RGB', ((x1 - x0) * k, (z1 - z0) * k), '#cfe3bd')
        g = ImageDraw.Draw(im)
        q = lambda l: [((x - x0) * k, (z - z0) * k) for x, z in l]
        for ring, lanes, houses, taken, lamps, s in seen:
            g.polygon(q(ring), outline='#a00', width=3)
            for l in lanes.values():
                g.line(q(l), fill='#888', width=int(3.5 * k))
            for h in houses:
                g.polygon(q(h), fill='#a55')
            for t in taken:
                g.polygon(q(t), fill='#fff', outline='#333')
                g.line(q(t[:2]), fill='#06c', width=4)
            for x, z in lamps:
                g.ellipse([*q([(x - 0.7, z - 0.7)])[0], *q([(x + 0.7, z + 0.7)])[0]], fill='#e90')
            for x, z, r in s['free'] + [[o['x'], o['z'], 11.5] for o in OWN]:
                g.ellipse([*q([(x - r, z - r)])[0], *q([(x + r, z + r)])[0]], outline='#00f', width=3)
        for x, z in world.trees:
            g.ellipse([*q([(x - 0.5, z - 0.5)])[0], *q([(x + 0.5, z + 0.5)])[0]], fill='#070')
        im.save(sys.argv[3])
    if wrong:
        raise SystemExit('\n'.join(wrong))


main()

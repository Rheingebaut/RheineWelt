"""The ways below the station as rooms (content/traffic/rails/benrath-ways.json): where walls stand, as src/world/stations/ways.ts
works it out for what is solid; and faces cut into fields, so that joints of formwork, dirt and lamp light lie on them."""
import json
import math

from kit import RAILS, V, cell
from mathutils.bvhtree import BVHTree

WAY = json.loads((RAILS / 'benrath-ways.json').read_text())['ways'][0]
BASE = WAY['parts'][0]['f'][0]
OX, OZ = WAY['x'], WAY['z']
#: size of the picture `concrete` in metres
WIDE, HIGH = 3.6, 3.3
FIELD, ROW = 1.2, 1.1


def here(x, y, z):
    """From the game's metres into the frame of the way."""
    return (x - OX, y - BASE, -(z - OZ))


class Room:
    def __init__(self, part):
        v = part['ring']
        self.ring = [(v[i], v[i + 1]) for i in range(0, len(v), 2)]
        self.f, self.t, self.roof, self.gate = part['f'], part['t'], part.get('roof', False), part.get('gate', [])
        self.mid = tuple(sum(q[k] for q in self.ring) / len(self.ring) for k in (0, 1))

    def holds(self, x, z):
        n = len(self.ring)
        s = [(b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) for a, b in ((self.ring[i], self.ring[(i + 1) % n]) for i in range(n))]
        return min(s) >= 0 or max(s) <= 0

    def height(self, h, x, z):
        (ax, az), (bx, bz), (cx, cz) = self.ring[0], self.ring[1], self.ring[-1]
        d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        u, v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d
        return h[0] + u * (h[1] - h[0]) + v * (h[-1] - h[0])


ROOMS = [Room(p) for p in WAY['parts']]


def below(room):
    """So far a wall goes on under its floor: the steps of a stair lie up to half a step under its slope."""
    return .3 if max(room.f) - min(room.f) > .6 else .04


def walls():
    """(room, a, b, low at a, low at b, high at a, high at b); a and b = x, z."""
    for room in ROOMS:
        n = len(room.ring)
        over = .09 if room.roof else 0  # into the ceiling
        for i in range(n):
            a, b = room.ring[i], room.ring[(i + 1) % n]
            long = math.dist(a, b)
            ux, uz = (b[0] - a[0]) / long, (b[1] - a[1]) / long
            ox, oz = uz, -ux
            if (a[0] + ox - room.mid[0]) ** 2 + (a[1] + oz - room.mid[1]) ** 2 < (a[0] - ox - room.mid[0]) ** 2 + (a[1] - oz - room.mid[1]) ** 2:
                ox, oz = -ox, -oz
            count = max(1, math.ceil(long / .02))

            def beyond(q):
                s = (q + .5) / count * long
                x, z = a[0] + ux * s + ox * .04, a[1] + uz * s + oz * .04
                best = None
                for r in ROOMS:
                    if r is not room and r.holds(x, z) and (best is None or r.height(r.t, x, z) > best.height(best.t, x, z)):
                        best = r
                return best
            q = 0
            while q < count:
                nxt, e = beyond(q), q + 1
                while e < count and beyond(e) is nxt:
                    e += 1
                s0, s1 = q / count * long - .004, e / count * long + .004
                p0, p1 = (a[0] + ux * s0, a[1] + uz * s0), (a[0] + ux * s1, a[1] + uz * s1)
                f0, f1, t0, t1 = room.height(room.f, *p0), room.height(room.f, *p1), room.height(room.t, *p0), room.height(room.t, *p1)
                if nxt is None:
                    if i not in room.gate:
                        yield room, p0, p1, f0 - below(room), f1 - below(room), t0 + over, t1 + over
                else:
                    g0, g1, r0, r1 = nxt.height(nxt.f, *p0), nxt.height(nxt.f, *p1), nxt.height(nxt.t, *p0), nxt.height(nxt.t, *p1)
                    if nxt.roof and (r0 + r1) / 2 < (t0 + t1) / 2 - .05:
                        yield room, p0, p1, max(f0, r0), max(f1, r1), t0 + over, t1 + over
                    if (g0 + g1) / 2 > (f0 + f1) / 2 + .3:
                        yield room, p0, p1, f0 - below(room), f1 - below(room), g0, g1
                q = e


def half(poly, k, limit, keep):
    """The part of a polygon on one side of a line across its coordinate k."""
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        dp, dq = (p[k] - limit) * keep, (q[k] - limit) * keep
        if dp >= 0:
            out.append(p)
        if dp * dq < 0:
            f = dp / (dp - dq)
            out.append(tuple(u + (v - u) * f for u, v in zip(p, q)))
    return out


def fields(poly, size=(FIELD, ROW), whole=(WIDE, HIGH), shift=(0, 0)):
    """Cuts a flat polygon (s, y) at a grid; gives each piece, its places in the picture (0 … 1) and the number of its large field."""
    los, his = [min(p[k] for p in poly) for k in (0, 1)], [max(p[k] for p in poly) for k in (0, 1)]
    poly = [(p[0] + shift[0], p[1] + shift[1]) for p in poly]
    los, his = [v + d for v, d in zip(los, shift)], [v + d for v, d in zip(his, shift)]
    for i in range(math.floor(los[0] / size[0]), math.ceil(his[0] / size[0] - 1e-6)):
        strip = half(half(poly, 0, i * size[0], 1), 0, (i + 1) * size[0], -1)
        if len(strip) < 3:
            continue
        for j in range(math.floor(los[1] / size[1]), math.ceil(his[1] / size[1] - 1e-6)):
            piece = half(half(strip, 1, j * size[1], 1), 1, (j + 1) * size[1], -1)
            if len(piece) < 3 or abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(piece, piece[1:] + piece[:1]))) < 2e-4:
                continue
            m, n = math.floor((i + .5) * size[0] / whole[0]), math.floor((j + .5) * size[1] / whole[1])
            uv = [(p[0] / whole[0] - m, p[1] / whole[1] - n) for p in piece]
            yield [(p[0] - shift[0], p[1] - shift[1]) for p in piece], uv, (m, n)


def tone(rnd, colour, amount):
    k = 1 + rnd.uniform(-amount, amount)
    return [c * k for c in colour]


def lamplight(part, lamps, reach=7.0, base=.05, share_at=lambda p: 1):
    """Adds to the glow of every point what reaches it from the lamps ((u, y, t), strength), which light it at night."""
    verts, polys = [], []
    for f in part.faces:
        polys.append(tuple(range(len(verts), len(verts) + len(f))))
        verts += [c[0] for c in f]
    tree = BVHTree.FromPolygons(verts, polys)
    spots = [(V(p), k) for p, k in lamps]
    seen = {}
    #: thin things that lie on a level floor stay as dark as that floor, which the lamps light less
    level = [h + .0235 - BASE for h in {room.f[0] for room in ROOMS if max(room.f) - min(room.f) < .02}]
    for f in part.faces:
        if f[0][4] > .5:
            continue
        lies = f[0][1][1] > .99 and any(all(abs(c[0][1] - h) < .004 for c in f) for h in level)
        mid = sum((V(c[0]) for c in f), V((0, 0, 0))) / len(f)
        for i, (p, n, uv, c, g) in enumerate(f):
            key = tuple(round(x, 2) for x in (*p, *n))
            if key not in seen:
                o, n_, got = V(p) + (mid - V(p)) * .06 + V(n) * .02, V(n), base
                for q, k in spots:
                    d = q - o
                    r = d.length
                    if r > reach or r < 1e-3:
                        continue
                    cos = d.dot(n_) / r
                    # light that goes round by the walls
                    share = max(0, cos) * .8 + .2
                    if cos > -.4 and tree.ray_cast(o, d / r, r - .16)[0] is None:
                        got += k * share / (r * r + .8) * (1 - (r / reach) ** 2)
                seen[key] = min(2.4, got) * share_at(p)
            f[i] = (p, n, uv, c, g + seen[key] * (.22 if lies else 1))


def concrete_uv(uv):
    return [cell('concrete', min(1, max(0, a)), min(1, max(0, b))) for a, b in uv]

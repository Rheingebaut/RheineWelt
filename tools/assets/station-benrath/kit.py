"""Shared by the Blender scripts of this folder: flat and round pieces in the frame of a platform, soft shade in the
corners, export. A point is (u, y, t): metres to the right of the platform's axis, above its first end, along the axis.
Colours are given as 0xrrggbb; places in the picture are those of `PICTURE` in src/world/stations/look.ts."""
import json
import math
import random
import struct
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve()
ROOT = next(p for p in HERE.parents if (p / 'package.json').exists())
RAILS = ROOT / 'regions/de-0211-duesseldorf/content/traffic/rails'
OUT = ROOT / 'public/models/station-benrath'
FIT = json.loads((RAILS / 'benrath.json').read_text())['platforms']
PLATFORMS = {p['id']: p for s in json.loads((RAILS / 'stations.json').read_text())['stations'] for p in s['platforms'] if p['id'] in FIT}
SIZE = 1024
#: x, y from the top left, width, height
CELLS = {'white': (0, 0, 32, 32), 'clock': (0, 40, 200, 200), 'screen': (0, 242, 92, 78), 'goods': (132, 0, 888, 39), 'papers': (96, 242, 104, 78), 'wood': (210, 302, 390, 16), 'holes': (610, 302, 408, 16), 'boards0': (0, 728, 1024, 128), 'boards1': (0, 860, 1024, 128), 'concrete': (800, 40, 220, 260), 'brick': (0, 990, 1024, 33)}
STEEL = 0x363a40
GALV = 0x9aa0a2
GLOW_MOST = 8


def rgb(h):
    return [((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in (h >> 16 & 255, h >> 8 & 255, h & 255)]


def cell(name, a, b):
    """A place in a part of the picture: a to the right, b upwards, both 0 … 1."""
    x, y, w, h = CELLS[name]
    return ((x + 1.5 + a * (w - 3)) / SIZE, 1 - (y + 1.5 + (1 - b) * (h - 3)) / SIZE)


def top(p, t):
    """Height of a platform at t above its first end."""
    k = min(len(p['y']) - 1, max(0, t / p['step']))
    i = min(len(p['y']) - 2, int(k))
    return p['y'][i] + (p['y'][i + 1] - p['y'][i]) * (k - i) - p['y'][0]


V = Vector


class Part:
    def __init__(self, name):
        self.name, self.faces, self.even = name, [], set()
        self.rnd = random.Random(name)

    def face(self, points, colour, out, uv=None, glow=0, normals=None, dim=1.0, even=False):
        """A flat piece that looks away from the point `out`, or along it if it is ('to', direction). even: `shade`
        leaves it as it is (a plate round something that stands out a little)."""
        pts = [V(p) for p in points]
        mid = sum(pts, V((0, 0, 0))) / len(pts)
        n = sum(((pts[i] - pts[0]).cross(pts[i + 1] - pts[0]) for i in range(1, len(pts) - 1)), V((0, 0, 0)))
        if n.length < 1e-9:
            return
        n.normalize()
        want = V(out[1]) if out[0] == 'to' else mid - V(out)
        # the frame is left-handed for the game's x, y, z = u, y, -t: the order of the corners turns round there
        turn = n.dot(want) > 0
        if not turn:
            n = -n
        c = [q * dim for q in (rgb(colour) if isinstance(colour, int) else colour)]
        glow = glow if isinstance(glow, (list, tuple)) else [glow] * len(pts)
        uv = uv or [cell('white', .5, .5)] * len(pts)
        if even:
            self.even.add(len(self.faces))
        order = range(len(pts) - 1, -1, -1) if turn else range(len(pts))
        self.faces.append([(tuple(pts[i]), tuple(V(normals[i]).normalized()) if normals else tuple(n), uv[i], c, glow[i]) for i in order])

    def beam(self, a, b, wide, high, colour, up=(0, 1, 0), skip='', glow=0):
        """A bar from a to b. skip: any of t(op) b(ottom) l(eft) r(ight) s(tart) e(nd)."""
        a, b = V(a), V(b)
        d = (b - a).normalized()
        side = d.cross(V(up)).normalized() * (wide / 2)
        rise = side.cross(d).normalized() * (high / 2)
        p = {(x, y, z): (a if z < 0 else b) + side * x + rise * y for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)}
        for key, axis, s in (('t', 1, 1), ('b', 1, -1), ('l', 0, -1), ('r', 0, 1), ('s', 2, -1), ('e', 2, 1)):
            if key in skip:
                continue
            o = [k for k in range(3) if k != axis]
            corners = []
            for f, g in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]
                k[axis], k[o[0]], k[o[1]] = s, f, g
                corners.append(p[tuple(k)])
            self.face(corners, colour, (a + b) / 2, glow=glow)

    def box(self, mid, size, colour, skip='', glow=0):
        """size = along u, up, along t. Faces to leave out as in `beam`, s = the end with the smaller t."""
        m, h = V(mid), V((0, 0, size[2] / 2))
        self.beam(m - h, m + h, size[0], size[1], colour, skip=skip, glow=glow)

    def tube(self, a, b, r0, r1, sides, colour, glow=0, cap=False):
        a, b = V(a), V(b)
        d = (b - a).normalized()
        x = d.cross(V((0, 1, 0)) if abs(d.y) < .9 else V((1, 0, 0))).normalized()
        y = d.cross(x)
        ring = [x * math.cos(k / sides * math.tau) + y * math.sin(k / sides * math.tau) for k in range(sides)]
        for k in range(sides):
            m, n = ring[k], ring[(k + 1) % sides]
            self.face([a + m * r0, a + n * r0, b + n * r1, b + m * r1], colour, ('to', m + n), glow=glow, normals=[m, n, n, m])
        if cap:
            self.face([b + m * r1 for m in ring], colour, ('to', d), glow=glow)
            self.face([a + m * r0 for m in ring], colour, ('to', -d), glow=glow)

    def ball(self, mid, r, sides, rings, colour, glow=0):
        m = V(mid)

        def at(i, k):
            a, b = i / rings * math.pi, k / sides * math.tau
            return V((math.sin(a) * math.cos(b), -math.cos(a), math.sin(a) * math.sin(b)))
        for i in range(rings):
            for k in range(sides):
                q = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]
                q = [v for j, v in enumerate(q) if (v - q[j - 1]).length > 1e-5]
                self.face([m + v * r for v in q], colour, m, glow=glow, normals=q)

    def shade(self, reach=1.5, least=.42, rays=40):
        """Darkens each corner by how much stands close to it."""
        verts, polys = [], []
        for f in self.faces:
            polys.append(tuple(range(len(verts), len(verts) + len(f))))
            verts += [c[0] for c in f]
        tree = BVHTree.FromPolygons(verts, polys)
        rnd = random.Random(3)
        dirs = []
        while len(dirs) < rays:
            d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            if .1 < d.length < 1:
                dirs.append(d.normalized())
        seen = {}
        for k, f in enumerate(self.faces):
            if k in self.even:
                continue
            mid = sum((V(c[0]) for c in f), V((0, 0, 0))) / len(f)
            for i, (p, n, uv, c, g) in enumerate(f):
                key = tuple(round(x, 3) for x in (*p, *n))
                if key not in seen:
                    n_ = V(n)
                    # a little into the face: a corner that touches another piece is not black
                    o = V(p) + (mid - V(p)) * .04 + n_ * .012
                    hit = 0
                    for d in dirs:
                        r = tree.ray_cast(o, (d + n_ * 1.001).normalized(), reach)
                        if r[0] is not None:
                            hit += 1 - r[3] / reach * .7
                    seen[key] = least + (1 - least) * (1 - hit / rays)
                f[i] = (p, n, uv, [q * seen[key] for q in c], g)
        return self


def part_of(part, name, pick):
    """Takes the pieces for which pick(number, corners) holds out of a finished part, as a part of its own."""
    out = Part(name)
    chosen = [bool(pick(i, f)) for i, f in enumerate(part.faces)]
    out.faces = [f for f, c in zip(part.faces, chosen) if c]
    part.faces = [f for f, c in zip(part.faces, chosen) if not c]
    return out


def save(file, parts):
    """Places in 16 bits (the node says how large and from where), normals in bytes, colours as the roots of their light in
    bytes with the glow in the fourth (KHR_mesh_quantization): read back by src/world/stations/benrath/load.ts."""
    blob, views, accs, meshes, nodes = bytearray(), [], [], [], []

    def add(arr, target, ctype, kind, norm=False, lo=None, hi=None):
        arr = np.ascontiguousarray(arr)
        data = arr.tobytes()
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target}
        blob.extend(data + b'\0' * (-len(data) % 4))
        if target == 34962:
            view['byteStride'] = arr.dtype.itemsize * arr.shape[1]
        views.append(view)
        accs.append({'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': kind, **({'normalized': True} if norm else {}), **({'min': lo, 'max': hi} if lo else {})})
        return len(accs) - 1

    for part in parts:
        index, keep, tris = {}, [], []
        for f in part.faces:
            q = []
            for c in f:
                key = tuple(round(x, 4) for x in (*c[0], *c[1], *c[2], *c[3], c[4]))
                if key not in index:
                    index[key] = len(keep)
                    keep.append(c)
                q.append(index[key])
            tris += [(q[0], q[k], q[k + 1]) for k in range(1, len(q) - 1)]
        real = np.array([(p[0], p[1], -p[2]) for p, *_ in keep])
        middle = (real.min(0) + real.max(0)) / 2
        scale = float(np.abs(real - middle).max()) / 32767
        P = np.zeros((len(keep), 4), np.int16)
        P[:, :3] = np.round((real - middle) / scale)
        N = np.zeros((len(keep), 4), np.int8)
        N[:, :3] = np.round(np.array([(n[0], n[1], -n[2]) for _, n, *_ in keep]) * 127)
        # glTF counts the picture from above, the game's own pictures from below: as the game has it
        U = np.round(np.array([uv for _, _, uv, *_ in keep]) * 65535).astype(np.uint16)
        C = np.round(np.sqrt(np.clip(np.array([(*c, g / GLOW_MOST) for *_, c, g in keep]), 0, 1)) * 255).astype(np.uint8)
        attributes = {'POSITION': add(P, 34962, 5122, 'VEC3', lo=P[:, :3].min(0).tolist(), hi=P[:, :3].max(0).tolist()), 'NORMAL': add(N, 34962, 5120, 'VEC3', True),
                      'TEXCOORD_0': add(U, 34962, 5123, 'VEC2', True), 'COLOR_0': add(C, 34962, 5121, 'VEC4', True)}
        big = len(keep) > 65535
        meshes.append({'name': part.name, 'primitives': [{'attributes': attributes, 'indices': add(np.array(tris, np.uint32 if big else np.uint16).reshape(-1), 34963, 5125 if big else 5123, 'SCALAR')}]})
        nodes.append({'name': part.name, 'mesh': len(meshes) - 1, 'scale': [scale] * 3, 'translation': middle.tolist()})
        print(f'  {part.name}: {len(tris)} triangles, {len(keep)} points')
    doc = {'asset': {'version': '2.0', 'generator': 'tools/assets/station-benrath'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    OUT.mkdir(parents=True, exist_ok=True)
    data = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    (OUT / file).write_bytes(data)
    print(f'{file}: {len(data) / 1e3:.0f} KB')

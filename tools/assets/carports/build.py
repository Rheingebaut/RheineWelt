"""The parts of the carports and their picture, made by rule in Blender (5.x, headless):

    blender -b --python tools/assets/carports/build.py -- public/models/carports [checks folder]

No files from others go in. Writes parts.glb, color.jpg, orm.jpg, normal.jpg.
A part is modelled at a size of its own; src/world/carports/build.ts makes it longer by moving its two halves apart, so
that ends, bevels, bolts and boards keep their size. Axes are the game's: x right, y up, front = -z, metres.
What a corner is made of stands in its texture coordinates: u = band of the picture + 8 x axis the grain runs along,
v = 1 when it takes the colour of the copy. build.ts works out the real coordinates from the finished size.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 1024
# name: first row, rows, times it repeats per metre along the grain. Must fit BANDS in src/world/carports/build.ts.
BANDS = {'wood': (0, 256, 1 / 2), 'concrete': (256, 256, 1 / 4), 'zinc': (512, 128, 1 / 2), 'plain': (640, 64, 1 / 2), 'felt': (704, 128, 1 / 8),
         'clay': (832, 64, 1 / 6), 'sheet': (896, 64, 1 / 6), 'moss': (960, 64, 1 / 4)}
NAMES = list(BANDS)
X, Y, Z = 0, 1, 2


# ---------------------------------------------------------------- the picture
def noise(h, w, cells_y, cells_x, seed, octaves=4, fall=0.5):
    """Value noise that repeats in both directions."""
    rng = np.random.default_rng(seed)
    out, amp, total = np.zeros((h, w)), 1.0, 0.0
    for o in range(octaves):
        cy, cx = max(1, int(cells_y * 2 ** o)), max(1, int(cells_x * 2 ** o))
        if cy > h or cx > w:
            break
        g = rng.random((cy, cx))
        y, x = np.arange(h) * cy / h, np.arange(w) * cx / w
        iy, ix = y.astype(int), x.astype(int)
        fy, fx = y - iy, x - ix
        fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None]
        a, b = g[iy][:, ix], g[iy][:, (ix + 1) % cx]
        c, d = g[(iy + 1) % cy][:, ix], g[(iy + 1) % cy][:, (ix + 1) % cx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        total += amp
        amp *= fall
    return out / total


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def picture():
    colour, height = np.ones((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE))
    rough, metal = np.full((SIZE, SIZE), 0.8), np.zeros((SIZE, SIZE))

    def band(name):
        y, h, _ = BANDS[name]
        return slice(y, y + h), h

    # wood: grain is noise squeezed across the board, bent round the knots, with cracks
    s, h = band('wood')
    rng = np.random.default_rng(5)
    yy, xx = np.mgrid[0:h, 0:SIZE].astype(float)
    bend, knots = np.zeros((h, SIZE)), np.zeros((h, SIZE))
    for _ in range(11):
        kx, ky, r = rng.random() * SIZE, rng.random() * h, 3 + 6 * rng.random()
        dx = (xx - kx + SIZE / 2) % SIZE - SIZE / 2
        dy = (yy - ky + h / 2) % h - h / 2
        d = np.hypot(dx / 2.6, dy)
        bend += np.sign(dy) * r * 1.3 * np.exp(-(d / (r * 2.4)) ** 2)
        knots = np.maximum(knots, np.exp(-(d / r) ** 4))
    rows = (yy - bend + 9 * noise(h, SIZE, 2, 3, 8, 3)) % h
    lines = noise(h, 8, 60, 1, 9, 3)[:, 0]
    fine = noise(h, 8, 128, 1, 10, 1)[:, 0]
    grain = np.interp(rows, np.arange(h), lines) * 0.65 + np.interp(rows, np.arange(h), fine) * 0.35
    fibre = noise(h, SIZE, 128, 24, 12, 2)
    cracks = step(0.74, 0.84, noise(h, SIZE, 64, 5, 13, 2))
    tone = noise(h, SIZE, 4, 3, 14, 3)
    v = 0.62 + 0.42 * (grain - 0.5) + 0.22 * (fibre - 0.5) + 0.34 * (tone - 0.5)
    v = v * (1 - 0.38 * knots) * (1 - 0.3 * cracks)
    colour[s] = np.stack([v * 1.04, v, v * (0.95 + 0.05 * grain)], -1)
    height[s] = 1.5 * grain + 0.6 * fibre - 2.2 * cracks - 0.6 * knots
    rough[s] = 0.86

    # concrete: clouds, small holes, fine sand
    s, h = band('concrete')
    clouds, sand = noise(h, SIZE, 3, 6, 21, 5), np.random.default_rng(22).random((h, SIZE))
    holes = step(0.93, 0.97, noise(h, SIZE, 128, 512, 23, 1))
    runs = noise(h, SIZE, 24, 3, 24, 2)  # along the grain: rain runs down, the grain is upright
    v = 0.66 + 0.30 * (clouds - 0.5) + 0.07 * (sand - 0.5) - 0.2 * holes + 0.20 * (runs - 0.5)
    colour[s] = np.stack([v, v * 0.985, v * 0.95], -1)
    height[s] = 1.2 * clouds - 2.4 * holes + 0.5 * sand
    rough[s] = 0.92

    # zinc: crystals, dull
    s, h = band('zinc')
    pts = np.random.default_rng(31).random((420, 2)) * [h, SIZE]
    tones = np.random.default_rng(32).random(420)
    yy, xx = np.mgrid[0:h, 0:SIZE]
    near, who = np.full((h, SIZE), 1e9), np.zeros((h, SIZE), int)
    for i, (py, px) in enumerate(pts):
        d = ((yy - py + h / 2) % h - h / 2) ** 2 + ((xx - px + SIZE / 2) % SIZE - SIZE / 2) ** 2
        who = np.where(d < near, i, who)
        near = np.minimum(near, d)
    v = 0.60 + 0.11 * (tones[who] - 0.5) + 0.16 * (noise(h, SIZE, 2, 6, 33, 4) - 0.5)
    colour[s] = np.stack([v * 0.97, v, v * 1.02], -1)
    rough[s], metal[s] = 0.55 + 0.12 * tones[who], 0.55

    # plain: painted metal, plastic, glass
    s, h = band('plain')
    v = 0.92 + 0.10 * (noise(h, SIZE, 2, 12, 41, 4) - 0.5)
    colour[s] = v[..., None]
    rough[s] = 0.42

    # roofing felt: slate chips, seams every metre of the lane, ponds that dried
    s, h = band('felt')
    chips = np.random.default_rng(51).random((h, SIZE))
    ponds = noise(h, SIZE, 2, 10, 52, 4)
    v = 0.60 + 0.22 * (chips - 0.5) + 0.40 * (ponds - 0.5)
    colour[s] = np.stack([v, v, v * 0.98], -1)
    height[s] = chips * 0.8
    rough[s] = 0.95

    # clay: fired, with sand and dark clouds
    s, h = band('clay')
    v = 0.78 + 0.35 * (noise(h, SIZE, 3, 40, 61, 4) - 0.5) + 0.08 * (np.random.default_rng(62).random((h, SIZE)) - 0.5)
    colour[s] = v[..., None]
    height[s] = 0.8 * noise(h, SIZE, 32, 256, 63, 1)
    rough[s] = 0.7

    # sheet: plastic grown dull, dirt and moss in spots
    s, h = band('sheet')
    dull, dirt = noise(h, SIZE, 2, 20, 71, 4), noise(h, SIZE, 10, 130, 72, 3)
    m = step(0.60, 0.72, dirt * 0.7 + dull * 0.3)[..., None]
    v = (0.90 + 0.25 * (dull - 0.5))[..., None]
    colour[s] = v * (1 - m) + np.array([0.30, 0.36, 0.17]) * m
    rough[s] = 0.45 + 0.4 * m[..., 0]
    height[s] = 1.5 * m[..., 0]

    # moss and stonecrop: small heads
    s, h = band('moss')
    heads = noise(h, SIZE, 16, 256, 81, 2)
    v = 0.40 + 0.75 * heads
    colour[s] = v[..., None]
    height[s] = 5 * heads
    rough[s] = 0.95

    # relief to normals (green up, as glTF has it), each band for itself
    normal = np.zeros((SIZE, SIZE, 3))
    for name in BANDS:
        s, h = band(name)
        k = height[s]
        gx = (np.roll(k, -1, 1) - np.roll(k, 1, 1)) * 0.5
        gy = (np.roll(k, -1, 0) - np.roll(k, 1, 0)) * 0.5
        n = np.stack([-gx, gy, np.ones_like(gx)], -1)
        normal[s] = n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5
    save('color', np.clip(colour, 0, 1), 88)
    save('normal', normal, 88)
    save('orm', np.stack([np.ones_like(rough), rough, metal], -1), 82)


def save(name, data, quality):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    img.colorspace_settings.name = 'Non-Color'  # the numbers go into the file as they are
    rgba = np.ones((SIZE, SIZE, 4), np.float32)
    rgba[..., :3] = data[::-1]
    img.pixels.foreach_set(rgba.ravel())
    sc = bpy.context.scene
    sc.view_settings.view_transform, sc.display_settings.display_device = 'Raw', 'sRGB'
    sc.render.image_settings.file_format, sc.render.image_settings.quality = 'JPEG', quality
    img.save_render(os.path.join(OUT, f'{name}.jpg'), scene=sc)


# ---------------------------------------------------------------- shapes
def B(p):
    return Vector((p[0], -p[2], p[1]))


class Part:
    """One mesh of the file, from pieces that each bring their stuff and colour."""

    def __init__(self, name):
        self.name, self.v, self.f, self.n, self.c, self.uv = name, [], [], [], [], []

    def mesh(self, m, band, axis, colour, tint=1, angle=35):
        """Takes a Blender mesh (in Blender's axes) over."""
        m.shade_smooth()
        m.set_sharp_from_angle(angle=math.radians(angle))
        normals = [Vector(n.vector) for n in m.corner_normals]
        for p in m.polygons:
            base = len(self.v)
            for k, i in enumerate(p.vertices):
                co = m.vertices[i].co
                self.v.append(co.copy())
                self.n.append(normals[p.loop_indices[k]])
                c = colour((co.x, co.z, -co.y)) if callable(colour) else colour
                self.c.append((*c, 0))
                self.uv.append((NAMES.index(band) + 8 * axis, tint))
            self.f.append(tuple(range(base, base + len(p.vertices))))
        bpy.data.meshes.remove(m)
        return self

    def poly(self, corners, band, axis, colour=(1, 1, 1), tint=1):
        """A flat face, corners counter-clockwise seen from its front."""
        q = [B(p) for p in corners]
        n = (q[1] - q[0]).cross(q[2] - q[0]).normalized()
        base = len(self.v)
        for p in q:
            self.v.append(p)
            self.n.append(n)
            self.c.append((*colour, 0))
            self.uv.append((NAMES.index(band) + 8 * axis, tint))
        self.f.append(tuple(range(base, base + len(q))))
        return self

    def done(self):
        m = bpy.data.meshes.new(self.name)
        m.from_pydata(self.v, [], self.f)
        m.normals_split_custom_set_from_vertices(self.n)
        a = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', [x for c in self.c for x in c])
        u = m.uv_layers.new(name='UVMap')
        for loop in m.loops:
            s, t = self.uv[loop.vertex_index]
            u.data[loop.index].uv = (s, 1 - t)  # the exporter turns v round
        o = bpy.data.objects.new(self.name, m)
        bpy.context.collection.objects.link(o)
        return o


def solid(size, at=(0, 0, 0), bevel=0.0, segments=1, turn=None, shape=None):
    """A box by size and middle, its edges broken."""
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    for v in b.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[2], v.co.z * size[1]))
        if shape:
            v.co = B(shape((v.co.x, v.co.z, -v.co.y)))
    if bevel:
        bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=segments, affect='EDGES', profile=0.5)
    m = bpy.data.meshes.new('box')
    b.to_mesh(m)
    b.free()
    if turn:
        m.transform(turn)
    m.transform(__import__('mathutils').Matrix.Translation(B(at)))
    return m


def sweep(profile, length=1.0, closed=False, axis=X):
    """A section (two coordinates each) drawn along an axis; without ends when it is open."""
    n = len(profile)
    v, f = [], []
    for s in (-length / 2, length / 2):
        for a, b in profile:
            v.append(B({X: (s, b, a), Y: (a, s, b), Z: (a, b, s)}[axis]))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        f.append((i, j, n + j, n + i))
    m = bpy.data.meshes.new('sweep')
    m.from_pydata(v, [], f)
    m.update()
    return m


def flip(m):
    m.flip_normals()
    return m


def pipe(points, radius, sides=8):
    c = bpy.data.curves.new('pipe', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', radius, max(0, sides // 2 - 2)
    s = c.splines.new('POLY')
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*B(p), 1)
    o = bpy.data.objects.new('pipe', c)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    m = bpy.data.meshes.new_from_object(o)
    bpy.data.objects.remove(o)
    return m


W, ZINC, IRON = (1, 1, 1), (0.95, 0.96, 0.98), (0.30, 0.30, 0.31)


def round_section(r, sides, start=0.0, turn=math.tau, back=False):
    pts = [(r * math.cos(start + turn * i / sides), r * math.sin(start + turn * i / sides)) for i in range(sides + (turn < math.tau))]
    return pts[::-1] if back else pts


def parts():
    out = []

    def part(name):
        p = Part(name)
        out.append(p)
        return p

    # a squared timber along x; its section is made any size the same way as its length
    part('timber').mesh(solid((1, 0.1, 0.1), bevel=0.006), 'wood', X, W)
    # the same standing: a post without foot
    part('post').mesh(solid((0.1, 1, 0.1), bevel=0.007), 'wood', Y, W)
    # a brace with ends cut at 45 degrees, lying along x, long side down
    part('brace').mesh(solid((1, 0.1, 0.08), shape=lambda p: (p[0] - math.copysign(0.1, p[0]) if p[1] > 0 else p[0], p[1], p[2])), 'wood', X, W)
    # weatherboard: thick lower edge that laps over the next
    part('board').poly([(0.5, -0.07, -0.024), (-0.5, -0.07, -0.024), (-0.5, 0.075, -0.008), (0.5, 0.075, -0.008)], 'wood', X) \
        .poly([(-0.5, -0.07, -0.024), (0.5, -0.07, -0.024), (0.5, -0.07, 0), (-0.5, -0.07, 0)], 'wood', X, (0.45, 0.45, 0.45)) \
        .poly([(-0.5, -0.07, 0), (0.5, -0.07, 0), (0.5, 0.075, 0), (-0.5, 0.075, 0)], 'wood', X) \
        .poly([(0.5, -0.07, 0), (0.5, -0.07, -0.024), (0.5, 0.075, -0.008), (0.5, 0.075, 0)], 'wood', X) \
        .poly([(-0.5, 0.075, 0), (-0.5, 0.075, -0.008), (-0.5, -0.07, -0.024), (-0.5, -0.07, 0)], 'wood', X)
    # upright boarding, one board of 14 cm with the batten over its joint
    b = part('upright')
    for z, s in ((-0.012, 1), (0.012, -1)):
        q = [(-0.07, -0.5, z), (-0.07, 0.5, z), (0.07, 0.5, z), (0.07, -0.5, z)]
        b.poly(q if s > 0 else q[::-1], 'wood', Y)
    for x0, x1 in ((0.045, 0.095),):
        z = -0.036
        b.poly([(x0, -0.5, z), (x0, 0.5, z), (x1, 0.5, z), (x1, -0.5, z)], 'wood', Y, (1.08, 1.08, 1.08))
        b.poly([(x0, -0.5, -0.012), (x0, 0.5, -0.012), (x0, 0.5, z), (x0, -0.5, z)], 'wood', Y, (0.6, 0.6, 0.6))
        b.poly([(x1, -0.5, z), (x1, 0.5, z), (x1, 0.5, -0.012), (x1, -0.5, -0.012)], 'wood', Y, (0.6, 0.6, 0.6))

    # post shoe: pin, plate on the ground, two straps with bolts. For a post of 12 cm; y = 0 on the ground, the post begins at 5 cm
    s = part('shoe').mesh(solid((0.13, 0.008, 0.13), (0, 0.006, 0)), 'zinc', X, ZINC, 0)
    s.mesh(solid((0.025, 0.05, 0.025), (0, 0.03, 0)), 'zinc', Y, ZINC, 0).mesh(solid((0.13, 0.006, 0.09), (0, 0.05, 0)), 'zinc', X, ZINC, 0)
    for x in (-1, 1):
        s.mesh(solid((0.006, 0.2, 0.08), (x * 0.0635, 0.15, 0)), 'zinc', Y, ZINC, 0)
        for y in (0.1, 0.15, 0.2):
            for z in (-0.02, 0.02):
                s.mesh(solid((0.012, 0.018, 0.018), (x * 0.07, y, z)), 'zinc', X, (0.7, 0.7, 0.72), 0)

    # steel: a square tube, upright and lying, and its foot
    part('steel').mesh(solid((0.1, 1, 0.1), bevel=0.01, segments=2), 'plain', Y, W)
    part('rail').mesh(solid((1, 0.1, 0.1), bevel=0.008), 'plain', X, W)
    f = part('foot').mesh(solid((0.2, 0.012, 0.2), (0, 0.006, 0)), 'plain', X, (0.8, 0.8, 0.8))
    for x in (-0.075, 0.075):
        for z in (-0.075, 0.075):
            f.mesh(solid((0.024, 0.014, 0.024), (x, 0.019, z)), 'zinc', X, ZINC, 0)
    # round tube, upright; galvanised
    part('tube').mesh(sweep(round_section(0.03, 10, back=True), 1, True, Y), 'zinc', Y, ZINC, 0, 60) \
        .mesh(solid((0.12, 0.008, 0.12), (0, -0.496, 0)), 'zinc', X, ZINC, 0)
    # frosted pane 1 x 1 in the xy plane, a lighter rim where the frame holds it
    part('pane').mesh(solid((1, 1, 0.012)), 'plain', Y, W)

    # eaves gutter along x: half round with a bead at the outer edge, seen from both sides. y = 0 its upper edge, the house at +z
    g, r = part('gutter'), 0.06
    arc = [(-r * math.cos(math.pi * i / 8), -r * math.sin(math.pi * i / 8)) for i in range(9)]
    g.mesh(sweep(arc, 1), 'zinc', X, ZINC, 1, 60).mesh(flip(sweep(arc, 1)), 'zinc', X, (0.55, 0.55, 0.55), 1, 60)
    g.mesh(solid((1, 0.016, 0.016), (0, 0.002, -r)), 'zinc', X, ZINC)
    e = part('gutter_end')
    e.poly([(0, y, z) for z, y in arc], 'zinc', Y, ZINC).poly([(0, y, z) for z, y in arc[::-1]], 'zinc', Y, ZINC)
    k = part('hook').mesh(sweep([(z * 1.06, y * 1.06) for z, y in arc], 0.025), 'zinc', X, (0.8, 0.8, 0.8), 1, 60)
    k.mesh(solid((0.025, 0.006, 0.1), (0, 0.003, 0.09)), 'zinc', X, (0.8, 0.8, 0.8))
    # downpipe, upright, with a bracket; its swan neck from a gutter 25 cm in front
    part('downpipe').mesh(sweep(round_section(0.038, 10, back=True), 1, True, Y), 'zinc', Y, ZINC, 1, 60)
    part('bracket').mesh(sweep(round_section(0.043, 10, back=True), 0.03, True, Y), 'zinc', Y, (0.8, 0.8, 0.8), 1, 60)
    part('neck').mesh(pipe([(0, 0.02, -0.2), (0, -0.08, -0.2), (0, -0.13, -0.17), (0, -0.25, -0.03), (0, -0.3, 0), (0, -0.4, 0)], 0.038, 8), 'zinc', Y, ZINC, 1, 60)

    # pantile: one tile 30 cm wide and 34 cm deep; its low edge laps over the next. Ridge along x, the slope falls to -z
    t = part('pantile')
    wave = [(-0.15, 0.0), (-0.11, 0.045), (-0.06, 0.055), (-0.02, 0.02), (0.04, 0.0), (0.11, 0.0), (0.15, 0.012)]
    v = [(x, y + 0.03, -0.2) for x, y in wave] + [(x, y + 0.006, 0.17) for x, y in wave] + [(x, y - 0.002, -0.2) for x, y in wave]
    n = len(wave)
    m = bpy.data.meshes.new('tile')
    m.from_pydata([B(p) for p in v], [], [(i, n + i, n + i + 1, i + 1) for i in range(n - 1)])
    m.update()
    t.mesh(m, 'clay', X, W, 1, 80)
    for i in range(n - 1):
        t.poly([v[i + 1], v[2 * n + i + 1], v[2 * n + i], v[i]], 'clay', X, (0.5, 0.5, 0.5))
    # ridge tile along x, 38 cm
    part('ridge').mesh(sweep([(0.12 * math.cos(a), 0.10 * math.sin(a)) for a in [math.pi * i / 7 for i in range(8)]], 0.38), 'clay', X, W, 1, 60) \
        .mesh(solid((0.03, 0.02, 0.2), (0.175, 0.095, 0), 0.005), 'clay', X, (0.9, 0.9, 0.9))

    # arched corrugated sheet: two waves (18 cm along z), half span 1, rise 1, seen from both sides; it is scaled to its span
    a, waves, steps = part('arch'), 4, 14
    for side in (1, -1):
        v = []
        for i in range(steps + 1):
            t_ = math.pi * i / steps
            # flatter than a circle at the crown
            cx, cy = -math.cos(t_), math.sin(t_) ** 0.85 if 0 < i < steps else 0.0
            for j in range(waves + 1):
                lift = 0.013 if j % 2 else -0.013
                v.append((cx * (1 + lift), cy * (1 + lift) + (lift if 0 < i < steps else 0), (j / waves - 0.5) * 0.18))
        n = waves + 1
        faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(steps) for j in range(waves)]
        m = bpy.data.meshes.new('arch')
        m.from_pydata([B(p) for p in v], [], faces if side > 0 else [f[::-1] for f in faces])
        m.update()
        # light comes through: the underside is as bright as the top
        a.mesh(m, 'sheet', X, W if side > 0 else (1.25, 1.2, 1.0), 1, 75)
    # bow of a flat steel under it, same scale
    bow = part('bow')
    for i in range(steps):
        p = [(-math.cos(math.pi * k / steps), math.sin(math.pi * k / steps) ** 0.85 if 0 < k < steps else 0.0) for k in (i, i + 1)]
        q = [(x * 0.965, y * 0.955 - 0.01) for x, y in p]
        r = [(x * 0.94, y * 0.90 - 0.03) for x, y in p]
        for z, s in ((-0.02, 1), (0.02, -1)):
            c = [(*q[0], z), (*q[1], z), (*r[1], z), (*r[0], z)]
            bow.poly(c[::-1] if s < 0 else c, 'zinc', X, (0.75, 0.75, 0.77), 0)
        bow.poly([(*r[0], -0.02), (*r[1], -0.02), (*r[1], 0.02), (*r[0], 0.02)], 'zinc', X, (0.6, 0.6, 0.62), 0)

    # ribbed concrete, upright: one rib of 10 cm with its groove, front face at z = 0, looking to -z
    c = part('rib')
    s = [(-0.05, 0.0), (-0.012, 0.0), (-0.004, 0.018), (0.034, 0.018), (0.05, 0.0)]
    for (x0, z0), (x1, z1) in zip(s, s[1:]):
        shade = 0.72 if z0 == z1 and z0 > 0 else (0.85 if z0 != z1 else 1)
        c.poly([(x0, -0.5, z0), (x0, 0.5, z0), (x1, 0.5, z1), (x1, -0.5, z1)], 'concrete', Y, (shade,) * 3)
    # smooth concrete: upright and lying
    part('pier').mesh(solid((0.1, 1, 0.1), bevel=0.012), 'concrete', Y, W)
    part('slab').mesh(solid((1, 0.1, 0.1), bevel=0.01), 'concrete', X, W)

    # a lane of roofing felt along x, one metre deep, looking up
    part('felt').poly([(-0.5, 0, 0.5), (0.5, 0, 0.5), (0.5, 0, -0.5), (-0.5, 0, -0.5)], 'felt', X) \
        .poly([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0.004, -0.44), (-0.5, 0.004, -0.44)], 'felt', X, (0.6, 0.6, 0.6))
    # flat sheet of metal looking up and down
    part('deck').poly([(-0.5, 0, 0.5), (0.5, 0, 0.5), (0.5, 0, -0.5), (-0.5, 0, -0.5)], 'plain', X)
    part('ceiling').poly([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0, 0.5), (-0.5, 0, 0.5)], 'wood', X)

    # what rain leaves under an edge: a stain half a metre wide, black at the edge and fading into the concrete below,
    # longer where a run comes down; y = 0 the edge, front to -z. The piece is as long as its longest run (1)
    for k in range(3):
        rng, r = random.Random(40 + k), part(f'run{k}')
        n = 16
        runs = [(rng.uniform(0.05, 0.95) * n, rng.uniform(0.3, 0.8), rng.uniform(0.8, 1.8)) for _ in range(4)]
        low = [min(1, 0.22 + sum(h_ * math.exp(-((i - c_) / w_) ** 2) for c_, h_, w_ in runs) * math.sin(math.pi * i / n)) for i in range(n + 1)]
        for i in range(n):
            x0, x1 = i / n / 2 - 0.25, (i + 1) / n / 2 - 0.25
            for (a0, a1, c0, c1) in ((0, 0.45, 0.12, 0.3), (0.45, 1, 0.3, 1)):
                r.poly([(x0, -low[i] * a1, 0), (x0, -low[i] * a0, 0), (x1, -low[i + 1] * a0, 0), (x1, -low[i + 1] * a1, 0)], 'concrete', Y)
                for v_, q_ in zip(range(-4, 0), (c1, c0, c0, c1)):
                    r.c[v_] = (q_, q_, q_, 0)

    # plain boxes and a smooth arch for far away
    for name, band, axis in (('timber', 'wood', X), ('post', 'wood', Y), ('steel', 'plain', Y), ('rail', 'plain', X), ('pier', 'concrete', Y), ('slab', 'concrete', X), ('tube', 'zinc', Y)):
        size = {X: (1, 0.1, 0.1), Y: (0.1, 1, 0.1)}[axis] if name != 'tube' else (0.06, 1, 0.06)
        part(name + '0').mesh(solid(size), band, axis, ZINC if name == 'tube' else W, 0 if name == 'tube' else 1)
    a = part('arch0')
    for side in (1, -1):
        p = [(-math.cos(math.pi * i / 8), math.sin(math.pi * i / 8) ** 0.85 if 0 < i < 8 else 0.0) for i in range(9)]
        a.mesh(sweep(p if side < 0 else p[::-1], 0.18, False, Z), 'sheet', X, W if side > 0 else (1.25, 1.2, 1.0), 1, 75)

    # stonecrop roof: a mat of a metre with cushions, three of them; bunches of grass; a cushion for the edge
    for k in range(3):
        rng = random.Random(90 + k)
        n, heads = 11, [(rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.uniform(0.09, 0.2), rng.uniform(0.03, 0.09), rng.choice(((0.30, 0.42, 0.10), (0.42, 0.50, 0.12), (0.36, 0.20, 0.11), (0.22, 0.33, 0.10)))) for _ in range(16)]
        base = (0.24, 0.25, 0.10)

        def at(x, z):
            y, col, most = 0.035 + 0.012 * math.sin(9 * x + k) * math.cos(8 * z), base, 0
            for hx, hz, r, h, hc in heads:
                d = min(math.hypot(x - hx - i, z - hz - j) for i in (-1, 0, 1) for j in (-1, 0, 1))
                w = max(0, 1 - (d / r) ** 2)
                if w * h > most:
                    most, col = w * h, tuple(a + (b - a) * min(1, w * 2) for a, b in zip(base, hc))
            return y + most, col
        v, f = [], []
        for i in range(n + 1):
            for j in range(n + 1):
                x, z = i / n - 0.5, j / n - 0.5
                v.append((x, at(x, z)[0], z))
        for i in range(n):
            for j in range(n):
                a_ = i * (n + 1) + j
                f.append((a_ + n + 1, a_ + n + 2, a_ + 1, a_))
        m = bpy.data.meshes.new('mat')
        m.from_pydata([B(p) for p in v], [], f)
        m.update()
        part(f'mat{k}').mesh(m, 'moss', X, lambda p: at(p[0], p[2])[1], 0, 80)
    rng = random.Random(7)
    for k in range(2):
        g = part(f'grass{k}')
        for _ in range(16):
            a_, r, h, lean = rng.uniform(0, math.tau), rng.uniform(0, 0.12), rng.uniform(0.14, 0.42), rng.uniform(0.02, 0.16)
            x, z, dx, dz = r * math.cos(a_), r * math.sin(a_), math.cos(a_), math.sin(a_)
            w = 0.006
            col = rng.choice(((0.42, 0.44, 0.16), (0.55, 0.50, 0.26), (0.34, 0.40, 0.13)))
            p0, p1, p2 = (x - dz * w, 0, z + dx * w), (x + dz * w, 0, z - dx * w), (x + dx * lean, h, z + dz * lean)
            g.poly([p0, p1, p2], 'plain', Y, col, 0).poly([p1, p0, p2], 'plain', Y, col, 0)
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=2, radius=1)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z < -0.45], context='FACES')
    m = bpy.data.meshes.new('cushion')
    for q in b.verts:
        q.co = Vector((q.co.x * 0.13, q.co.y * 0.10, q.co.z * 0.075 + 0.01))
    b.to_mesh(m)
    b.free()
    part('cushion').mesh(m, 'moss', X, W, 1, 80)

    # shed: a boarded door with hinges and handle (0.9 x 1.95), a window (0.8 x 0.7). Outside is -z
    d = part('door')
    for i in range(6):
        d.mesh(solid((0.142, 1.93, 0.024), ((i - 2.5) * 0.148, 0.965 + 0.01, -0.012), 0.004), 'wood', Y, W)
    for y in (0.35, 1.6):
        d.mesh(solid((0.42, 0.035, 0.006), (-0.24, y, -0.028)), 'zinc', X, IRON, 0)
    d.mesh(solid((0.035, 0.16, 0.01), (0.37, 1.02, -0.03)), 'zinc', Y, IRON, 0).mesh(solid((0.11, 0.016, 0.016), (0.33, 1.04, -0.06)), 'zinc', X, IRON, 0)
    w = part('window').mesh(solid((0.8, 0.7, 0.01), (0, 0, -0.005)), 'plain', X, (0.05, 0.06, 0.07), 0)
    for x in (-0.385, 0, 0.385):
        w.mesh(solid((0.05 if x else 0.03, 0.72, 0.05), (x, 0, -0.03)), 'wood', Y, (1.1, 1.1, 1.1))
    for y in (-0.36, 0.36):
        w.mesh(solid((0.86, 0.05, 0.055), (0, y, -0.03)), 'wood', X, (1.1, 1.1, 1.1))

    # one hoop of a bicycle stand on its two rails, 50 cm to the next
    s = part('hoop').mesh(pipe([(0, 0.03, -0.3), (0, 0.32, -0.26), (0, 0.38, -0.2), (0, 0.38, 0.18), (0, 0.32, 0.25), (0, 0.03, 0.27)], 0.014, 6), 'zinc', Z, ZINC, 0, 60)
    for z in (-0.3, 0.27):
        s.mesh(solid((0.5, 0.03, 0.04), (0, 0.015, z)), 'zinc', X, (0.8, 0.8, 0.8), 0)
    return out


bpy.ops.wm.read_factory_settings(use_empty=True)
os.makedirs(OUT, exist_ok=True)
picture()
total = 0
for p in parts():
    o = p.done()
    o.data.calc_loop_triangles()
    total += len(o.data.loop_triangles)
    print('PART', p.name, len(o.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'parts.glb'), export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='NONE', export_animations=False)
print('TRIANGLES', total)

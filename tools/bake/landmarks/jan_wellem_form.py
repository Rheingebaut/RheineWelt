"""Shapes of the monument to Jan Wellem on the Marktplatz; runs inside Blender, called by jan_wellem.py.

Own frame in metres: x forward (the horse looks along it), y up from the bronze slab, z to the rider's right.
The outline was measured off free photographs (right side, front, rear right, front left; see CREDITS.md). The photographs are
no part of the model. Every body is a row of cross-sections (`hull`), welded, then carved along the normals (`Carve`);
armour, harness, hair and crown are bodies of their own with sharp edges.
NOT SEEN IN PHOTOS from the side or from behind on the left, built like the right side as far as the pose allows: the left half
of the saddle cloth, the left flank and croup, the inner side of the left hind leg, the sword's scabbard behind the leg. The left
front is seen in two photographs from below.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

A = np.array
rng = np.random.default_rng(1711)  # the year of the casting


# ------------------------------------------------------------------ meshes: (points, faces as triangles)
def spline(rows, n):
    """Catmull-Rom through rows of numbers, spaced by their first three columns."""
    P = np.asarray(rows, float)
    t = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1), 1e-6))]
    u = np.linspace(0, t[-1], n)
    i = np.clip(np.searchsorted(t, u, "right") - 1, 0, len(P) - 2)
    d = np.gradient(P, t, axis=0)
    h = (t[i + 1] - t[i])[:, None]
    s = ((u - t[i]) / h[:, 0])[:, None]
    return P[i] * (2 * s**3 - 3 * s**2 + 1) + P[i + 1] * (3 * s**2 - 2 * s**3) + h * (d[i] * (s**3 - 2 * s**2 + s) + d[i + 1] * (s**3 - s**2))


def grid(P, close=True, caps=True):
    """Triangles of a grid of points [rows, columns, 3]; `close` joins last and first column, `caps` shuts the ends."""
    n, k = P.shape[:2]
    j = np.arange(k if close else k - 1)
    a = (np.arange(n - 1)[:, None] * k + j).ravel()
    b = (np.arange(n - 1)[:, None] * k + (j + 1) % k).ravel()
    F = [np.column_stack([a, b, b + k]), np.column_stack([a, b + k, a + k])]
    V = P.reshape(-1, 3)
    if caps and close:
        V = np.vstack([V, P[0].mean(0), P[-1].mean(0)])
        c = np.arange(k)
        F += [np.column_stack([np.full(k, n * k), (c + 1) % k, c]), np.column_stack([np.full(k, n * k + 1), c + (n - 1) * k, (c + 1) % k + (n - 1) * k])]
    return V, np.vstack(F)


def outward(m):
    """Turns a closed body inside out if its volume is negative."""
    V, F = m
    v = np.einsum("ij,ij->i", V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum()
    return (V, F[:, ::-1]) if v < 0 else m


def join(*ms):
    V, F, o = [], [], 0
    for v, f in ms:
        V.append(v)
        F.append(f + o)
        o += len(v)
    return np.vstack(V), np.vstack(F)


def flip(m):
    """The same on the other side."""
    V, F = m
    return V * [1, 1, -1], F[:, ::-1]


def hull(rows, n=40, k=36, z=0.0, dome=True):
    """A body from cross-sections in the side view: (x, y of one edge, x, y of the other edge, half width, egg, z).
    egg > 0: wider towards the first edge."""
    R = np.array([[*r, *([0, z][len(r) - 5:] if len(r) < 7 else [])] for r in rows], float)
    mid = np.column_stack([(R[:, 0] + R[:, 2]) / 2, (R[:, 1] + R[:, 3]) / 2, R[:, 6]])
    S = spline(np.column_stack([mid, (R[:, :2] - R[:, 2:4]) / 2, R[:, 4:6]]), n)
    if dome:  # round ends
        S0 = []
        for end, d in ((0, S[0, :3] - S[1, :3]), (-1, S[-1, :3] - S[-2, :3])):
            d = d / np.linalg.norm(d)
            size = min(np.linalg.norm(S[end, 3:5]), S[end, 5])
            ring = []
            for q in (.35, .65, .87, .98):
                r = S[end].copy()
                r[:3] += d * size * q * .8
                r[3:6] *= math.sqrt(1 - q * q)
                ring.append(r)
            S0.append(ring)
        S = np.vstack([S0[0][::-1], S, S0[1]])
    th = np.linspace(0, 2 * np.pi, k, endpoint=False)
    s, c = np.sin(th), np.cos(th)
    P = np.zeros((len(S), k, 3))
    P[..., 0] = S[:, 0:1] + S[:, 3:4] * s
    P[..., 1] = S[:, 1:2] + S[:, 4:5] * s
    P[..., 2] = S[:, 2:3] + S[:, 5:6] * c * (1 + S[:, 6:7] * s)
    return outward(grid(P))


def limb(rows, n=30, k=24, side=None, dome=True):
    """A body along a path: (x, y, z, radius in the plane of the path, radius across it); n=None: just these rows, with their edges."""
    S = A([r if len(r) == 5 else (*r, r[3]) for r in rows], float)
    S = spline(S, n) if n else S
    if dome:
        out = []
        for end, d in ((0, S[0, :3] - S[1, :3]), (-1, S[-1, :3] - S[-2, :3])):
            d = d / np.linalg.norm(d)
            ring = []
            for q in (.4, .75, .96):
                r = S[end].copy()
                r[:3] += d * r[3:].min() * q
                r[3:] *= math.sqrt(1 - q * q)
                ring.append(r)
            out.append(ring)
        S = np.vstack([out[0][::-1], S, out[1]])
    T = np.gradient(S[:, :3], axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    L = np.asarray(side if side is not None else (0, 0, 1.0), float)
    M = np.cross(L, T)
    M /= np.linalg.norm(M, axis=1)[:, None] + 1e-9
    L = np.cross(T, M)
    th = np.linspace(0, 2 * np.pi, k, endpoint=False)
    P = S[:, None, :3] + (S[:, 3, None] * np.sin(th))[..., None] * M[:, None] + (S[:, 4, None] * np.cos(th))[..., None] * L[:, None]
    return outward(grid(P))


def tube(path, r, k=6, n=None, taper=0.0, flat=1.0, side=None):
    path = np.asarray(path, float)
    n = n or len(path)
    rad = np.interp(np.linspace(0, 1, len(path)), [0, 1], [r, r * (1 - taper)]) if np.isscalar(r) else np.asarray(r)
    return limb(np.column_stack([path, rad, rad * flat]), None if n == len(path) else n, k, side, dome=False)


def ball(c, r, k=12, scale=(1, 1, 1)):
    ph = np.linspace(-np.pi / 2, np.pi / 2, k // 2 + 1)[1:-1]
    th = np.linspace(0, 2 * np.pi, k, endpoint=False)
    P = np.stack([np.cos(ph)[:, None] * np.cos(th), np.repeat(np.sin(ph)[:, None], k, 1), np.cos(ph)[:, None] * np.sin(th)], -1) * r * A(scale) + A(c)
    return outward(grid(P))


def turned(c, rows, k=24, wave=None, scale=(1, 1)):
    """A turned body round the upright axis at c: rows of (radius, height); wave(angle, row) scales the radius."""
    th = np.linspace(0, 2 * np.pi, k, endpoint=False)
    P = np.zeros((len(rows), k, 3))
    for i, (r, y) in enumerate(rows):
        q = r * (wave(th, i) if wave else 1)
        P[i] = np.column_stack([c[0] + q * np.cos(th) * scale[0], np.full(k, c[1] + y), c[2] + q * np.sin(th) * scale[1]])
    return outward(grid(P))


# ------------------------------------------------------------------ Blender
def to_mesh(m, name="m"):
    V, F = m
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.astype("f4").ravel())
    me.loops.add(len(F) * 3)
    me.loops.foreach_set("vertex_index", F.astype("i4").ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", np.arange(0, len(F) * 3, 3, dtype="i4"))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def from_object(ob):
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    V, F = np.zeros(len(me.vertices) * 3, "f4"), np.zeros(len(me.loop_triangles) * 3, "i4")
    me.vertices.foreach_get("co", V)
    me.loop_triangles.foreach_get("vertices", F)
    bpy.data.objects.remove(ob)
    return V.reshape(-1, 3).astype(float), F.reshape(-1, 3)


def weld(m, voxel, smooth=6):
    """One skin round overlapping bodies."""
    ob = to_mesh(m)
    r = ob.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size = "VOXEL", voxel
    s = ob.modifiers.new("s", "SMOOTH")
    s.factor, s.iterations = .5, smooth
    return outward(from_object(ob))


def fewer(m, faces):
    if len(m[1]) <= faces:
        return m
    ob = to_mesh(m)
    d = ob.modifiers.new("d", "DECIMATE")
    d.ratio = faces / len(m[1])
    d.use_collapse_triangulate = True
    return from_object(ob)


def normals(m):
    V, F = m
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, F[:, i], n)
    return N / (np.linalg.norm(N, axis=1)[:, None] + 1e-12)


def bvh(m):
    return BVHTree.FromPolygons([Vector(v) for v in m[0]], m[1].tolist())


def noise(P, f, seed=0):
    """Smooth value noise in space, -1..1."""
    q = P * f + seed * 17.13
    i = np.floor(q)
    w = q - i
    w = w * w * (3 - 2 * w)
    h = lambda o: np.modf(np.abs(np.sin((i + o) @ A([127.1, 311.7, 74.7]) + seed) * 43758.5453))[0]  # noqa: E731
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                r = r + h(A([a, b, c])) * (w[:, 0] if a else 1 - w[:, 0]) * (w[:, 1] if b else 1 - w[:, 1]) * (w[:, 2] if c else 1 - w[:, 2])
    return r * 2 - 1


class Carve:
    """Moves the skin along its normals: soft bulges and folds. Points are (x, y, z); z=None = both sides alike."""

    def __init__(self, m):
        self.V, self.F = m[0].copy(), m[1]
        self.cut = np.zeros(len(self.V))  # depth of the folds, for the dark in them

    def _move(self, d):
        self.V += normals((self.V, self.F)) * d[:, None]

    def bump(self, c, r, h, sharp=2):
        P = self.V
        z = np.abs(P[:, 2]) - abs(c[2]) if len(c) > 3 else P[:, 2] - c[2]
        r = np.broadcast_to(r, 3)
        q = ((P[:, 0] - c[0]) / r[0])**2 + ((P[:, 1] - c[1]) / r[1])**2 + (z / r[2])**2
        self._move(h * np.exp(-q**(sharp / 2)))
        return self

    def fold(self, path, w, h, both=True, side=None, zr=None):
        """A furrow (h < 0) or a ridge (h > 0) along a line in the side view."""
        P = self.V
        L = spline([(*p, 0) for p in path], 40)[:, :2]
        d, t = np.full(len(P), 9.0), np.zeros(len(P))
        for i, (a, b) in enumerate(zip(L[:-1], L[1:])):
            ab = b - a
            s = np.clip(((P[:, :2] - a) @ ab) / (ab @ ab), 0, 1)
            q = np.linalg.norm(P[:, :2] - a - s[:, None] * ab, axis=1)
            near = q < d
            d[near], t[near] = q[near], (i + s[near]) / (len(L) - 1)
        f = np.exp(-(d / w)**2) * np.sin(np.pi * np.clip(t * .94 + .03, 0, 1))**.5
        if side:
            f = f * (np.sign(P[:, 2]) == side)
        if zr:
            f = f * ((np.abs(P[:, 2]) > zr[0]) & (np.abs(P[:, 2]) < zr[1]))
        self._move(h * f)
        if h < 0:
            self.cut += f * min(1, -h / w * 2)
        return self

    def done(self):
        return self.V, self.F


# ------------------------------------------------------------------ the parts of the model
class Model:
    def __init__(self):
        self.parts = []

    def put(self, m, kind, faces=None, dark=None, tone=0.0, soft=None):
        """kind: bronze, brown (little patina), gold, stone, iron, slate-dark bronze `block`.
        soft: angle in degrees up to which edges are smooth."""
        self.parts.append((m, kind, faces, dark, tone, 48 if soft is None else soft))


def horse():
    trunk = hull([
        (-.985, 1.50, -.985, 1.28, .10), (-.95, 1.62, -.95, 1.12, .24), (-.86, 1.715, -.86, 1.03, .335), (-.70, 1.785, -.70, 1.0, .385, -.05),
        (-.50, 1.81, -.50, 1.0, .395), (-.30, 1.79, -.30, .97, .385), (-.10, 1.745, -.10, .915, .385, -.05), (.10, 1.73, .10, .87, .395, -.08), (.30, 1.75, .30, .85, .395, -.1),
        (.50, 1.82, .50, .875, .38, -.12), (.70, 1.84, .70, .92, .37, -.12), (.90, 1.78, .90, .97, .355, -.1), (1.02, 1.68, 1.02, 1.07, .31, -.05), (1.075, 1.60, 1.075, 1.18, .235)], 70, 56)
    neck = hull([
        (.25, 1.70, 1.12, 1.12, .33, -.1), (.42, 1.84, 1.185, 1.40, .325, -.12), (.54, 1.99, 1.18, 1.60, .285, -.16), (.61, 2.15, 1.145, 1.78, .24, -.22),
        (.71, 2.29, 1.115, 1.92, .205, -.28), (.86, 2.405, 1.115, 2.03, .175, -.28), (1.03, 2.465, 1.16, 2.12, .15, -.22), (1.22, 2.485, 1.27, 2.16, .125, -.1)], 60, 48)
    head = hull([
        (1.42, 2.475, 1.20, 2.445, .085, .0), (1.468, 2.38, 1.135, 2.32, .128, .02), (1.482, 2.26, 1.095, 2.19, .142, -.04), (1.495, 2.14, 1.095, 2.07, .135, -.12),
        (1.503, 2.03, 1.145, 1.965, .108, -.14), (1.508, 1.93, 1.225, 1.88, .088, -.08), (1.512, 1.83, 1.275, 1.79, .085, .0), (1.510, 1.75, 1.315, 1.715, .084, .0), (1.485, 1.685, 1.365, 1.665, .060, .0)], 56, 40)
    legs = [
        # right fore, raised
        limb([(.86, 1.50, .20, .22, .13), (.95, 1.27, .225, .19, .135), (1.06, 1.125, .215, .135, .115), (1.20, 1.035, .195, .108, .092), (1.33, .955, .175, .086, .075), (1.425, .875, .16, .086, .076),
              (1.458, .775, .155, .066, .062), (1.46, .64, .155, .046, .044), (1.458, .53, .158, .050, .046), (1.448, .455, .162, .062, .056), (1.415, .40, .168, .056, .055)], 60),
        # left fore, standing
        limb([(.84, 1.50, -.20, .22, .13), (.85, 1.22, -.24, .18, .135), (.825, 1.02, -.25, .135, .12), (.805, .84, -.25, .112, .095), (.788, .68, -.25, .09, .078), (.776, .54, -.25, .085, .078), (.760, .45, -.25, .064, .06),
              (.752, .32, -.25, .049, .045), (.750, .20, -.25, .052, .047), (.752, .135, -.25, .066, .058), (.775, .08, -.25, .062, .06)], 60),
        # right hind, set back
        limb([(-.62, 1.48, .20, .30, .15), (-.655, 1.24, .235, .275, .15), (-.70, 1.06, .245, .215, .135), (-.81, .925, .25, .155, .11), (-.945, .815, .25, .118, .083), (-1.045, .725, .25, .104, .075),
              (-1.078, .60, .25, .074, .06), (-1.085, .46, .25, .062, .052), (-1.083, .32, .25, .062, .052), (-1.055, .215, .25, .074, .062), (-1.005, .135, .25, .066, .064)], 66),
        # left hind, stepping under the belly
        limb([(-.45, 1.48, -.20, .30, .15), (-.42, 1.24, -.235, .27, .15), (-.42, 1.04, -.24, .215, .135), (-.46, .86, -.24, .155, .11), (-.525, .69, -.24, .122, .085), (-.55, .56, -.24, .110, .076),
              (-.475, .465, -.24, .078, .06), (-.375, .385, -.24, .066, .053), (-.275, .305, -.24, .066, .053), (-.195, .225, -.24, .076, .062), (-.135, .135, -.24, .066, .064)], 66)]
    V = weld(join(trunk, neck, head, *legs), .013, 9)
    c = Carve(V)
    s = "both"
    # the big muscles: shoulder blade, upper arm, breast, croup, thigh, stifle
    c.bump((.78, 1.55, .33, s), (.16, .24, .16), .022).bump((.93, 1.33, .31, s), (.13, .13, .14), .026).bump((1.12, 1.52, .13, s), (.11, .20, .09), .012)
    c.bump((-.62, 1.52, .36, s), (.24, .2, .2), .014).bump((-.86, 1.25, .28, s), (.10, .24, .16), .018).bump((-.40, 1.12, .33, s), (.10, .12, .14), .022)
    c.fold([(.55, 1.82), (.60, 1.55), (.70, 1.30), (.80, 1.14)], .035, -.020)  # behind the shoulder
    c.fold([(.66, 1.95), (.86, 1.70), (1.04, 1.52), (1.10, 1.40)], .03, -.012)  # in front of it
    c.fold([(.98, 1.50), (1.02, 1.36), (1.06, 1.24)], .025, -.014)
    c.fold([(-.30, 1.62), (-.32, 1.40), (-.27, 1.22), (-.18, 1.10)], .035, -.026)  # flank
    c.fold([(-.44, 1.36), (-.38, 1.26), (-.32, 1.22)], .03, .012)
    c.fold([(-.78, 1.46), (-.80, 1.22), (-.74, 1.02), (-.72, .92)], .028, -.013)  # between the thigh's muscles
    c.fold([(-.60, 1.40), (-.56, 1.18), (-.60, 1.0)], .03, -.010)
    for x in (.02, .13, .24, .35):
        c.fold([(x - .04, 1.52), (x, 1.25), (x + .05, 1.02)], .022, -.006)  # ribs
    P = c.V
    middle = (P[:, 0] > 1.0) & (P[:, 1] < 1.75) & (P[:, 1] > 1.1)  # the furrow down the breast
    f = np.exp(-(P[:, 2] / .030)**2) * middle
    c._move(-.022 * f)
    c.cut += f * .8
    # the folds of the arched neck at the throat, the vein along it, the muscle under the crest
    for i, x in enumerate((-.018, .022, .070, .135)):
        c.fold([(1.005 - x, 2.36 - i * .02), (.985 - x, 2.22), (1.01 - x * 1.1, 2.08), (1.055 - x * 1.2, 1.96)], .012 + .003 * i, (-.007, -.004, -.0045, -.002)[i])
    c.fold([(.70, 2.20), (.85, 2.30), (1.05, 2.37)], .04, -.008)
    c.fold([(1.02, 1.92), (1.02, 1.72), (1.05, 1.55)], .028, -.013)
    # head: cheek, cheekbone, eye socket, brow, nostril, lips, vein
    c.bump((1.19, 2.13, .13, s), (.085, .105, .07), .017).fold([(1.12, 1.99), (1.20, 1.96), (1.28, 2.0), (1.32, 2.1)], .016, -.010)
    c.fold([(1.29, 2.12), (1.38, 2.05), (1.44, 1.95)], .024, .007).fold([(1.33, 2.05), (1.39, 1.97), (1.42, 1.88)], .026, -.007)
    c.bump((1.395, 2.195, .14, s), (.040, .034, .05), -.022).fold([(1.35, 2.215), (1.385, 2.245), (1.43, 2.235), (1.45, 2.20)], .013, .017)
    c.bump((1.40, 2.31, .12, s), (.035, .04, .05), -.012)
    c.bump((1.452, 1.80, .085, s), (.034, .046, .04), .018).bump((1.455, 1.795, .095, s), (.013, .026, .03), -.034)
    near = np.exp(-(((c.V[:, 0] - 1.455) / .015)**2 + ((c.V[:, 1] - 1.795) / .027)**2)) * (np.abs(c.V[:, 2]) > .05)
    c.cut += near * 1.4
    c.fold([(1.345, 1.765), (1.40, 1.735), (1.455, 1.715), (1.495, 1.712)], .010, -.009).bump((1.41, 1.688, .035, s), (.06, .02, .05), .003)
    # joints: knees, hocks, sinews
    for x, y, z in ((1.47, .87, .16), (.835, .55, -.25)):
        c.bump((x, y, z), (.04, .05, .06), .010)
    c.fold([(1.42, .74), (1.432, .62), (1.43, .52)], .010, -.009, side=1).fold([(.735, .44), (.728, .32), (.728, .22)], .010, -.009, side=-1)
    c.fold([(-1.06, .66), (-1.075, .50), (-1.075, .34)], .010, -.010, side=1).fold([(-.95, .86), (-1.04, .82), (-1.10, .80)], .016, -.012, side=1)
    c.fold([(-.50, .53), (-.40, .43), (-.30, .345)], .010, -.010, side=-1)
    c.bump((-1.135, .775, .25), (.035, .05, .05), .014).bump((-.645, .60, -.24), (.035, .05, .05), .014)
    return c


def hoof(top, bottom, r0, r1, z, shoe=True):
    """A hoof between the crown of the hoof and the sole, both as centres in the side view."""
    a, b = A([*top, z]), A([*bottom, z])
    rows = [(*(a + (b - a) * q), r0 + (r1 - r0) * q + w, (r0 + (r1 - r0) * q) * .92 + w) for q, w in ((0, -.012), (.02, .006), (.10, .008), (.16, 0), (.55, 0), (.86, 0), (.88, .004 if shoe else 0), (1, .004 if shoe else 0))]
    return limb(rows, None, 20, dome=False)


def lock(path, r, n=9, k=6, curl=0.0, turns=2.0, phase=0.0):
    """A strand of hair: thick in the middle, pointed at the end, curled round its own path."""
    S = spline([(*p,) for p in path], n)
    T = np.gradient(S, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    a = np.cross(T, A([.3, .2, 1.0]))
    a /= np.linalg.norm(a, axis=1)[:, None]
    b = np.cross(T, a)
    t = np.linspace(0, 1, n)
    w = phase + t * turns * 2 * np.pi
    S = S + curl * (np.cos(w)[:, None] * a + np.sin(w)[:, None] * b) * np.minimum(1, t * 4)[:, None]
    return tube(S, r * (.45 + .75 * np.sin(np.pi * np.clip(t * .82 + .12, 0, 1))) * np.where(t > .97, .35, 1), k, n, side=(.3, .2, 1))


def tail(fine):
    """One thick waving tail: the strands are ridges that run along it and wave together."""
    rows = [(-.90, 1.60, 0, .05, .05), (-1.0, 1.56, 0, .075, .075), (-1.085, 1.45, 0, .10, .10), (-1.13, 1.28, 0, .115, .125), (-1.165, 1.08, 0, .13, .145), (-1.25, .88, 0, .15, .16), (-1.36, .65, 0, .165, .165),
            (-1.43, .45, 0, .18, .17), (-1.52, .27, 0, .185, .175), (-1.65, .135, 0, .135, .17), (-1.80, .075, 0, .09, .14), (-1.92, .06, 0, .06, .09)]
    n, k = (120, 96) if fine else (24, 10)
    S = spline(rows, n)
    T = np.gradient(S[:, :3], axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    L = A([0, 0, 1.0])
    M = np.cross(L, T)
    th = np.linspace(0, 2 * np.pi, k, endpoint=False)
    t = np.linspace(0, 1, n)[:, None]
    wave = .30 * np.sin(t * 17 + .4) * np.clip(t * 2.2, 0, 1) + .12 * np.sin(t * 31)
    a = th + wave
    big = np.abs(np.sin(a * 4.5 + .8 * np.sin(a * 2)))**.55  # a few heavy strands
    mid = np.abs(np.sin(a * 11 + 1.7 * np.sin(a * 3 + 1)))**.7
    hair = np.sin(a * 29 + 3 * np.sin(a * 5))
    relief = (.72 + .24 * big + .10 * mid + .018 * hair)
    relief = 1 + (relief - 1) * np.clip(t * 6 + .15, 0, 1)
    P = S[:, None, :3] + (S[:, 3:4] * np.sin(th) * relief)[..., None] * M[:, None] + (S[:, 4:5] * np.cos(th) * relief)[..., None] * L
    P[..., 1] = np.maximum(P[..., 1], np.where(P[..., 0] < -1.80, -.03, .0))
    m = grid(P)
    dark = np.r_[(1 - (.55 * big + .45 * mid)).ravel() * .95, 0, 0]
    if (outward(m)[1] != m[1]).any():
        m = m[0], m[1][:, ::-1]
    return m, dark


def ear(side):
    P = []
    base, tip = A([1.352, 2.425, side * .072]), A([1.352, 2.595, side * .092])
    for q in np.linspace(0, 1, 9):
        r = .040 * (math.sin(np.pi * min(1, q * .78 + .22))**.8) * (1 - q**4) + .002
        th = np.linspace(0, 2 * np.pi, 12, endpoint=False)
        hollow = np.where(np.cos(th) > .1, .25, 1)  # cupped, open to the front and outside
        P.append(base + (tip - base) * q + np.column_stack([np.cos(th) * r * hollow, 0 * th, np.sin(th) * r * .85 * side]) + A([.018 * math.sin(q * np.pi) - .02 * q, 0, 0]))
    return outward(grid(A(P)))


hash01 = lambda j: math.modf(abs(math.sin(j * 12.99) * 43758.5))[0]  # noqa: E731


class Skin:
    """Finds the horse's surface, to lay straps and cloth on it."""

    def __init__(self, m):
        self.t = bvh(m)

    def side(self, x, y, s, off=.006):
        hit = self.t.ray_cast(Vector((x, y, s * 2.0)), Vector((0, 0, -s)))
        if hit[0] is None:
            hit = self.t.find_nearest(Vector((x, y, s * .1)))
        return A(hit[0]) + A(hit[1]) * off

    def loop(self, c, front, angles, off):
        """Points round the head in a level through its middle line; angle 0 = the front of the face."""
        u = A([*front, 0]) / np.linalg.norm(front)
        out = []
        for a in angles:
            d = u * math.cos(a) + A([0, 0, 1]) * math.sin(a)
            hit = self.t.ray_cast(Vector(A([*c, 0]) + d * .6), Vector(-d))
            if hit[0] is not None:
                out.append((A(hit[0]) + d * off, d))
        return out

    def around(self, x, a, off, y=1.40):
        d = A([0, math.cos(a), math.sin(a)])
        hit = self.t.ray_cast(Vector(A([x, y, 0]) + d * 1.5), Vector(-d))
        return A(hit[0]) + d * off if hit[0] is not None else A([x, y, 0]) + d * .35


def strap(pts, w, t=.007):
    """A flat band along points, with a normal of its own at each (pts: list of (point, normal))."""
    P = A([p for p, _ in pts])
    N = A([n / np.linalg.norm(n) for _, n in pts])
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    B = np.cross(T, N)
    B /= np.linalg.norm(B, axis=1)[:, None] + 1e-9
    R = np.stack([P - B * w / 2 - N * t, P - B * w / 2 + N * t, P + B * w / 2 + N * t, P + B * w / 2 - N * t], 1)
    return outward(grid(R))


def on_skin(skin, line, s, n=14, off=.006):
    out = []
    for x, y in spline([(*p, 0) for p in line], n)[:, :2]:
        hit = skin.t.ray_cast(Vector((x, y, s * 2.0)), Vector((0, 0, -s)))
        if hit[0] is None:
            hit = skin.t.find_nearest(Vector((x, y, s * .1)))
        out.append((A(hit[0]) + A(hit[1]) * off, A(hit[1])))
    return out


def harness(m, skin):
    # browband and noseband
    m.put(strap(skin.loop((1.30, 2.375), (1, -.06), np.linspace(-1.95, 1.95, 25), .007), .030, .008), "bronze", tone=-.12)
    m.put(strap(skin.loop((1.34, 1.985), (1, .16), np.linspace(-1.9, 1.9, 25), .007), .032, .008), "bronze", tone=-.12)
    for s in (1, -1):
        for line, w in (([(1.255, 2.37), (1.29, 2.18), (1.31, 2.02), (1.335, 1.86)], .034),  # cheek strap
                        ([(1.255, 2.37), (1.19, 2.27), (1.135, 2.17)], .022)):
            m.put(strap(on_skin(skin, line, s), w, .008), "bronze", tone=-.12)
        for x, y in ((1.262, 2.36), (1.315, 1.975), (1.335, 1.86)):
            p = skin.side(x, y, s, .010)
            m.put(ball(p, .017, 8, (1, 1, .6)), "bronze")
        # the curb bit: boss, long shank, rein ring; its reins come back low round the neck
        b = A([1.335, 1.80, s * .112])
        m.put(ball(b, .034, 12, (1, 1, .45)), "bronze", tone=-.1)
        m.put(ball(b + [0, 0, s * .012], .017, 8, (1, 1, .6)), "bronze", tone=.1)
        m.put(tube(spline([b, b + [-.018, -.07, s * .004], b + [.020, -.145, s * .004], b + [.012, -.225, 0]], 9), .011, 6), "bronze", tone=-.2)
        ring = [b + [.012 + .020 * math.cos(a), -.245 + .020 * math.sin(a), 0] for a in np.linspace(0, 2 * np.pi, 9)]
        m.put(tube(ring, .006, 5), "bronze", tone=-.2)
        path = [(.52, 1.945), (.72, 1.905), (.90, 1.835), (1.03, 1.745), (1.10, 1.69)]
        pts = on_skin(skin, path, s, 12, .010)
        end = b + [.0, -.245, 0]
        chain = [(pts[-1][0] + (end - pts[-1][0]) * q + A([0, -.035 * math.sin(np.pi * q), 0]), A([-.2, .3, s])) for q in (.2, .4, .6, .8, 1)]
        m.put(strap(pts + chain, .024, .007), "bronze", tone=-.2)
        for p, _ in chain[1:]:  # studs on its last piece
            m.put(ball(p, .015, 6, (1, 1, 1)), "bronze", tone=-.1)
    for s in (1, -1):
        m.put(tube([(.42, 2.16, -.08), (.47, 2.06, s * .10 - .02), (.52, 1.955, s * .245)], .010, 5, 7), "bronze", tone=-.15)
    # the strap round the belly
    line = [skin.around(.385 + .10 * abs(math.sin(a / 2)), a, .010) for a in np.linspace(-np.pi * .985, np.pi * .985, 40)]
    m.put(strap([(p, A([0, p[1] - 1.4, p[2]])) for p in line], .045, .007), "bronze", tone=-.2)


def saddle(m, skin):
    """Saddle cloth with a raised border and a fringe of tassels, the saddle on it."""
    def edge(x):  # how far down it hangs, as an angle from the top
        return 1.18 if x < .36 else 1.18 + .20 * min(1, (x - .36) / .08)
    xs = np.linspace(-.27, .665, 20)
    P, Q = [], []
    for x in xs:
        a = np.linspace(-edge(x), edge(x), 23)
        P.append([skin.around(x, v, .026) for v in a])
        Q.append([skin.around(x, v, -.03) for v in a])
    top, low = A(P), A(Q)
    ring = np.concatenate([top, low[:, ::-1]], 1)
    m.put(outward(grid(ring)), "brown", tone=.0)
    def border(line, w):  # noqa: E306
        m.put(strap([(p, A([0, p[1] - 1.4, p[2]])) for p in line], w, .006), "bronze", tone=-.05)
    for s in (1, -1):
        for down in (.10, .23):
            border([skin.around(x, s * (edge(x) - down), .032) for x in np.linspace(-.235, .33, 14)], .016)
        for x0 in (-.24, -.19):
            border([skin.around(x0, s * v, .032) for v in np.linspace(.62, 1.08, 6)], .014)
        # little steps between the two lines of the border
        for i, x in enumerate(np.linspace(-.16, .30, 10)):
            v = edge(x) - (.135 if i % 2 else .195)
            border([skin.around(x + d, s * v, .031) for d in (-.02, 0, .02)], .018)
        # the fringe: thick rolled tassels
        spots = [(x, edge(x) + .02) for x in np.linspace(-.27, .665, 25)] + [(-.285, v) for v in np.linspace(.35, 1.12, 9)] + [(.68, v) for v in np.linspace(.75, 1.30, 7)]
        for a, b, k in ((0, 25, 90), (25, 34, 34), (34, 41, 28)):
            way = spline([(x, v, 0) for x, v in (spots[a:b] if a == 0 else spots[a:b])], k)
            top_, low_ = [], []
            for j, (x, v, _) in enumerate(way):
                p = skin.around(np.clip(x, -.28, .67), s * v, .030 + .007 * (j % 2))
                side = A([-.05 if x < -.275 else .05 if x > .668 else 0, -.012 if x < -.275 or x > .668 else -.055, s * .008])
                top_.append(p + A([0, .006, 0]))
                low_.append(p + side * (1 + .25 * hash01(j)))
            band = np.stack([top_, low_, A(low_) - [0, 0, s * .012], A(top_) - [0, 0, s * .012]], 1)
            dark = np.tile(np.arange(k) % 2 * .45, (4, 1)).T.ravel()
            m.put(outward(grid(band)), "bronze", None, np.r_[dark, 0, 0], -.05, 20)
        for i, (x, v) in enumerate(spots):
            if i % 3 != 1:
                continue
            p = skin.around(np.clip(x, -.28, .67), s * v, .034)
            d = A([(-.012 if x < -.27 else .012 if x > .67 else .006 * (-1)**i), -.062, s * .012])
            q = (1.0, .86, .94)[i % 3]
            m.put(tube([p + [0, .02, 0], p + d * .35, p + d * .85 * (.8 + .3 * q), p + d * (.75 + .5 * q)], [.013, .025 * q, .029 * q, .009], 6), "bronze", tone=-.22 if i % 2 else .0)
    # seat, cantle and pommel
    seat = weld(join(hull([(-.20, 1.98, -.20, 1.70, .20), (-.12, 1.93, -.12, 1.68, .235), (.02, 1.865, .02, 1.66, .22), (.18, 1.87, .18, 1.68, .20), (.30, 1.95, .30, 1.70, .19), (.36, 2.0, .36, 1.74, .16)], 24, 28),), .014, 4)
    m.put(seat, "brown", 900, tone=-.12)
    for s in (1, -1):
        m.put(limb([(.115, 1.92, s * .265, .050, .022), (.105, 1.80, s * .335, .058, .022), (.10, 1.70, s * .375, .060, .020)], 8, 14), "bronze", tone=-.1)  # pad before the thigh
        # the holster cap at the pommel under its curly fur
        for i in range(9):
            a = i * 2.4
            c = A([.44 + .045 * math.cos(a), 1.965 + .030 * (i % 4), s * (.235 + .03 * math.sin(a))])
            m.put(lock([c, c + [.02, -.03, s * .012], c + [.015, -.075, s * .02]], .024, 6, 6, .008, 1.2, i), "bronze", tone=-.12)


def plates(path, r, lames, k=20, lip=.10, flat=1.0, n=3):
    """A limb in armour: overlapping rings, each a little wider at its lower edge."""
    S = spline([(*p, q) for p, q in zip(path, r)], lames * n + 1)
    rows = []
    for i in range(lames):
        seg = S[i * n:(i + 1) * n + 1].copy()
        q = np.linspace(0, 1, len(seg))
        seg[:, 3] *= 1 + lip * (q - .45) + np.where(q > .7, .022, 0)
        rows.append(seg)
    R = np.vstack(rows)
    # rows meet in a step: moved apart a hair, so that directions stay defined
    d = np.r_[0, np.cumsum(np.full(len(R) - 1, 1e-4))]
    T = np.gradient(S[:, :3], axis=0)
    T = np.vstack([T[i * n:(i + 1) * n + 1] for i in range(lames)])
    T /= np.linalg.norm(T, axis=1)[:, None]
    L = A([0, .25, 1.0])
    M = np.cross(L, T)
    M /= np.linalg.norm(M, axis=1)[:, None]
    L2 = np.cross(T, M)
    th = np.linspace(0, 2 * np.pi, k, endpoint=False)
    P = R[:, None, :3] + T[:, None] * d[:, None, None] + (R[:, 3:4] * np.sin(th))[..., None] * M[:, None] + (R[:, 3:4] * flat * np.cos(th))[..., None] * L2[:, None]
    return outward(grid(P))


def rivets(m, pts, r=.0075):
    for p in pts:
        m.put(ball(p, r, 4), "rivet")


def tails(m, pts):
    """The black tails of an ermine collar, as dark dots in relief."""
    for p in pts:
        m.put(ball(p, .0095, 4, (1, 1.5, 1)), "dot")


def fist(c, along, back, s):
    """A closed gauntlet: four bent fingers over a rod, a thumb and the back of the hand."""
    c, u, b = A(c, float), A(along, float), A(back, float)
    u /= np.linalg.norm(u)
    b -= u * (b @ u)
    b /= np.linalg.norm(b)
    v = np.cross(u, b)
    out = [ball(c + b * .018, .048, 12, (1, 1, 1))]
    for i in range(4):
        o = c + u * (.036 - .026 * i)
        out.append(tube([o + b * .046 - v * .03 * s, o + b * .052 + v * .008 * s, o + b * .022 + v * .046 * s, o - b * .022 + v * .040 * s, o - b * .036 + v * .008 * s], [.013, .0165, .0165, .015, .011], 7, 8, side=u))
    out.append(tube([c + u * .035 - v * .036 * s, c + u * .058 - b * .012 - v * .012 * s, c + u * .050 - b * .034 + v * .012 * s], [.017, .017, .012], 7, 5))
    return out


def head_of_rider(m, fine):
    o, turn = A([-.045, 2.74, 0.0]), math.radians(14)  # looks a little to the right
    R = A([[math.cos(turn), 0, -math.sin(turn)], [0, 1, 0], [math.sin(turn), 0, math.cos(turn)]])
    place = lambda q: (q[0] @ R.T + o, q[1])  # noqa: E731
    skull = hull([(-.075, .115, .085, .125, .085), (-.095, .06, .105, .07, .096), (-.09, 0, .108, .015, .099), (-.06, -.05, .107, -.045, .094), (-.02, -.10, .099, -.095, .076), (.02, -.132, .085, -.126, .048)], 30, 32)
    throat = limb([(-.03, -.03, 0, .066), (-.02, -.17, 0, .068)], 6, 18)
    nose = hull([(.108, .058, .09, .055, .010), (.124, .03, .09, .03, .0125), (.139, .004, .09, 0, .017), (.140, -.012, .09, -.012, .021), (.118, -.022, .09, -.02, .014)], 16, 14)
    face = weld(join(skull, throat, nose), .0052 if fine else .012, 2)
    c = Carve(face)
    s = "both"
    c.bump((.098, .040, .036, s), (.020, .013, .020), -.013).bump((.100, .038, .036, s), (.012, .0085, .013), .0105)  # sockets, eyeballs
    c.bump((.104, .062, .036, s), (.015, .008, .026), .0075)  # brows
    c.bump((.088, -.012, .052, s), (.024, .022, .020), .0075).bump((.095, -.022, .030, s), (.02, .012, .008), -.004)
    c.bump((.110, -.050, 0), (.014, .007, .022), .0065).bump((.108, -.064, 0), (.014, .007, .019), .0075)  # lips
    P = c.V
    mouth = np.exp(-((P[:, 1] + .0572) / .0028)**2 - (P[:, 2] / .025)**2) * (P[:, 0] > .07)
    c._move(-.007 * mouth)
    c.cut += mouth
    c.bump((.103, -.098, 0), (.02, .015, .022), .009).bump((.09, -.082, 0), (.02, .006, .03), -.004)
    m.put(place(c.done()), "bronze", 2200, c.cut, .05, 180)
    # the long wig: locks from the parting, over the shoulders in front and far down the back
    base = weld(join(hull([(-.135, .13, .065, .13, .10), (-.155, .06, .05, .07, .118), (-.165, -.03, .035, -.02, .120), (-.18, -.12, .0, -.11, .125), (-.22, -.22, -.09, -.2, .135), (-.265, -.33, -.165, -.32, .125), (-.29, -.44, -.205, -.44, .095)], 24, 24),), .012, 3)
    m.put(place(base), "bronze", 700, np.full(len(base[0]), .55), -.2)
    n = 50 if fine else 0
    for i in range(n):  # sides and back
        a = -2.25 + 4.5 * (i + .5) / n + rng.normal(0, .04)  # 0 = straight back
        ring = i % 3
        y0 = .125 - .05 * ring - .02 * rng.random()
        front = abs(a) > 1.55
        length = (.36 if front else .50) - .10 * ring * .4 + .05 * rng.random()
        p0 = A([-.055 - .115 * math.cos(a), y0, .122 * math.sin(a)])
        out = A([-math.cos(a), 0, math.sin(a)])
        drop = [p0, p0 + out * .022 + [0, -.07, 0], p0 + out * .030 + [-.02, -length * .5, 0], p0 + out * (.02 if front else .035) + [(-.02 if front else -.115), -length, 0]]
        if front:
            drop[2] = drop[2] + [.035, 0, .012 * np.sign(a)]
            drop[3] = drop[3] + [.055, .02, .030 * np.sign(a)]
        m.put(place(lock(drop, .0205, 15, 5, .0175, 2.1 + .5 * rng.random(), i * 2.1)), "bronze", tone=rng.normal(-.05, .10))
    for sgn in (1, -1):  # piled hair at the temples
        for i in range(6 if fine else 0):
            p = A([.055 - .025 * i, .095 - .012 * i, sgn * (.072 + .010 * i)])
            m.put(place(lock([p, p + [-.004, -.045, sgn * .022], p + [-.018, -.10, sgn * .030], p + [-.022, -.17, sgn * .036]], .020, 10, 6, .012, 2.0, i)), "bronze", tone=rng.normal(0, .08))
    crown(m, fine)


def crown(m, fine):
    """The elector's hat: a scalloped ermine rim, a cap of eight bulging gores, beaded hoops, orb and cross."""
    c = A([-.068, 2.83, 0])
    k = 48 if fine else 12
    m.put(turned(c, [(.100, -.018), (.110, -.012), (.118, .022), (.128, .050), (.140, .074), (.144, .086), (.128, .090)], k, lambda th, i: 1 + (.085 * np.abs(np.cos(th * 4)) if 3 <= i <= 5 else .016 * np.sin(th * 12)), (1, 1.05)), "bronze", tone=-.12, soft=60)
    gore = lambda th, i: .84 + .16 * np.abs(np.sin(th * 4))**.55  # noqa: E731
    m.put(turned(c, [(.125, .075), (.150, .092), (.163, .120), (.160, .150), (.142, .178), (.095, .194), (.04, .200)], k, gore, (1, 1.05)), "bronze", tone=.08, soft=70)
    if fine:
        for i in range(8):
            a = i * np.pi / 4
            for q in np.linspace(0, 1, 7):
                r, y = np.interp(q, [0, .25, .5, .75, 1], [.146, .155, .146, .102, .03]), np.interp(q, [0, .25, .5, .75, 1], [.090, .125, .162, .195, .208])
                m.put(ball(c + [r * math.cos(a), y, r * 1.05 * math.sin(a)], .0125, 6), "bronze", tone=.02)
    m.put(ball(c + [0, .222, 0], .024, 10), "bronze")
    m.put(join(tube([c + [0, .235, 0], c + [0, .29, 0]], .0065, 5), tube([c + [0, .268, -.022], c + [0, .268, .022]], .0065, 5, side=(1, 0, 0))), "bronze", tone=-.2)


def rider(m, fine):
    # body in a cuirass
    body = weld(join(hull([(-.13, 2.63, .085, 2.63, .115), (-.20, 2.55, .15, 2.55, .215, 0), (-.235, 2.44, .21, 2.42, .23), (-.235, 2.32, .250, 2.29, .222), (-.205, 2.20, .258, 2.16, .198), (-.165, 2.10, .235, 2.07, .185), (-.17, 1.98, .22, 1.96, .20)], 34, 36),
                     *(limb([(-.02, 2.53, s * .15, .11), (-.02, 2.50, s * .255, .105)], 6, 18) for s in (1, -1))), .010, 4)
    c = Carve(body)
    P = c.V
    ridge = np.exp(-(P[:, 2] / .02)**2) * (P[:, 0] > .1)  # the edge down the breastplate
    c._move(.012 * ridge)
    c.fold([(-.21, 2.13), (0, 2.10), (.26, 2.09)], .010, -.012).fold([(-.20, 2.34), (-.09, 2.22), (.06, 2.13)], .010, -.007)
    m.put(c.done(), "brown", 1500, c.cut, .02, 180)
    # the collar with stars and rivets over shoulders and breast
    P = []
    for r, y, dx in ((.080, 2.655, 0), (.095, 2.632, 0), (.150, 2.600, .0), (.205, 2.545, .005), (.232, 2.475, .012), (.240, 2.425, .015), (.226, 2.424, .015)):
        th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        P.append(np.column_stack([-.022 + dx + np.cos(th) * r * .95, y - .02 * np.cos(th * 2) * (r > .2), np.sin(th) * r * 1.12]))
    m.put(outward(grid(A(P))), "bronze", tone=.06, soft=35)
    if fine:
        for j, (r, y) in enumerate(((.2355, 2.452), (.228, 2.494), (.205, 2.546), (.165, 2.587), (.12, 2.618))):
            n = (30, 28, 26, 20, 14)[j]
            tails(m, [A([-.012 + math.cos(a) * r * .97, y - .02 * math.cos(2 * a) * (r > .2) + .004, math.sin(a) * r * 1.13]) for a in np.linspace(0, 2 * np.pi, n, endpoint=False) + j * .1])
    # the ribbon of an order from the left shoulder across the breast, with a bow
    front = bvh(join(c.done(), m.parts[-1][0] if not fine else outward(grid(A(P)))))
    way = []
    for y, z in spline([(2.60, -.165, 0), (2.50, -.045, 0), (2.36, .085, 0), (2.20, .165, 0)], 14)[:, :2]:
        hit = front.ray_cast(Vector((1, y, z)), Vector((-1, 0, 0)))
        way.append((A(hit[0]) + A(hit[1]) * .005, A(hit[1])))
    m.put(strap(way, .050, .006), "bronze", tone=-.10)
    if fine:
        o = way[5][0] + [.012, 0, 0]
        for a in (.5, 2.5, 3.7, 5.6):
            d = A([.10, math.sin(a), math.cos(a)])
            m.put(tube([o, o + d * .035, o + d * .062], [.009, .018, .007], 7), "bronze", tone=.05)
    # the sash, knotted in front, and the plates over the hips
    P = []
    for r, y in ((.196, 2.118), (.212, 2.104), (.214, 2.072), (.200, 2.055)):
        th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        P.append(np.column_stack([.035 + np.cos(th) * r * 1.10, y - .035 * np.cos(th) + .006 * np.sin(th * 9 + y * 90), np.sin(th) * r]))
    m.put(outward(grid(A(P))), "bronze", tone=-.10)
    for i in range(7 if fine else 2):
        p = A([.275 + .012 * (i % 3), 2.055 - .01 * i, .05 - .035 * i * .6])
        m.put(lock([p, p + [.045, -.015, .03 - .012 * i], p + [.075, -.07, .055 - .02 * i], p + [.07, -.14, .06 - .024 * i]], .021, 7, 7, .0, 1.0, i), "bronze", tone=-.05)
    th = np.linspace(.42, 2 * np.pi - .42, 44)  # open in front
    skirt = []
    for r, y, step in ((.200, 2.082, 0), (.228, 2.052, 0), (.236, 2.050, 0), (.262, 2.010, 0), (.270, 2.008, 0), (.292, 1.968, 0), (.300, 1.952, 0), (.290, 1.950, 0), (.245, 1.99, 0), (.19, 2.05, 0)):
        lift = .035 * np.clip(np.cos(th), 0, 1)
        skirt.append(np.column_stack([.025 + np.cos(th) * r * .92, y + lift - (2.1 - y) * .75 * np.clip(-np.cos(th), 0, 1), np.sin(th) * r * 1.17]))
    sk = grid(A(skirt), close=False, caps=False)
    m.put((sk[0], sk[1][:, ::-1]) if normals(sk)[0][0] < 0 and np.cos(th[0]) > 0 else sk, "brown", tone=.0, soft=35)
    head_of_rider(m, fine)

    arm = lambda s, sh, el, wr: (  # noqa: E731
        plates([(sh[0], sh[1] + .035, sh[2] - s * .055), (sh[0] - .004, sh[1] + .005, sh[2] + s * .025), (sh[0] - .005, sh[1] - .055, sh[2] + s * .068), tuple(A(sh) * .42 + A(el) * .58)], [.112, .125, .115, .092], 6, 22, .07),
        plates([tuple(A(sh) * .45 + A(el) * .55), el, tuple(A(el) * .55 + A(wr) * .45)], [.080, .094, .082], 3, 20, .06),
        plates([tuple(A(el) * .62 + A(wr) * .38), tuple(A(el) * .3 + A(wr) * .7), wr], [.072, .058, .050], 1, 18, .0, n=8),
        plates([tuple(A(el) * .52 + A(wr) * .48), tuple(A(el) * .46 + A(wr) * .54)], [.086, .080], 1, 18, .1))
    right = ((-.02, 2.50, .275), (.02, 2.29, .455), (.335, 2.315, .635))
    left = ((-.02, 2.50, -.275), (.015, 2.215, -.44), (.325, 2.185, -.185))
    for s, (sh, el, wr) in ((1, right), (-1, left)):
        for p in arm(s, sh, el, wr):
            m.put(p, "bronze", tone=.05, soft=38)
        if fine:
            sh, el, wr = A(sh), A(el), A(wr)
            rivets(m, [sh + (el - sh) * q + A([.02 + .05 * b, .02, s * (.105 - .01 * b)]) for q in (.1, .26, .42) for b in (-1, 0, 1)])
            for a in np.linspace(0, 2 * np.pi, 8, endpoint=False):
                d = (wr - el) / np.linalg.norm(wr - el)
                u = np.cross(d, [0, 1, 0])
                u /= np.linalg.norm(u)
                rivets(m, [el + (wr - el) * .53 + (u * math.cos(a) + np.cross(d, u) * math.sin(a)) * .085])
    # right hand with the marshal's baton, left hand with the reins
    a, b = A([.035, 2.155, .735]), A([.835, 2.435, .715])
    hand = a + (b - a) * .485
    m.put(tube([a, a + (b - a) * .02, b - (b - a) * .02, b], [.024, .0275, .0315, .028], 12 if fine else 6), "bronze", tone=.02, soft=30)
    for p in fist(hand, b - a, (-.25, .9, -.25), -1):
        m.put(p, "bronze", tone=.04)
    m.put(tube([A(right[2]), hand - (b - a) * .015 + [-.02, .012, -.02]], [.049, .040], 12, 3), "bronze")
    lh = A([.405, 2.185, -.105])
    for p in fist(lh, (.15, 1, .25), (.7, .1, -.7), 1):
        m.put(p, "bronze", tone=.04)
    m.put(tube([A(left[2]), lh + [-.025, 0, -.02]], [.049, .040], 12, 3), "bronze")

    for s in (1, -1):
        hip, knee, ankle = A([.07, 1.875, s * .185]), A([.44, 1.735, s * .475]), A([.525, 1.185, s * .575])
        m.put(plates([hip, hip * .5 + knee * .5 + [0, .02, s * .012], knee], [.128, .124, .098], 7, 18, .055), "bronze", tone=.02, soft=38)
        m.put(plates([knee + [-.02, .02, 0], knee + [.012, -.045, s * .006], knee * .82 + ankle * .18], [.104, .108, .098], 3, 22, .06), "bronze", tone=.05, soft=38)
        m.put(ball(knee + [-.012, -.05, s * .098], .060, 14, (1, 1, .32)), "bronze", tone=.06)  # the round plate at the knee
        calf = limb([(*(knee + [.008, -.09, s * .004]), .098, .088), (.448, 1.54, s * .525, .113, .092), (.462, 1.44, s * .545, .106, .086), (.495, 1.32, s * .562, .078, .066), (.523, 1.22, s * .574, .061, .053), (.535, 1.165, s * .578, .066, .058)], 14, 18)
        m.put(calf, "bronze", tone=.08)
        m.put(tube([(.455, 1.63, s * .613), (.470, 1.44, s * .632), (.510, 1.25, s * .632)], .006, 5, 9), "bronze", tone=-.35)  # seam of the greave
        for y in (1.585, 1.38):
            m.put(tube([(.42, y + .005, s * (.618 if y > 1.5 else .628)), (.515, y, s * (.608 if y > 1.5 else .620))], [.012, .012], 6, 5), "bronze", tone=-.1)
        # foot in a jointed shoe, toe a little up and outwards
        toe = [(.500, 1.135, s * .580), (.575, 1.125, s * .592), (.665, 1.108, s * .608), (.755, 1.098, s * .624), (.850, 1.098, s * .640)]
        V, F = plates(toe, [.066, .072, .066, .062, .056], 6, 18, .05, n=3)
        V[:, 1] = np.maximum(V[:, 1], 1.066 + .02 * smooth(.80, .88, V[:, 0]))  # the flat sole
        m.put((V, F), "bronze", tone=.05, soft=38)
        V, F = ball((.846, 1.108, s * .640), .060, 12, (.70, .80, 1.1))
        V[:, 1] = np.maximum(V[:, 1], 1.084)
        m.put((V, F), "bronze", tone=.05)
        m.put(limb([(.505, 1.09, s * .580, .050, .045), (.535, 1.03, s * .584, .046, .042), (.555, .985, s * .587, .043, .040)], 6, 14, dome=False), "bronze", tone=-.05)  # heel
        m.put(tube([(.46, 1.13, s * .58), (.40, 1.135, s * .575), (.375, 1.125, s * .572)], .009, 5, 5), "bronze", tone=-.2)  # spur
        m.put(ball((.362, 1.122, s * .572), .024, 8, (1, 1, .25)), "bronze", tone=-.2)
        # stirrup: strap, bow and tread
        m.put(strap([(A(p), A([0, 0, s])) for p in ((.56, 1.50, s * .43), (.625, 1.36, s * .50), (.675, 1.27, s * .60))], .026, .006), "bronze", tone=-.2)
        for q in (-.066, .066):
            m.put(tube([(.675, 1.275, s * .605), (.725, 1.185, s * (.618 + q)), (.765, 1.065, s * (.622 + q))], [.011, .014, .014], 6, 7), "bronze", tone=.05)
        m.put(tube([(.745, 1.062, s * .55), (.765, 1.060, s * .622), (.785, 1.062, s * .694)], .018, 6, 4, flat=.6), "bronze", tone=-.2)
    # sword at the left hip: hilt up, scabbard down behind the leg
    m.put(tube([(-.02, 2.06, -.40), (-.09, 1.76, -.515), (-.155, 1.42, -.585), (-.21, 1.10, -.60)], [.021, .023, .020, .012], 8, 12), "bronze", tone=-.1)
    m.put(tube([(.055, 2.215, -.385), (.02, 2.14, -.395), (-.02, 2.06, -.40)], [.021, .015, .017], 8, 6), "bronze")
    m.put(ball((.062, 2.232, -.383), .028, 10), "bronze")
    m.put(tube([(.05, 2.06, -.40), (-.02, 2.07, -.40), (-.09, 2.055, -.40)], [.013, .017, .013], 6, 5), "bronze", tone=-.05)


def forelock(m, fine):
    """The mane is cropped; only between the ears a curly tuft is left, down to the browband."""
    for i in range(8 if fine else 2):
        s = (i % 5 - 2) * .015
        m.put(lock([(1.33, 2.475, s), (1.40, 2.482, s * 1.3), (1.436, 2.452, s * 1.9 + .01), (1.452, 2.418, s * 2.3 + .018), (1.462, 2.385 + .012 * (i % 3), s * 2.4 + .030)], .0165, 10, 5, .007, 1.3, i), "bronze", tone=rng.normal(-.05, .08))


def bronze(fine):
    m = Model()
    c = horse()
    whole = c.done()
    m.put(whole, "bronze", 12500 if fine else 1000, c.cut, 0, 180)
    skin = Skin(whole)
    t, dark = tail(fine)
    m.put(t, "bronze", 3900 if fine else None, dark, -.02, 180)
    m.put(hoof((1.405, .425), (1.285, .375), .062, .092, .170), "bronze", tone=-.06)
    for x0, x1, z in ((.780, .780, -.25), (-.992, -.965, .25), (-.128, -.105, -.24)):
        m.put(hoof((x0, .115), (x1, 0), .070, .104, z), "bronze", tone=-.04)
    for s in (1, -1):
        m.put(ear(s), "bronze", tone=0, soft=70)
        p = skin.side(1.397, 2.193, s, .0)
        p[2] = s * (abs(p[2]) + .002)
        m.put(ball(p, .0255, 12), "bronze", tone=.12)
        m.put(ball(p + [.007, .001, s * .0195], .0105, 8, (1, 1, .55)), "bronze", tone=-.55)
        if fine:
            for a0, a1, w, up in ((15, 172, .0085, 1), (188, 350, .0065, .82)):  # the lids
                a = np.radians(np.linspace(a0, a1, 9))
                m.put(tube([p + [.037 * math.cos(v) - .002, .0265 * math.sin(v) * up + .002, s * (.013 - .012 * abs(math.cos(v)))] for v in a], w * np.sin(np.linspace(.35, np.pi - .35, 9))**.5, 6), "bronze", tone=.05)
    if fine:  # the hair behind the fetlocks
        for x, y, z in ((1.405, .53, .158), (.69, .15, -.25), (-1.135, .245, .25), (-.255, .205, -.24)):
            for i in range(5):
                w = (i - 2) * .016
                m.put(lock([(x + .030, y + .06, z + w * .8), (x + .002, y + .01, z + w * 1.3), (x - .016, y - .045, z + w * 1.3), (x - .012, y - .095, z + w * .7)], .0135, 7, 5, .004, 1.0, i), "bronze", tone=-.1)
    forelock(m, fine)
    harness(m, skin) if fine else None
    saddle(m, skin) if fine else m.put(limb([(-.27, 1.74, 0, .10, .40), (.2, 1.74, 0, .13, .42), (.66, 1.82, 0, .10, .34)], 6, 10, side=(0, 0, 1)), "brown")
    rider(m, fine)
    return m


# ------------------------------------------------------------------ colour and light
lin = lambda h: A([((v / 255 + .055) / 1.055)**2.4 if v > 10 else v / 3294.6 for v in (int(h[i:i + 2], 16) for i in (1, 3, 5))])  # noqa: E731
PALE, MID, DEEP, DARK, BROWN = lin("#C0D5A9"), lin("#8FB58F"), lin("#527361"), lin("#1B231E"), lin("#6F6847")
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))  # noqa: E731


def openness(P, N, trees, rays=26, reach=.38):
    """How much of the sky a point sees nearby."""
    g = np.pi * (3 - 5**.5)
    i = np.arange(rays) + .5
    h = i / rays * .94 + .06
    D = np.column_stack([np.sqrt(1 - h * h) * np.cos(g * i), np.sqrt(1 - h * h) * np.sin(g * i), h])
    out = np.zeros(len(P))
    for j in range(len(P)):
        n = N[j]
        t = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0])
        t /= np.linalg.norm(t)
        b = np.cross(n, t)
        o, dirs, s = Vector(P[j] + n * .006), D[:, :1] * t + D[:, 1:2] * b + D[:, 2:] * n, 0.0
        for d in dirs:
            near = trees.ray_cast(o, Vector(d), reach)[3]
            s += 1 if near is None else (near / reach)**.7 * .8
        out[j] = s / rays
    return out


def corners(m, soft):
    """Normals per corner: smooth over edges flatter than `soft` degrees."""
    V, F = m
    f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    area = np.linalg.norm(f, axis=1)
    u = f / (area[:, None] + 1e-15)
    if soft >= 180:
        return normals(m)[F]
    key = np.unique(np.round(V * 1e5).astype("i8"), axis=0, return_inverse=True)[1].ravel()[F]
    around = {}
    for i, t in enumerate(key):
        for v in t:
            around.setdefault(v, []).append(i)
    lim, N = math.cos(math.radians(soft)), np.zeros((len(F), 3, 3))
    for i, t in enumerate(key):
        for j, v in enumerate(t):
            q = A(around[v])
            q = q[u[q] @ u[i] > lim]
            n = f[q].sum(0)
            N[i, j] = n / (np.linalg.norm(n) + 1e-15) if np.linalg.norm(n) > 1e-15 else u[i]
    return N


# lamps that stand low inside the railing, one at each corner (own frame)
LAMPS = A([[6.0, -3.6, 4.8], [6.0, -3.6, -4.8], [-6.0, -3.6, 4.8], [-6.0, -3.6, -4.8]])


def flood(P, N, ao):
    s = 0
    for L in LAMPS:
        d = L - P
        d /= np.linalg.norm(d, axis=1)[:, None]
        s = s + np.clip((N * d).sum(1), 0, 1)
    return np.clip((.05 + .26 * s) * (.35 + .65 * ao), 0, .95)


def patina(P, N, ao, cut, tone, kind):
    """Pale green where rain and hands reach, brown-black in the hollows, dark runs down belly and legs."""
    hollow = smooth(.92, .50, ao) * .95 + np.clip(cut, 0, 1.2) * .75
    n1, n2 = noise(P, 3.1, 1), noise(P, 11.0, 2)
    c = MID + (PALE - MID) * smooth(-.35, .75, N[:, 1] * .55 + n1 * .5 + tone * 2.2 + (ao - .75) * .9)[:, None]
    c = c + (DEEP - c) * (smooth(-.05, .7, -N[:, 1] * .55 + n2 * .35 - tone * 2) * .75)[:, None]
    # runs: narrow across, long downwards; most of them under the widest line of the body
    q = np.column_stack([P[:, 0] * 15, P[:, 1] * 1.1, P[:, 2] * 15])
    run = smooth(.02, .30, noise(q, 1.0, 5) * .75 + noise(q * [2.3, 1.3, 2.3], 1.0, 6) * .4)
    low = smooth(1.78, 1.25, P[:, 1]) * smooth(-.25, .1, P[:, 1]) * smooth(.98, .35, np.abs(N[:, 1] + .15))
    c = c + (DARK - c) * (run * low * .82)[:, None]
    legs = smooth(1.30, .95, P[:, 1]) * smooth(.8, .3, np.abs(N[:, 1])) * smooth(-1.25, -1.1, P[:, 0])
    c = c + (DARK - c) * (smooth(.12, .34, noise(P * [27, 1.5, 27], 1.0, 8)) * legs * .85)[:, None]
    under = smooth(-.35, -.9, N[:, 1])
    c = c + (DARK * 1.4 - c) * (under * .72)[:, None]
    if kind == "brown":
        c = c + (BROWN - c) * (smooth(-.35, .55, n1 + n2 * .5 + .1) * .78)[:, None]
    c = c + (DARK - c) * np.clip(hollow, 0, .95)[:, None]
    return np.clip(c * (1 + .06 * noise(P, 38, 9))[:, None], 0, 1)


def finish(model, fine, scale=1.0):
    if not fine:  # what is smaller than a hand does not show from there
        big = [p for p in model.parts if np.linalg.norm(np.ptp(p[0][0], axis=0)) > .14]
        model.parts = [(m, k, f if i == 0 else max(12, int(min(f or 1e9, len(m[1])) * .08)), d, t, s) for i, (m, k, f, d, t, s) in enumerate(big)]
    if fine:
        size = {}
        for m, k, f, *_ in model.parts:
            size[len(m[1])] = size.get(len(m[1]), 0) + (min(f, len(m[1])) if f else len(m[1]))
        print("sizes", sorted(size.items(), key=lambda v: -v[1])[:22])
    parts = [(fewer(m, int(f * scale)) if f else m, k, m, d, t, s) for m, k, f, d, t, s in model.parts]
    tree = bvh(join(*(p[0] for p in parts), (A([[-1.82, 0, -.6], [1.82, 0, -.6], [1.82, 0, .6], [-1.82, 0, .6]], float), A([[0, 2, 1], [0, 3, 2]]))))
    out = []
    for small, kind, full, dark, tone, soft in parts:
        V, F = small
        N = corners(small, soft)
        VN = normals(small)
        cut = np.zeros(len(V))
        if small is not full:  # the shape of the fine skin lives on in normals and in the dark of its folds
            fn, t = normals(full), bvh(full)
            fine_n = np.zeros_like(V)
            for i, v in enumerate(V):
                p, _, face, _ = t.find_nearest(Vector(v))
                tri = full[1][face]
                w = 1 / (np.linalg.norm(full[0][tri] - A(p), axis=1) + 1e-6)
                w /= w.sum()
                fine_n[i] = w @ fn[tri]
                cut[i] = w @ dark[tri] if dark is not None else 0
            fine_n /= np.linalg.norm(fine_n, axis=1)[:, None] + 1e-9
            N, VN = fine_n[F], fine_n
        elif dark is not None:
            cut = dark
        plain = kind in ("dot", "rivet")
        ao = openness(V, VN, tree) if fine and not plain else np.full(len(V), .85)
        C = np.tile(DARK * 1.3 if kind == "dot" else PALE * .92, (len(V), 1)) if plain else patina(V, VN, ao, cut, tone, kind)
        out.append((V[F], N, C[F], flood(V, VN, ao)[F]))
    return [np.concatenate([o[i] for o in out]) for i in range(4)]


def main():
    out, fine = sys.argv[sys.argv.index("--") + 1], sys.argv[-1] == "near"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P, N, C, L = finish(bronze(fine), fine)
    good = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-9
    np.savez_compressed(out, P=P[good], N=N[good], C=C[good], L=L[good])
    print("bronze", "near" if fine else "far", good.sum(), "triangles")


main()

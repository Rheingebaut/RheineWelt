# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "shapely", "mapbox-earcut"]
# ///
"""Churches with the body the city's building model has for it (switch `cityBodies`, docs/dev/house-models.md): tower, nave, aisles, apse.

    uv run tools/assets/house-models/city_body.py --read <folder of read squares> [--place herz-jesu]

<folder> has <square>.npz with `tri` (n, 3, 3: x, y, z of the game), `house` (index into `ids`) and `kind` (3 = underside), read from the
city's 3D Tiles. Writes <place>.glb (far) and <place>-near.glb to public/models/house-models/. The far level is also what is solid.
Source of the bodies: Landeshauptstadt Duesseldorf, Vermessungs- und Katasteramt, 3D-Stadtmodell, dl-de/zero-2-0. Its pictures are not in the
files: windows, bands and clocks below are drawn by hand at places measured on them.
"""
import argparse
import sys
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools/bake/landmarks"))
from geom import Frame, Mesh, Op, band, box, fill, lin, oval, write_glb  # noqa: E402

BRICK, SLATE, FLAT = lin("#9A6F64"), lin("#6E757A"), lin("#77736D")
STONE, DARK, LOUVRE, DOOR = lin("#DDD5C8"), lin("#26282B"), lin("#5A5650"), lin("#5B2E25")
NIGHT = (.10, .07, .035)  # light behind the windows


def closed(tri):
    """The body must have no open edge, or one sees into it."""
    key = np.unique(np.round(tri.reshape(-1, 3), 2), axis=0, return_inverse=True)[1].reshape(-1, 3)
    edges = Counter(tuple(sorted(e)) for t in key for e in (t[[0, 1]], t[[1, 2]], t[[2, 0]]) if e[0] != e[1])
    return not any(n % 2 for n in edges.values())


def seen_backs(tri, px=5):
    """Triangles whose back shows from outside (24 views): there the city's body is open, as at the ends of buttresses."""
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    mid = tri.reshape(-1, 3).mean(0)
    size = int(2.1 * np.linalg.norm(tri.reshape(-1, 3) - mid, axis=1).max() * px)
    count = np.zeros(len(tri), int)
    for up in (0, .35, .9):
        for turn in np.arange(8) * np.pi / 4 + .2:
            w = np.array([np.sin(turn), up, np.cos(turn)]) / np.hypot(1, up)
            u = np.array([np.cos(turn), 0, -np.sin(turn)])
            at = np.stack([(tri - mid) @ u * px, (tri - mid) @ np.cross(w, u) * px], -1) + size / 2
            deep = (tri - mid) @ w
            near, who = np.full((size, size), -1e9), np.full((size, size), -1)
            for i, (p, d) in enumerate(zip(at, deep)):
                m = np.stack([p[1] - p[0], p[2] - p[0]], 1)
                if abs(np.linalg.det(m)) < 1e-3:
                    continue
                (x0, y0), (x1, y1) = p.min(0).astype(int), p.max(0).astype(int) + 2
                g = np.stack(np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5), -1)
                e = (g - p[0]) @ np.linalg.inv(m).T
                z = d[0] + e @ (d[1:] - d[0])
                ok = (e >= -1e-3).all(-1) & (e.sum(-1) < 1.001) & (z > near[y0:y1, x0:x1])
                near[y0:y1, x0:x1][ok] = z[ok]
                who[y0:y1, x0:x1][ok] = i
            hit = who[who >= 0]
            np.add.at(count, hit[n[hit] @ w < -.02], 1)
    return count > 4


def body(m, tri, kind, ground, brick=BRICK, blocks=None):
    """Walls of brick, slopes of slate, level roofs of felt, steps of stone; what lies below the ground is left out.
    `blocks`: the bricks are drawn this much larger and read as courses of stone."""
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    up = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-9)
    floor = (kind == 3) & (tri[:, :, 1].max(1) < ground)
    roof = up > .17
    flat = up > .995
    steps = roof & (tri[:, :, 1].max(1) < ground + 2.5)
    roof &= ~steps
    flat &= ~steps
    m.group = "body"
    for mat, those, col in (("trim", steps, STONE), ("brick", ~steps & ~roof & ~floor, brick), ("slate", roof & ~flat, SLATE), ("bitumen", flat, FLAT)):
        if those.any():
            m.add(mat, tri[those], col)
    if blocks:  # above the height where the walls' shader puts splash dirt
        m.b["body", "brick"] = [(p, n, uv / blocks + (0, 4), c, a) for p, n, uv, c, a in m.b["body", "brick"]]


class Pointed:
    """An opening with a pointed head: two arcs, each round the other's foot."""

    def __init__(self, t, w, y0, y1, seg):
        self.t, self.w, self.y0, self.y1, self.seg = t, w, y0, y1, seg

    def grow(self, b, down):
        return Pointed(self.t, self.w + 2 * b, self.y0 - down, self.y1 + 1.732 * b, self.seg)

    def ring(self):
        t, h, spring = self.t, self.w / 2, self.y1 - .866 * self.w
        a = np.linspace(0, np.pi / 3, self.seg // 2 + 1)
        right = np.column_stack([t - h + self.w * np.cos(a), spring + self.w * np.sin(a)])
        left = np.column_stack([2 * t - right[::-1, 0], right[::-1, 1]])[1:]
        return np.vstack([[(t - h, self.y0), (t + h, self.y0)], right, left])


class Wall:
    """A wall by the place of its left lower corner as seen from outside and the way it looks."""

    def __init__(self, m, x, z, look, stone=("brick", BRICK), sill=STONE):
        self.m, self.stone, self.sill = m, stone, sill
        self.fr = Frame((x, 0, z), (look[1], 0, -look[0]))

    def opening(self, t, w, y0, y1, mat="glass", rise=None, frame=.16, pointed=False, lit=True, lean=False):
        """A window with a round or pointed head, before the wall by a hand's breadth; near also its frame of brick, bars or louvres. `lean`: high up or small, with fewer of all."""
        m, fr = self.m, self.fr
        seg = 4 if m.far else 6 if lean else 10
        op = Pointed(t, w, y0, y1, seg) if pointed else Op(t, w, y0, y1, w / 2 if rise is None else rise, seg)
        ring = op.ring()
        if mat == "glass":
            # the middle of the pane only: the material draws curtains towards its sides
            uv = (t - 5 * w, t + 5 * w, y0 - 20 * (y1 - y0), y1 + .2 * (y1 - y0))
            fill(m, "glass", fr, [ring], .03, NIGHT if lit else (0, 0, 0), uvbox=uv)
        else:
            fill(m, "trim", fr, [ring], .03, DOOR if mat == "door" else DARK)
        if m.far:
            return
        band(m, "trim" if mat == "door" else self.stone[0], fr, ring, op.grow(frame, 0).ring(), 0, .1, STONE if mat == "door" else self.stone[1], skip_first=True)
        if mat == "louvre":
            for y in np.arange(y0 + .2, y1 - w * (.7 if pointed else .4), max(.32, (y1 - y0) / 12) if pointed else .45 if lean else .32):
                box(m, "trim", fr, t - w / 2, t + w / 2, y, y + (.16 if lean else .1), .03, .09, LOUVRE, "fd" if lean else "ftd")
        elif mat == "glass":
            for y in () if lean else np.arange(y0 + .5, y1 - .2, max(.55, (y1 - y0) / 9) if pointed else .55):
                half = w / 2 if y < y1 - w * (.866 if pointed else .5) else 0
                if half:
                    box(m, "trim", fr, t - half, t + half, y, y + .035, .03, .055, DARK, "f")
            if pointed and w > 2:  # three lights
                for k in (-w / 6, w / 6):
                    box(m, "trim", fr, t + k - .03, t + k + .03, y0, y1 - .35 * w, .03, .07, self.sill, "f")
            else:
                box(m, "trim", fr, t - .02, t + .02, y0, y1 - .05, .03, .055, DARK, "f")
        else:
            box(m, "trim", fr, t - .025, t + .025, y0, y1 - .05, .03, .06, DARK, "flr")
        if mat == "glass":
            box(m, "trim", fr, t - w / 2 - .15, t + w / 2 + .15, y0 - .16, y0, 0, .16, self.sill, "flrtd")

    def slit(self, t, w, y0, y1):
        """A small dark opening without a frame."""
        fill(self.m, "trim", self.fr, [Op(t, w, y0, y1, w / 2, 2 if self.m.far else 6).ring()], .03, DARK)

    def pane(self, t, y, r, n):
        """A round pane."""
        fill(self.m, "glass", self.fr, [oval(t, y, r, r, 8 if self.m.far else 20)], n, NIGHT, uvbox=(t - 10 * r, t + 10 * r, y - 40 * r, y + 1.4 * r))

    def rose(self, t, y, r, petals=0):
        """A round window: one pane with a lattice, or a plate of stone with a pane in the middle and `petals` round it."""
        m, fr, seg = self.m, self.fr, 12 if self.m.far else 40
        if petals:
            fill(m, "trim", fr, [oval(t, y, r, r, seg)], .03, self.sill)
            self.pane(t, y, .24 * r, .06)
            for a in np.arange(petals) * 2 * np.pi / petals:
                self.pane(t + .65 * r * np.sin(a), y + .65 * r * np.cos(a), .2 * r, .06)
        else:
            self.pane(t, y, r, .03)
        if m.far:
            return
        band(m, "trim", fr, oval(t, y, r, r, seg), oval(t, y, r + .3, r + .3, seg), 0, .14, self.sill)
        if not petals:
            for k in np.arange(-r + .6, r - .3, .6):
                half = np.sqrt(r * r - k * k)
                box(m, "trim", fr, t - half, t + half, y + k - .025, y + k + .025, .03, .06, DARK, "f")
                box(m, "trim", fr, t + k - .025, t + k + .025, y - half, y + half, .03, .06, DARK, "f")

    def stripe(self, t0, t1, y0, y1, out=.12):
        box(self.m, "trim", self.fr, t0 - out, t1 + out, y0, y1, 0, out, self.sill, "ft" + ("" if self.m.far else "lrd"))

    def panel(self, t, w, y0, y1):
        box(self.m, "trim", self.fr, t - w / 2, t + w / 2, y0, y1, 0, .05, STONE, "f" + ("" if self.m.far else "lrt"))

    def clock(self, t, y, r, open_=None):
        """A white face with a dark rim; hands at ten past ten. `open_`: no face, marks and hands of this colour on the wall."""
        m, fr, seg = self.m, self.fr, 12 if self.m.far else 32
        if not open_:
            fill(m, "trim", fr, [oval(t, y, r, r, seg)], .06, STONE)
        if m.far:
            return
        col, wide = (open_, 2) if open_ else (DARK, 1)
        if not open_:
            band(m, "trim", fr, oval(t, y, r, r, seg), oval(t, y, r + .09, r + .09, seg), 0, .12, DARK)
        for k in range(12):
            a = np.radians(30 * k)
            tick(m, fr, t, y, a, r * (.8 if not open_ else .72), r * .93, .035 * wide, col)
        tick(m, fr, t, y, np.radians(-55), -.1, r * .55, .05 * wide, col)
        tick(m, fr, t, y, np.radians(60), -.1, r * (.8 if not open_ else .66), .035 * wide, col)


def tick(m, fr, t, y, a, r0, r1, half, col):
    """A bar on a clock face, `a` clockwise from the top."""
    d, s = np.array([np.sin(a), np.cos(a)]), np.array([np.cos(a), -np.sin(a)])
    c = np.array([t, y])
    fill(m, "trim", fr, [np.array([c + d * r0 - s * half, c + d * r0 + s * half, c + d * r1 + s * half, c + d * r1 - s * half])], .08, col)


S, N, W, E = (-.269, .963), (.269, -.963), (-.963, -.269), (.963, .269)


def herz_jesu(m):
    """Brick church with a tower under a rhombic roof (Urdenbach). Heights above the sea."""
    m.group = "looks"
    south, north = Wall(m, -103.56, 350.5, S), Wall(m, -94.38, 345.19, N)
    west, east = Wall(m, -101.53, 343.2, W), Wall(m, -96.42, 352.49, E)
    for wall, long in ((south, 7.42), (north, 7.42), (west, 7.58), (east, 7.58)):
        mid = long / 2
        wall.clock(mid, 70.7, .92)
        wall.stripe(0, long, 68.65, 69.05)
        wall.stripe(0, long, 61.3, 61.7)
        for t in (mid - 1.35, mid + 1.35):
            wall.opening(t, 1.35, 64.8, 67.4, "louvre")
            wall.panel(t, 1.6, 61.9, 64.6)
    west.stripe(0, 7.58, 54.0, 54.4)
    north.stripe(0, 7.42, 54.0, 54.4)
    west.opening(3.8, 1.5, 56.1, 59.0, "louvre")
    north.opening(3.7, 1.0, 56.2, 59.4, "louvre")
    west.opening(3.8, 2.0, 40.5, 44.6, "door")
    aisle = 32.24
    for wall, turned in ((Wall(m, -99.17, 358.76, S), False), (Wall(m, -62.44, 347.06, N), True)):
        for t in (4.25, 10.25, 22.3, 28.4):
            wall.opening(aisle - t if turned else t, 1.25, 44.3, 47.2)
    nave = 32.47
    for wall, turned in ((Wall(m, -97.85, 354.01, S), False), (Wall(m, -63.54, 351.87, N), True)):
        for t in (4.3, 10.3, 16.2, 22.3, 28.4):
            for k in (-1.2, -.4, .4, 1.2):
                wall.opening((nave - t if turned else t) + k, .5, 51.45, 52.7, frame=.08)
    Wall(m, -86.04, 363.97, S).opening(2.16, 1.7, 40.5, 44.6, "door")
    sacristy = Wall(m, -70.46, 372.78, S)
    for t in (2.95, 4.15, 5.35, 6.55):
        sacristy.opening(t, 1.0, 43.1, 44.9, rise=0)


GREY_BRICK, LIGHT_STONE = lin("#8C8280"), lin("#CFC8B4")
GOLD = lin("#C8A85A")


def windows(m, walls, rows, pointed=True, **look):
    """`walls`: number -> (x, z, look) of the left lower corner; `rows`: (numbers, places along the wall, width, y0, y1, what else; `out` = metres this part of the wall stands before the corner)."""
    for which, places, w, y0, y1, more in rows:
        more = dict(more)
        out = more.pop("out", 0)
        for k in which:
            x, z, to = walls[k]
            wall = Wall(m, x + out * to[0], z + out * to[1], to, **look)
            for t in places:
                wall.opening(t, w, y0, y1, **{"pointed": pointed, "frame": .22, **more})


def suitbertus(m):
    """St. Suitbertus in Bilk: grey brick, pointed windows framed in light stone, flying buttresses."""
    m.group = "looks"
    a, b, c, d = (.308, -.951), (-.308, .951), (-.951, -.308), (.951, .308)
    walls = {0: (-5951.17, -5857.18, a), 1: (-5934.37, -5845.12, a), 2: (-5990.85, -5846.28, b), 3: (-5989.2, -5852.36, b),
             4: (-5986.7, -5861.38, c), 5: (-5977.98, -5858.92, a), 6: (-5989.15, -5852.66, b), 7: (-5980.43, -5850.21, d),
             8: (-5949.47, -5829.97, d), 9: (-5963.85, -5832.49, b), 10: (-5931.48, -5841.92, d), 11: (-5957.17, -5859.75, c), 12: (-5942.1, -5859.29, a), 13: (-5931.18, -5864.37, c),
             14: (-5995.55, -5855.47, (-.891, .455)), 15: (-5983.89, -5867.77, (-.455, -.891)), 16: (-5950.32, -5859.81, c), 17: (-5933.8, -5837.47, d),
             18: (-5993.08, -5863.08, c), 19: (-5937.45, -5835.61, (.455, .891)), 20: (-5932.5, -5841.47, (.891, -.455)),
             24: (-5965.16, -5835.05, (-.89, .456)), 25: (-5940.8, -5856.73, (.892, -.453)), 26: (-5952.02, -5828.66, (.457, .89)), 27: (-5947.79, -5861.13, (-.463, -.887)),
             32: (-5936.37, -5824.96, d), 33: (-5943.13, -5827.15, b),
             35: (-5959.92, -5829.01, (.08, .997)), 36: (-5958.32, -5829.14, (.761, .649)), 37: (-5961.14, -5830.05, (-.649, .761)), 38: (-5961.27, -5831.65, (-.997, .08)),
             39: (-5936.89, -5848.35, (.997, -.08)), 40: (-5937.14, -5851.41, (.649, -.761)), 43: (-5938.51, -5846.46, (.761, .649)), 44: (-5939.47, -5853.39, (-.079, -.997)),
             52: (-5946.43, -5831.89, (.08, .997)), 53: (-5943.38, -5832.14, (.761, .649))}
    sound, door, plain = {"mat": "louvre"}, {"mat": "door", "pointed": False, "rise": 0, "frame": .15}, {"pointed": False, "rise": 0, "frame": .08}
    windows(m, walls, [
        ((0,), (3.2, 8.7, 14.3, 19.8, 25.3, 30.7), 2.2, 40.6, 46.2, {}), ((2,), (3.6, 9.1, 14.6, 20.1, 25.6), 2.2, 40.6, 46.2, {}),
        ((0,), (25.3,), 1.9, 36.9, 40.2, door), ((2,), (9.1,), 1.9, 36.9, 40.2, door),
        ((1,), (22.9, 28.4, 33.9, 39.4), 3.1, 50.5, 55.6, {}), ((3,), (15, 20.4, 26), 3.1, 50.5, 55.6, {}),
        ((1,), (50.5,), .9, 50.5, 55.2, {}), ((3,), (3.9,), .9, 50.5, 55.2, {}), ((1,), (2.5,), 2.5, 44, 55.6, {}), ((3,), (52,), 2.4, 42.1, 55.6, {}),
        ((8,), (2.1, 25.9), 1.5, 42.1, 55.8, {}), ((9,), (1.5,), 1.5, 48.9, 55.8, {}), ((9,), (1.5,), 1.5, 40.7, 45.3, {}), ((9,), (1.5,), 1.6, 37.2, 40.2, door), ((9,), (9.4,), 2.5, 42.1, 55.8, {}),
        ((10,), (2.4,), .9, 36.9, 39.3, door), ((10,), (.8,), .8, 37.5, 38.7, plain), ((11,), (19.1,), 1.5, 50.3, 55.6, {}), ((11,), (23.8,), 1.5, 48.6, 55.6, {}), ((12,), (2.9,), 2.6, 42.4, 55.6, {}),
        ((13,), (1.5, 4), 1.9, 41.8, 43, plain), ((13,), (6.2, 7.7, 9.2), 1, 41.8, 43, plain), ((13,), (6.2, 7.7, 9.2), 1, 38.5, 39.7, plain), ((13,), (1.4,), 1.9, 37.5, 39.7, plain), ((13,), (3.9,), 1.6, 36.6, 39.4, door),
        ((14, 15), (2.5, 7.75), 2.2, 40.6, 46.2, {}), ((16,), (2.1,), 1.4, 48.8, 55.8, {}), ((16,), (6.6,), 1.4, 49.9, 55.8, {}), ((17, 19, 20), (2.1,), 2.4, 41.9, 55.7, {}),
        ((18,), (4,), 3.2, 36.7, 42.6, {"mat": "door"}), ((24,), (1.45,), 1.3, 48.4, 55.8, {}), ((24,), (1.45,), 1.3, 40.3, 45.9, {}), ((25, 26, 27), (1.43,), 1.3, 42.1, 55.8, {}),
        ((32, 33), (2.1, 5), .8, 39.7, 42.1, {}), ((35, 36, 37, 38), (.8,), .9, 57.5, 62.8, sound), ((39, 40, 52, 53), (1.5,), 1.5, 42.1, 49, {}), ((43, 44), (1.2,), 1.3, 42.1, 49, {}),
    ], stone=("trim", LIGHT_STONE), sill=LIGHT_STONE)
    # the tower: plain brick round its windows, no light in it
    windows(m, walls, [
        ((4, 5, 6, 7), (1.85, 4.35, 6.85), 1.3, 79.7, 85.8, sound), ((4, 5, 6, 7), (1.85, 4.35, 6.85), 1.1, 66.3, 74.7, {"out": .1, "lit": False}), ((4, 5, 6), (1.85, 4.35, 6.85), 1.1, 58.1, 64.7, {"out": .1, "lit": False}),
    ], stone=("brick", GREY_BRICK), sill=LIGHT_STONE)
    x, z, look = walls[4]
    Wall(m, x + .1 * look[0], z + .1 * look[1], look).clock(4.35, 77.2, 1.7, open_=GOLD)


TUFF = lin("#A59D8C")


def antonius(m):
    """St. Antonius in Oberkassel: light tuff, round arches, two towers under rhombic roofs, a crossing tower with four turrets."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=LIGHT_STONE)
    a, b, c, d = (.021, -1), (-.021, 1), (1, .021), (-1, -.021)
    walls = {0: (-7776.31, -8944.11, a), 1: (-7805.9, -8936.1, b), 2: (-7776.77, -8922.16, c), 3: (-7805.71, -8944.73, d), 4: (-7784.67, -8893.3, c), 5: (-7798.48, -8935.94, d),
             6: (-7807.36, -8903.6, b), 7: (-7777.21, -8917.44, a), 8: (-7804.3, -8918.01, d), 9: (-7779.12, -8903.01, c), 11: (-7796.93, -8935.91, c), 12: (-7785.27, -8944.3, d),
             15: (-7779.11, -8893.18, c), 20: (-7795.55, -8888.36, (-.385, .923)), 22: (-7798.25, -8891.54, (-.854, .52)), 23: (-7787.64, -8888.96, (.759, .652)), 25: (-7791.5, -8887.37, (.23, .973)),
             26: (-7810.35, -8891.67, (-.026, 1)), 27: (-7812.96, -8898.45, (-1, -.026))}
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    sound, dark = {"mat": "louvre", "frame": .12, "lean": True}, {"lit": False, "frame": .12, "lean": True}
    # the towers: which wall, its middle, stands it free below the nave's roof, has it a clock
    for k, t, free, clock in ((0, 4.49, 1, 0), (0, 24.9, 1, 1), (1, 4.7, 1, 1), (1, 25.1, 1, 0), (2, 17.95, 1, 0), (3, 4.6, 1, 0), (11, 4.2, 0, 0), (12, 4.2, 0, 0)):
        w = at[k]
        windows(m, walls, [((k,), (t - 2.4, t - .9, t + .9, t + 2.4), 1, 63.2, 65.9, sound)], pointed=False, **look)
        w.stripe(t - 4.2, t + 4.2, 62.1, 62.45)
        w.stripe(t - 4.2, t + 4.2, 67.5, 67.8)
        for s in (-1.8, 1.8):
            w.slit(t + s, .5, 59.5, 60.6)
            w.slit(t + s, .35, 68.6, 69.4)
        w.slit(t, .45, 72.2, 73.1)
        if clock:
            w.clock(t, 69.7, 1.15, open_=DARK)
        else:
            for s in (-.45, .45):
                w.slit(t + s, .7, 68.2, 70.2)
        if free:
            w.stripe(t - 4.2, t + 4.2, 53.3, 53.6)
            windows(m, walls, [((k,), (t - .5, t + .5), .65, 48.2, 50.1, dark)], pointed=False, **look)
    gallery = tuple(g + s for g in (-1.95, 1.95) for s in (-1.2, -.4, .4, 1.2))
    small = {"frame": .1, "lit": False, "lean": True}
    for k, t in ((4, 16.85), (5, 25.4), (6, 15.5), (7, 14.35)):  # the crossing tower
        windows(m, walls, [((k,), tuple(t + g for g in gallery), .55, 62.2, 64.1, small), ((k,), (t - 5.93, t - 5.07, t + 5.07, t + 5.93), .55, 65.3, 66.8, small)], pointed=False, **look)
        for s in (-5.5, 5.5):
            at[k].slit(t + s, .5, 63.1, 63.9)
        at[k].stripe(t - 7, t + 7, 60.2, 60.5)
    for k, t in ((8, 7.35), (9, 7.1)):  # the ends of the transept
        at[k].rose(t, 49.75, 2.4, petals=8)
        for s, top in ((-2.3, 55.4), (-1.15, 56.6), (0, 57.7), (1.15, 56.6), (2.3, 55.4)):
            at[k].slit(t + s, .5, 54, top)
        at[k].stripe(t - 6.9, t + 6.9, 53.1, 53.4)
    nave = (2.15, 3.9, 6.75, 8.5, 25.4, 27.1, 29.9, 31.6, 34.5, 36.3, 39.1, 40.9)
    windows(m, walls, [
        ((4,), nave, 1.05, 48.1, 51.1, {}), ((5,), tuple(42.35 - t for t in nave), 1.05, 48.1, 51.1, {}), ((6,), (5.35, 7.1, 24.05, 25.85), 1, 48.5, 51.2, {}), ((7,), (4.3, 6.1, 23.05, 24.8), 1, 48.5, 51.2, {}),
        ((20, 22, 23, 25), (1.05,), 1.1, 45.9, 49.3, {}), ((26,), (1.55, 2.55), .75, 40.2, 42, {}), ((27,), (1.4, 2.35), .75, 40.2, 42, {}), ((15,), (2.35, 3.4), .7, 39.9, 42.3, {}),
        ((2,), (1.9, 6.55, 11.2), 1.3, 39.6, 42.4, {}), ((3,), (11.4, 16.05, 20.7), 1.3, 39.6, 42.4, {}),  # trees hide the aisles in the city's pictures: one window to each pair above
        ((0,), (14.7,), 5.2, 48.6, 51.6, {}), ((0,), (14.7,), 2.6, 36, 42, {"mat": "door"}), ((0,), (4.9, 24.7), 2.4, 36, 41.6, {"mat": "door"}),
        ((0,), (9.85, 10.75, 18.95, 19.85), .65, 39.5, 41.2, {}),
    ], pointed=False, **look)


PLACES = {
    "herz-jesu": dict(square="-1_0", ids=("DENW20AL00008NJe", "DENW20AL00008Nwa"), at=(-80, 40.9, 355), looks=herz_jesu),
    "st-suitbertus": dict(square="-12_-12", ids=("DENW20AL00003Qo9",), at=(-5960, 36.6, -5848), looks=suitbertus, brick=GREY_BRICK),
    "st-antonius-oberkassel": dict(square="-16_-18", ids=("DENW20AL0000nh8u",), at=(-7792, 35.9, -8916), looks=antonius, brick=TUFF, blocks=2.4, footing=.9),
}
MATERIALS = {k: {"rough": .9} for k in ("brick", "slate", "bitumen", "trim", "glass")}


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--read", type=Path, required=True)
    p.add_argument("--place", choices=PLACES, default="herz-jesu")
    a = p.parse_args()
    place = PLACES[a.place]
    data = np.load(a.read / f"{place['square']}.npz")
    ids = [str(i) for i in data["ids"]]
    mine = np.isin(data["house"], [ids.index(i) for i in place["ids"]])
    tri, kind, at = data["tri"][mine].astype(float), data["kind"][mine], np.array(place["at"], float)
    if place.get("footing"):  # the city's walls end on its own ground, the game's lies lower here and there
        for i in place["ids"]:
            own = data["house"][mine] == ids.index(i)
            foot = tri[own][:, :, 1].min()
            tri[own] = np.where((np.arange(3) == 1) & (tri[own][:, :, 1:2] < foot + .05), foot - place["footing"], tri[own])
    whole = closed(tri)
    if not whole:
        backs = seen_backs(tri)
        tri, kind = np.concatenate([tri, tri[backs][:, ::-1]]), np.concatenate([kind, kind[backs]])
        print("open edges:", int(backs.sum()), "of", len(backs), "faces get a back")
    print(a.place, len(tri), "triangles,", "closed," if whole else "open,", "foot", round(tri[:, :, 1].min(), 2), "top", round(tri[:, :, 1].max(), 2))
    out = ROOT / "public/models/house-models"
    for far, name in ((True, f"{a.place}.glb"), (False, f"{a.place}-near.glb")):
        m = Mesh(far)
        m.base = at[1]
        body(m, tri, kind, at[1], place.get("brick", BRICK), place.get("blocks"))
        place["looks"](m)
        used = {k[1] for k in m.b}
        got = write_glb(out / name, m, at, {k: v for k, v in MATERIALS.items() if k in used}, "house-models")
        print(name, got, (out / name).stat().st_size, "bytes")


if __name__ == "__main__":
    main()

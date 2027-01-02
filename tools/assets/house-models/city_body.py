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
    at, key = np.unique(np.round(tri.reshape(-1, 3), 2), axis=0, return_inverse=True)
    edges = Counter(tuple(sorted(e)) for t in key.reshape(-1, 3) for e in (t[[0, 1]], t[[1, 2]], t[[2, 0]]) if e[0] != e[1])
    gap = {e for e, n in edges.items() if n % 2}

    def seam(a, b):
        """With a third corner on the same line within 4 cm it has no width and is no hole."""
        for c in {c for e in gap for c in e} - {a, b}:
            if {tuple(sorted((a, c))), tuple(sorted((b, c)))} <= gap:
                sides = [np.linalg.norm(at[p] - at[q]) for p, q in ((a, b), (b, c), (a, c))]
                if np.linalg.norm(np.cross(at[c] - at[a], at[b] - at[a])) < .04 * max(sides):
                    return True
        return False

    return all(seam(*e) for e in gap)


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


def cut(tri, kind, far, those):
    """Splits triangles along a plane. `far`: how far each corner lies beyond it."""
    those = those & (far.min(1) < -.01) & (far.max(1) > .01)
    parts, kinds = [tri[~those]], [kind[~those]]
    for t, d, k in zip(tri[those], far[those], kind[those]):
        for side in (1, -1):
            ring = []
            for p, q, a, b in zip(t, np.roll(t, -1, 0), side * d, side * np.roll(d, -1)):
                if a >= 0:
                    ring.append(p)
                if a * b < 0:
                    ring.append(p + (q - p) * a / (a - b))
            parts.append(np.array([(ring[0], ring[i], ring[i + 1]) for i in range(1, len(ring) - 1)]))
            kinds.append(np.full(len(ring) - 2, k))
    return np.concatenate(parts), np.concatenate(kinds)


def body(m, tri, kind, ground, brick=BRICK, blocks=None, other=(), spires=None):
    """Walls of brick, slopes of slate, level roofs of felt, steps of stone; what lies below the ground is left out.
    `blocks`: the bricks are drawn this much larger and read as courses of stone.
    `other`: walls in another colour, each a test on the middle of a triangle, the colour and its `blocks` (or "plain": smooth render; "metal": smooth too, roofs with it).
    `spires`: above this height what leans at all is roof."""
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    up = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-9)
    floor = (kind == 3) & (tri[:, :, 1].max(1) < ground)
    roof = up > .17
    if spires:
        roof |= (up > .05) & (tri[:, :, 1].max(1) > spires)
    flat = up > .995
    steps = roof & (tri[:, :, 1].max(1) < ground + 2.5)
    roof &= ~steps
    flat &= ~steps
    m.group = "body"
    wall = ~steps & ~roof & ~floor
    for test, col, larger in other:
        those = (wall | roof if larger == "metal" else wall) & test(tri.mean(1))
        wall, roof, flat = wall & ~those, roof & ~those, flat & ~those
        m.add("trim" if larger in ("plain", "metal") else "brick", tri[those], col)
        if larger and larger not in ("plain", "metal"):
            p, n, uv, c, a = m.b["body", "brick"].pop()
            m.b["body", "brick"].append((p, n, uv / larger + (0, 4), c, a))
    before = len(m.b.get(("body", "brick"), ()))
    for mat, those, col in (("trim", steps, STONE), ("brick", wall, brick), ("slate", roof & ~flat, SLATE), ("bitumen", flat, FLAT)):
        if those.any():
            m.add(mat, tri[those], col)
    if blocks:  # above the height where the walls' shader puts splash dirt
        walls = m.b["body", "brick"]
        walls[before:] = [(p, n, uv / blocks + (0, 4), c, a) for p, n, uv, c, a in walls[before:]]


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

    def opening(self, t, w, y0, y1, mat="glass", rise=None, frame=.16, pointed=False, lit=True, lean=False, bar=True):
        """A window with a round or pointed head, before the wall by a hand's breadth; near also its frame of brick, bars or louvres. `lean`: high up or small, with fewer of all.
        `mat` "blind": the frame alone, the wall shows in it; `bar`: a line down its middle."""
        m, fr = self.m, self.fr
        seg = 4 if m.far else 6 if lean else 10
        op = Pointed(t, w, y0, y1, seg) if pointed else Op(t, w, y0, y1, w / 2 if rise is None else rise, seg)
        ring = op.ring()
        if mat == "glass":
            # the middle of the pane only: the material draws curtains towards its sides
            uv = (t - 5 * w, t + 5 * w, y0 - 20 * (y1 - y0), y1 + .2 * (y1 - y0))
            fill(m, "glass", fr, [ring], .03, NIGHT if lit else (0, 0, 0), uvbox=uv)
        elif mat != "blind":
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
        elif bar:
            box(m, "trim", fr, t - .025, t + .025, y0, y1 - .05, .03, .06, DARK, "flr")
        if mat == "glass":
            box(m, "trim", fr, t - w / 2 - .15, t + w / 2 + .15, y0 - .16, y0, 0, .16, self.sill, "flrtd")

    def slit(self, t, w, y0, y1):
        """A small dark opening without a frame."""
        fill(self.m, "trim", self.fr, [Op(t, w, y0, y1, w / 2, 2 if self.m.far else 6).ring()], .03, DARK)

    def pane(self, t, y, r, n):
        """A round pane."""
        fill(self.m, "glass", self.fr, [oval(t, y, r, r, 8 if self.m.far else 20)], n, NIGHT, uvbox=(t - 10 * r, t + 10 * r, y - 40 * r, y + 1.4 * r))

    def sheet(self, ring, step=1):
        """Glass of any outline with posts of light metal before it."""
        ring = np.array(ring, float)
        lo, hi = ring.min(0), ring.max(0)
        fill(self.m, "glass", self.fr, [ring], .03, NIGHT, uvbox=(lo[0], hi[0], lo[1] - 60, hi[1] + 3))
        for t in () if self.m.far else np.linspace(lo[0], hi[0], round((hi[0] - lo[0]) / step) + 1):
            ends = [a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]) for a, b in zip(ring, np.roll(ring, -1, 0)) if a[0] != b[0] and min(a[0], b[0]) - 1e-6 <= t <= max(a[0], b[0]) + 1e-6]
            if max(ends) - min(ends) > .3:
                box(self.m, "trim", self.fr, t - .05, t + .05, min(ends), max(ends), .03, .1, STONE, "flr")

    def strip(self, t0, t1, y0, y1, step):
        """A row of square panes with posts of light metal between them."""
        fill(self.m, "glass", self.fr, [np.array([(t0, y0), (t1, y0), (t1, y1), (t0, y1)])], .03, NIGHT, uvbox=(t0, t1, y0 - 20, y1 + 1))
        for t in () if self.m.far else np.linspace(t0, t1, round((t1 - t0) / step) + 1):
            box(self.m, "trim", self.fr, t - .06, t + .06, y0, y1, .03, .1, STONE, "flr")

    def rose(self, t, y, r, petals=0, lean=False):
        """A round window: one pane with a lattice, or a plate of stone with a pane in the middle and `petals` round it."""
        m, fr, seg = self.m, self.fr, 12 if self.m.far else 20 if lean else 40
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


SAND, GREY_STONE, SOOT = lin("#CDC3B8"), lin("#918B86"), lin("#6E6C6B")
WING, WING_PLASTER = lin("#CAC1A4"), lin("#CEC2AD")


def derendorf(m):
    """Herz-Jesu in Derendorf: light sandstone, pointed windows with tracery, a tower that ends in an open octagon without a spire."""
    m.group = "looks"
    look = dict(stone=("trim", GREY_STONE), sill=GREY_STONE)
    a, b, c, d = (-.463, -.886), (.463, .886), (-.886, .463), (.886, -.463)
    walls = {0: (-5971.28, -10625.89, a), 1: (-6019.64, -10589.53, b), 2: (-6023.38, -10600.81, c), 3: (-5996.16, -10627.09, c), 4: (-5971.27, -10600.6, d), 5: (-6008.4, -10593.29, d),
             6: (-5993.66, -10622.3, a), 7: (-6001.53, -10586.61, b), 8: (-6016.39, -10611.56, c), 9: (-5985.31, -10630.94, a), 10: (-5999.74, -10591.83, b), 11: (-5978.9, -10627.52, a),
             19: (-6013.47, -10590.36, (-.3, .954)), 21: (-5979.67, -10597.46, b), 32: (-5987.76, -10630.23, a),
             33: (-5971.71, -10602.74, a), 34: (-5995.72, -10624.95, b), 35: (-5967.36, -10624.64, (.3, -.954)), 36: (-5966.73, -10617.18, (.954, .3)), 37: (-5965.51, -10621.09, d),
             38: (-5998.73, -10589.88, d), 39: (-5977.28, -10624.42, d), 41: (-5974.79, -10607.34, b), 43: (-5966.6, -10604.39, d), 52: (-5962.92, -10621.32, d), 54: (-6009.81, -10589.28, b),
             55: (-5964.69, -10615.43, (.957, .289)), 56: (-5965.69, -10626.64, (.311, -.951)), 65: (-6023.18, -10604.52, (-.954, -.3)), 66: (-5999.4, -10587.72, (.954, .3)), 67: (-5970.69, -10602.94, b)}
    eight = {24: (-6013.67, -10592.79, (.767, .642)), 25: (-6020.14, -10594.83, (-.642, .767)), 26: (-6011.31, -10595.61, (.996, -.088)), 27: (-6014.45, -10601.63, (-.088, -.996)),
             28: (-6020.47, -10598.49, (-.996, .088)), 29: (-6017.33, -10592.47, (.088, .996)), 30: (-6018.11, -10601.3, (-.767, -.642)), 31: (-6011.64, -10599.27, (.642, -.767))}
    walls |= eight
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    bell, small, door = {"mat": "louvre", "lean": True}, {"frame": .12, "lean": True}, {"mat": "door"}
    for k, t in ((0, 52.88), (1, 6.8), (2, 6.85), (5, 6.8)):  # the tower
        windows(m, walls, [((k,), (t - 1.72, t + 1.72), 2.4, 65, 73.4, bell)], **look)
        at[k].stripe(t - 4.7, t + 4.7, 64.1, 64.45)
        at[k].stripe(t - 4.7, t + 4.7, 55.2, 55.5)
        if k != 2 and not m.far:
            for s in (-2.25, 2.25):
                at[k].slit(t + s, .5, 56.6, 58.2)
        if k != 5 and not m.far:
            at[k].clock(t, 62.3, .95)
    windows(m, walls, [(tuple(eight), (1.83,), 1.7, 79.4, 85.8, bell),
        ((2,), (6.95,), 5.2, 47.8, 54.7, {}), ((2,), (6.95,), 3, 37, 43.6, {"mat": "door", "frame": .5}), ((0,), (50.1,), 1.1, 38.4, 41.7, {}), ((1,), (3.85,), 1.1, 38.4, 41.7, {})], **look)
    at[2].stripe(3.7, 10.2, 47.4, 47.7)
    for k, turn in ((0, 0), (1, 59.69)):
        windows(m, walls, [((k,), tuple(abs(turn - t) for t in (23.6, 28.65, 33.65, 38.65, 43.7)), 2, 50.4, 54.4, {}), ((k,), tuple(abs(turn - t) for t in (2.25, 5.9, 10.15)), 1.6, 45.1, 54.1, {})], **look)
    rows = [
        ((3,), (4.85, 30.05), 1.9, 49.6, 54.3, {}), ((3,), (10.25, 24.65), 1.9, 50.2, 54.3, {}), ((3,), (3.95, 31), 2, 36.6, 41.3, door), ((4,), (3.65, 30.1), 1.9, 49.6, 54.3, {}),
        ((6,), (2.15, 7.1, 12.1, 17.1), 1.9, 40.5, 45.2, {}), ((6,), (22.1,), 1.9, 42.3, 45.2, {}), ((6,), (22.1,), 1.8, 36.6, 41.4, door),
        ((10,), (2.35, 12.35, 17.35), 1.9, 40.5, 45.2, {}), ((10,), (7.35,), 1.9, 42.3, 45.2, {}), ((10,), (7.35,), 1.8, 36.6, 41.4, door),
        ((7,), (27.5, 29.4), 1, 56, 59.2, small), ((9,), (5.55, 7.45), 1, 56, 59.2, small), ((33, 34), (4.55, 6.45), 1, 56, 59.2, small),
        ((7,), (1.1,), .8, 39.9, 44.9, small), ((8,), (26.15,), .8, 39.9, 44.9, small), ((38,), (1.1,), .8, 39.9, 44.9, small), ((19,), (11.3,), .8, 39.9, 44.9, small), ((65,), (1.2,), .8, 39.4, 45.1, small),
        ((66,), (1.1,), .8, 40, 45, small), ((19,), (1.9,), 1.6, 36.6, 42.2, door), ((19,), (1.9,), 1.4, 43.5, 45.7, small), ((54,), (1.05,), .7, 39.5, 42.6, small),
        ((11,), (3.6,), 2, 41.4, 47.3, {}), ((35, 36, 37), (2.05,), 1.7, 45.1, 54.1, {}), ((39,), (1,), 1, 45.4, 49, small), ((41,), (2.1,), 2.2, 45.7, 48.9, {}), ((43,), (8.9,), 1, 45.4, 49, small),
        ((21,), (2, 5.95), 1, 40.3, 42.4, small), ((32,), (1.95, 5.85), 1, 40.3, 42.4, small), ((55, 56), (3,), 2.4, 39, 41.3, {}), ((67,), (2,), 1.2, 39.1, 40.6, small), ((52,), (2.9,), 1.2, 38.3, 40.7, door),
    ]
    windows(m, walls, [r for r in rows if not m.far or r[2] > 1.6 and r[5] is not door], **look)  # the body alone is near the size the far level may have
    at[7].rose(28.45, 49.15, 3.1)
    at[9].rose(6.5, 49.15, 3.1)
    # the wing behind is a house of its own in the game; its end wall goes with the old church: closed here from both sides, up into its gable
    end = np.array([(-5974.52, 36, -10636.42), (-5981.8, 36, -10632.5), (-5981.8, 43.6, -10632.5), (-5978.16, 45.97, -10634.46), (-5974.52, 43.6, -10636.42)])
    m.add("trim", np.array([end[k] for i in (1, 2, 3) for k in ([0, i, i + 1], [0, i + 1, i])]), WING)
    # the cut also takes one triangle out of the plaster beside that wing's last window, and the link to the church starts a foot away from its corner
    corner = np.array([(-5982.475, 38.49, -10633.755), (-5981.78, 36.19, -10632.54), (-5981.78, 43.6, -10632.54)])
    gap = np.array([(-5981.78, 36, -10632.54), (-5982.06, 36, -10632.36), (-5982.06, 43.6, -10632.36), (-5981.78, 43.6, -10632.54)])
    for piece in (corner, gap[:3], gap[[0, 2, 3]]):
        m.add("trim", np.array([piece, piece[::-1]]), WING_PLASTER)


GREYWACKE = lin("#B2AEAA")


def empfaengnis(m):
    """St. Mariä Empfängnis: grey stone in courses, two octagonal towers with a gable to each side under their spires, a wall of glass between them."""
    m.group = "looks"
    look = dict(stone=("trim", GREY_STONE), sill=GREY_STONE)
    a, b, c, d = (.233, -.972), (-.233, .972), (-.972, -.233), (.972, .233)
    walls = {0: (-5339.31, -8237.72, a), 1: (-5388.55, -8237.2, b), 2: (-5350.83, -8252.45, a), 3: (-5371.91, -8221.24, b), 4: (-5363.67, -8255.53, c), 5: (-5359.07, -8218.15, d),
             6: (-5394.26, -8256.58, c), 7: (-5389.83, -8231.86, d), 8: (-5394.73, -8251.02, c), 11: (-5395.63, -8250.87, (-.685, .728)), 12: (-5388.46, -8237.58, (.685, -.728)),
             13: (-5399.63, -8234.21, (-.685, .728)), 14: (-5395.4, -8230.24, (.28, .96)), 15: (-5391.41, -8246.89, (.28, .96)), 16: (-5388.69, -8258.21, (-.28, -.96)),
             17: (-5384.46, -8254.23, (.685, -.728)), 18: (-5392.69, -8241.55, (-.28, -.96)), 19: (-5390.71, -8231.3, b), 20: (-5364.93, -8250.28, a), 25: (-5390.1, -8232.16, d), 26: (-5393.94, -8256.25, c),
             27: (-5322.97, -8245.15, a), 32: (-5336.59, -8233.11, (.861, -.509)), 33: (-5342.12, -8226.05, (.536, .844)), 34: (-5337.6, -8228.91, d), 35: (-5384.89, -8228.3, d),
             38: (-5399.19, -8234.35, (-.688, .725)), 39: (-5384.84, -8254.06, (.688, -.725)), 40: (-5395.2, -8251, (-.688, .725)), 41: (-5388.84, -8237.41, (.688, -.725)),
             42: (-5388.76, -8257.78, (-.284, -.959)), 43: (-5391.28, -8247.28, (.284, .959)), 44: (-5395.28, -8230.63, (.284, .959)), 45: (-5392.76, -8241.13, (-.284, -.959)),
             47: (-5333.92, -8233.95, (.859, -.513)), 48: (-5341.85, -8223.03, (.532, .847)), 50: (-5335.6, -8226.95, d)}
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    small, bell, arch = {"lean": True}, {"mat": "louvre", "rise": 2, "lean": True}, {"mat": "blind", "rise": 2.3, "lean": True}
    sides = tuple((k, 2.9) for k in range(11, 19)) + ((6, 2.93), (6, 20), (7, 2.93), (7, 20))
    for k, t in sides:  # the towers
        at[k].opening(t, 1.7, 57.6, 64.9, frame=.2, lit=False, lean=True)
        at[k].stripe(t - 2.85, t + 2.85, 57.1, 57.4)
        at[k].stripe(t - 2.85, t + 2.85, 67.2, 67.5)
        if k in (12, 15):  # stands on the nave
            continue
        at[k].stripe(t - 2.85, t + 2.85, 46.5, 46.8)
        if k in (6, 13, 16):
            at[k].opening(t, 4, 47.1, 55.3, rise=2.3, frame=.3)
            at[k].opening(t, 2.6, 35, 43.1, "door", frame=.7)
        else:
            at[k].opening(t, 4, 47.1, 55.3, frame=.3, **arch)
    windows(m, walls, [(tuple(range(38, 46)), (2.68,), 3, 70.5, 77, bell), ((25,), (2.66, 19.83), 3, 70.5, 77, bell), ((26,), (2.66, 19.83), 3, 70.5, 77, bell)], pointed=False, **look)
    for k, turn in ((0, 0), (1, 47.75)):  # the nave
        windows(m, walls, [((k,), tuple(abs(turn - t) for t in (7.4, 12.4, 29.95, 34.95, 39.95, 44.95)), 3, 46.9, 53.4, {}), ((k,), (abs(turn - 2.5),), 3, 43.6, 53.4, {})], pointed=False, **look)
    for k in (2, 3):  # the ends of the transept
        windows(m, walls, [((k,), (3.8, 9.4), 3.5, 44.1, 53.6, {}), ((k,), (6.6,), .9, 54.9, 57.1, small)], pointed=False, **look)
        for s, y in ((-2.45, 56.2), (-1.15, 58.1), (0, 59.9), (1.15, 58.1), (2.45, 56.2)):
            at[k].slit(6.6 + s, .5, y, y + 2.6)
        at[k].stripe(0, 13.2, 54.3, 54.6)
        at[k].stripe(0, 13.2, 42.9, 43.3)
    windows(m, walls, [
        ((4,), (9, 26.25), 3, 46.8, 53.4, {}), ((4,), (4, 31.3), 3, 43.4, 53.4, {}), ((5,), (3.95, 9, 26.25, 31.3), 3, 46.8, 53.4, {}),
        ((19,), (8.35, 13.5, 18.65), 2.3, 39.1, 42.5, {}), ((20,), (2, 7.15, 12.3), 2.3, 39.1, 42.5, {}), ((32, 33), (2.67,), 3, 44, 53.3, {}), ((34,), (2.16,), 2.7, 44, 53.3, {}),
        ((35,), (27.2, 29.75), 1.6, 40, 42.7, small), ((47, 48), (1.55, 3.65, 5.75), 1.3, 38.6, 40.8, small), ((50,), (1.5, 3.6, 5.7), 1.3, 38.6, 40.8, small),
    ], pointed=False, **look)
    front = at[8]
    for t0, t1 in ((1.3, 2.95), (3.35, 8.65), (9.05, 11.2)):
        front.strip(t0, t1, 37.3, 45.7, 1.06)
        front.strip(t0, t1, 46.2, 54.4, 1.06)
    front.sheet([(3.35, 54.8), (8.65, 54.8), (8.65, 58.7), (6, 62.6), (3.35, 58.7)], 1.06)
    front.sheet([(1.3, 55.5), (2.95, 55.5), (2.95, 58)])
    front.sheet([(9.05, 54.8), (11.2, 54.8), (9.05, 58)])
    for t0, t1 in ((2.1, 4), (4.95, 6.8), (7.8, 9.6), (10.65, 12.5), (17.4, 19), (20, 21.6)):  # the low rooms behind
        at[27].strip(t0, t1, 38, 39.3, .9)


SALLOW = lin("#ABA194")


def liebfrauen(m):
    """Liebfrauen in Flingern: sallow brick, pointed windows with tracery, one tower with four gables under its spire; the parish rooms stand low against the choir."""
    m.group = "looks"
    look = dict(stone=("trim", GREY_STONE), sill=GREY_STONE)
    a, b, c, d = (-.299, -.954), (.299, .954), (-.954, .299), (.954, -.299)
    walls = {0: (-3834.94, -8788.72, c), 1: (-3808.42, -8772.29, d), 2: (-3800.14, -8763.78, (.951, -.309)), 3: (-3832.9, -8764.63, (-.958, .288)), 6: (-3823.44, -8799.86, a), 7: (-3827.38, -8741.11, b),
             8: (-3823.57, -8799.61, a), 9: (-3817.32, -8800.73, a), 40: (-3817.35, -8800.84, a), 10: (-3831.01, -8797.28, c), 11: (-3821.24, -8792.17, d), 12: (-3800.08, -8762.02, d), 13: (-3833.07, -8766.36, c), 14: (-3807.28, -8752.22, d),
             15: (-3832.2, -8796.28, c), 16: (-3828.68, -8789.84, b), 17: (-3794.55, -8751.38, d), 18: (-3834.45, -8763.73, c), 19: (-3823.07, -8751.79, b), 20: (-3810.17, -8739.56, (.975, .223)),
             21: (-3817.39, -8749.06, (-.674, .739)), 24: (-3815.47, -8794.81, (.985, .172)), 25: (-3836.79, -8794.64, (-.985, -.172)), 26: (-3814.87, -8798.25, (.711, -.703)), 27: (-3837.39, -8791.2, (-.711, .703)),
             32: (-3827.78, -8766.86, c), 33: (-3804.17, -8757.7, d), 55: (-3804.26, -8775.37, a), 56: (-3818.38, -8741.69, b)}
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    small, bell = {"frame": .12, "lean": True}, {"mat": "louvre", "lean": True}
    for k in (8, 10, 11, 16):  # the tower: its sound openings lie in niches
        x, z, to = walls[k]
        Wall(m, x - .33 * to[0], z - .33 * to[1], to, **look).opening(3.9, 1.5, 66.3, 74.9, pointed=True, **bell)
        at[k].stripe(0, 7.8, 62.75, 63.05)
        if k != 16:
            for t in (3.3, 4.55):
                at[k].slit(t, .4, 59.7, 61.7)
    for k, t in ((12, 6.97), (13, 6.97)):  # the ends of the transept
        at[k].rose(t, 63.4, 1.05)
        windows(m, walls, [((k,), (t - 1.45, t, t + 1.45), .95, 58.9, 61.2, {"mat": "blind", **small})], **look)
    aisle = (3.36, 7.8, 12.3, 16.7, 21.2)
    rows = [
        ((0,), aisle, 1.8, 45.4, 52.4, {}), ((1,), tuple(23.6 - t for t in aisle), 1.8, 45.4, 52.4, {}), ((2, 3), (5.26,), 4.2, 45.8, 55.6, {"frame": .3}),
        ((6,), (4.06,), 2.3, 49.4, 56.1, {}), ((6,), (4.06,), 2.8, 39.5, 47, {"mat": "door", "frame": .5}), ((7,), (17.2,), 2.1, 48, 55.6, {}),
        ((40,), (2.6,), 1.7, 46.5, 52.4, {}), ((9,), (17.6,), 1.7, 46.5, 52.4, {}), ((9,), (2.25, 3.4, 17.05, 18.2), .8, 43.7, 44.7, small), ((9,), (2.85, 17.6), 2, 39.5, 43.3, {"mat": "door", "pointed": False, "rise": .05, "frame": .15}),
        ((14,), (2.4,), 2.1, 48, 55.8, {}), ((15,), (47.05,), 2.1, 48, 55.8, {}), ((19,), (2.7, 17.1), 1.7, 46.5, 52.4, {}), ((20,), (10.4,), 2.1, 48, 55.7, {}), ((21,), (2.5,), 2.1, 48, 55.7, {}),
        ((24, 25, 26, 27), (1.7,), 1, 46.6, 52.5, small), ((32,), (13,), 1.9, 45.4, 52.5, {}), ((33,), (2.8,), 1.9, 45.4, 52.5, {}), ((56,), (1.3, 15.5), .7, 42.4, 44.7, small),
    ]
    windows(m, walls, [r for r in rows if r[2] > 1.2 or not m.far], **look)
    for k, t0 in ((17, 1.85), (18, 11.75)):  # the parish rooms
        for t in t0 + 2.48 * np.arange(5):
            at[k].strip(t - .6, t + .6, 42.7, 43.9, .6)
            if not m.far:
                at[k].strip(t - .55, t + .55, 40.3, 41.1, .55)
    for t in (4.8, 29.5):
        at[7].strip(t - .55, t + .55, 40.3, 42.5, .55)
    for t in (2.9, 26.6):
        at[55].strip(t - 1, t + 1, 41.1, 43.4, 1)


PALE = lin("#B0A590")


def adolfus(m):
    """St. Adolfus in Pempelfort: pale stone, round arches, two square towers side by side with an arch between them, an octagon over the crossing."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=GREY_STONE)
    a, b, c, d = (-.297, -.955), (.297, .955), (-.955, .297), (.955, -.297)
    walls = {0: (-6203.51, -9774.92, d), 1: (-6210.41, -9797.1, a), 2: (-6236.09, -9764.96, (.295, .955)), 52: (-6236.06, -9764.86, (.295, .955)), 3: (-6217.3, -9794.96, c), 4: (-6206.9, -9791.82, a), 5: (-6243.99, -9790.36, a),
             6: (-6259.56, -9764.04, b), 7: (-6254.3, -9787.15, c), 8: (-6234.98, -9761.36, d), 9: (-6203.78, -9781.77, d), 10: (-6245.32, -9758.28, (.274, .962)), 11: (-6215.03, -9787.66, b),
             12: (-6247.73, -9753.55, b), 13: (-6205.71, -9782, a), 14: (-6262.03, -9753.89, (-.471, .882)), 16: (-6255.56, -9750.43, (.882, .471)), 27: (-6259.88, -9757.95, (-.884, -.467)),
             36: (-6230.32, -9758.96, d), 40: (-6229.88, -9762.95, d), 45: (-6210.16, -9768.9, (.926, .378)), 46: (-6214.71, -9768.72, (-.506, .862)), 47: (-6213.25, -9767.86, (.04, .999))}
    eight = {22: (-6249.51, -9770.4, (-.474, .88)), 23: (-6248.62, -9779.13, (-.88, -.474)), 24: (-6240.78, -9769.51, (.88, .474)), 25: (-6239.89, -9778.24, (.474, -.881)),
             29: (-6245.33, -9768.15, (.287, .958)), 30: (-6244.07, -9780.49, (-.287, -.958)), 31: (-6250.88, -9774.95, (-.958, .287)), 32: (-6238.53, -9773.69, (.958, -.288))}
    walls |= eight
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    small, bell = {"frame": .1, "lit": False, "lean": True}, {"mat": "louvre", "frame": .1, "lean": True}
    # the towers: which wall, its middle, which of the two, down to where it stands free
    for k, t, first, free in ((0, 3.65, 1, 0), (0, 19.4, 0, 0), (1, 3.45, 0, 0), (52, 30.5, 1, 0), (3, 3.65, 0, 56), (3, 19.6, 1, 56), (11, 3.6, 0, 60), (13, 3.6, 1, 60)):
        w = at[k]
        windows(m, walls, [((k,), t + .85 * np.arange(-2, 3), .55, 66.9, 69.9, bell)], pointed=False, **look)
        for g in (-.85, 0, .85):
            w.slit(t + g, .4, 70.6, 71.3)
        w.stripe(t - 3.5, t + 3.5, 66.1, 66.4)
        if first:
            windows(m, walls, [((k,), t + .85 * (np.arange(4) - 1.5), .55, 62.2, 65.5, bell)], pointed=False, **look)
        else:
            w.opening(t, 1.7, 60.5, 64.9, "blind", frame=.15, lean=True, bar=False)
            w.slit(t, .5, 61.3, 63)
        if free > 58:
            continue
        w.stripe(t - 3.5, t + 3.5, 59, 59.3)
        for g in (-1.35, 1.35):
            w.slit(t + g, .35, 56, 57.2)
        if free:
            continue
        for g in (-.65, .65):
            w.slit(t + g, .35, 49.6, 50.6)
        w.stripe(t - 3.5, t + 3.5, 54, 54.25)
        w.stripe(t - 3.5, t + 3.5, 47.7, 47.95)
    front = at[0]
    front.opening(11.6, 7, 50, 58.5, "blind", frame=.35, bar=False)
    windows(m, walls, [((0,), 11.6 + .65 * (np.arange(6) - 2.5), .4, 56, 57.7, small), ((0,), (3.65, 19.35), 1, 40.8, 42.4, small)], pointed=False, **look)
    at[52].opening(30.5, 2.8, 36.5, 42.7, "door", frame=.7)
    windows(m, walls, [((52,), (29.7, 31.25), .85, 45, 46.7, small)], pointed=False, **look)
    for t in (2.95, 6.7):  # the porch
        at[9].opening(t, 3, 39.7, 44.5, rise=.6)
    aisle, nave = (7.8, 13, 17.85), (24.35, 25.85, 29.6, 31.1, 34.7, 36.2, 40, 41.45, 46.45, 47.9)
    windows(m, walls, [
        ((2,), aisle, 1.5, 41, 44.2, {}), ((1,), (21.1, 26.2, 31.1), 1.5, 41, 44.2, {}), ((6,), nave, 1, 49.3, 51.6, {"lean": True}),
        ((4,), (11.8, 16.7, 18.2, 22.1, 23.55, 27, 28.45, 32.3, 33.75), 1, 49.3, 51.9, {"lean": True}),
        ((5,), (3, 7.7), 1.5, 46, 49.9, {}), ((5,), (5.35,), 1.5, 46, 51.3, {}), (tuple(eight), (2.4,), 1, 60.6, 63.1, {"lean": True}),
        ((12,), (1.75, 2.55, 15.55, 16.35), .5, 40.8, 42.4, small), ((14,), 4 + .6 * (np.arange(5) - 2), .4, 45, 45.8, small), ((14,), (1.95, 3.25, 4.55, 5.85), .75, 41.5, 43.2, {"lean": True}),
        ((16,), (2.25, 3.8, 5.35), .9, 41.4, 43, {"lean": True}), ((27,), (1.9, 2.65), .5, 41.8, 43.3, small), ((36,), (2.2,), 1.2, 40.8, 42.5, {"lean": True}), ((40,), (2.1,), 1.6, 36.5, 41.4, {"mat": "door"}),
        ((45, 46, 47), (1,), .7, 41.7, 43.4, {"lean": True}),
    ], pointed=False, **look)
    for k, places, y, r in ((4, (49.2, 54.9), 51.6, .85), (6, (3.4, 9.1), 51.6, .85), (7, (3.4, 7.7, 22.6, 26.9), 51.2, .9), (8, (3.6, 7.9, 22.4, 26.9), 51.4, .9), (12, (5.95, 12.1), 41.8, .5)):
        for t in places:
            at[k].rose(t, y, r, lean=True)
    at[10].rose(5.3, 49.9, 1.9, petals=8)
    for k, t0, y in ((10, 1.1, 53.6), (5, 0, 45.4)):
        at[k].slit(5.4, .5, 54.7, 55.9)
        at[k].stripe(t0, 10.8 - t0, y, y + .25)


CREAM = lin("#B2A99A")


def apollinaris(m):
    """St. Apollinaris in Oberbilk: light stone, pointed windows, one tower with pairs of sound openings under a short spire, long narrow windows round the choir."""
    m.group = "looks"
    look = dict(stone=("trim", GREY_STONE), sill=GREY_STONE)
    a, b, c, d = (.059, -.998), (-.059, .998), (-.998, -.059), (.998, .059)
    walls = {0: (-5037.42, -6801.42, b), 1: (-5000.33, -6826.32, a), 2: (-5037.6, -6833.81, c), 52: (-5037.7, -6833.82, c), 3: (-5036.83, -6811.3, c), 4: (-5026.96, -6803.92, b), 5: (-5005.49, -6832.24, a), 6: (-5027.14, -6800.81, d),
             7: (-5027.72, -6798.48, b), 8: (-4993.2, -6819.9, a), 9: (-5026.56, -6810.69, a), 10: (-4998.47, -6804.32, d), 11: (-4993.91, -6808.08, (.653, .757)), 12: (-4989.46, -6832.34, a), 13: (-4990.07, -6811.39, d),
             14: (-4989.78, -6816.15, (.738, -.674)), 15: (-4999.93, -6808.44, b), 16: (-5001.96, -6802.43, (.476, .88)), 17: (-5027.2, -6810.11, a), 18: (-5036.77, -6801.99, b), 19: (-5036.26, -6810.65, c),
             20: (-5027.72, -6801.45, d), 21: (-5032.03, -6828.21, c), 27: (-5038.96, -6812.28, (-.666, -.746)), 28: (-5040.28, -6809.7, (-.761, .648)), 30: (-5040.2, -6811.18, c), 35: (-5040.33, -6826.5, c)}
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    small, bell = {"frame": .12, "lean": True}, {"mat": "louvre", "lean": True}
    for k, t in ((0, 5.2), (3, 4.85), (6, 4.95)):  # the tower: round windows with a slit under them
        at[k].rose(t, 65.7, .85, lean=True)
        at[k].slit(t, .5, 62.9, 64.2)
    at[9].slit(5, .4, 63.3, 64.5)
    for k, long in ((0, 10.29), (3, 9.9)):
        at[k].stripe(.9 if k == 0 else 3, long - (0 if k == 0 else 1), 55.25, 55.55)
    for k, y in ((27, .8), (28, .8), (30, .75)):
        for h in (46.4, 49.2, 51.8):
            at[k].slit(y, .3, h, h + 1.2)
    front = at[52]
    front.rose(17.4, 52.7, 2.1, petals=8)
    front.stripe(12.4, 15, 55.05, 55.3)
    front.stripe(19.8, 21.3, 55.05, 55.3)
    front.stripe(13.7, 21.3, 46.5, 46.75)
    rows = [
        ((17, 18, 19, 20), (3.1, 5.75), 1.8, 70.3, 75.2, bell), ((3,), (4.8,), 1.1, 46.4, 50.9, small), ((3,), (4.8,), 1.1, 40.4, 43.4, small),
        ((0,), (5.15,), 2.4, 36.5, 43.3, {"mat": "door", "frame": .7}), ((52,), (17.3,), 2.6, 36.5, 43.6, {"mat": "door", "frame": .7}), ((52,), (15.75, 19.05), 1.2, 57.1, 60.1, small), ((52,), (17.4,), 1.3, 57.1, 61.4, small),
        ((1,), (3.45, 9.4, 15.45, 21.45, 27.45), 2.2, 50.2, 54.6, {}), ((4,), (3.75, 9.8, 15.8, 21.95), 2.2, 50.2, 54.4, {}), ((21,), (4.1,), 2.2, 50, 54.4, {}), ((8,), (41.3,), 2.4, 50, 54.4, {}),
        ((5,), (4, 10.1, 16.1, 22.15), 2, 41.4, 44.9, {}), ((7,), (4.1, 10.15, 16.2), 2, 41.6, 44.9, {}),
        ((11, 14), (2.55,), 1.3, 45.2, 54.9, {}), ((13,), (2.35,), 1.3, 45.2, 54.9, {}), ((8,), (2.1,), 1.3, 45.2, 54.9, {}), ((10,), (1.9, 17.8), 1.3, 45.2, 54.5, {}), ((15,), (3.95,), 1.3, 45.2, 54.9, {}), ((16,), (1.75,), 1.3, 45.2, 54.3, {}),
    ]
    windows(m, walls, [r for r in rows if r[2] > 1.2 or not m.far], **look)
    for t in (3.4, 5.95):  # the sacristy
        at[12].strip(t - .9, t + .9, 41.8, 44.2, .9)
    for t in (1.1, 1.95, 2.8):
        at[35].slit(t, .4, 43, 43.8)


YELLOW_STONE = lin("#AEA18A")
PLASTER = lin("#C4C2BD")


def kreuzkirche(m):
    """Kreuzkirche in Pempelfort: yellowish stone, round arches, a cross with a great window at each end, an octagon with a spire in the middle and four small towers round it; white parish rooms beside it."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=GREY_STONE)
    a, b, c, d = (.783, .622), (-.783, -.622), (.622, -.783), (-.622, .783)
    walls = {0: (-5839.91, -10034.18, a), 1: (-5858.04, -10071.6, b), 2: (-5827.25, -10066.81, c), 3: (-5869.25, -10057.49, d), 4: (-5828.7, -10048.29, c), 24: (-5846.64, -10036.57, a),
             39: (-5835.78, -10038.68, a), 40: (-5862.45, -10067.02, b), 19: (-5863.71, -10029.97, (-.984, .179)), 34: (-5851.53, -10022.54, (.984, -.18)), 35: (-5843.55, -10002.21, (.9, -.436)),
             45: (-5849.29, -10015.15, (.957, -.291)), 46: (-5846.67, -10008.67, (.928, -.374))}
    towers = {5: (-5866.12, -10050.97, (-.624, .781)), 6: (-5831.88, -10054.74, (.624, -.781)), 11: (-5844.04, -10039.68, (.624, -.781)), 12: (-5853.98, -10066.06, (-.624, .781)), 7: (-5862.93, -10054.78, (-.768, -.641)),
              8: (-5847.81, -10035.13, (.768, .641)), 9: (-5850.8, -10069.86, (-.767, -.641)), 10: (-5835.06, -10050.94, (.767, .641)), 28: (-5862.24, -10047.87, (.767, .641)), 29: (-5835.76, -10057.84, (-.767, -.641)),
              30: (-5847.92, -10042.78, (-.767, -.641)), 31: (-5850.1, -10062.96, (.768, .641))}
    eight = {15: (-5850.93, -10045.94, (.114, .993)), 16: (-5855.88, -10054.85, (-.993, .114)), 17: (-5842.02, -10050.89, (.993, -.114)), 18: (-5846.97, -10059.8, (-.114, -.993)),
             20: (-5852.4, -10059.21, (-.768, -.64)), 21: (-5845.45, -10046.57, a), 22: (-5842.62, -10056.4, (.616, -.788)), 23: (-5855.26, -10049.4, d)}
    walls |= towers | eight
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in walls.items()}
    small, bell = {"frame": .1, "lit": False, "lean": True}, {"mat": "louvre", "frame": .1, "lean": True}
    # the great windows: three lights under one arch
    for k, t, down in ((0, 9.01, 0), (1, 9.01, 0), (2, 8.32, 1.1)):
        at[k].opening(t, 11, 47 - down, 57.2 - down, "blind", frame=.45, bar=False)
        windows(m, walls, [((k,), (t - 3.65, t + 3.65), 2.6, 48.8 - down, 53.5 - down, {}), ((k,), (t,), 3.5, 48.8 - down, 55.4 - down, {})], pointed=False, **look)
        at[k].slit(t, .55, 59.4 - down / 2, 60.7 - down / 2)
        at[k].stripe(t - 7, t + 7, 46.6 - down, 46.85 - down)
    for k, long in ((5, 24.14), (6, 24.22), (11, 24.18), (12, 24.22), (7, 0), (8, 0), (9, 0), (10, 0), (28, 0), (29, 0), (30, 0), (31, 0)):
        for t in (2.48, long - 2.48) if long else (3.42,) if k == 8 else (2.48,):
            windows(m, walls, [((k,), (t - .85, t, t + .85), .55, 64.2, 65.4, bell)], pointed=False, **look)
            at[k].stripe(t - 2.48, t + 2.48, 63.55, 63.8)
            at[k].stripe(t - 2.48, t + 2.48, 65.9, 66.15)
            at[k].pane(t, 68, .36, .03)
            if k < 11:
                at[k].slit(t, .35, 59.8, 60.8)
    for k in eight:
        windows(m, walls, [((k,), 2.76 + .92 * (np.arange(5) - 2), .5, 70.4, 71.7, bell)], pointed=False, **look)
        at[k].stripe(0, 5.52, 69.75, 70)
        at[k].stripe(0, 5.52, 72.5, 72.75)
        at[k].pane(2.76, 74, .3, .03)
        if k > 18:
            at[k].opening(2.76, 1.6, 64.3, 67.5, lean=True)
    windows(m, walls, [
        ((0, 1), (4.4, 13.6), 1.7, 40.6, 43.3, {}), ((3, 4), (3.75, 33.7), 1.6, 40.5, 43.3, {}), ((24,), (26.5, 27.4), .5, 45.7, 46.8, small), ((39, 40), (2.8,), 2.6, 36.8, 43.6, {"mat": "door", "frame": .5}),
    ], pointed=False, **look)
    def round_wall(r, deg):
        """The wall of the round end at this bearing; its middle is at t = 0."""
        look_ = np.sin(np.radians(deg)), np.cos(np.radians(deg))
        return Wall(m, -5855.91 + r * look_[0], -10044.22 + r * look_[1], look_, **look)
    for k in (-50, -25, 0, 25, 50):
        round_wall(8.5, -38.5 + k).opening(0, 1.9, 48, 50.6, frame=.22)
    for k in () if m.far else np.arange(-7, 8) * 10:
        round_wall(8.5, -38.5 + k).opening(0, .95, 53.1, 54.6, "blind", frame=.12, lean=True, bar=False)
    for k in (-63.7, -56.7, 56.7, 63.7):
        round_wall(12.07, -38.5 + k).opening(0, 1.1, 41.5, 43.1, **small)
    # the parish rooms
    for t in (1.35, 2.85, 4.25, 5.7, 9.25):
        at[19].strip(t - .4, t + .4, 39.3, 41.1, .8)
    for t in (.6, 2.85, 5.1, 6.95):
        for y in (39.2, 42.1):
            at[34].strip(t - .45, t + .45, y, y + 1.35, .9)
    at[35].strip(.6, 6.6, 42.2, 43.4, 1)
    at[46].strip(.8, 5.3, 42.2, 43.4, .9)
    for y in (39.2, 42.1):
        at[45].strip(5.3, 6.7, y, y + 1.35, .7)


RED_BROWN = lin("#A58A78")
COPPER = lin("#6E5D52")


def rochus(m):
    """St. Rochus in Pempelfort: a round church under a dome, dark metal above a low ring of brick without windows, with a glazed way in."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=LIGHT_STONE)
    for x, z, to, long, step in ((-5402.85, -9111.28, (-.931, -.366), 5.2, 1.2), (-5400.92, -9102.81, (.805, .593), 6.4, 1.2), (-5405.33, -9104.98, (-.442, .897), 4.6, 1.1)):
        Wall(m, x, z, to, **look).strip(.3, long, 39.6, 42.2, step)


def rochus_tower(m):
    """The old tower of St. Rochus in Pempelfort, which stands alone: light stone, four gables."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=LIGHT_STONE)
    a, b, c, d = (.883, .47), (-.883, -.47), (-.47, .883), (.47, -.883)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-5416.47, -9091.05, b), 1: (-5411.19, -9074.5, a), 2: (-5416.18, -9092.87, b), 3: (-5422.7, -9080.63, c), 4: (-5404.67, -9086.73, d), 5: (-5406.24, -9085.32, d), 6: (-5421.72, -9080.92, c),
        7: (-5411.49, -9075.46, a), 8: (-5421.92, -9080.81, c), 9: (-5405.95, -9085.44, d), 10: (-5411.41, -9075.21, a), 11: (-5422.16, -9080.68, c), 12: (-5405.64, -9085.58, d), 13: (-5416.47, -9091.36, b),
        14: (-5411.33, -9074.91, a)}.items()}
    small, bell = {"frame": .1, "lit": False, "lean": True}, {"mat": "louvre", "frame": .14, "lean": True}
    for k, long in ((1, 13.86), (2, 13.86), (3, 13.04), (4, 13.04)):
        at[k].stripe(.1, long - .1, 57.9, 58.15)
    at[4].opening(7.75, 3, 37.5, 46.9, "door", frame=.5)
    at[3].stripe(4.3, 8.9, 52.05, 52.3, .1)  # the cross
    at[3].stripe(6.45, 6.75, 48.6, 52.3, .1)
    for k, long in ((11, 12.28), (12, 12.28), (13, 12.1), (14, 12.1)):
        for t in (long / 2 - 2.52, long / 2 + 2.52):
            at[k].opening(t, 2.7, 61.9, 67.9, "blind", frame=.2, lean=True, bar=False)
            at[k].opening(t, 1, 64.3, 67.2, **small)
        at[k].stripe(.1, long - .1, 69.5, 69.75)
    for k, long in ((0, 11.6), (8, 11.92), (9, 11.92), (10, 11.6)):
        for t in (long / 2 - 2.38, long / 2 + 2.38):
            for s in (-.64, .64):
                at[k].opening(t + s, 1, 74.8, 78.5, **bell)
            at[k].stripe(t - 1.6, t + 1.6, 79.6, 79.8)
        at[k].stripe(.1, long - .1, 72, 72.25)
        at[k].stripe(.1, long - .1, 81.7, 81.95)
    for k, long in ((0, 11.6), (5, 11.59), (6, 11.59), (7, 11.17)):
        mid = long / 2
        for t in (mid - 2.38, mid + 2.38):
            for s in (-1.08, 0, 1.08):
                at[k].opening(t + s, .78, 84.9, 86.9, **bell)
                if not m.far:
                    at[k].slit(t + s, .6, 83.35, 84.05)
        at[k].stripe(.1, long - .1, 89.1, 89.4)
        at[k].rose(mid + .1, 92.55, .95, lean=True)
        at[k].opening(mid + .1, .6, 95, 97, **small)
        for s in (-2, 2):
            at[k].slit(mid + .1 + s, .4, 90.7, 91.9)


LIME_WHITE = lin("#C9C2B3")


def blasius(m):
    """St. Blasius in Hamm: rendered in warm white, round arches, a tower over the front with two rows of sound openings, low cross arms and a round choir."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=GREY_STONE)
    a, b, c, d = (-.681, -.733), (.681, .733), (-.733, .681), (.733, -.681)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-8883.29, -6445.69, a), 1: (-8898.66, -6431.41, c), 2: (-8893.81, -6426.19, b), 3: (-8858.47, -6411.12, d), 4: (-8890.07, -6429.66, c), 5: (-8865.51, -6416.53, d), 6: (-8859.24, -6419.56, d),
        7: (-8893.63, -6436.08, c), 10: (-8887.22, -6448.14, a), 11: (-8871.35, -6399.73, b), 12: (-8878.44, -6440.47, d), 13: (-8876.1, -6404.84, c),
        17: (-8893.53, -6421.16, c), 23: (-8889.73, -6417.07, b), 28: (-8854.11, -6416.21, (.681, .732))}.items()}
    small, bell = {"frame": .1, "lit": False, "lean": True}, {"mat": "louvre", "frame": .14, "lean": True}
    def row(k, ts, w, y0, y1, **more):
        for t in ts:
            at[k].opening(t, w, y0, y1, **more)
    for k, mid in ((0, 10.45), (2, 10.48), (5, 29.95), (7, 3.56)):
        for y0, y1 in ((67.7, 71), (62.4, 65.7)):
            row(k, (mid - 1.65, mid, mid + 1.65), 1.05, y0, y1, **bell)
        for y in (66.6, 61.35, 71.75):
            at[k].stripe(mid - 3.4, mid + 3.4, y, y + .2)
        for s in (-1.5, 1.5):
            at[k].slit(mid + s, .35, 57.3, 58.5)
    at[0].slit(10.45, .5, 51.5, 54.4)
    at[0].rose(10.55, 47.9, .75, lean=True)
    row(10, (2, 3.05, 15.5, 16.55), .8, 40.2, 41.8, **small)
    at[10].opening(9.3, 2.4, 36, 40.6, "door", frame=.4)
    for k, ts in ((1, (2.3, 3.75, 5.2)), (12, (2.1, 3.65, 5.2))):
        row(k, ts, .75, 46.7, 48.6, **small)
    row(1, (2.65, 4.7), .7, 40.3, 42.2, **small)
    row(12, (2.5, 4.6), .7, 39.8, 41.7, **small)
    at[12].opening(3.6, .7, 43.5, 45.1, **small)
    row(4, (3.05, 5.9, 7.7, 10.6, 12.4, 15.3, 17.1, 20, 21.85, 24.75, 26.55, 31.35), 1.1, 47.95, 50.5, lean=True)
    row(3, (3.75, 8.55, 10.35, 13.25, 15.1, 18, 19.8, 22.7, 24.5, 27.4, 29.2, 32.05), 1.1, 47.95, 50.5, lean=True)
    row(1, (18.8, 23.5, 28.2, 32.9), 1.35, 41.2, 43.7)
    row(6, (2.9, 7.6, 17, 21.75), 1.35, 41, 43.3)
    row(11, (2, 3.4, 4.75, 19.35, 20.7, 22.05), .85, 40.8, 42.8, lean=True)
    row(13, (2.55, 3.65), .8, 41.1, 43.1, lean=True)
    row(17, (2.35, 3.35), .75, 40, 41.8, lean=True)
    for k, t, top in ((23, 1.55, 41.6), (28, 1.45, 41.6)):
        at[k].opening(t, 1.5, 36, top, "door", frame=.3)
    for deg, kind in ((-25, "glass"), (9, "blind"), (43, "glass"), (77, "blind"), (111, "glass")):  # the round choir
        to = np.sin(np.radians(deg)), np.cos(np.radians(deg))
        Wall(m, -8862.75 + 5.3 * to[0], -6407.99 + 5.3 * to[1], to, **look).opening(0, 1.15, 45.2, 48.6, kind, lean=True, bar=kind == "glass")


CHALK = lin("#CFCAC3")
SALMON = lin("#AC8B7B")
CLOISTER = lin("#B3A998")


def margareta(m):
    """Basilica St. Margareta in Gerresheim: reddish walls with white fields set into them, an octagon over the crossing, three tall windows over the west door; the long convent house joins in the north."""
    m.group = "looks"
    look = dict(stone=("trim", SALMON), sill=SALMON)
    s, n, e, w = (.047, .999), (-.047, -.999), (.999, -.048), (-.999, .048)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-163.55, -9379.69, (.998, -.06)), 1: (-179.42, -9414.79, (-.998, .06)), 2: (-177.71, -9386.5, n), 3: (-220.47, -9379.29, w), 4: (-219.86, -9366.33, s), 5: (-192.31, -9360.7, s), 6: (-219.09, -9360.64, s),
        7: (-175.32, -9379.81, n), 8: (-165.72, -9415.62, (-.06, -.998)), 9: (-201.43, -9383.91, n), 10: (-172.71, -9379.14, (.06, .998)), 11: (-193.5, -9385.75, w), 12: (-180.86, -9361.25, e), 13: (-220.15, -9383.02, w), 15: (-193.48, -9385.29, n),
        25: (-174.73, -9368.47, e), 26: (-175.4, -9362.03, e), 30: (-169.82, -9371.95, (.974, .225)), 31: (-170.26, -9377.03, (.755, -.656)), 32: (-173.67, -9368.61, (.391, .92)),
        33: (-169.42, -9373.67, (.996, -.087)), 34: (-170.72, -9370.45, (.857, .515)), 35: (-172.05, -9369.29, (.656, .755)), 36: (-169.57, -9375.42, (.921, -.391))}.items()}
    eight = [Wall(m, x, z, to, **look) for x, z, to in (
        (-192.24, -9371.16, (-.673, .74)), (-189.54, -9378.69, (-.74, -.673)), (-182, -9375.98, (.673, -.74)), (-184.71, -9368.45, (.74, .673)),
        (-192.45, -9375.48, w), (-181.8, -9371.65, e), (-189.04, -9368.24, s), (-185.21, -9378.89, n))]
    white = {"stone": ("trim", CHALK), "sill": CHALK}
    seg, round_ = 4 if m.far else 6, 12 if m.far else 20

    def fields(wall, rings, windows=(), rounds=(), holes=(), mat="glass"):
        """White fields `rings` on the reddish wall with openings in them: windows (t, w, y0, y1, rise), round windows (t, y, r), small round holes (t, y, r)."""
        plain = Wall(m, 0, 0, (0, 1), **white)
        plain.fr = wall.fr
        cut = [((t, y0), Op(t, w, y0, y1, w / 2 if rise is None else rise, seg).ring()) for t, w, y0, y1, rise in windows]
        cut += [((t, y), oval(t, y, r, r, round_)) for t, y, r in rounds] + [((t, y), oval(t, y, r, r, 8 if m.far else 20)) for t, y, r in holes]
        for ring in rings:
            a = np.array(ring, float)
            b = np.roll(a, -1, 0)
            inside = [c for (t, y), c in cut if np.sum(((a[:, 1] > y) != (b[:, 1] > y)) & (t < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-9) + a[:, 0])) % 2]
            fill(m, "trim", wall.fr, [a, *inside], .03, CHALK)
        for t, w, y0, y1, rise in windows:
            plain.opening(t, w, y0, y1, mat, rise=rise, frame=.08, lean=True)
        for t, y, r in rounds:
            plain.rose(t, y, r, lean=True)
        for t, y, r in holes:
            wall.pane(t, y, r, .03)

    def flat(t0, t1, y0, y1):
        return [(t0, y0), (t1, y0), (t1, y1), (t0, y1)]

    def arched(t0, t1, y0, y1):
        return Op((t0 + t1) / 2, t1 - t0, y0, y1, (t1 - t0) / 2, seg).ring()

    # the west front
    west = at[3]
    fields(west, [flat(3.7, 5.75, 66.6, 74.9), arched(6.45, 8.5, 66.6, 75), flat(9.2, 11.25, 66.6, 74.9), flat(3.7, 5, 59.8, 65.5), flat(9.95, 11.25, 59.8, 65.5),
                  [(3.75, 75.6), (5.7, 75.6), (5.7, 77.7), (4.9, 77.1)], [(6.5, 75.6), (8.5, 75.6), (8.5, 78.6), (7.5, 79.5), (6.5, 78.6)], [(9.25, 75.6), (11.2, 75.6), (10.1, 77.1), (9.25, 77.8)],
                  flat(1, 2, 70.1, 74.7)],
           [(4.8, 1, 67.9, 71.9, None), (7.45, 1, 68, 74.4, None), (10.1, 1, 67.9, 71.9, None)], holes=[(5.1, 76.4, .33), (7.45, 78.3, .33), (9.85, 76.5, .33), (10.6, 62, .4)])
    west.opening(7.45, 3.8, 57.6, 65, "blind", frame=.35, bar=False)
    west.opening(7.45, 2, 57.6, 64, "door", frame=.5)
    west.stripe(2.5, 12.4, 66, 66.2)
    fields(at[13], [arched(17, 20.85, 60, 67), [(1.35, 60), (3.7, 60), (3.7, 66.9), (2.5, 66.5), (1.7, 65.8), (1.35, 65)]], holes=[(18.93, 66.5, .25)])
    if not m.far:
        band(m, "trim", at[13].fr, oval(18.93, 64, 1.1, 1.1, 20), oval(18.93, 64, 1.25, 1.25, 20), 0, .12, SALMON)
    # the cross arms
    for k, mid, side, t0, t1, rows in ((2, 10.05, 2.85, 5, 15.2, (72.8, 70.75, 68.75)), (5, 5.85, 2.8, .65, 11, (72.4, 70.55, 68.8))):
        gable = [(t1, 75.1), (mid - .2, 79.4), (t0, 75.1)]
        fields(at[k], [[(t0, 66.3), (t1, 66.3), *gable], flat(t0 + .4, t1, 60.1, 65.8)] if k == 2 else [[(t0, 60.1), (t1, 60.1), *gable]],
               [(mid + s, .95, 67.9, 71.6, None) for s in (-side, side)], [(mid, y, .62) for y in rows], [(mid - 1.95, 76.2, .33), (mid, 77.95, .33), (mid + 1.95, 76.2, .33)])
    at[2].stripe(5, 15.2, 65.95, 66.15)
    fields(at[11], [flat(1.4, 6.3, 71.3, 74.8), flat(18.9, 23.9, 71, 74.8)])
    fields(at[12], [flat(1, 6.6, 73, 74.8), flat(18.4, 23.4, 70.8, 74.8)], holes=[(3.2, 71.9, .18), (5.4, 71.8, .18)])
    # nave and choir
    fields(at[4], [flat(t0, t1, 71, 74.7) for t0, t1 in ((1.4, 5.5), (5.9, 9.8), (11, 18.9), (19.5, 26.9), (39.4, 43.9))], [(t, 1.1, 71.05, 74.15, None) for t in (4.65, 6.6, 13.8, 15.95, 22.65, 24.7, 41.45)])
    fields(at[7], [flat(t0, t1, 71.1, 74.75) for t0, t1 in ((.9, 5.6), (18.2, 25.3), (26.3, 34.2), (35.4, 39.2), (39.7, 42.3))], [(t, 1.1, 71.15, 74.35, None) for t in (3.6, 20.55, 22.6, 29.25, 31.3, 38.5, 40.55)])
    fan = .75
    fields(at[6], [flat(1, 7.1, 60, 65.9), flat(7.1, 8.8, 64.1, 65.9), flat(8.8, 14.2, 60, 65.9), flat(15, 18.4, 60, 65.9), flat(19.4, 26.5, 60, 65.9)],
           [(3.6, 1.85, 64.3, 65.7, fan), (12.7, 1.85, 64.3, 65.7, fan)], [(t, 64.8, .9) for t in (16.65, 21.6, 25.35)])
    at[6].opening(7.95, 1.6, 57.6, 63.5, "door", frame=.5)
    fields(at[9], [flat(t0, t1, 60.1, 66.05) for t0, t1 in ((.45, 3.7), (4.55, 7.65), (8.5, 12.6), (13.45, 17.7))],
           [(11.3, 2.1, 63.8, 65.6, .9), (15.1, 2.1, 63.8, 65.6, .9)], [(2.15, 64.55, 1.1), (6.2, 64.55, 1.1)])
    fields(at[15], [flat(.15, 3.1, 60, 65.5), flat(3.9, 6.9, 61.8, 65.5)], rounds=[(1.5, 64.1, 1.15), (5.45, 64.1, 1.15)])
    # the octagon
    for wall in eight:
        fields(wall, [arched(.75, 3.58, 82, 86), flat(.65, 3.68, 87.1, 90.9), [(.95, 91.3), (3.38, 91.3), (2.17, 93.3)]], [(2.17, 1.25, 82.9, 85, None), (2.17, 1.45, 87.7, 90, None), (2.17, .5, 91.5, 92.7, None)], mat="louvre")
        wall.stripe(.1, 4.23, 86.4, 86.6)
        wall.stripe(.1, 4.23, 81.4, 81.6)
    # the choir
    for k in (31, 32, 33, 34):
        fields(at[k], [flat(.08, 1.68, 61, 71.2)], [(.88, .95, 65.3, 70.6, None)])
    for k in (30, 35, 36):
        fields(at[k], [flat(.08, .62, 61, 71.2), flat(1.14, 1.68, 61, 71.2)])
    fields(at[25], [[(.6, 71.9), (10.8, 71.9), (10.8, 75.1), (5.6, 79.4), (.6, 75.1)]], holes=[(2.5, 76.2, .33), (5.5, 78.5, .33), (8.5, 76.2, .33)])
    fields(at[26], [flat(.4, 6, 60, 63.6)], [(2.5, .9, 61.8, 63.3, None)])
    # the convent house
    up, low = (2.3, 4.95, 7.6, 11.4, 13.9, 16.55, 19.25, 22, 24.65, 27.35, 30, 33.15), (2.4, 5.65, 7.9, 12.6, 25.6, 29.4, 33.8)
    for t in up:
        at[0].strip(t - .45, t + .45, 65.7, 67.1, .9)
        at[1].strip(35.1 - t - .45, 35.1 - t + .45, 65.7, 67.1, .9)
    for t in low:
        at[0].strip(t - .55, t + .55, 61.3, 63.2, 1.1)
    at[0].opening(19, 1.5, 57, 61, "door", rise=.1, frame=.25)
    for t in (4.4, 6.9, 9.4):
        for y in (61.3, 65.3):
            at[8].strip(t - .5, t + .5, y, y + 1.6, 1)
    for t, y in () if m.far else ((2.4, 72.4), (4.8, 69.7)):
        at[10].pane(t, y, .3, .03)


OCHRE, WHITE_TRIM, VERDIGRIS = lin("#C6B184"), lin("#CBC8C2"), lin("#8FA9A0")


def prism(m, fr, ring, out, col):
    """A flat convex piece standing `out` from a wall, with its edges."""
    a, b = (np.array([fr(t, y, n) for t, y in ring]) for n in (0, out))
    k = len(ring)
    m.add("trim", np.array([(b[0], b[i], b[i + 1]) for i in range(1, k - 1)]), col)
    if not m.far:
        m.add("trim", np.array([q for i in range(k) for j in [(i + 1) % k] for q in ((a[i], a[j], b[j]), (a[i], b[j], b[i]))]), col)


def along_andreas(p):
    """Along the front of St. Andreas from its west corner, and out from it."""
    x, z = p[..., 0] + 6350.93, p[..., 2] + 8440.5
    return x * .998 - z * .061, x * .061 + z * .998


def dormers_andreas(p):
    t, out = along_andreas(p)
    return (p[:, 1] > 51.9) & (p[:, 1] < 53.7) & (out < -5) & (out > -23) & (t > .5) & (t < 17.8)


def andreas(m):
    """St. Andreas in the old town: ochre render with white pilasters and cornices, arched windows under round ones, two towers with hoods beside the choir, and the eight-sided burial chapel behind it."""
    m.group = "looks"
    look = dict(stone=("trim", WHITE_TRIM), sill=WHITE_TRIM)
    s, n, e, w = (.061, .998), (-.061, -.998), (.998, -.061), (-.998, .061)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-6331.95, -8443, e), 1: (-6353.51, -8469.8, w), 2: (-6350.93, -8440.5, s), 3: (-6333.86, -8480.06, n), 4: (-6354.42, -8478.8, w), 5: (-6333.31, -8471.04, e), 6: (-6352.3, -8450.01, (-.991, .131)), 7: (-6353.87, -8469.78, s),
        9: (-6349.96, -8483.61, w), 10: (-6338.6, -8479.77, e), 11: (-6347.67, -8487.32, (-.85, -.526)), 12: (-6338.88, -8484.29, (.78, -.626)), 15: (-6341.61, -8487.69, (.109, -.994)), 16: (-6344.67, -8488.02, (-.229, -.973)),
        13: (-6340.9, -8479.63, w), 14: (-6346.83, -8470.21, e), 21: (-6351.51, -8470.64, s), 24: (-6336.19, -8479.15, n), 25: (-6340.02, -8477.33, w), 26: (-6353.55, -8476.5, w), 27: (-6347.68, -8472.46, e), 28: (-6334.15, -8473.29, e),
        29: (-6351.61, -8475.16, w), 30: (-6338.08, -8475.99, w), 31: (-6336.09, -8474.62, e), 32: (-6349.61, -8473.79, e), 33: (-6350.9, -8473.23, s), 34: (-6336.8, -8476.55, n),
        40: (-6334.31, -8480.03, e), 41: (-6335.39, -8497.57, n), 46: (-6340.25, -8489.1, (.927, .375)), 47: (-6344.23, -8498.49, (-.139, -.99)), 49: (-6350.37, -8490.35, (-.788, .615)),
        50: (-6349.65, -8496.19, (-.927, -.375)), 52: (-6354.69, -8489.79, w), 53: (-6339.53, -8494.95, (.788, -.615)), 61: (-6356.04, -8486.38, w)}.items()}

    def slab(k, t0, t1, y0, y1, out):
        box(m, "trim", at[k].fr, t0, t1, y0, y1, 0, out, WHITE_TRIM, "f" + ("" if m.far else "lrtd"))

    def pediment(k, t, half, y, out=.2, high=.55):
        prism(m, at[k].fr, [(t - half, y), (t + half, y), (t, y + high)], out, WHITE_TRIM)

    def low(k, t):
        """An arched window under a round one."""
        at[k].opening(t, 1.5, 39, 43.4, frame=.22)
        at[k].rose(t, 47.35, .85, lean=True)

    # the long sides
    for k, ts, long in ((0, (2.7, 8.7, 14.6, 20.55, 26.4), 28.07), (1, (1.65, 7.7, 13.6, 19.0), 19.83)):
        for t in ts:
            low(k, t)
        slab(k, 0, long, 49.4, 50.3, .3)
        slab(k, 0, long, 43.95, 44.15, .08)
    for t in (.75, 5.7, 11.65, 17.55, 23.45):
        slab(0, t - .8, t + .8, 36.6, 49.4, .1)
    slab(6, 0, 8.26, 49.4, 50.3, .3)
    # the towers
    for k, mids, half, below in ((4, (4.55,), 4.5, True), (5, (4.65,), 4.5, True), (3, (3.45, 17.15), 3.5, False), (7, (3.45, 17.15), 3.5, None)):
        for t in mids:
            edge = half - .85
            inner = 1 if t < 10 else -1  # the side of the tower that looks to the other one
            for s in (-1, 1):
                if below:
                    slab(k, t + s * edge - .65, t + s * edge + .65, 36.6, 49.4, .1)
                elif below is False and s != inner:
                    slab(k, t + s * edge - .5, t + s * edge + .5, 41.2, 49.4, .1)
                if below is not None or s != inner:
                    slab(k, t + s * edge - .6, t + s * edge + .6, 53.7, 61.6, .1)
            slab(k, t - half, t + half, 61.6, 62.4, .3)
            if below is not None:
                slab(k, t - half, t + half, 49.4, 50.3, .3)
                slab(k, t - half, t + half, 53, 53.6, .25)
                slab(k, t - half, t + half, 43.95, 44.15, .08)
                at[k].opening(t, 1.5, 54.7, 57.8, rise=0, frame=.25, lean=True)
            pediment(k, t, 1.35, 58.35)
            at[k].opening(t, 1.3, 60.2, 61.5, rise=0, frame=.15, lean=True, lit=False)
            if below:
                low(k, t)
            elif below is False:
                at[k].rose(t, 47.35, .85, lean=True)
    for k, t in ((13, 4), (14, 4.65)):
        at[k].opening(t, 1.3, 60.2, 61.5, rise=0, frame=.15, lean=True, lit=False)
        slab(k, .1, 8.9, 61.6, 62.4, .3)
    # dormers in the hoods, lanterns
    for k, ts in ((25, (2.2,)), (26, (2.2,)), (27, (2.2,)), (28, (2.2,)), (21, (1.15, 14.7)), (24, (1.15, 14.7))):
        for t in ts:
            at[k].opening(t, .8, 64.7, 66.5, "louvre", frame=.12, lean=True)
    for k, ts, wide in ((29, (.745,), .8), (30, (.745,), .8), (31, (.745,), .8), (32, (.745,), .8), (33, (.37, 13.9), .4), (34, (.37, 13.9), .4)):
        for t in ts:
            at[k].slit(t, wide, 68.9, 71.2)
    # the choir
    for k, long in ((9, 4.53), (10, 4.53), (11, 4.36), (12, 4.36), (15, 3.08), (16, 3.08)):
        slab(k, 0, long, 49.6, 50.9, .3)
    at[9].opening(3.25, 1.6, 41.6, 48.1, frame=.22)
    at[10].opening(1.28, 1.6, 41.6, 48.1, frame=.22)
    for k, t0, t1 in ((11, 3.05, 4.3), (12, .06, 1.3), (11, .06, .7), (12, 3.66, 4.3), (15, .06, .6), (16, 2.5, 3)):
        slab(k, t0, t1, 36.6, 49.6, .1)
    # the front: white piers stand before the ochre wall
    front = at[2]
    for t in (.65, 17.65):
        slab(2, t - .6, t + .6, 36.6, 48.8, .15)
    for y0, y1, more in ((48.8, 49.3, 0), (50.3, 50.7, 0), (52.4, 53, .1)):
        for t0, t1, out in ((0, 4.53, .35), (6.95, 11.36, .35), (13.78, 18.3, .35), (4.53, 6.95, .95), (11.36, 13.78, .95)):
            slab(2, t0, t1, y0, y1, out + more)
    for a, b in ((4.4, 9.15), (9.15, 13.9)):
        ya, yb = (60.85, 62.6) if a < 9 else (62.6, 60.85)
        prism(m, front.fr, [(a, ya), (b, yb), (b, yb + .4), (a, ya + .4)], .95, WHITE_TRIM)
    for t in (2.95, 15.45):
        front.opening(t, 1.6, 38.9, 42.7, frame=.2)
        front.opening(t, 1.3, 35, 38.2, "door", rise=0, frame=.25)
        front.opening(t, 1.1, 45.7, 47.9, rise=0, frame=.22)
        slab(2, t - 1.15, t + 1.15, 43.3, 43.5, .15)
    front.opening(9.2, 1.9, 35, 39.1, "door", rise=0, frame=.35)
    slab(2, 7.8, 10.6, 40.1, 40.4, .35)
    front.rose(9.2, 42, .55, lean=True)
    slab(2, 8.1, 10.3, 43, 43.2, .15)
    front.opening(9.2, 1.15, 45.5, 47.9, rise=0, frame=.22)
    front.rose(9.2, 53.9, .32, lean=True)
    slab(2, 7.8, 10.6, 54.6, 54.8, .15)
    front.opening(9.2, 1.3, 55.4, 58.8, rise=0, frame=.25)
    # the burial chapel and the low rooms round the choir
    for k in (46, 47, 49, 50, 53):
        at[k].rose(1.5, 42.7, .6, lean=True)
    for k, ts, wide, y0, y1 in ((40, (1.8, 5.2, 10.3, 13.7), 1.2, 37.5, 39), (41, (1.9, 4.35), .9, 37.5, 38.9), (52, (1.4, 9.35), 1.1, 37.5, 38.9)):
        for t in ts:
            at[k].opening(t, wide, y0, y1, rise=0, frame=.12, lean=True)
    at[61].opening(2.45, 1.7, 36.2, 39.2, "door", rise=0, frame=.2)


BUTTER, QUOIN, PINE = lin("#CDC3A2"), lin("#99958B"), lin("#33504C")


def neander(m):
    """Neanderkirche in the old town: cream render with grey corner stones, arched windows, curved gables and a slender tower before the front."""
    m.group = "looks"
    look = dict(stone=("trim", LIGHT_STONE), sill=LIGHT_STONE)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-6385.85, -8382.08, (.995, -.096)), 1: (-6403.59, -8403.4, (-.995, .096)), 2: (-6396.64, -8375.87, (.101, .995)), 3: (-6387.59, -8406.24, (-.096, -.995)), 4: (-6389.38, -8376.6, (.995, -.101)), 5: (-6397.35, -8382.91, (-.995, .101)),
        6: (-6401.46, -8379.53, (.101, .995)), 7: (-6392.73, -8405.23, (-.097, -.995)), 8: (-6390.1, -8383.65, (-.101, -.995))}.items()}
    eight = [Wall(m, x, z, to, **look) for x, z, to in (
        (-6396.37, -8380.29, (-.996, .087)), (-6394.36, -8376.43, (.087, .996)), (-6392.51, -8382.29, (-.087, -.996)), (-6390.51, -8378.44, (.996, -.087)),
        (-6390.71, -8380.78, (.643, -.766)), (-6392.02, -8376.64, (.766, .643)), (-6396.16, -8377.95, (-.643, .766)), (-6394.86, -8382.09, (-.766, -.643)))]
    small = {"rise": 0, "frame": .1, "lit": False, "lean": True}

    def grey(k, t0, t1, y0, y1, out, col=QUOIN):
        box(m, "trim", at[k].fr, t0, t1, y0, y1, 0, out, col, "f" + ("" if m.far else "lrtd"))

    def corners(k, long, y0, y1, sides=(0, 1)):
        """Corner stones, long and short by turns."""
        if m.far:
            return
        for i, y in enumerate(np.arange(y0, y1 - .4, .5)):
            for s in sides:
                wide = .62 if i % 2 else .4
                t0 = long - wide if s else 0
                box(m, "trim", at[k].fr, t0, t0 + wide, y + .03, y + .47, 0, .035, QUOIN, "f" + ("l" if s else "r"))

    for k, ts in ((0, (3.6, 9, 14.3, 19.65)), (1, (3.35, 8.7, 14.05, 19.3))):
        for t in ts:
            at[k].opening(t, 1.7, 39.3, 44.4, frame=.2)
        grey(k, 0, 22.93, 45.3, 45.8, .2, LIGHT_STONE)
        corners(k, 22.93, 37.6, 45.3)
    # the tower
    for k, long in ((2, 7.3), (4, 7.08), (5, 7.08), (8, 7.3)):
        for y in (57.05, 52.85) if k == 8 else (57.05, 52.85, 45.85):
            grey(k, 0, long, y, y + .2, .08)
        grey(k, 0, long, 60.6, 61.25, .3)
        corners(k, long, 54 if k == 8 else 47 if k != 2 else 37.6, 60.6)
    for y0, y1 in ((57.3, 58.4), (53.3, 54.4), (50, 51.2), (46.4, 47.5), (42.8, 44)):
        at[2].opening(3.55, .95, y0, y1, **small)
    for k, t in ((4, 3), (5, 4.08), (8, 3.65)):
        at[k].opening(t, .95, 57.7, 58.8, **small)
    at[2].opening(3.55, 1.4, 36.2, 39.7, "blind", rise=0, frame=.28)
    fill(m, "trim", at[2].fr, [np.array([(2.85, 36.2), (4.25, 36.2), (4.25, 39.7), (2.85, 39.7)])], .03, PINE)
    prism(m, at[2].fr, [(2.15, 40.35), (4.95, 40.35), (4.4, 40.95), (2.7, 40.95)], .25, QUOIN)
    # the gable behind the tower
    for t in (3.5, 12.5):
        at[6].opening(t, 1.6, 39.5, 44.4, frame=.2)
    for t in (3.85, 12.25):
        at[6].opening(t, 1, 47.8, 49.4, frame=.14, lean=True)
    for t0, t1 in ((0, 4.5), (11.9, 16.05)):
        grey(6, t0, t1, 46.5, 46.8, .12)
    corners(6, 16.05, 37.6, 46.5)
    # the gable towards the choir
    for t, y0 in ((3.8, 40.3), (8.2, 43), (12.65, 40.3)):
        at[3].opening(t, 1.7, y0, 44.9, frame=.2)
    corners(3, 16.65, 37.6, 45.3)
    at[7].opening(3.2, 1.7, 47.1, 50.8, frame=.18)
    at[7].opening(3.2, 1.4, 52.4, 53.6, rise=0, frame=.14, lean=True)
    for y in (48.6, 54.7):
        for t0, t1 in ((0, 2.1), (4.3, 6.34)) if y < 50 else ((0, 6.34),):
            grey(7, t0, t1, y, y + .25, .12)
    # the octagon on the tower
    for i, wall in enumerate(eight):
        if i < 4:
            wall.opening(1.18, .95, 62.1, 64.3, "louvre", frame=.12, lean=True)
        else:
            wall.rose(1.18, 63.9, .32, lean=True)
        wall.stripe(.1, 2.25, 65, 65.3)
    for x, z, to in ((-6394.8, -8379.8, (-.996, .087)), (-6393.87, -8378, (.087, .996)), (-6393.01, -8380.73, (-.087, -.996)), (-6392.07, -8378.93, (.996, -.087)),
                     (-6392.17, -8380.03, (.643, -.766)), (-6392.78, -8378.09, (.766, .643)), (-6394.71, -8378.7, (-.643, .766)), (-6394.1, -8380.63, (-.766, -.643))):
        Wall(m, x, z, to, **look).slit(.55, .5, 68.7, 70.3)


ROSE_BRICK, PALE_BRICK, CHALK = lin("#BE9C84"), lin("#B98F78"), lin("#D6D2C8")


def octagon(m, x, z, look, out, wide, y0, y1, hole, **how):
    """Dark slits round an eight-sided lantern: its middle, the way one side looks, how far the sides stand out and how wide they are."""
    a = np.arctan2(look[1], look[0])
    for k in range(8):
        n = np.array([np.cos(a + k * np.pi / 4), np.sin(a + k * np.pi / 4)])
        Wall(m, x + n[0] * out - n[1] * wide / 2, z + n[1] * out + n[0] * wide / 2, n, **how).slit(wide / 2, hole, y0, y1)


def kreuzherren(m):
    """Kreuzherrenkirche in the old town: brick hall of two naves under two gables, tall windows with tracery, a square tower with a white lantern between the two choirs."""
    m.group = "looks"
    look = dict(stone=("trim", CHALK), sill=CHALK)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-6457.57, -8684.78, (-.513, -.858)), 1: (-6485.79, -8667.9, (-.858, .513)), 2: (-6476.12, -8651.73, (.513, .858)), 3: (-6463.97, -8660.1, (.513, .858)),
        4: (-6447.06, -8677.5, (.858, -.513)), 5: (-6451.84, -8674.64, (.513, .858)), 6: (-6450.01, -8682.43, (-.513, -.858)), 8: (-6448.39, -8669.42, (.962, .273)),
        9: (-6454.79, -8679.57, (-.858, .513)), 10: (-6453.85, -8683.96, (.214, -.977)), 11: (-6452.08, -8681.2, (.842, -.539))}.items()}
    # the gable wall
    for t in (4.65, 13.05):
        at[1].opening(t, 1.9, 44.5, 50.9, frame=.2, pointed=True)
        at[1].opening(t, 1.9, 52.6, 57.8, "blind", frame=.14, pointed=True, bar=False)
        at[1].opening(t, .5, 54, 55, rise=0, frame=.1, lean=True)
    for y in (37.2, 43.35, 52):
        at[1].stripe(0, 18.84, y, y + .2, .1)
    # the long sides
    at[2].opening(5.3, 2.8, 44.8, 51.2, frame=.18, pointed=True)
    for t, w, y0 in ((2, 2.8, 44.8), (7.8, 2.8, 44.8), (12.8, 1.5, 42.8), (16.4, 1.35, 42.8)):
        at[3].opening(t, w, y0, 51.2, frame=.18, pointed=True)
    at[8].opening(2.1, 1.5, 42.8, 51.2, frame=.18, pointed=True)
    for t, w, y0 in ((1.9, 1.35, 42.8), (5.4, 1.35, 42.8), (10.2, 2.4, 44.8), (16, 2.4, 44.8), (21.7, 2.4, 44.8), (27.5, 2.4, 46)):
        at[0].opening(t, w, y0, 51, frame=.18, pointed=True)
    at[0].opening(27.5, 1.7, 36.4, 39.4, "door", rise=0, frame=.25)
    for k in (10, 11):
        at[k].opening(1.9, 1.35, 42.8, 51, frame=.18, pointed=True)
    # the tower: pale corners, a band under the sound openings
    for k, t, long in ((4, 2.7, 5.74), (5, 3.35, 5.57), (6, 2.6, 5.57), (9, 3, 5.74)):
        at[k].opening(t, .9, 60.1, 61.7, "louvre", frame=.14, lean=True)
        at[k].stripe(0, long, 58.55, 58.75, .07)
        at[k].stripe(0, long, 62.25, 62.57, .18)
        for t0 in (0, long - .7):
            box(m, "trim", at[k].fr, t0, t0 + .7, 58.75, 62.25, 0, .04, CHALK, "f" + ("" if m.far else "lr"))
    for y0, y1 in ((55.2, 56.6), (50.5, 51.8), (47.4, 48.4)):
        at[4].opening(2.7, .8, y0, y1, frame=.12, lean=True)
    octagon(m, -6450.99, -8678.65, (.858, -.513), 1.52, 1.2, 66.3, 68.1, .5, **look)


def maximilian(m):
    """St. Maximilian in the Carlstadt: brick with pale pilasters and round-arched windows, a pediment over the front, slate mansard roofs and two white lanterns."""
    m.group = "looks"
    look = dict(stone=("trim", CHALK), sill=CHALK)
    at = {k: Wall(m, x, z, to, **look) for k, (x, z, to) in {
        0: (-6615.39, -7998.81, (.867, .498)), 2: (-6595.78, -8033.02, (.498, -.867)), 4: (-6622.47, -7994.25, (.868, .497)), 5: (-6635.73, -7995.97, (-.739, .674)), 6: (-6632.46, -7992.38, (-.201, .979)), 8: (-6628.3, -7991.53, (.095, .995)),
        9: (-6636.76, -7999.62, (-.963, .271)), 13: (-6624.19, -7991.92, (.805, .593)), 11: (-6615.34, -8000.62, (.867, .498)), 12: (-6635.48, -8002.34, (-.904, -.427)), 18: (-6604.51, -8035.19, (.565, -.825)), 19: (-6607.95, -8037.51, (-.43, -.897)),
        14: (-6631.2, -8009.8, (-.87, -.5)), 20: (-6604.93, -8031.00, (.992, .076)), 21: (-6604.59, -8035.08, (.562, -.821)), 36: (-6608.58, -8029.32, (.43, .897))}.items()}

    def pale(k, t0, t1, y0, y1, out):
        box(m, "trim", at[k].fr, t0, t1, y0, y1, 0, out, CHALK, "f" + ("" if m.far else "lrtd"))

    for t in (5.45, 12.6, 19.4, 26.4, 33.3):
        at[0].opening(t, 2.7, 40.4, 48.6, frame=.25)
        pale(0, t - .3, t + .3, 48.75, 49.6, .2)
    for t in (1.9, 10, 29.2, 38.3):
        pale(0, t - .8, t + .8, 36.9, 49.6, .12)
    pale(0, 0, 39.43, 49.6, 50.88, .25)
    for t in (.55, 6.1):
        at[4].opening(t, 2.3, 40.4, 48.6, frame=.25)
    pale(4, 2.5, 3.6, 36.9, 49.3, .12)
    pale(4, 0, 7.48, 49.3, 50.18, .25)
    at[12].opening(1.5, 2.1, 40.4, 48.6, frame=.25)
    for k, long in ((5, 4.86), (6, 4.25), (8, 4.13), (9, 3.8), (12, 3), (13, 2.9), (14, 8.64)):
        pale(k, 0, long, 50.2, 50.88, .2)
    # the front
    front = at[2]
    for t in (4.65, 18.3):
        front.opening(t, 2.4, 41.9, 49.3, frame=.25)
        front.opening(t, 1.7, 35.6, 40.3, "door", rise=0, frame=.25)
    for t0, t1 in ((.7, 2), (6.8, 8.2), (14.9, 16.3), (20.9, 22.2)):
        pale(2, t0, t1, 36.9, 50.3, .15)
    pale(2, 0, 22.77, 50.3, 50.95, .35)
    front.opening(11.4, 2.1, 45.8, 49.1, frame=.3)
    front.opening(11.4, 1.3, 42.2, 44.6, "dark", frame=.25, bar=False)
    front.opening(11.4, 2.2, 35.6, 40.2, "door", frame=.45)
    pale(2, 9.6, 13.2, 40.95, 41.25, .35)
    for a, b, ya, yb in ((6.1, 10.85, 50.95, 54.6), (10.85, 16.2, 54.6, 50.95)):
        prism(m, front.fr, [(a, ya), (b, yb), (b, yb + .4), (a, ya + .4)], .3, CHALK)
    # dormers, windows of the drum and of the lanterns
    for t in (5, 31.7):
        at[11].opening(t, .8, 52.6, 53.8, frame=.15, lean=True)
    for k, t, y0, y1 in ((18, 2.5, 56.3, 57.4), (19, 2.6, 59.9, 61.4), (20, 2.2, 60.2, 61.7), (21, 2.5, 60.6, 61.8), (36, 2.4, 60.3, 61.7)):
        at[k].opening(t, .95, y0, y1, frame=.2, lean=True)
    for x, z, to in ((-6624.27, -8003.01, (.853, .523)), (-6625.99, -8006.19, (-.853, -.522)), (-6626.13, -8003.11, (-.077, .997)), (-6623.32, -8004.55, (.879, -.477)), (-6624.18, -8006.14, (.026, -1)), (-6626.94, -8004.65, (-.879, .478))):
        Wall(m, x, z, to, **look).slit(.9, .6, 61.4, 63)
    for x, z, to in ((-6608.43, -8031.73, (.432, .902)), (-6609.78, -8032.66, (-.565, .825)), (-6608.18, -8035.01, (-.432, -.902)), (-6606.95, -8032.44, (.997, .077)), (-6609.66, -8034.3, (-.997, -.077)), (-6606.82, -8034.08, (.565, -.825))):
        Wall(m, x, z, to, **look).slit(.82, .6, 64.9, 66.5)


PLACES = {
    "herz-jesu": dict(square="-1_0", ids=("DENW20AL00008NJe", "DENW20AL00008Nwa"), at=(-80, 40.9, 355), looks=herz_jesu),
    "st-suitbertus": dict(square="-12_-12", ids=("DENW20AL00003Qo9",), at=(-5960, 36.6, -5848), looks=suitbertus, brick=GREY_BRICK),
    "st-antonius-oberkassel": dict(square="-16_-18", ids=("DENW20AL0000nh8u",), at=(-7792, 35.9, -8916), looks=antonius, brick=TUFF, blocks=2.4, footing=.9),
    "herz-jesu-derendorf": dict(square="-12_-22", ids=("DENW20AL0000pyxX", "DENW20AL0000pyym"), at=(-5992, 37, -10617), looks=derendorf, brick=SAND, blocks=2.4, footing=.9,
                                without=(lambda t: t[:, :, 2].min(1) < -10633, lambda p: (p[..., 0] + 5974.5) * -.4712 + (p[..., 2] + 10636.4) * -.882),
                                other=((lambda p: (p[:, 2] < -10631.5) | (p[:, 2] < -10630.65) & (abs(p[:, 0] + 5982.2) < 2.2), WING, "plain"), (lambda p: p[:, 1] > 74, SOOT, 2.4))),
    "st-mariae-empfaengnis": dict(square="-11_-17", ids=("DENW20AL0000qWYd", "DENW20AL0000qWZ1", "DENW20AL0001cgSK"), at=(-5366, 36, -8240), looks=empfaengnis, brick=GREYWACKE, blocks=2.4, footing=.9, spires=83),
    "liebfrauen-flingern": dict(square="-8_-18", ids=("DENW20AL0000v48m",), at=(-3817, 40, -8772), looks=liebfrauen, brick=SALLOW, footing=.9, upturned=79.78,
                                sunk=(lambda p: (p[..., 2] < -8794) & (abs(p[..., 1] - 40.3) < .45), .15)),
    "st-adolfus": dict(square="-13_-20", ids=("DENW20AL0000pyxW",), at=(-6234, 37.4, -9774), looks=adolfus, brick=PALE, blocks=2.4, footing=.9),
    "st-apollinaris": dict(square="-11_-14", ids=("DENW20AL0000sGSD",), at=(-5014, 37.4, -6816), looks=apollinaris, brick=CREAM, blocks=2.4, footing=.9),
    "kreuzkirche": dict(square="-12_-21", ids=("DENW20AL0000pyw9", "DENW20AL0000pyxa"), at=(-5849, 37.6, -10044), looks=kreuzkirche, brick=YELLOW_STONE, blocks=2.4, footing=.9,
                        other=[(lambda p: (p[:, 2] > -10033) & (np.hypot(p[:, 0] + 5855.91, p[:, 2] + 10044.22) > 12.35) & ~((p[:, 0] < -5863.6) & (p[:, 2] < -10030.2)), PLASTER, "plain")]),
    "st-rochus": dict(square="-11_-19", ids=("DENW20AL0000qW0v", "DENW20AL0000qW0W"), at=(-5394, 39.3, -9122), looks=rochus, brick=RED_BROWN, footing=.9, other=[(lambda p: p[:, 1] > 46, COPPER, "plain")]),
    "st-rochus-tower": dict(square="-11_-19", ids=("DENW20AL0000NzVn",), at=(-5413.7, 38.3, -9083.7), looks=rochus_tower, brick=PALE, blocks=2.4, footing=.9),
    "st-blasius": dict(square="-18_-13", ids=("DENW20AL0000rODA",), at=(-8876, 36.8, -6424), looks=blasius, footing=.9, foot=(39.2, GREYWACKE, 2.4, lambda p: p[:, 1] > 0), other=[(lambda p: p[:, 1] > 0, LIME_WHITE, "plain")]),
    "st-margareta": dict(square="-1_-19", ids=("DENW20AL000024pu", "DENW20AL000024pQ"), at=(-193, 58.5, -9384), looks=margareta, footing=1.6, foot=(59.8, GREY_STONE, 2.4, lambda p: (p[:, 2] > -9379) | (p[:, 2] > -9386.6) & (p[:, 0] < -177.7)),
                         other=[(lambda p: (p[:, 2] < -9387) | (p[:, 0] > -176.9) & (p[:, 2] < -9379.05), CLOISTER, "plain"), (lambda p: p[:, 1] > 0, SALMON, "plain")]),
    "st-andreas": dict(square="-13_-17", ids=("DENW20AL0000E1c2", "DENW20AL0000E1c1", "DENW20AL0000E1c0", "DENW20AL0000E1bZ"), at=(-6343, 34.8, -8467), looks=andreas, footing=.9, spires=62.5, foot=(36.6, GREY_STONE, 2.4, lambda p: p[:, 1] > 0),
                       other=[(lambda p: p[:, 1] > 68.15, VERDIGRIS, "metal"), (lambda p: (p[:, 1] > 62.45) & (p[:, 1] < 64.3), SLATE, "plain"), (lambda p: (p[:, 1] > 64.3) | dormers_andreas(p) | (along_andreas(p)[1] > .1) | (p[:, 0] > -6336) & (p[:, 2] < -8480.1), WHITE_TRIM, "plain"),
                              (lambda p: p[:, 1] > 0, OCHRE, "plain")]),
    "neanderkirche": dict(square="-13_-17", ids=("DENW20AL00009SzC",), at=(-6395, 35.1, -8390), looks=neander, footing=.9, foot=(37.4, QUOIN, 2.4, lambda p: p[:, 1] > 0), other=[(lambda p: p[:, 1] > 68.3, LIME_WHITE, "plain"), (lambda p: p[:, 1] > 0, BUTTER, "plain")]),
    "kreuzherrenkirche": dict(square="-13_-18", ids=("DENW20AL00009SaM",), at=(-6466, 36.9, -8669), looks=kreuzherren, brick=ROSE_BRICK, footing=.9, other=[(lambda p: p[:, 1] > 65.4, CHALK, "plain"), (lambda p: p[:, 1] > 62.58, SLATE, "plain")]),
    "st-maximilian": dict(square="-14_-17", ids=("DENW20AL00009TPw",), at=(-6616, 35.6, -8018), looks=maximilian, brick=PALE_BRICK, footing=.9, spires=69.2,
                          other=[(lambda p: (p[:, 1] > 63.4) | (p[:, 1] > 58.1) & (np.hypot(p[:, 0] + 6624.7, p[:, 2] + 8004.6) < 2.4), CHALK, "plain"),
                                 (lambda p: (p[:, 1] > 51.6) & ((p[:, 0] + 6595.78) * .498 - (p[:, 2] + 8033.02) * .867 < -.3), SLATE, "plain")]),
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
    if place.get("upturned"):  # the city stores a piece of a gable upside down, far below the ground
        deep = tri[:, :, 1].max(1) < at[1] - 5
        tri[deep, :, 1] = place["upturned"] - tri[deep, :, 1]
    if place.get("sunk"):  # a platform nearly level with the game's ground would show in scraps: it goes under, with the feet of the walls on it
        where, by = place["sunk"]
        tri[where(tri), 1] -= by
    if place.get("footing"):  # the city's walls end on its own ground, the game's lies lower here and there
        for i in place["ids"]:
            own = data["house"][mine] == ids.index(i)
            foot = tri[own][:, :, 1].min()
            n = np.cross(tri[own][:, 1] - tri[own][:, 0], tri[own][:, 2] - tri[own][:, 0])
            ramp = (n[:, 1] > .1 * np.linalg.norm(n, axis=1)) & (tri[own][:, :, 1].max(1) > foot + .05)  # one walks on it: it stays where it is
            tri[own] = np.where((np.arange(3) == 1) & (tri[own][:, :, 1:2] < foot + .05) & ~ramp[:, None, None], foot - place["footing"], tri[own])
    if place.get("without"):  # a wing that is a house of its own in the game: which triangles, and how far a point lies beyond the joint
        those, far = place["without"]
        tri, kind = cut(tri, kind, far(tri), those(tri))
        stays = ~(those(tri) & (far(tri).mean(1) > 0))
        tri, kind = tri[stays], kind[stays]
    whole = closed(tri)
    if not whole:
        backs = seen_backs(tri)
        tri, kind = np.concatenate([tri, tri[backs][:, ::-1]]), np.concatenate([kind, kind[backs]])
        print("open edges:", int(backs.sum()), "of", len(backs), "faces get a back")
    print(a.place, len(tri), "triangles,", "closed," if whole else "open,", "foot", round(tri[:, :, 1].min(), 2), "top", round(tri[:, :, 1].max(), 2))
    other = list(place.get("other", ()))
    if place.get("foot"):  # height, colour, blocks and which walls
        height, colour, blocks, where = place["foot"]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        tri, kind = cut(tri, kind, tri[:, :, 1] - height, where(tri.mean(1)) & (abs(n[:, 1]) < .17 * np.linalg.norm(n, axis=1)))
        other.insert(0, (lambda p: where(p) & (p[:, 1] < height), colour, blocks))
    out = ROOT / "public/models/house-models"
    for far, name in ((True, f"{a.place}.glb"), (False, f"{a.place}-near.glb")):
        m = Mesh(far)
        m.base = at[1]
        body(m, tri, kind, at[1], place.get("brick", BRICK), place.get("blocks"), other, place.get("spires"))
        place["looks"](m)
        used = {k[1] for k in m.b}
        got = write_glb(out / name, m, at, {k: v for k, v in MATERIALS.items() if k in used}, "house-models")
        print(name, got, (out / name).stat().st_size, "bytes")


if __name__ == "__main__":
    main()

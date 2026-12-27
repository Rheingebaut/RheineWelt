"""Grows the model trees in Blender: skeleton, bark tubes and cards at three levels, and the pictures for the far cards.

  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/assets/trees/grow.py -- <work folder> [species,...] [seeds] [--no-far]

Own generator, no add-ons. Everything is reckoned in the game's frame (metres, y up, foot of the trunk at 0,0,0) and only
turned for Blender when the far cards are rendered. Writes <work>/<species>.bin and .json for pack.mjs and <work>/far/*.png.
"""
import json, math, sys, time
from pathlib import Path
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
WORK = Path(ARGS[0]); WORK.mkdir(parents=True, exist_ok=True)
FAR = '--no-far' not in ARGS
ROOT = Path(__file__).parents[3]
TEX = ROOT / 'public/vegetation/trees/textures'
UP = np.array([0, 1.0, 0])

# h: height of the three sizes; r: crown radius / height; base: foot of the crown / height; trunk: radius at breast height (large tree)
# peak: where in the crown it is widest (0 foot .. 1 top); full: how round (small = full); fork: where the trunk splits into leaders (1 = runs through)
# boughs: number, angle low and high in the crown (from the vertical, degrees), up: how boughs bend upwards; wild: crookedness
# n2, n3: side branches per bough, per branch; a2: their angle; flat: 1 = side branches lie in one plane; hang: thin branches droop
# spray: metres of a near card (large tree); twigs: winter sheet; rep: metres of one bark picture
# arch: boughs sink and turn up again at their ends; kink: they change direction where side branches leave; ridge: depth of the
# bark's ridges on the lower trunk, metres (large tree); flute: how far the trunk is from round; burr: chance of a burr
S = dict
SPECIES = {
    'lime': S(latin='Tilia', h=(8, 14, 22), r=0.27, base=(0.24, 0.3, 0.22), trunk=0.29, peak=0.36, full=0.6, fork=0.72, boughs=(17, 24, 29), angle=(64, 24), up=0.09, wild=0.07, n2=8, n3=3, a2=50, flat=0.6, hang=0.03, spray=1.25, twigs='fine', wood=(0.95, 0.9, 0.86), rep=1.5, arch=0.17, kink=0.12, ridge=0.013, flute=0.045, burr=0.8),
    'maple': S(latin='Acer platanoides', h=(7, 12, 18), r=0.33, base=(0.26, 0.3, 0.25), trunk=0.27, peak=0.42, full=0.5, fork=0.6, boughs=(14, 19, 23), angle=(66, 24), up=0.09, wild=0.06, n2=8, n3=3, a2=46, flat=0.35, hang=0.0, spray=1.2, twigs='fine', wood=(0.95, 0.88, 0.8), rep=1.3, arch=0.08, kink=0.11, ridge=0.008, flute=0.035, burr=0.3),
    'plane': S(latin='Platanus x hispanica', h=(9, 15, 24), r=0.33, base=(0.27, 0.3, 0.24), trunk=0.42, peak=0.5, full=0.5, fork=0.57, boughs=(12, 16, 20), angle=(66, 30), up=0.07, wild=0.10, n2=8, n3=4, a2=54, flat=0.2, hang=0.03, spray=1.4, twigs='strong', wood=(0.62, 0.55, 0.42), rep=1.5, arch=0.12, kink=0.18, ridge=0.0, flute=0.05, burr=0.5),
    'oak': S(latin='Quercus robur', h=(8, 14, 21), r=0.4, base=(0.24, 0.27, 0.2), trunk=0.42, peak=0.42, full=0.45, fork=0.6, boughs=(13, 17, 21), angle=(82, 34), up=0.06, wild=0.17, n2=9, n3=4, a2=58, flat=0.15, hang=0.0, spray=1.25, twigs='strong', wood=(0.85, 0.82, 0.76), rep=1.5, arch=0.1, kink=0.13, ridge=0.022, flute=0.05, burr=0.6),
    'chestnut': S(latin='Aesculus hippocastanum', h=(7, 13, 20), r=0.35, base=(0.25, 0.27, 0.19), trunk=0.37, peak=0.4, full=0.42, fork=0.62, boughs=(14, 19, 23), angle=(80, 28), up=0.05, wild=0.08, n2=8, n3=3, a2=52, flat=0.3, hang=-0.09, spray=1.25, twigs='strong', wood=(0.9, 0.82, 0.74), rep=1.4, arch=0.24, kink=0.13, ridge=0.011, flute=0.05, burr=0.5),
    'birch': S(latin='Betula pendula', h=(7, 12, 19), r=0.2, base=(0.2, 0.24, 0.2), trunk=0.17, peak=0.3, full=0.7, fork=0.98, boughs=(17, 24, 30), angle=(52, 26), up=0.02, wild=0.06, n2=8, n3=3, a2=36, flat=0.1, hang=0.2, spray=1.2, twigs='birch', wood=(0.2, 0.13, 0.11), rep=1.0, arch=-0.04, kink=0.08, ridge=0.014, flute=0.035, burr=0.15),
    'beech': S(latin='Fagus sylvatica', h=(8, 15, 25), r=0.31, base=(0.2, 0.26, 0.22), trunk=0.38, peak=0.42, full=0.48, fork=0.7, boughs=(16, 22, 27), angle=(70, 22), up=0.05, wild=0.05, n2=9, n3=3, a2=48, flat=0.85, hang=0.02, spray=1.3, twigs='fine', wood=(0.8, 0.74, 0.7), rep=1.6, arch=0.08, kink=0.1, ridge=0.0, flute=0.05, burr=0.1),
}
# near level: at most this many triangles for wood and cards per size; middle and far level for all sizes
WOOD0, CARDS0 = (4000, 6600, 9100), (800, 1550, 2420)
WOOD1, WOOD2 = (1150, 1500, 1700), 270
CARDS1, CARDS2 = (420, 560, 640), (120, 150, 165)
# Four growth habits, one per seed, so that neighbours of one kind differ in their build and not only in their twigs.
# base, rad: crown foot and crown width against the species; peak: where it is widest; lean: metres aside per metre; crook: bends of
# the trunk; twin: height share where a second stem leaves (0 = none); lop: crown heavier on one side; fork: height of the fork
HABITS = {
    1: S(base=1.08, rad=0.93, peak=0.04, lean=0.008, crook=0.7, twin=0, lop=0.1, fork=1.08, stub=0, hole=1, hollow=0),
    2: S(base=0.96, rad=1.08, peak=0.0, lean=0.015, crook=0.9, twin=0.17, lop=0.12, fork=1.0, stub=0, hole=0, hollow=0),
    3: S(base=1.16, rad=0.95, peak=0.12, lean=0.045, crook=1.7, twin=0, lop=0.34, fork=0.9, stub=1, hole=1, hollow=0),
    4: S(base=0.86, rad=1.16, peak=-0.1, lean=0.02, crook=1.2, twin=0, lop=0.2, fork=0.84, stub=1, hole=0, hollow=1),
}
# rings on the lower trunk of a large tree, metres above ground
FOOT = (-0.25, 0.0, 0.07, 0.16, 0.28, 0.45, 0.68, 0.98, 1.32, 1.7, 2.15, 2.65, 3.2)


def unit(v): return v / max(1e-9, float(np.linalg.norm(v)))
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Noise:
    """Smooth noise on a sphere of directions and heights: a few random waves."""
    def __init__(self, R, n=9, f=2.2): self.k = R.normal(0, f, (n, 3)); self.p = R.uniform(0, 6.283, n)
    def __call__(self, *v): return float(np.sin(self.k @ np.array(v) + self.p).mean() * 2.2)


class Branch:
    __slots__ = ('p', 'order', 'parent', 'at', 'r', 'phase', 'kids', 'tip', 'id')
    def __init__(self, p, order, parent, at, phase):
        self.p, self.order, self.parent, self.at, self.phase, self.kids = p, order, parent, at, phase, []
        if parent: parent.kids.append(self)
    @property
    def length(self): return float(np.linalg.norm(np.diff(self.p, axis=0), axis=1).sum())
    def point(self, t):
        q = t * (len(self.p) - 1); i = min(int(q), len(self.p) - 2); f = q - i
        return self.p[i] * (1 - f) + self.p[i + 1] * f, unit(self.p[i + 1] - self.p[i])


class Tree:
    def __init__(self, name, seed, size):
        s = self.s = SPECIES[name]; self.name, self.size = name, size
        self.R = R = np.random.default_rng([sum(map(ord, name)), seed, size])
        self.M = np.random.default_rng([sum(map(ord, name)), seed, size, 77])  # for the form of the trunk and its marks
        h = self.habit = HABITS[(seed - 1) % 4 + 1]
        self.H = H = s['h'][size]
        self.base = s['base'][size] * h['base'] * R.uniform(0.97, 1.04) * H
        young = (0.82, 0.93, 1.0)[size]
        self.rad = s['r'] * H * young * h['rad'] * R.uniform(0.97, 1.04); self.heavy = R.uniform(0, 6.283)
        self.lobes = Noise(R); self.peak = np.clip(s['peak'] + h['peak'] + R.normal(0, 0.03), 0.2, 0.7); self.full = s['full'] * R.uniform(0.88, 1.12)
        self.branches = []
        self.grow(); self.thickness(); self.form()
        self.woods = [self.wood(0), self.wood(1), self.wood(2)]; self.cards()

    def envelope(self, y, x=0.0, z=0.0):
        t = (y - self.base) / (self.H - self.base)
        if t <= -0.12 or t >= 1: return 0.0
        k = self.peak
        f = (1 - ((k - t) / (k + 0.14)) ** 2) if t < k else (1 - ((t - k) / (1 - k)) ** 2)
        a = math.atan2(z, x)
        return self.rad * max(0.0, f) ** self.full * (1 + 0.2 * self.lobes(math.cos(a), math.sin(a), t * 1.6)) * (1 + self.habit['lop'] * math.cos(a - self.heavy))

    def reach(self, p, d):
        """How far one can go from p along d inside the crown."""
        l, step = 0.0, self.H / 60
        while l < self.H:
            q = p + d * (l + step)
            if math.hypot(q[0], q[2]) > self.envelope(q[1], q[0], q[2]): break
            l += step
        return l

    def curve(self, p, d, length, steps, wild, up, kink=0.0, arch=0.0):
        pts, d, own = [p], unit(d), unit(d); k = 7 / steps
        arc = self.R.normal(0, wild * 1.1 + 0.025, 3) * k  # no branch is straight: it also bends one way all along
        for i in range(steps):
            q = (i + 1) / steps
            if kink and i and self.R.random() < 0.4: turn = self.R.normal(0, kink, 3); d = unit(d + turn); own = unit(own + turn * 0.6)
            d = unit(d + self.R.normal(0, wild * 0.95, 3) * math.sqrt(k) + (own - d) * 0.1 * k + arc + UP * (up * (0.4 + q) + arch * (q - 0.42)) * k)
            if p[1] + d[1] * length / steps < self.base * 0.86 and d[1] < 0.12:  # nothing hangs down to the ground: it levels out and turns up
                d = unit(d * (1, 0, 1) + UP * 0.12); own = unit(own * (1, 0, 1) + UP * 0.2); arc = arc * (1, 0, 1)
            p = p + d * length / steps; pts.append(p)
        return np.array(pts)

    def side(self, d, angle, roll):
        s = np.cross(d, UP); s = unit(s) if np.linalg.norm(s) > 0.05 else np.array([1.0, 0, 0]); b = np.cross(s, d)
        return unit(d * math.cos(angle) + (s * math.cos(roll) + b * math.sin(roll)) * math.sin(angle))

    def grow(self):
        s, R, H = self.s, self.R, self.H
        # trunk: leans, bends more than once, and is thinner from the fork on
        n = 24 if self.size == 2 else 16; h = self.habit
        off, twist = R.uniform(0, 6.283), R.normal(0, 1, (4, 2)); ph = R.uniform(0, 6.283, (4, 2)); ys = np.linspace(0, 1, n + 1) * H * 0.985
        side = np.array([math.cos(off), math.sin(off)]); much = 0.0085 * H * h['crook'] * (0.7 + 4 * s['wild'])
        def middle(y):
            t = y / H; bend = sum(twist[k] * (np.sin((k + 1.5) * 2.4 * t + ph[k]) - np.sin(ph[k])) / (k + 1.2) for k in range(4)) * much
            return bend * smooth(0, 0.25, t) + side * h['lean'] * y * (1 - 0.35 * t)
        fork = self.fork = min(0.92, max(s['fork'] * h['fork'], self.base / H + 0.24)) * R.uniform(0.96, 1.04) * H if s['fork'] < 0.9 else 0.97 * H
        # above the fork the trunk is only one of the leaders: it leans off to one side and is no longer a pole
        sway = R.uniform(0.1, 0.22) * (1 if s['fork'] < 0.9 else 0.15)
        aside = lambda y: side * sway * max(0.0, y - fork * 0.94)
        # a second stem: both lean away from each other and turn upright again
        y2 = h['twin'] * H * R.uniform(0.85, 1.15); wide = 0.085 * H; way = np.array([math.cos(off + 2), math.sin(off + 2)])
        apart = lambda y: way * wide * (1 - math.exp(-max(0.0, y - y2) / (0.16 * H))) if y2 else np.zeros(2)
        line = lambda y, part: (lambda q: np.array([q[0], y, q[1]]))(middle(y) + aside(y) + apart(y) * part)
        trunk = Branch(np.array([line(y, -0.55) for y in ys]), 0, None, 0, 0.0); self.branches.append(trunk); self.twin = None
        if y2:
            t2 = np.linspace(y2, 0.93 * H, 16); self.twin = Branch(np.array([line(y, 1.0 if i else -0.55) for i, y in enumerate(t2)]), 0, trunk, float(np.interp(y2, trunk.p[:, 1], np.linspace(0, 1, n + 1))), 0.37); self.branches.append(self.twin)
        on = lambda y, az: self.twin if y2 and y > y2 + 0.07 * H and math.cos(az) * way[0] + math.sin(az) * way[1] > 0 else trunk
        leaders = 0 if s['fork'] >= 0.9 else (2, 3, int(R.integers(4, 7)))[self.size]
        nb = int(s['boughs'][self.size]); az = R.uniform(0, 6.283)
        top = 0.97
        for i in range(nb):
            u = (i + R.uniform(-0.3, 0.3)) / (nb - 1); u = min(max(u, 0), 1)
            # below the crown's foot nothing; boughs of a forking tree leave the trunk within a shorter stretch
            y = self.base * 0.93 + (min(top * H, fork) - self.base * 0.93) * u ** 0.9
            leader = i >= nb - leaders
            if leader: y = fork * R.uniform(0.82, 1.0)
            az += 2.4 + R.normal(0, 0.35); stem = on(y, az)
            t = float(np.interp(y, stem.p[:, 1], np.linspace(0, 1, len(stem.p))))
            p, _ = stem.point(t)
            v = u if s['fork'] < 0.9 else smooth(0, 1, u)
            ang = math.radians(s['angle'][0] + (s['angle'][1] - s['angle'][0]) * v + R.normal(0, 6))
            if leader: ang = math.radians(R.uniform(14, 34))
            d = np.array([math.cos(az) * math.sin(ang), math.cos(ang), math.sin(az) * math.sin(ang)])
            L = self.reach(p, unit(d + UP * s['up'] * 3)) * R.uniform(0.86, 1.02)
            if L < 0.05 * H: L = 0.05 * H * R.uniform(0.8, 1.3)
            b = Branch(self.curve(p, d, L, 9, s['wild'] * (1.25 if leader else 1), s['up'] * (0.5 if leader else 1), s['kink'], 0.0 if leader else s['arch'] * (1 - 0.7 * v)), 1, stem, t, R.random()); self.branches.append(b)
        self.fill(1, s['n2'], 2); self.fill(2, s['n3'], 3)

    def fill(self, order, n, new):
        s, R = self.s, self.R
        parents = [b for b in self.branches if b.order == order]
        mean = np.mean([b.length for b in parents])
        budget = (n * (0.75, 0.9, 1.0)[self.size]) * len(parents)
        weight = np.array([b.length for b in parents]) ** 0.8; weight /= weight.sum()
        for b, w in zip(parents, weight):
            k = max(2 if order == 1 else 1, int(round(budget * w))); side = R.integers(2)
            for i in range(k):
                t = 0.2 + 0.76 * (i + R.uniform(0.1, 0.9)) / k if order == 1 else 0.25 + 0.7 * (i + R.uniform(0.1, 0.9)) / k
                p, d = b.point(t); side = 1 - side
                roll = R.normal(0, 0.35) + math.pi * side if R.random() < s['flat'] else R.uniform(0, 6.283)
                a = math.radians(s['a2'] * R.uniform(0.75, 1.25))
                e = self.side(d, a, roll)
                hang = s['hang'] * (1 if new == 2 else 1.6)
                L = min(self.reach(p, e) * 1.0 + 0.12 * b.length, b.length * (0.62 if order == 1 else 0.6) * (1.12 - 0.72 * t)) * R.uniform(0.75, 1.15)
                L = max(L, 0.28 * s['spray'])
                c = Branch(self.curve(p, e, L, 4 if new == 2 else 2, s['wild'] * 1.5, (0.05 if s['hang'] <= 0 else 0) - hang), new, b, t, R.random())
                c.p[:, 1] = np.maximum(c.p[:, 1], self.base * 0.8)
                self.branches.append(c)

    def thickness(self):
        """Each branch is as thick as what it carries (pipe model), then the whole is set to the trunk's measured girth."""
        P = 2.2; target = self.s['trunk'] * (self.H / self.s['h'][2]) ** 1.35 * self.R.uniform(0.92, 1.1)
        for b in sorted(self.branches, key=lambda b: (-b.order, b.parent is None)):  # the trunk last
            n = len(b.p); own = 0.0045 + 0.0012 * b.length * (4 - b.order)
            flow = np.full(n, own ** P)
            t = np.linspace(0, 1, n)
            for c in b.kids: flow[t <= c.at + 1e-6] += c.r[0] ** P
            flow += (0.0035 * b.length * (1 - t) * (3.2 - 0.8 * b.order)) ** P
            b.r = flow ** (1 / P)
        root = self.branches[0]
        at = np.interp(1.3, root.p[:, 1], root.r); tip = 0.0045
        q = math.log(target / tip) / math.log(at / tip)
        for b in self.branches: b.r = tip * (b.r / tip) ** q
        # a trunk gets thinner all the way up, and quicker where it hands over to its leaders
        y = root.p[:, 1]; root.r = np.minimum(root.r, target * 1.1 * np.clip(1 - 0.62 * y / self.fork, 0.02, 1) * np.where(y > self.fork, np.clip(1 - 0.7 * (y - self.fork) / (self.H - self.fork + 0.01), 0.05, 1), 1))
        root.r = np.maximum(root.r, 0.006)
        if self.twin:  # two stems share what one trunk would carry
            y0 = self.twin.p[0, 1]; root.r = np.where(y > y0, root.r * 0.82, root.r); self.twin.r = np.maximum(np.interp(self.twin.p[:, 1], y, root.r) * 0.92, 0.006); self.twin.r[0] = self.twin.r[1]
        for b in self.branches[1:]:  # never thicker than what it grows from
            if b is self.twin: continue
            pr = np.interp(b.at, np.linspace(0, 1, len(b.parent.r)), b.parent.r); most = min(pr * 0.72, 0.004 + b.length / (58 if b.order == 1 else 85)); b.r = b.r * min(1.0, most / b.r[0])
            n = len(b.r); b.r = b.r * (1 + 0.075 * np.sin(np.arange(n) * 1.9 + b.phase * 40) * (b.order == 1)); b.r[-1] *= 0.55

    def sway(self, p):
        """How far wind moves a place: nothing at the foot, most at the outer tips. A function of place, so wood and twigs stay together."""
        p = np.atleast_2d(p)
        return np.clip(smooth(0.08, 1, p[:, 1] / self.H) * (0.25 + 0.75 * np.minimum(1, np.hypot(p[:, 0], p[:, 2]) / self.rad)), 0, 1)

    def light(self, p):
        p = np.atleast_2d(p); mid = np.array([0, self.base + (self.H - self.base) * 0.42, 0])
        q = (p - mid) / np.array([self.rad, (self.H - self.base) * 0.58, self.rad])
        return np.clip(np.linalg.norm(q, axis=1) * 0.8 + 0.22 * q[:, 1], 0, 1)

    def outward(self, p):
        mid = np.array([0, self.base + (self.H - self.base) * 0.4, 0]); q = (p - mid) / np.array([self.rad, (self.H - self.base) * 0.62, self.rad]); q[1] += 0.25
        return unit(q)

    # -- the trunk's own form -------------------------------------------------------------------------------------------
    def form(self):
        """Roots, flutes, burrs and marks: where they sit and how big they are. All levels read the same numbers."""
        s, M, h, size = self.s, self.M, self.habit, self.size
        root = self.branches[0]; self.girth = float(np.interp(1.3, root.p[:, 1], root.r)); self.low = self.base * 0.97
        k = int(M.integers(5, 8)); at = (np.arange(k) + M.uniform(-0.32, 0.32, k)) / k * 2 * math.pi + M.uniform(0, 6)
        self.roots = [(a, M.uniform(0.35, 1.15), M.uniform(0.17, 0.34)) for a in at]
        self.flutes = [(n, M.uniform(0, 6.283), M.normal(0, 0.12), s['flute'] * w * M.uniform(0.7, 1.3)) for n, w in ((2, 0.8), (3, 0.7), (5, 0.55), (8, 0.3))]
        self.lumps = Noise(M, f=1.6); self.rough = Noise(M, n=14, f=9)
        self.burrs = []; old = (0.35, 0.7, 1.0)[size]
        for _ in range(3):
            if M.random() < s['burr'] * old * (0.75 if h['hollow'] or h['twin'] else 0.3): self.burrs.append((M.uniform(0, 6.283), M.uniform(0.25, 0.85) * self.low, M.uniform(0.5, 0.95) * self.girth, M.uniform(0.22, 0.5) * self.girth))
        # where boughs were cut: healed over, or gone soft and hollow
        self.marks = []; z = 0.35 + 0.65 * min(1, self.girth / 0.3); turn = M.uniform(0, 6.283); most = self.low * 0.98
        n = (1, 2, 4)[size]
        for i in range(n): self.marks.append(('scar', turn + i * 2.3 + M.normal(0, 0.3), most * (0.36 + 0.6 * (i + M.uniform(0.1, 0.9)) / n), M.uniform(0.055, 0.1) * z, M.uniform(1.0, 1.5)))
        if h['hole'] and size: self.marks.append(('hole', turn + 1.2, most * M.uniform(0.42, 0.75), M.uniform(0.05, 0.075) * z, M.uniform(1.1, 1.5)))
        if h['hollow'] and size == 2 and self.name != 'birch': self.marks.append(('hole', turn + 4.0, M.uniform(1.5, 0.75 * most), M.uniform(0.1, 0.14) * z, M.uniform(1.7, 2.3)))
        self.stubs = [(turn + 5.2, most * M.uniform(0.55, 0.92), M.uniform(0.03, 0.055) * z, M.uniform(0.22, 0.5) * z)] if h['stub'] and size else []

    def around(self, a, y, main=True):
        """Radius of the trunk in direction a (cos a, -sin a) at height y, without the ridges of its bark. Arrays go in and out."""
        b = self.branches[0] if main else self.twin; r = np.interp(np.maximum(y, 0), b.p[:, 1], b.r); g = self.girth; up = np.maximum(y, 0)
        f = 1 + sum(w * np.sin(n * a + p + t * y * 3) for n, p, t, w in self.flutes) * (0.4 + 0.6 * np.exp(-up / (9 * g)))
        if not main: return r * f
        away = lambda c: (a - c + math.pi) % (2 * math.pi) - math.pi
        f = f + 0.2 * np.exp(-up / (3.6 * g)) + np.exp(-up / (1.35 * g)) * (0.12 + 0.8 * sum(q * np.exp(-((away(c + 0.25 * y) / w) ** 2)) for c, q, w in self.roots)) + np.where(y < 0, 0.12, 0.0)
        r = r * f
        for c, h, R, much in self.burrs:
            d2 = ((away(c) * g) ** 2 + (y - h) ** 2 * 0.7) / R**2
            r = r + much * np.exp(-(d2**1.4)) * (1 + 0.3 * np.sin(a * 23 + y * 31 + c) * np.sin(y * 27 - a * 9))
        return r

    def middle(self, y, main=True):
        p = (self.branches[0] if main else self.twin).p; q = np.maximum(y, 0) if main else y
        return np.stack([np.interp(q, p[:, 1], p[:, 0]), y, np.interp(q, p[:, 1], p[:, 2])], -1)

    def skin(self, a, y, out=0.0, main=True):
        """A place on the bark, `out` metres off it."""
        r = self.around(a, y, main) + out
        return self.middle(y, main) + np.stack([np.cos(a) * r, 0 * r, -np.sin(a) * r], -1)

    def shaded(self, m, P, n, u, v, c):
        """Vertices of a trunk part: arrays in, numbers out."""
        w = self.sway(P); return [m.vert(P[i], n[i], u[i], v[i], np.clip(c[i], 0, 1), (w[i], 0, 0.0)) for i in range(len(P))]

    def stem(self, m, level, main=True):
        """The trunk as one skin: many columns at the foot, half as many further up, and half again."""
        s, size, H = self.s, self.size, self.H; top = (self.branches[0] if main else self.twin).p[-1, 1]; scale = (0.55, 0.8, 1.0)[size]
        foot = np.array(FOOT) * scale; foot[0] = -0.25; g = self.girth; y1 = foot[-1]
        many = ((24, 32, 32 if self.name == 'birch' else 48)[size], 14, 5)[level]
        if main and level == 0: parts = [(foot, many), (np.linspace(y1, 0.52 * H, 3 + 3 * size)[1:], many // 2), (np.linspace(0.52 * H, top, 5 + size)[1:], many // 4)]
        elif main and level == 1: parts = [(np.array([-0.25, 0.05, 0.3, 0.8, 1.9]) * (1, scale)[1], many), (np.linspace(1.9 * scale, top, 8)[1:], many // 2)]
        elif main: parts = [(np.array([-0.25, 0.5, 0.4 * H, 0.7 * H, top]), many)]
        else: y0 = self.twin.p[0, 1]; parts = [(np.concatenate([[y0 - 0.3, y0 + 0.02 * H], np.linspace(y0 + 0.06 * H, 0.5 * H, 4 if level == 0 else 2)]), (12, 7, 3)[level]), (np.linspace(0.5 * H, top, (6, 4, 3)[level])[1:], (6, 7, 3)[level])]
        tiles = max(1, round(2 * math.pi * g / s['rep'])); metre = 2 * math.pi * g / tiles; slim = (0, 0.012, 0.012)[level]
        depth = s['ridge'] * min(1.25, max(0.0, (g - 0.05) / 0.24)) if level == 0 and main else 0.0; old = None; line = []
        R = np.random.default_rng([5, many, size]); wander, chance = Noise(self.M, f=2.0) if main and level == 0 else None, R.uniform(0.35, 1.0, many)
        for q, (ys, cols) in enumerate(parts):
            k = np.arange(cols); A, Y = np.meshgrid(k / cols * 2 * math.pi, ys); out = np.zeros_like(A) - slim; pit = np.zeros_like(A)
            if depth and q == 0:
                # every second column is a furrow; both wander a little to the side on their way up
                high = smooth(ys[-1], ys[-1] * (0.3 if self.name == 'birch' else 0.62), Y)
                drift = np.array([[wander(math.cos(a) * 2, y * 1.3, math.sin(a) * 2) for a in A[0]] for y in ys]); A = A + drift * 0.5 / cols * 2 * high
                ridge = np.where(k % 2 == 0, 1.0, 0.0)[None] * (0.6 + 0.4 * np.sin(Y * 4.1 + k[None] * 2.4)) * chance[k][None]
                out = out + depth * ridge * high; pit = (1 - np.where(k % 2 == 0, 1.0, 0.0)[None] * 0.9) * high * min(1, depth / 0.012)
            P = self.skin(A, Y, out, main)
            along = np.gradient(P, axis=0); round_ = np.roll(P, -1, 1) - np.roll(P, 1, 1); N = np.cross(round_, along); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
            shade = 0.74 + 0.26 * self.light(P.reshape(-1, 3)).reshape(A.shape); soil = 0.62 + 0.38 * smooth(-0.1, 0.9, Y) if main else 1.0
            c = np.ones(3) * (shade * soil * (1 - 0.36 * pit))[..., None]
            if main:  # between two roots little light comes in
                crest = sum(w * np.exp(-(((A - a0 - 0.25 * Y + math.pi) % (2 * math.pi) - math.pi) / wd) ** 2) for a0, w, wd in self.roots); c = c * (1 - 0.4 * np.clip(1 - crest * 1.6, 0, 1) * smooth(0.55, 0.0, Y))[..., None]
            if self.name == 'birch' and main:  # an old birch is black and cracked at its foot
                reach = (0.35, 0.8, 1.25)[size] * (0.55 + 0.9 * np.abs(np.sin(k * 2.1 + 1) * np.cos(k * 0.9)))[None]; c = c * (1 - (0.62 + 0.33 * (k % 2 if level == 0 else 0.5)) * smooth(reach, reach * 0.55, Y))[..., None]
            ring = []
            for j in range(len(ys)):
                i = np.r_[k, 0]; u = np.arange(cols + 1) / cols * tiles + (0 if main else 0.37)
                Pj, Nj = P[j][i], N[j][i]
                if j == 0 and old is not None and len(old[1]) == 2 * cols: Nj = old[1][i * 2 % (2 * cols)] * 0.5 + Nj * 0.5
                ring.append(self.shaded(m, Pj, Nj, u, np.full(cols + 1, ys[j] / metre), c[j][i]))
            if old is not None:
                low, high_ = old[0], ring[0]
                if len(low) == len(high_): self.band(m, low, high_)
                else:
                    for i in range(cols): m.tri(low[2 * i], high_[i], low[2 * i + 1]); m.tri(low[2 * i + 1], high_[i], high_[i + 1]); m.tri(low[2 * i + 1], high_[i + 1], low[2 * i + 2])
            for a, b in zip(ring, ring[1:]): self.band(m, a, b)
            old = (ring[-1], N[-1]); mid = self.middle(ys, main); line.append(np.c_[mid, np.linalg.norm(P - mid[:, None], axis=-1).min(1)])
        line = np.vstack(line); return line[:, :3], line[:, 3], parts[-1][1]

    @staticmethod
    def band(m, a, c):
        for k in range(len(a) - 1): m.tri(a[k], c[k + 1], a[k + 1]); m.tri(a[k], c[k], c[k + 1])

    def patch(self, m, a, y, R, tall, rings, cols, out=0.0, ragged=0.08, droop=0.0):
        """A round piece of its own on the bark. rings: from the middle outwards (share of R, metres off the bark, brightness); the last one dips under the bark."""
        g = float(self.around(np.array(a), np.array(y))); rr = np.random.default_rng([int(abs(a) * 1e4), int(y * 1e4)]); wob = 1 + ragged * rr.normal(0, 1, cols)
        th = np.arange(cols) / cols * 2 * math.pi; X = np.array([[f * R * w * math.cos(t) for t, w in zip(th, wob)] for f, *_ in rings]); Y = np.array([[f * R * tall * w * math.sin(t) for t, w in zip(th, wob)] for f, *_ in rings]) - droop * np.abs(X)
        O = np.array([[h + out for _ in th] for _, h, _ in rings]); P = self.skin(a + X / g, y + Y, O)
        outward = np.array([math.cos(a), 0, -math.sin(a)]); shade = float(self.light(P[0, 0])[0]) * 0.26 + 0.74
        N = np.cross(np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)); N *= np.sign((N @ outward).mean() or 1); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        c0 = self.skin(np.array([a]), np.array([y]), np.array([rings[0][1] * 0.6 + out]))
        # the bark's lengthwise grain runs round the wound, as callus does
        mid = self.shaded(m, c0, outward[None], [0.5], [0.0], [np.ones(3) * rings[0][2] * shade])[0]; k = np.r_[np.arange(cols), 0]; old = None
        for j, (f, _, light) in enumerate(rings):
            ring = self.shaded(m, P[j][k], N[j][k], np.full(cols + 1, 0.3 + f * R / self.s['rep']), np.arange(cols + 1) / cols * max(0.12, 6 * R / self.s['rep']), np.ones((cols + 1, 3)) * light * shade)
            for i in range(cols):
                if old is None: m.tri(mid, ring[i], ring[i + 1])
                else: m.tri(old[i], ring[i], ring[i + 1]); m.tri(old[i], ring[i + 1], old[i + 1])
            old = ring

    def wounds(self, m, level):
        cols = (12, 6)[level]; ridge = lambda y: self.s['ridge'] * float(smooth(3.4, 2.2, y)) if level == 0 else 0.0
        for kind, a, y, R, tall in self.marks:
            if level and (kind == 'scar' or R < 0.08): continue
            if kind == 'hole': rings = [(0.62, 0.004, 0.02), (0.74, 0.02, 0.1), (0.92, 0.42 * R, 0.75), (1.2, 0.36 * R, 0.95), (1.6, -0.015, 0.8)]
            else: rings = [(0.5, 0.006, 0.42), (0.68, 0.012, 0.3), (0.86, 0.36 * R, 0.95), (1.12, 0.3 * R, 1.0), (1.5, -0.015, 0.85)]
            if self.name in ('plane', 'birch'): rings = [(f, h, light * 0.72) for f, h, light in rings]  # callus is grey, not as pale as this bark
            if level: rings = [rings[0], rings[2], rings[4]]
            self.patch(m, a, y, R, tall, rings, cols, ridge(y))
        for a, y, r, L in self.stubs: self.stub(m, a, y, r, L, 7 if level == 0 else 4, ridge(y))
        if self.name == 'birch' and level == 0:  # black marks like a moustache where each bough leaves the white bark
            for b in self.branches:
                if b.order != 1 or b.parent is not self.branches[0] or b.r[0] < 0.012: continue
                d = b.p[1] - b.p[0]; a = math.atan2(-d[2], d[0]); y = b.p[0, 1]; g = float(np.interp(y, self.branches[0].p[:, 1], self.branches[0].r))
                if y < 0.8 * self.fork: self.patch(m, a, y + 0.2 * g, min(1.0, 5 * b.r[0] / g) * g * 0.75, 0.5, [(0.55, 0.012, 0.09), (0.95, 0.004, 0.16)], 8, 0.0, 0.16, 0.55)
            for i in range(3 * self.size): self.patch(m, i * 2.4 + 0.7, self.low * (0.2 + 0.75 * (i + 0.5) / (3 * self.size)), 0.32 * self.girth, 0.45, [(0.5, 0.009, 0.07), (0.95, 0.003, 0.2)], 7, 0.0, 0.2, 0.4)

    def stub(self, m, a, y, r, L, cols, ridge):
        """What is left of a broken bough: short, thick at its foot, torn at its end."""
        M = np.random.default_rng([int(y * 1e4)]); out = np.array([math.cos(a), 0, -math.sin(a)]); d = unit(out + UP * 0.45); s1 = unit(np.cross(d, UP)); s2 = np.cross(s1, d)
        p0 = self.middle(np.array([y]))[0] + out * (float(self.around(np.array(a), np.array(y))) - 0.03); old = None
        tear = M.uniform(0.75, 1.0, cols)
        for f, w, light in ((0.0, 1.9 + ridge * 20, 0.6), (0.16, 1.3, 0.75), (0.5, 1.0, 0.8), (1.0, 0.86, 0.7)):
            i = np.r_[np.arange(cols), 0]; t = i / cols * 2 * math.pi; e = np.cos(t)[:, None] * s1 + np.sin(t)[:, None] * s2; go = (L + 0.03) * f * (tear[i] if f == 1 else 1)
            ring = self.shaded(m, p0 + np.outer(go * np.ones(len(i)), d) + e * r * w, e, np.arange(cols + 1) / cols * max(0.12, 6.28 * r / self.s['rep']), np.full(cols + 1, f * L / self.s['rep']), np.ones((cols + 1, 3)) * light)
            if old:
                for k in range(cols): m.tri(old[k], ring[k + 1], ring[k]); m.tri(old[k], old[k + 1], ring[k + 1])
            old, last = ring, p0 + np.outer(go * np.ones(len(i)), d) + e * r * w
        end = self.shaded(m, np.vstack([last, p0 + d * L * 0.66]), np.repeat(d[None], len(last) + 1, 0), np.r_[np.arange(cols + 1) * 0.02, 0.1], np.zeros(cols + 2), np.vstack([np.ones((cols + 1, 3)) * 0.62, np.ones((1, 3)) * 0.12]))
        for k in range(cols): m.tri(end[k + 1], end[k], end[-1])

    # -- wood -----------------------------------------------------------------------------------------------------------
    def wood(self, level):
        """Trunk, then boughs, then branches, thickest first, as long as the triangles last. `drawn` says which ones made it."""
        m = Mesh(); limit = (WOOD0[self.size], WOOD1[self.size], WOOD2)[level]; self.drawn = getattr(self, 'drawn', []); drawn = []; self.drawn.append(drawn)
        self.lines = getattr(self, 'lines', []); lines = {}; self.lines.append(lines)  # each piece as it is drawn: places and radii
        lines[self.branches[0]] = self.stem(m, level)
        if self.twin: lines[self.twin] = self.stem(m, level, False)
        if level < 2: self.wounds(m, level)
        for b in sorted((b for b in self.branches if b.order), key=lambda b: (b.order, -b.r[0])):
            r = b.r[0]; thick = r > (0.05 if self.size == 2 else 0.035)
            if level == 0: sides, keep = {1: (7 if thick else 5, 7 if thick else 5), 2: (4 if r > 0.03 else 3, 2), 3: (3, 1)}[b.order]
            elif level == 1:
                if b.order == 3: continue
                sides, keep = {1: (4, 3), 2: (3, 1)}[b.order]
            else:
                if b.order >= 2: continue
                sides, keep = 3, 2
            if b.parent not in lines or m.triangles + sides * (2 * keep - 1 + (6 if level == 0 and b.order == 1 else 0)) > limit: continue  # nothing grows from a branch that is not there
            lines[b] = self.limb(m, b, sides, keep, level, lines[b.parent]); drawn.append(b)
        return m

    def limb(self, m, b, sides, keep, level, parent):
        """A bough or branch: it starts inside its parent as that is drawn (`parent`: places, radii, sides), an oval collar where it leaves its parent, not quite round, thinner by fits and starts, a pointed end."""
        Q, Qr, Qn = parent; cut = np.diff(Q, axis=0); f = np.clip(((b.p[0] - Q[:-1]) * cut).sum(1) / np.maximum((cut**2).sum(1), 1e-12), 0, 1); foot = Q[:-1] + cut * f[:, None]
        k = int(np.argmin(np.linalg.norm(foot - b.p[0], axis=1))); q0, t0 = foot[k], unit(cut[k]); r1 = float(Qr[k] * (1 - f[k]) + Qr[k + 1] * f[k]) * math.cos(math.pi / Qn)
        go = np.linspace(1, 0, len(b.p))[:, None]; b_p = b.p + (q0 - b.p[0]) * go  # moved onto it, less and less towards the tip
        s, p, r = self.s, b_p, np.maximum(b.r, (0.0075, 0.018, 0.034)[level] * np.linspace(1, 0.65, len(b.r)))  # thinner than a pixel it would break into dots
        ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); at = np.linspace(0, ls[-1], keep + 1); collar = {}
        if b.order == 1 and level < 2:
            lean = max(0.35, math.sqrt(max(0.0, 1 - float(unit(p[1] - p[0]) @ t0) ** 2)))
            hidden = min(0.4 * ls[-1], r1 / lean); r0 = float(r[0])
            rings = [(hidden * 0.6, 2.0), (hidden + 0.5 * r0, 1.42), (hidden + 2.2 * r0, 1.12)] if level == 0 else [(hidden * 0.6, 1.5)]
            at = np.concatenate([[q[0] for q in rings], np.linspace(rings[-1][0], ls[-1], keep + 1)[1:]]); collar = {i: q[1] for i, q in enumerate(rings)}; axis = t0
        P = np.stack([np.interp(at, ls, p[:, k]) for k in range(3)], 1); r = np.interp(at, ls, r); n = len(P)
        rr = np.random.default_rng([int(b.phase * 1e6)]); u0, v = rr.random(), rr.random(); ph = rr.uniform(0, 6.283, 2)
        # younger wood has finer bark; a thin branch shows a narrow strip of the picture, there and back again: no seam
        fine = s['rep'] * min(1.0, max(0.3, float(r[0]) / self.girth)); wide = min(1.0, max(0.1, math.pi * float(r[0]) / fine))
        T = np.gradient(P, axis=0); ref = None; old = None; sway = self.sway(P); lit = self.light(P)
        for i in range(n):
            t = unit(T[i]); ref = np.cross(t, [1.0, 0, 0] if abs(t[1]) > 0.8 else UP) if ref is None else ref - t * (ref @ t); ref = unit(ref); bi = np.cross(t, ref)
            thin = float(smooth(0.07 if self.size else 0.045, 0.015, r[i])); shade = (0.74 + 0.26 * lit[i]) * (0.72 if i == 0 and collar else 1)
            col = np.clip((np.ones(3) * (1 - thin) + np.array(s['wood']) * thin) * shade, 0, 1)
            if i == n - 1:  # the end runs out in a point
                tip = m.vert(P[i] + t * r[i], t, u0, v + at[i] / fine, col, (sway[i], 0, b.phase))
                for k in range(sides): m.tri(old[k], tip, old[k + 1])
                break
            ring = []
            for k in range(sides + 1):
                a = k % sides / sides * 2 * math.pi; e = ref * math.cos(a) + bi * math.sin(a); q = r[i] * collar.get(i, 1.0)
                if sides > 4: q *= 1 + 0.08 * math.sin(2 * a + ph[0]) + 0.06 * math.sin(3 * a + ph[1] + at[i] * 1.7)
                x = e * q
                if i in collar and i < 2: x = x + axis * float(x @ axis) * (0.55, 0.25)[i] * (1.3 if x @ axis < 0 else 0.8)
                if i == 0:  # the open end stays under the parent's bark all round
                    o = P[0] + x - q0; o = o - t0 * float(o @ t0); far = float(np.linalg.norm(o)); x = x - o * (1 - min(1.0, 0.78 * r1 / max(far, 1e-9)))
                f = k / sides; ring.append(m.vert(P[i] + x, e, u0 + wide * (1 - abs(2 * f - 1)), v + at[i] / fine, col, (sway[i], 0, b.phase)))
            if old: self.band(m, old, ring)
            old = ring
        P[-1] = P[-1] + unit(T[-1]) * r[-1]; r[-1] = 0; return P, r, sides  # it ends in a point

    # -- cards ----------------------------------------------------------------------------------------------------------
    def cards(self):
        """Sprays at the ends of the wood. Each: foot, direction, side, size, tile, phase, hue."""
        s, R = self.s, self.R
        size0 = s['spray'] * (0.72, 0.88, 1.0)[self.size]; want = CARDS0[self.size]
        thin = self.drawn[0]  # a spray without a branch would float in the air
        # ends first, then along the branches in proportion to their length
        seats = [(b, 0.97) for b in thin] + [(self.branches[0], 0.99)] * 3
        run = np.array([b.length * (0.35 if b.order == 1 else 1.0) for b in thin]); run /= run.sum()
        for b, k in zip(thin, R.multinomial(max(0, want - len(seats)), run)):
            lo = 0.45 if b.order == 1 else 0.15
            seats += [(b, lo + (0.97 - lo) * (j + R.random()) / k) for j in range(k)]
        if len(seats) > want: seats = [seats[i] for i in sorted(R.permutation(len(seats))[:want])]
        out = []
        for b, t in seats:
            p, d = self.on(0, b, min(t, 1)); end = t > 0.95
            e = unit(d + R.normal(0, 0.2, 3)) if end else self.side(d, math.radians(s['a2'] * R.uniform(0.6, 1.2)), R.uniform(0, 6.283))
            e = unit(e + UP * (0.12 if s['hang'] <= 0 else -s['hang'] * R.uniform(1.0, 6.0) if s['hang'] > 0.1 else 0.03) + 0.22 * self.outward(p))
            if s['hang'] < 0: e = unit(e + UP * 0.25 * R.random())
            w = np.cross(e, R.normal(0, 1, 3)); w = unit(w)
            out.append((p, e, w, size0 * R.uniform(0.72, 1.2) * (1 if b.order > 1 else 0.9), int(R.integers(5)), b.phase, R.random()))
        self.near = out

    def on(self, level, b, t):
        """Place and direction at the share t of a branch as this level draws it."""
        P = self.lines[level][b][0]; ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); x = t * ls[-1]; i = min(int(np.searchsorted(ls, x, 'right')) - 1, len(P) - 2)
        return P[i] + (P[i + 1] - P[i]) * (x - ls[i]) / max(ls[i + 1] - ls[i], 1e-9), unit(P[i + 1] - P[i])

    def foliage(self, level):
        m = Mesh(); R = np.random.default_rng([7, level, self.size])
        if level == 0: cards = self.near
        else:
            want = (CARDS1, CARDS2)[level - 1][self.size]; mids = np.array([c[0] + c[1] * c[3] * 0.5 for c in self.near])
            # an even subset: farthest from those already chosen, in order of a grown spacing
            pick = [int(np.argmax(mids[:, 1]))]; d = np.linalg.norm(mids - mids[pick[0]], axis=1)
            while len(pick) < min(want, len(mids)): i = int(np.argmax(d)); pick.append(i); d = np.minimum(d, np.linalg.norm(mids - mids[i], axis=1))
            both = [cover(self.name, x) for x in ('bare', 'leaf')]; thinner = math.sqrt(both[0][0] / both[0][1] * both[1][0] / both[1][1]); s0 = sum(c[3] ** 2 for c in self.near) * thinner
            k = math.sqrt(s0 / (sum(self.near[i][3] ** 2 for i in pick))) * (0.94, 0.9)[level - 1]
            cards = []; wood = np.array([self.on(level, b, t)[0] for b in self.drawn[level] for t in np.linspace(0.15, 1, 9 if b.order == 1 else 4)])
            for i in pick:
                p, e, w, z, _, ph, hue = self.near[i]; big = z * k
                p = p - e * (big - z) * 0.72; to = wood[np.argmin(np.linalg.norm(wood - p, axis=1))] - p; far = float(np.linalg.norm(to))
                cards.append((p + to * min(1.0, (1.1, 0.7)[level - 1] / max(far, 1e-6)), e, w, big, 5 + int(R.integers(3)), ph, 0.5 + (hue - 0.5) * 0.4))
        for p, e, w, z, tile, ph, hue in cards:
            mid = p + e * z * 0.5; o = self.outward(mid); f = np.cross(e, w); f = f if f @ o >= 0 else -f
            lit = float(self.light(mid)[0]); v = (0.5 + 0.5 * lit) * (0.84 + 0.16 * hue); warm = 0.45 * hue + 0.4 * lit
            col = np.clip([v * (0.84 + 0.16 * warm), v * (0.92 + 0.08 * warm), v * (0.9 - 0.12 * warm)], 0, 1)
            tx, ty = tile % 4, tile // 4; ids = []; flip = hue * 7 % 1 < 0.5
            sag = (0.05 if self.s['hang'] < 0.1 else 0.0) * z
            for y in (0, 1):
                for x in (-1, 1):
                    q = p + e * (y * z) + w * (x * z / 2) - UP * sag * y
                    if q[1] < self.base * 0.72: q = np.array([q[0], self.base * 0.72, q[2]])
                    n = unit(o * 0.9 + unit(q - mid + o * z) * 0.5 + f * (0.3 if level == 0 else 0.08))
                    u = 0.5 + (x if not flip else -x) * 0.496
                    ids.append(m.vert(q, n, (tx + u) / 4, (ty + 1 - (0.004 + y * 0.992)) / 2, col, (float(self.sway(q)[0]), 0.12 + 0.5 * y, ph)))
            m.tri(ids[0], ids[1], ids[3]); m.tri(ids[0], ids[3], ids[2])
        return m


class Mesh:
    def __init__(self): self.pos, self.nor, self.uv, self.col, self.wind, self.idx = [], [], [], [], [], []
    def vert(self, p, n, u, v, c, w):
        self.pos.append(p); self.nor.append(n); self.uv.append((u, v)); self.col.append(c); self.wind.append(w); return len(self.pos) - 1
    def tri(self, a, b, c): self.idx.append((a, b, c))
    @property
    def triangles(self): return len(self.idx)
    def arrays(self): return {k: np.array(getattr(self, k), 'float32' if k != 'idx' else 'uint32') for k in ('pos', 'nor', 'uv', 'col', 'wind', 'idx')}


def cover(name, season):
    """Covered share of a near tile and of a bough tile (pictures.py measures them)."""
    return json.loads((Path(__file__).parent / 'cover.json').read_text())[f"twig_{SPECIES[name]['twigs']}" if season == 'bare' else f'leaf_{name}']


def main():
    only = ARGS[1].split(',') if len(ARGS) > 1 and not ARGS[1].startswith('-') else list(SPECIES)
    seeds = [int(x) for x in ARGS[2].split(',')] if len(ARGS) > 2 and not ARGS[2].startswith('-') else [1, 2, 3, 4]
    far = None
    if FAR:
        sys.path.insert(0, str(Path(__file__).parent)); import far as farmod; far = farmod.Studio(TEX, WORK / 'far')
    for name in only:
        t0 = time.time(); arrays, info = {}, []
        for size in range(3):
            for seed in seeds:
                t = Tree(name, seed, size); vid = f"{name}_{'sml'[size]}{seed}"
                lods = [(t.woods[l].arrays(), t.foliage(l).arrays()) for l in range(3)]
                P = lods[0][1]['pos']; W = np.concatenate([lods[0][0]['pos'], P])
                rad = float(np.percentile(np.hypot(P[:, 0], P[:, 2]), 95)); top = float(P[:, 1].max())
                info.append(dict(id=vid, size=size, height=round(top, 3), crownRadius=round(rad, 3), triangles=[len(w['idx']) + len(f['idx']) for w, f in lods], wood=[len(w['idx']) for w, _ in lods],
                                 leafFrom=round(float(np.percentile(P[:, 1], 0.3)), 2), crownFrom=round(float(np.percentile(P[:, 1], 5)), 2), trunk=round(float(np.interp(1.3, t.branches[0].p[:, 1], t.branches[0].r)), 3), thinnest=round(float(min(b.r[0] for b in t.branches)), 4), branches=len(t.branches), drawn=[len(d) for d in t.drawn]))
                for l, parts in enumerate(lods):
                    for part, a in zip(('wood', 'cards'), parts):
                        for k, v in a.items(): arrays[f'{vid}/{l}/{part}/{k}'] = v
                if far: info[-1]['far'] = far.shoot(name, vid, SPECIES[name]['twigs'], lods, max(top, 2 * rad) * 1.04)
                print(vid, info[-1]['triangles'], 'r', info[-1]['crownRadius'], 'h', info[-1]['height'], 'trunk', info[-1]['trunk'], 'thinnest', info[-1]['thinnest'], 'branches', info[-1]['branches'], 'drawn', info[-1]['drawn'], flush=True)
        index, at = {}, 0
        with open(WORK / f'{name}.bin', 'wb') as f:
            for k, v in arrays.items(): f.write(v.tobytes()); index[k] = [at, v.size]; at += v.nbytes
        (WORK / f'{name}.json').write_text(json.dumps(dict(latin=SPECIES[name]['latin'], twigs=SPECIES[name]['twigs'], height=SPECIES[name]['h'][2], variants=info, index=index)))
        print(name, f'{time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__': main()

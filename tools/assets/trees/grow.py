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
ROOT = Path(__file__).parents[3]; sys.path.insert(0, str(Path(__file__).parent))
from crown import crown, HABIT
TEX = ROOT / 'public/vegetation/trees/textures'
UP = np.array([0, 1.0, 0])

# The build of a tree - trunk, boughs, forks, outline of the crown - is measured from pictures: skeletons.json, made by trace.py.
# h: height of the three sizes; trunk: radius at breast height (large tree); a2: angle of the small side branches
# way: how far those wander to the sides (degrees); kink: how sharply they turn at each fork; sweep: they swing round into the
# direction of their bough; tip: their ends rise (+) or hang (-); hang: how far the thin sprays droop
# spray: metres of a near card (large tree); twigs: winter sheet; rep: metres of one bark picture; ridge: depth of the bark's
# ridges on the lower trunk, metres (large tree); flute: how far the trunk is from round; burr: chance of a burr
S = dict
SPECIES = {
    'lime': S(latin='Tilia', h=(8, 14, 22), trunk=0.29, a2=50, hang=0.03, spray=1.25, twigs='fine', wood=(0.95, 0.9, 0.86), rep=1.5, way=13, kink=9, sweep=0.45, tip=0.3, ridge=0.013, flute=0.045, burr=0.8),
    'maple': S(latin='Acer platanoides', h=(7, 12, 18), trunk=0.27, a2=46, hang=0.0, spray=1.2, twigs='fine', wood=(0.95, 0.88, 0.8), rep=1.3, way=11, kink=9, sweep=0.5, tip=0.35, ridge=0.008, flute=0.035, burr=0.3),
    'plane': S(latin='Platanus x hispanica', h=(9, 15, 24), trunk=0.42, a2=54, hang=0.03, spray=1.4, twigs='strong', wood=(0.62, 0.55, 0.42), rep=1.2, way=27, kink=13, sweep=0.2, tip=-0.1, ridge=0.0, flute=0.05, burr=0.5),
    'oak': S(latin='Quercus robur', h=(8, 14, 21), trunk=0.42, a2=58, hang=0.0, spray=1.25, twigs='strong', wood=(0.85, 0.82, 0.76), rep=1.5, way=24, kink=25, sweep=0.1, tip=0.25, ridge=0.022, flute=0.05, burr=0.6),
    'chestnut': S(latin='Aesculus hippocastanum', h=(7, 13, 20), trunk=0.37, a2=52, hang=-0.09, spray=1.25, twigs='strong', wood=(0.9, 0.82, 0.74), rep=1.4, way=13, kink=10, sweep=0.35, tip=0.8, ridge=0.011, flute=0.05, burr=0.5),
    'birch': S(latin='Betula pendula', h=(7, 12, 19), trunk=0.17, a2=36, hang=0.2, spray=1.2, twigs='birch', wood=(0.2, 0.13, 0.11), rep=1.0, way=11, kink=7, sweep=0.4, tip=-0.9, ridge=0.014, flute=0.035, burr=0.15),
    'fruit': S(latin='Malus / Prunus (garden fruit tree)', h=(4.2, 5.8, 7.3), trunk=0.34, a2=50, hang=0.0, spray=1.0, twigs='fine', wood=(0.88, 0.8, 0.76), rep=1.0, way=20, kink=16, sweep=0.2, tip=0.4, ridge=0.006, flute=0.04, burr=0.3, bark='maple', leaves='beech'),
    'pine': S(latin='Pinus sylvestris', h=(9, 15, 23), trunk=0.27, a2=52, hang=0.0, spray=1.15, twigs='pine', wood=(1.0, 0.8, 0.62), rep=1.3, way=16, kink=17, sweep=0.2, tip=0.5, ridge=0.012, flute=0.03, burr=0.1, needles=True),
    'spruce': S(latin='Picea abies', h=(8, 15, 24), trunk=0.26, a2=50, hang=0.04, spray=1.15, twigs='spruce', wood=(0.85, 0.78, 0.7), rep=1.2, way=6, kink=4, sweep=0.3, tip=0.2, ridge=0.004, flute=0.03, burr=0.0, needles=True),
    'beech': S(latin='Fagus sylvatica', h=(8, 15, 25), trunk=0.38, a2=48, hang=0.02, spray=1.3, twigs='fine', wood=(0.8, 0.74, 0.7), rep=1.6, way=14, kink=12, sweep=0.4, tip=0.2, ridge=0.0, flute=0.05, burr=0.1),
}
# near level: at most this many triangles for wood and cards per size; middle and far level for all sizes
WOOD0, CARDS0 = (4200, 7100, 10100), (720, 1330, 1930)
WOOD1, WOOD2 = (1150, 1500, 1700), 270
CARDS1, CARDS2 = (420, 560, 640), (120, 150, 165)
# Five shapes, each from a picture of its own: four of trees with room, and the slender street tree with its crown pruned up.
# Seeds 1-5 are the trees of the pictures, 6-10 the first variation of each, and so on: same character, other bends, forks and gaps.
# tall: height against the straight tree; stub: a broken bough; hollow: an old one, with burrs
SHAPES = {
    'whole': S(tall=1.0, stub=0, hollow=0),
    'twin': S(tall=0.97, stub=0, hollow=0),
    'leaning': S(tall=0.92, stub=1, hollow=0),
    'old': S(tall=0.82, stub=1, hollow=1),
    'slim': S(tall=0.98, stub=0, hollow=0),
}
# which of them are made in the three sizes: a young tree is not broad and old, and streets need more than one slender tree
SEEDS = ((1, 2, 3, 5, 10), (1, 2, 3, 4, 5, 10), (1, 2, 3, 4, 5))
# The slender ones, read off their pictures, in parts of the height: where the crown begins, where it is widest and how wide to one
# side; degrees above level at which the lowest and the highest boughs leave; how far a bough turns up on its way (degrees)
# cover of a near leaf tile with which a crown closes at its full size
CLOSED = dict(lime=0.2, maple=0.175, oak=0.17, plane=0.24, chestnut=0.19, birch=0.095, beech=0.14)
# conifers keep one shape and its variations
CONIFERS = ((1, 6), (1, 6), (1, 6, 11))
SLIM = dict(lime=(0.47, 0.57, 0.18, 24, 66, 18), plane=(0.47, 0.6, 0.19, 24, 60, 30), oak=(0.42, 0.57, 0.22, 14, 56, 30), maple=(0.45, 0.59, 0.17, 30, 64, 24),
            birch=(0.42, 0.58, 0.155, 38, 64, -22), chestnut=(0.43, 0.54, 0.2, 6, 58, 34), beech=(0.41, 0.55, 0.185, 26, 62, 20), fruit=(0.36, 0.6, 0.2, 40, 66, 18), pine=(0.5, 0.68, 0.15, 6, 50, 18), spruce=(0.1, 0.14, 0.15, -20, 34, 20))
SKELETONS = json.loads((Path(__file__).parent / 'skeletons.json').read_text())
MANY = (120, 200, 300)  # branches of a tree of each size, before the triangles run out
# grown by crown.py: branches in all, triangles of wood at the three levels, cards at the near level; a street tree has a smaller crown
RULED = tuple(HABIT)
MANY2, SLIM2 = (900, 2000, 3600), (800, 1700, 2600)
WOODS2, NEAR2 = ((7000, 13500, 20000), (1300, 1650, 1800), (240, 290, 310)), (800, 1500, 2200)
# below high quality no wood thinner than a pixel is drawn: whole branches are pictures there. Triangles in all, and such cards at each level
WHOLE, MEDIUM2 = ((300, 520, 800), (430, 530, 580), (110, 130, 140)), 13900
FINE = (420, 800, 1100)  # and so many of the fine sprays of high quality stay there

# rings on the lower trunk of a large tree, metres above ground
FOOT = (-0.8, -0.12, 0.0, 0.07, 0.16, 0.28, 0.45, 0.68, 0.98, 1.32, 1.7, 2.15, 2.65, 3.2)


def unit(v): return v / max(1e-9, float(np.linalg.norm(v)))
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def bends(p, ls, a, b, n):
    """Where a line is drawn with n straight pieces from a to b (metres along it): at its strongest bends."""
    at = [a, b]; free = [x for x in ls if a + 0.04 * (b - a) < x < b - 0.04 * (b - a)]; on = lambda x: np.array([np.interp(x, ls, p[:, k]) for k in range(3)])
    while len(at) < n + 1:
        if not free: k = int(np.argmax(np.diff(at))); at.insert(k + 1, (at[k] + at[k + 1]) / 2); continue
        P = [on(x) for x in at]
        off = [float(np.linalg.norm(on(x) - np.array([np.interp(x, at, [q[k] for q in P]) for k in range(3)]))) for x in free]
        at = sorted(at + [free.pop(int(np.argmax(off)))])
    return np.array(at)


class Noise:
    """Smooth noise on a sphere of directions and heights: a few random waves."""
    def __init__(self, R, n=9, f=2.2): self.k = R.normal(0, f, (n, 3)); self.p = R.uniform(0, 6.283, n)
    def __call__(self, *v): return float(np.sin(self.k @ np.array(v) + self.p).mean() * 2.2)


class Branch:
    __slots__ = ('p', 'order', 'parent', 'at', 'r', 'phase', 'kids', 'lead', 'load')
    def __init__(self, p, order, parent, at, phase):
        self.p, self.order, self.parent, self.at, self.phase, self.kids, self.lead = p, order, parent, at, phase, [], False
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
        self.shape = list(SHAPES)[(seed - 1) % 5]; self.other = (seed - 1) // 5; h = self.habit = SHAPES[self.shape]
        self.H = s['h'][size] * h['tall'] * R.uniform(0.98, 1.02)
        self.branches = []; self.ruled = name in RULED
        self.grow(); self.form()
        self.woods = [self.wood(0), self.wood(1), self.wood(2)]; self.cards()

    def envelope(self, y, x=0.0, z=0.0):
        """How wide the crown is at a height and in a direction: as in the picture to both sides, half-way between them in depth."""
        t = np.clip(y / self.H, 0, 1) * (len(self.sides[0]) - 1); l, r = (float(np.interp(t, np.arange(len(q)), q)) for q in self.sides)
        a = math.atan2(z, x); c = math.cos(a); return max(0.0, (r if c > 0 else l) * c * c + (l + r) / 2 * (1 - c * c)) * self.H

    def reach(self, p, d):
        """How far one can go from p along d inside the crown."""
        l, step = 0.0, self.H / 60
        while l < self.H:
            q = p + d * (l + step)
            if math.hypot(q[0], q[2]) > self.envelope(q[1], q[0], q[2]): break
            l += step
        return l

    def curve(self, p, d, along, length, steps):
        """A side branch: swings round into the direction of its bough, wanders and turns as that does, and its end rises or hangs."""
        s, R = self.s, self.R; d = unit(d); pts = [p]; a, b = R.uniform(0, 6.283, 2); way = math.radians(s['way']) * 1.5; sign = R.choice([-1, 1])
        for i in range(steps):
            q = (i + 0.5) / steps; e = unit(d * (1 - s['sweep'] * q) + along * s['sweep'] * q + UP * s['tip'] * q ** 1.4)
            u = unit(np.cross(e, UP) + 1e-6); w = np.cross(u, e); z = sign * (-1) ** i * math.radians(s['kink']) * R.uniform(0.3, 1.3) * (i > 0)
            e = unit(e + u * (way * (math.sin(4.2 * q + a) - math.sin(a)) + z) + w * (0.7 * way * (math.sin(3.6 * q + b) - math.sin(b)) + z * R.uniform(-0.5, 0.5)))
            pts.append(pts[-1] + e * length / steps)
        return np.array(pts)

    def side(self, d, angle, roll):
        s = np.cross(d, UP); s = unit(s) if np.linalg.norm(s) > 0.05 else np.array([1.0, 0, 0]); b = np.cross(s, d)
        return unit(d * math.cos(angle) + (s * math.cos(roll) + b * math.sin(roll)) * math.sin(angle))

    def grow(self):
        """The skeleton of the picture gets its depth; what a picture from one side cannot show - boughs towards the eye and away
        from it - are boughs of the same tree turned about the trunk. Last come small side branches where the picture has too few."""
        if self.ruled: return crown(self, Branch, SLIM[self.name], (SLIM2 if self.shape == 'slim' else MANY2)[self.size])
        if self.shape == 'slim': return self.slender()
        s, R, H = self.s, self.R, self.H; bones = SKELETONS[f'{self.name}_{self.shape}']; V = np.random.default_rng([sum(map(ord, self.name)), 31, self.other]) if self.other else None
        flip = -1 if V is not None and V.random() < 0.5 else 1
        self.sides = (np.array(bones['left']), np.array(bones['right']))[::flip]; self.rad = 0.5 * H * float(self.sides[0].max() + self.sides[1].max())
        T = np.array(bones['lines'][0][2]); T = T[:int(np.argmax(T[:, 1])) + 1]; T[:, 1] = np.maximum.accumulate(T[:, 1]) + np.arange(len(T)) * 1e-5; T[:, 0] *= flip
        n = 26 if self.size == 2 else 18; ys = np.linspace(0, T[-1, 1], n); x0 = float(np.interp(0.0, T[:, 1], T[:, 0]))
        tx = lambda y: np.interp(y, T[:, 1], T[:, 0]) - x0; wave = np.zeros((2, 2)); lean = 1.0
        if V is not None: wave = V.normal(0, 0.011, (2, 2)); lean = V.uniform(0.6, 1.25)
        ph = R.uniform(0, 6.283, (2, 2)); deep = R.normal(0, 0.006, 2)
        def middle(y):  # of the trunk, in parts of the height; in depth the picture says nothing
            soft = smooth(0.03, 0.3, y); return np.array([tx(y) * lean + soft * sum(wave[0, k] * math.sin((5 + 5 * k) * y + ph[0, k]) for k in (0, 1)), y, soft * sum((wave[1, k] + deep[k]) * math.sin((5 + 5 * k) * y + ph[1, k]) for k in (0, 1))])
        girth = float(np.interp(0.09, T[:, 1], T[:, 2])); fit = (s['trunk'] / 22 / girth) ** 0.5  # half-way from the picture's girth to the usual one of the kind
        size = lambda q: q * H * fit * (0.78, 0.9, 1.0)[self.size]  # young trees are slimmer
        trunk = Branch(np.array([middle(y) * H for y in ys]), 0, None, 0, 0.0); self.branches.append(trunk)
        trunk.r = np.maximum(size(np.interp(np.maximum(ys, 0.075), T[:, 1], T[:, 2])) * np.clip((ys[-1] - ys) / 0.12, 0.05, 1) ** 0.5, 0.006); trunk.r = np.minimum(np.minimum.accumulate(trunk.r), trunk.r[0] * np.clip(1.06 - 1.02 * (ys / ys[-1]) ** 0.85, 0.03, 1))  # among twigs the picture shows it too thick
        trunk.r *= min(1.0, 1.3 * s['trunk'] * H / 22 / float(np.interp(1.3, trunk.p[:, 1], trunk.r)))  # an old one is stout, not a tower
        kids = {}
        for k, l in enumerate(bones['lines']): kids.setdefault(l[0], []).append(k)
        def place(k, parent, home, turn, order_):
            """Line k of the picture and all it carries. home: its joint in the picture and in the tree; turn: about the upright axis and its size."""
            _, joint, pts = bones['lines'][k]; Q = np.array(pts); Q[:, 0] *= flip; D = Q[:, :2] - Q[0, :2]; way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q[:, :2], axis=0), axis=1))]); long = way[-1]
            stem = np.array(bones['lines'][bones['lines'][k][0]][2]); inside = float(stem[np.argmin(np.linalg.norm(stem[:, :2] - np.array(joint), axis=1)), 2])
            Q[:, 2] = np.minimum(Q[:, 2], float(np.interp(1.8 * inside + 0.004, way, Q[:, 2])))  # the first stretch still lies in the stem and says nothing about the bough
            rise = float(Q[-1, 1] - Q[0, 1]); big = parent is trunk and (rise > 0.6 * long and rise > 0.45 or Q[0, 2] > 0.55 * float(np.interp(joint[1], T[:, 1], T[:, 2])) and long > 0.3)  # a stem of its own
            az, scale = turn
            if parent.order == 0 or parent.lead:  # the picture shows all boughs as if they lay in one plane; the lesser ones may point anywhere
                az = 0.0 if big or long > 0.24 else R.normal(0, 1.2)
            a = R.uniform(0, 6.283); f = R.uniform(2.5, 5) / max(long, 0.05)
            lean_ = R.normal(0, 0.12) if big else R.uniform(0.2, 0.9) * R.choice([-1, 1]) if order_ == 1 else R.normal(0, 0.8)
            if V is not None:
                w = V.normal(0, 0.05 if big else 0.16); D = D @ np.array([[math.cos(w), math.sin(w)], [-math.sin(w), math.cos(w)]]); scale = scale * V.uniform(0.85, 1.15)
                D = D + np.outer(np.sin(way * f + a) - math.sin(a), V.normal(0, 0.035, 2)) * long
            z = lean_ * np.abs(D[:, 0]) + (np.sin(way * f + a) - math.sin(a)) * 0.05 * long
            X = np.stack([D[:, 0] * math.cos(az) - z * math.sin(az), D[:, 1], D[:, 0] * math.sin(az) + z * math.cos(az)], 1) * scale * H
            t = float(np.clip(home, 0, 0.93)); p0, _ = parent.point(t); P = p0 + X; P[1:, 1] = P[1:, 1] if big or p0[1] < self.base * 0.72 else np.maximum(P[1:, 1], self.base * 0.72)
            run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); most = (1.3 if big else 0.42) * H
            if run[-1] > most:
                e = max(2, int(np.searchsorted(run, most))); P, Q, way = P[:e], Q[:e], way[:e]; long = way[-1]
            if len(P) < 4: q = np.linspace(0, 1, 4); w = way / max(long, 1e-9); P = np.stack([np.interp(q, w, P[:, i]) for i in range(3)], 1); rr = np.interp(q, w, Q[:, 2])
            else: q, rr = way / max(long, 1e-9), Q[:, 2]
            b = Branch(P, order_, parent, t, R.random()); L = b.length; pr = float(np.interp(t, np.linspace(0, 1, len(parent.r)), parent.r))
            r = np.maximum(size(rr - 0.0005), 0.004); r[0] = max(r[0], 0.6 * float(np.interp(home, np.linspace(0, 1, len(parent.r)), parent.r))) if big else r[0]; r = np.maximum(r, r[0] * (0.8 if big else 0.62) * (1 - q) ** 0.8)  # where a line jumps to a thinner neighbour the bough goes on
            r = np.minimum(r, r[0] * (1.06 - 0.92 * q)) if big else np.minimum(r, 0.006 + L / 42)
            b.r = np.maximum(r * min(1.0, pr * (0.93 if big else 0.8) / r[0]) * np.clip((1 - q) * 3.5, 0.3, 1) ** 0.7, 0.0035); b.lead = big; self.branches.append(b)
            for c in kids.get(k, []):
                if way[-1] < 1e-6: break
                if V is not None and V.random() < 0.1 and len(bones['lines'][c][2]) < 8: continue
                jc = np.array(bones['lines'][c][1]) * (flip, 1); fine = np.linspace(0, long, 200); d = np.hypot(np.interp(fine, way, Q[:, 0]) - jc[0], np.interp(fine, way, Q[:, 1]) - jc[1]); at = int(np.argmin(d)) / 199
                small = len(bones['lines'][c][2]) < 4 or bones['lines'][c][2][0][2] < 0.0035
                place(c, b, at + (V.normal(0, 0.04) if V is not None else 0), (az, scale), 2 if small or order_ == 2 else 1)
            return b
        ends = [bones['lines'][k][1][1] for k in kids.get(0, []) if len(bones['lines'][k][2]) > 3 and bones['lines'][k][1][1] > 0.1]; self.base = float(np.percentile(ends, 8)) * H if ends else 0.25 * H
        top = trunk.p[-1, 1] / H
        for k in kids.get(0, []):
            y = bones['lines'][k][1][1]
            if V is not None: y = float(np.clip(y + V.normal(0, 0.012), 0.02, 0.98 * top))
            place(k, trunk, float(np.interp(y, ys, np.linspace(0, 1, n))), (0.0, 1.0), 1 if bones['lines'][k][2][0][2] > 0.0034 and len(bones['lines'][k][2]) > 3 else 2)
        # the same boughs again, turned towards the eye and away from it
        stems = [b for b in self.branches if b is trunk or b.lead]; again = [(b, c) for b in stems for c in b.kids if not c.lead and c.order == 1 and c.length > 0.1 * H]
        for b, c in again:
            side = R.choice([-1, 1])
            for turn, chance in ((side, 5 * c.length / H), (-side, 4 * c.length / H - 0.5)):
                if R.random() < chance: self.copy(c, b, float(np.clip(c.at + R.normal(0, 0.05), 0.12, 0.97)), turn * R.uniform(1.1, 2.0), R.uniform(0.72, 1.0))
        self.more(MANY[self.size] - len(self.branches)); self.fork = min([b.p[0, 1] for b in self.branches if b.lead] + [0.75 * H])

    def slender(self):
        """A street tree: one leader up to the tip, boughs all round it that rise, longest low in the crown."""
        s, R, H = self.s, self.R, self.H; low, full, wide, a0, a1, turn = SLIM[self.name]; self.base = low * H; self.rad = wide * H * 1.05
        out = [0.0 if y < low - 0.06 else wide * (max(0.0, (y - low + 0.06) / (full - low + 0.06)) ** 0.5 if y < full else 1.04 * max(0.0, 1 - ((y - full) / (1.0 - full)) ** 1.35) + 0.012) for y in np.arange(0, 1.0001, 0.04)]
        self.sides = (np.array(out) * R.uniform(0.92, 1.05), np.array(out) * R.uniform(0.92, 1.05)); n = 22; ys = np.linspace(0, 0.985, n); ph = R.uniform(0, 6.283, 4); w = R.normal(0, 0.0032, 4)
        P = np.stack([sum(w[k] * np.sin((6 + 9 * k) * ys + ph[k]) - w[k] * math.sin(ph[k]) for k in (0, 1)), ys, sum(w[k + 2] * np.sin((6 + 9 * k) * ys + ph[k + 2]) - w[k + 2] * math.sin(ph[k + 2]) for k in (0, 1))], 1) * H
        trunk = Branch(P, 0, None, 0, 0.0); r0 = 0.0105 * H * (s['trunk'] / 0.3) ** 0.5; trunk.r = np.maximum(r0 * np.interp(ys, [0, 0.1, low, 0.75, 1], [1.05, 1, 0.8, 0.36, 0.05]), 0.006); self.branches.append(trunk)
        many = (22, 30, 36)[self.size]; az = R.uniform(0, 6.283)
        for i in range(many):
            q = (i + R.uniform(-0.3, 0.3)) / many; y = float(np.clip(low + (0.95 - low) * max(q, 0) ** 1.12, low - 0.01, 0.95)); az += 2.4 + R.normal(0, 0.3); t = y / 0.985; p, _ = trunk.point(t)
            f = (y - low) / (1 - low); up = a0 + (a1 - a0) * min(1, f * 1.15) + R.normal(0, 5); d = np.array([math.cos(az), 0, -math.sin(az)]); side = np.array([d[2], 0, -d[0]])
            def way(L, steps=8):
                X = [p]; phase = ph[0] + i * 1.7
                for k in range(steps):
                    u = (k + 0.5) / steps; e = math.radians(up + turn * u ** 1.2 + s['kink'] * 0.7 * (-1) ** (k + i) * (k > 0)); v = math.radians(s['way']) * math.sin(4 * u + phase) * 1.2
                    X.append(X[-1] + unit(d * math.cos(e) + UP * math.sin(e) + side * v) * L / steps)
                return np.array(X)
            L = 0.12 * H; goal = self.envelope(min(y + 0.08, 0.97) * H, d[0], d[2]) * R.uniform(0.82, 1.08)
            if self.other: goal *= R.uniform(0.78, 1.1)
            for _ in range(4): e = way(L)[-1] - p; L *= min(2.5, goal / max(0.05, math.hypot(e[0], e[2])))
            X = way(min(L, (0.99 * H - p[1]) * 1.15 + 0.02 * H, 0.42 * H)); b = Branch(X, 1, trunk, t, R.random()); pr = float(np.interp(t, np.linspace(0, 1, n), trunk.r))
            b.r = np.maximum(min(0.55 * pr, 0.007 + b.length / 75) * np.linspace(1, 0.3, len(X)), 0.0035); self.branches.append(b)
        self.more((90, 130, 170)[self.size] - many); self.fork = 0.75 * H

    def copy(self, c, parent, t, turn, scale):
        """A bough with all it carries once more, elsewhere on its stem."""
        co, si = math.cos(turn), math.sin(turn); p0 = parent.point(t)[0]; X = (c.p - c.p[0]) * scale
        b = Branch(p0 + np.stack([X[:, 0] * co - X[:, 2] * si, X[:, 1], X[:, 0] * si + X[:, 2] * co], 1), c.order, parent, t, self.R.random()); b.r = np.maximum(c.r * scale, 0.0035)
        pr = float(np.interp(t, np.linspace(0, 1, len(parent.r)), parent.r)); b.r = b.r * min(1.0, 0.8 * pr / b.r[0]); self.branches.append(b)
        for k in list(c.kids): self.copy(k, b, k.at, turn, scale)

    def more(self, n):
        """Small side branches where there is most room for them."""
        s, R = self.s, self.R
        for _ in range(max(0, n)):
            room = [b.length / (1 + len(b.kids)) * (0.3 if b.order == 0 else 1.0 if b.order < 3 else 0) for b in self.branches]; b = self.branches[int(np.argmax(np.array(room) * R.uniform(0.7, 1, len(room))))]
            free = [q for q in R.uniform(0.3 if b.order else 0.55, 0.95, 6)]; t = max(free, key=lambda q: min([abs(q - c.at) for c in b.kids] + [1])); p, d = b.point(t)
            e = self.side(d, math.radians(s['a2'] * R.uniform(0.75, 1.25)), R.uniform(0, 6.283)); L = min(0.12 * b.length + self.reach(p, e), b.length * 0.5 * (1.15 - 0.7 * t)) * R.uniform(0.75, 1.15); L = min(max(L, 0.3 * s['spray']), 0.16 * self.H)
            c = Branch(self.curve(p, e, d, L, 5), min(3, max(2, b.order + 1)), b, t, R.random()); c.p[:, 1] = np.maximum(c.p[:, 1], min(p[1], self.base * 0.8)); pr = float(np.interp(t, np.linspace(0, 1, len(b.r)), b.r))
            c.r = np.linspace(1, 0.4, len(c.p)) * min(0.65 * pr, 0.005 + L / 95); self.branches.append(c)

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
        k = int(M.integers(4, 6)); at = (np.arange(k) + M.uniform(-0.32, 0.32, k)) / k * 2 * math.pi + M.uniform(0, 6)
        self.roots = [(a, M.uniform(0.6, 1.2), M.uniform(0.2, 0.34)) for a in at]
        self.flutes = [(n, M.uniform(0, 6.283), M.normal(0, 0.12), s['flute'] * w * M.uniform(0.7, 1.3)) for n, w in ((2, 0.8), (3, 0.7), (5, 0.55), (8, 0.3))]
        self.lumps = Noise(M, f=1.6); self.rough = Noise(M, n=14, f=9)
        self.burrs = []; old = (0.35, 0.7, 1.0)[size]
        for _ in range(16 if h['hollow'] else 4):  # an old one is covered with them
            if M.random() < (max(0.75, s['burr']) if h['hollow'] else 0.3 * s['burr']) * old: self.burrs.append((M.uniform(0, 6.283), M.uniform(0.15, 0.85) * self.low, M.uniform(0.32, 0.6) * self.girth, M.uniform(0.2, 0.4) * self.girth))
        # where boughs were cut: healed over, or gone soft and hollow
        self.marks = []; z = 0.35 + 0.65 * min(1, self.girth / 0.3); turn = M.uniform(0, 6.283); most = self.low * 0.98
        n = 1 if h['hollow'] and size else int(size == 2 and self.shape != 'slim' and M.random() < 0.25)  # rare, and never on young wood: many of them read as bullet holes
        for i in range(n): self.marks.append(('scar', turn + i * 2.3 + M.normal(0, 0.3), most * (0.36 + 0.6 * (i + M.uniform(0.1, 0.9)) / n), M.uniform(0.055, 0.1) * z, M.uniform(1.0, 1.5)))
        self.stubs = [(turn + 5.2, most * M.uniform(0.55, 0.92), M.uniform(0.03, 0.055) * z, M.uniform(0.22, 0.5) * z)] if h['stub'] and self.shape == 'old' and size else []

    def around(self, a, y, main=True):
        """Radius of the trunk in direction a (cos a, -sin a) at height y, without the ridges of its bark. Arrays go in and out."""
        b = self.branches[0] if main else self.twin; r = np.interp(np.maximum(y, 0), b.p[:, 1], b.r); g = self.girth; up = np.maximum(y, 0)
        f = 1 + sum(w * np.sin(n * a + p + t * y * 3) for n, p, t, w in self.flutes) * (0.4 + 0.6 * np.exp(-up / (9 * g)))
        if not main: return r * f
        away = lambda c: (a - c + math.pi) % (2 * math.pi) - math.pi
        # roots run out into the ground, and on under it: on a slope the lower side shows more of them
        big = {'slim': 0.6, 'old': 1.3}.get(self.shape, 1.1); low = np.maximum(y, -0.7 * g)
        f = f + (0.05 if self.shape == 'old' else 0.14) * np.exp(-up / (3.6 * g)) + np.exp(-low / ((0.6 if self.shape == 'old' else 1.1) * g)) * (0.05 + big * sum(q * np.exp(-((away(c + 0.25 * y) / w) ** 2)) for c, q, w in self.roots))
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
        foot = np.array(FOOT) * scale; foot[0] = -0.8; g = self.girth; y1 = foot[-1]
        many = ((24, 32, 32 if self.name == 'birch' else 48)[size], 20 if self.shape == 'old' else 14, 5)[level]
        if main and level == 0: parts = [(foot, many), (np.linspace(y1, 0.52 * H, 3 + 3 * size)[1:], many // 2), (np.linspace(0.52 * H, top, 5 + size)[1:], many // 4)]
        elif main and level == 1: parts = [(np.array([-0.8, 0.0, 0.25, 0.7, 1.2, 1.6, 2.0, 2.4, 2.8, 3.2] if self.shape == 'old' else [-0.8, 0.0, 0.25, 0.7, 1.9]) * scale, many), (np.linspace((3.2 if self.shape == 'old' else 1.9) * scale, top, 8)[1:], many // 2)]
        elif main: parts = [(np.array([-0.7, 0.4, 0.4 * H, 0.7 * H, top]), many)]
        else: y0 = self.twin.p[0, 1]; parts = [(np.concatenate([[y0 - 0.3, y0 + 0.02 * H], np.linspace(y0 + 0.06 * H, 0.5 * H, 4 if level == 0 else 2)]), (12, 7, 3)[level]), (np.linspace(0.5 * H, top, (6, 4, 3)[level])[1:], (6, 7, 3)[level])]
        tiles = max(1, round(2 * math.pi * g / s['rep'])); metre = 2 * math.pi * g / tiles; slim = (0, 0.012, 0.012)[level]
        depth = s['ridge'] * (0.45 if self.name == 'birch' else 1.0) * min(1.25, max(0.0, (g - 0.05) / 0.24)) if level == 0 and main else 0.0; old = None; line = []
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
            if main and ys[0] < -0.5: P[0] = P[0] * (0.68, 1, 0.68)  # deep down the roots turn under: beside a wall or a stream none looks out
            along = np.gradient(P, axis=0); round_ = np.roll(P, -1, 1) - np.roll(P, 1, 1); N = np.cross(round_, along); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
            shade = 0.74 + 0.26 * self.light(P.reshape(-1, 3)).reshape(A.shape); soil = 0.5 + 0.5 * smooth(-0.05, 0.8, Y) if main else 1.0
            c = np.ones(3) * (shade * soil * (1 - 0.36 * pit))[..., None]
            if main:  # between two roots little light comes in
                crest = sum(w * np.exp(-(((A - a0 - 0.25 * Y + math.pi) % (2 * math.pi) - math.pi) / wd) ** 2) for a0, w, wd in self.roots); c = c * (1 - 0.4 * np.clip(1 - crest * 1.6, 0, 1) * smooth(0.55, 0.0, Y))[..., None]
            if self.name == 'birch' and main:  # an old birch is black and cracked at its foot, in blots that thin out upwards
                blot = np.array([[self.rough(math.cos(a) * 0.45, y * 0.55, math.sin(a) * 0.45) for a in A[r]] for r, y in enumerate(ys)]); up = Y / (0.9, 1.5, 2.3)[size]
                c = c * (1 - 0.86 * smooth(-0.25, 0.35, 0.95 + 0.55 * blot - 1.5 * up))[..., None]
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
        cols = 12; ridge = lambda y: self.s['ridge'] * float(smooth(3.4, 2.2, y)) if level == 0 else 0.0
        for kind, a, y, R, tall in self.marks:
            if level: continue
            rings = [(0.4, 0.06 * R, 1.0), (0.62, 0.05 * R, 0.95), (0.86, 0.12 * R, 1.1), (1.12, 0.09 * R, 1.08), (1.5, -0.015, 0.95)]  # healed over: a shallow dish with a rim, in the colour of the bark
            if self.name in ('plane', 'birch'): rings = [(f, h, light * 0.72) for f, h, light in rings]  # callus is grey, not as pale as this bark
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
        end = self.shaded(m, np.vstack([last, p0 + d * L * 0.66]), np.repeat(d[None], len(last) + 1, 0), np.r_[np.arange(cols + 1) * 0.02, 0.1], np.zeros(cols + 2), np.vstack([np.ones((cols + 1, 3)) * 0.62, np.ones((1, 3)) * 0.5]))
        for k in range(cols): m.tri(end[k + 1], end[k], end[-1])

    # -- wood -----------------------------------------------------------------------------------------------------------
    def wood(self, level):
        """Trunk, then boughs, then branches, thickest first, as long as the triangles last. `drawn` says which ones made it."""
        m = Mesh(); limit = (WOOD0[self.size], WOOD1[self.size], WOOD2)[level]; self.drawn = getattr(self, 'drawn', []); drawn = []; self.drawn.append(drawn)
        self.lines = getattr(self, 'lines', []); lines = {}; self.lines.append(lines)  # each piece as it is drawn: places and radii
        lines[self.branches[0]] = self.stem(m, level)
        if level < 2: self.wounds(m, level)
        if self.ruled: return self.net(m, level, lines, drawn)
        for b in sorted((b for b in self.branches if b.order), key=lambda b: (not b.lead, b.order, -b.r[0] * b.length ** 0.5) if level else (not b.lead, b.order - (b.order == 2 and b.length > 0.1 * self.H), -b.r[0] * b.length ** 0.5)):
            r = b.r[0]; thick = r > (0.05 if self.size == 2 else 0.035)
            if level == 0: sides, keep = (9 if r > 0.2 else 7, 12) if b.lead else {1: (6 if r > 0.13 else 5 if r > 0.075 else 4 if r > 0.04 else 3, 8 if r > 0.07 else 6 if b.length > 0.14 * self.H else 4), 2: (3, 4 if r > 0.016 else 3), 3: (3, 2 if r > 0.007 else 1)}[b.order]
            elif level == 1:
                if b.order == 3: continue
                sides, keep = (5, 7) if b.lead else {1: (3, 4), 2: (3, 1)}[b.order]
            else:
                if b.order >= 2: continue
                sides, keep = 3, 4 if b.lead else 2
            if b.parent not in lines or m.triangles + sides * (2 * keep - 1 + (6 if level == 0 and b.order == 1 else 0)) > limit: continue  # nothing grows from a branch that is not there
            lines[b] = self.limb(m, b, sides, keep, level, lines[b.parent]); drawn.append(b)
        return m

    def net(self, m, level, lines, drawn):
        """The boughs and all they carry, thickest first: a lower quality draws the first part of the list only (`cuts`)."""
        limit = WOODS2[level][self.size]; least = (0.0, 0.0072, 0.02)[level]; room = MEDIUM2 - 2 * (WHOLE[0][self.size] + FINE[self.size])
        for b in sorted(self.branches[1:], key=lambda b: (not b.lead, -b.r[0])):
            r, L = float(b.r[0]), b.length
            if r < least and not b.lead or b.parent not in lines: continue
            if level == 0: sides = 9 if r > 0.2 else 7 if r > 0.08 else 5 if r > 0.035 else 4 if r > 0.022 else 3; keep = 12 if b.lead else int(np.clip(round(L / (0.5 if r > 0.035 else 0.65)), 2, 11)) if r > 0.018 else 2 if L > 0.55 else 1
            elif level == 1: sides = 5 if r > 0.13 else 3; keep = 6 if b.lead else int(np.clip(round(L / (1.1 if self.shape == 'old' else 1.5)), 2, 6 if self.shape == 'old' else 5)) if r > 0.07 else 2 if L > 0.8 else 1
            else: sides = 3; keep = 4 if b.lead else 2 if L > 0.15 * self.H else 1
            if m.triangles + sides * (2 * keep + (5 if level == 0 and r > 0.03 else 1 if r > 0.03 else -1)) > limit: break
            lines[b] = self.limb(m, b, sides, keep, level, lines[b.parent]); drawn.append(b)
            if level == 0 and m.triangles <= room and r > 0.0105: self.medium, self.cut = len(drawn), m.triangles
        return m

    def limb(self, m, b, sides, keep, level, parent):
        """A bough or branch: it starts inside its parent as that is drawn (`parent`: places, radii, sides), an oval collar where it leaves its parent, not quite round, thinner by fits and starts, a pointed end."""
        Q, Qr, Qn = parent; cut = np.diff(Q, axis=0); f = np.clip(((b.p[0] - Q[:-1]) * cut).sum(1) / np.maximum((cut**2).sum(1), 1e-12), 0, 1); foot = Q[:-1] + cut * f[:, None]
        k = int(np.argmin(np.linalg.norm(foot - b.p[0], axis=1))); q0, t0 = foot[k], unit(cut[k]); r1 = float(Qr[k] * (1 - f[k]) + Qr[k + 1] * f[k]) * math.cos(math.pi / Qn); r1 = max(r1, 0.003)
        go = np.linspace(1, 0, len(b.p))[:, None]; b_p = b.p + (q0 - b.p[0]) * go  # moved onto it, less and less towards the tip
        s, p, r = self.s, b_p, np.maximum(b.r, ((0.0045, 0.0175, 0.032) if self.ruled else (0.0075, 0.018, 0.034))[level] * np.linspace(1, 0.8 if self.ruled else 0.65, len(b.r)))  # thinner than a pixel it would break into dots
        ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        if self.ruled and level: n = max(2, int(math.ceil(0.72 * (len(p) - 1))) + 1); p, r, ls = p[:n], r[:n], ls[:n]  # its thin end is on the picture of its twigs
        at = bends(p, ls, 0, ls[-1], keep); collar = {}
        if (b.r[0] > 0.03 or b.lead if self.ruled else b.order == 1) and level < 2:
            lean = max(0.35, math.sqrt(max(0.0, 1 - float(unit(p[1] - p[0]) @ t0) ** 2)))
            hidden = min(0.4 * ls[-1], r1 / lean); first = 0.6 if b.parent.order == 0 else 0.0; r0 = float(r[0])
            rings = [(hidden * first, 2.0), (hidden + 0.5 * r0, 1.42), (hidden + 2.2 * r0, 1.12)] if level == 0 else [(hidden * first, 1.5)]
            at = np.concatenate([[q[0] for q in rings], bends(p, ls, rings[-1][0], ls[-1], keep)[1:]]); collar = {i: q[1] for i, q in enumerate(rings)}; axis = t0
        P = np.stack([np.interp(at, ls, p[:, k]) for k in range(3)], 1); r = np.interp(at, ls, r); n = len(P)
        rr = np.random.default_rng([int(b.phase * 1e6)]); u0, v = rr.random(), rr.random(); ph = rr.uniform(0, 6.283, 2)
        # younger wood has finer bark; a thin branch shows a narrow strip of the picture, there and back again: no seam
        fine = s['rep'] * min(1.0, max(0.3, float(r[0]) / self.girth)); wide = min(1.0, max(0.1, math.pi * float(r[0]) / fine))
        half = (sides + 1) // 2; across = [k / half if k <= half else (sides - k) / (sides - half) for k in range(sides + 1)]  # no side without its share, also when they are odd in number
        if r[0] > 0.1 and sides > 5: across = [k / sides * max(1, round(2 * math.pi * float(r[0]) / fine)) / wide for k in range(sides + 1)]  # thick wood: whole pictures all round
        T = np.gradient(P, axis=0); ref = None; old = None; sway = self.sway(P); lit = self.light(P)
        for i in range(n):
            t = unit(T[i]); ref = np.cross(t, [1.0, 0, 0] if abs(t[1]) > 0.8 else UP) if ref is None else ref - t * (ref @ t); ref = unit(ref); bi = np.cross(t, ref)
            thin = float(smooth(0.07 if self.size else 0.045, 0.015, r[i])); shade = (0.74 + 0.26 * lit[i]) * ((0.92 if b.lead else 0.72) if i == 0 and collar else 1)
            col = np.clip((np.ones(3) * (1 - thin) + np.array(s['wood']) * thin) * shade, 0, 1)
            if i == n - 1:  # the end runs out in a point
                tip = m.vert(P[i] + t * r[i], t, u0, v + at[i] / fine, col, (sway[i], 0, b.phase))
                for k in range(sides): m.tri(old[k], tip, old[k + 1])
                break
            ring = []
            for k in range(sides + 1):
                if k == sides and across[k] == across[0]: ring.append(ring[0]); break
                a = k % sides / sides * 2 * math.pi; e = ref * math.cos(a) + bi * math.sin(a); q = r[i] * (1 + (collar.get(i, 1.0) - 1) * (1 - 0.85 * min(1.0, r[0] / r1)))
                if sides > 4: q *= 1 + 0.08 * math.sin(2 * a + ph[0]) + 0.06 * math.sin(3 * a + ph[1] + at[i] * 1.7)
                x = e * q
                if i in collar and i < 2: x = x + axis * float(x @ axis) * (0.55, 0.25)[i] * (1.3 if x @ axis < 0 else 0.8)
                if i == 0:  # the open end stays under the parent's bark all round
                    o = P[0] + x - q0; o = o - t0 * float(o @ t0); far = float(np.linalg.norm(o)); x = x - o * (1 - min(1.0, 0.55 * r1 / max(far, 1e-9))); along = float((P[0] + x - q0) @ t0); x = x - t0 * (along - float(np.clip(along, -0.4 * r1, 0.4 * r1)))
                ring.append(m.vert(P[i] + x, e, u0 + wide * across[k], v + at[i] / fine, col, (sway[i], 0, b.phase)))
            if old: self.band(m, old, ring)
            old = ring
        P[-1] = P[-1] + unit(T[-1]) * r[-1]; r[-1] = 0; return P, r, sides  # it ends in a point

    # -- cards ----------------------------------------------------------------------------------------------------------
    def cards(self):
        """Sprays at the ends of the wood. Each: foot, direction, side, size, tile, phase, hue."""
        s, R = self.s, self.R
        if self.ruled: return self.sprays()
        size0 = s['spray'] * (0.72, 0.88, 1.0)[self.size]; want = CARDS0[self.size]
        slim = self.shape == 'slim'; want = int(want * (0.38 if self.name == 'birch' else 0.62)) if slim else want  # a third of the crown, and as airy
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
            e = unit(d + R.normal(0, 0.2, 3)) if end else self.side(d, math.radians(s['a2'] * R.uniform(0.4, 0.95)), R.uniform(0, 6.283))  # the spray goes on where the bough was going
            e = unit(e + UP * (0.12 if s['hang'] <= 0 else -s['hang'] * R.uniform(1.0, 6.0) if s['hang'] > 0.1 else 0.03) + 0.3 * self.outward(p))
            if s['hang'] < 0: e = unit(e + UP * 0.25 * R.random())
            w = np.cross(e, R.normal(0, 1, 3)); w = unit(w)
            out.append((p, e, w, size0 * R.uniform(0.72, 1.2) * (1 if b.order > 1 else 0.9) * (1.0 if self.name == 'birch' else 1.12) * (1.75 if not end and R.random() < (0.12 if slim else 0.3) else 1), int(R.integers(5)), b.phase, R.random()))
        self.near = out

    def sprays(self):
        """Small sprays on thin wood only. Each begins where its twig does and runs along it, so that it still sits on a branch when the twig is not drawn."""
        s, R = self.s, self.R; full = NEAR2[self.size] * (0.72 if self.shape == 'slim' else 1); size0 = s['spray'] * 0.6 * (0.88, 0.95, 1.0)[self.size]; out = []; seats = []
        for b in self.drawn[0]:
            n = len(b.kids); thin = b.r < 0.017; free = float(np.argmax(thin)) / (len(thin) - 1) if thin.any() else 1.0
            if free > 0.9: continue
            if n < 2: seats += [(0, b, 0.12), (1, b, 0.6)]
            else: seats += [(0, b, max(free, 0.72))] + [(2, b, q) for q in R.uniform(free, 0.95, max(1, int(b.length / 0.45)))]
        seats = sorted(seats, key=lambda q: q[0] + R.random() * 0.9)[:int(full)]
        for k, b, t in seats:
            p, d = self.on(0, b, t); q, _ = self.on(0, b, min(1.0, t + 0.4)); d = unit(q - p + 1e-6 * d)
            e = unit(d + R.normal(0, 0.16, 3)) if k < 2 else self.side(d, math.radians(s['a2'] * R.uniform(0.5, 1.0)), R.uniform(0, 6.283))
            e = unit(e + 0.14 * self.outward(p) + UP * (0.08 if s['hang'] <= 0.1 else -s['hang'] * R.uniform(1.0, 6.0))); w = unit(np.cross(e, R.normal(0, 1, 3)))
            out.append((p, e, w, size0 * R.uniform(0.8, 1.3), int(R.integers(5)), b.phase, R.random()))
        self.near = [out[i] for i in R.permutation(len(out))]
        self.kept = sum(q[3] ** 2 for q in self.near[:FINE[self.size]]) / sum(q[3] ** 2 for q in self.near)
        self.whole = [self.wholes(0, {self.branches[0], *self.drawn[0][:self.medium]}), self.wholes(1, {self.branches[0], *self.drawn[1]}), self.wholes(2, {self.branches[0], *self.drawn[2]})]

    def wholes(self, level, there):
        """A branch too thin to be drawn at this level is one picture of a whole branch with all it carries, from where it leaves its parent; and every end that is drawn gets one to go on."""
        R = np.random.default_rng([11, level, self.size]); s = self.s; out = []; span = {}
        for b in reversed(self.branches): span[b] = max([b.length] + [b.length * c.at + 0.8 * span[c] for c in b.kids])
        for b in self.branches:
            up = b.parent
            if up and b not in there and (up in there or up.order == 0): t, z, e = float(np.clip(b.at, 0.02, 0.98)), 1.1 * span[b] + 0.12, unit(b.p[-1] - b.p[0]); p, _ = self.on(level, up, t)
            elif b in there and (b.lead or b.order == 0): z = 0.07 * self.H; p, e = self.on(level, b, 0.95)
            elif b in there: z = (0.45 if level == 0 else 0.55) * b.length + 0.3; p, e = self.on(level, b, 0.66 if level == 0 else 0.85)
            else: continue
            e = unit(e + UP * (0.06 if s['hang'] <= 0.1 else -s['hang'] * R.uniform(1.5, 7.0)) + R.normal(0, 0.06, 3)); w = unit(np.cross(e, R.normal(0, 1, 3)))
            out.append((p, e, w, float(z), 5 + int(R.integers(3)), b.phase, R.random()))
        # the largest, all a little larger for those that are left out; the same share of the sky is hidden at every level
        out.sort(key=lambda c: -c[3]); out = out[:WHOLE[level][self.size]]; c = cover(self.name, 'bare'); want = sum(q[3] ** 2 for q in self.near) * c[0] / c[1] * ((1.15 - self.kept) if level == 0 else 1.45) * (0.6 if self.shape == 'slim' else 1)
        k = float(np.clip(math.sqrt(want / sum(q[3] ** 2 for q in out)), 0.7, 1.6)); return [(p, e, w, z * k, *rest) for p, e, w, z, *rest in out]

    def leafy(self, level):
        """In leaf the same cards are larger, each about its foot: a crown in summer is closed. Farther away a fifth less leaf does: these crowns are narrow, and leaf behind leaf costs time. level -1: the sprays of high quality."""
        if not self.ruled: return 1.0
        slim = self.shape == 'slim'; size0 = self.s['spray'] * (0.72, 0.88, 1.0)[self.size]; full = CARDS0[self.size] * size0**2 * ((0.38 if self.name == 'birch' else 0.62) * 1.38 if slim else 1.65); c = cover(self.name, 'leaf')
        full *= CLOSED.get(self.name, c[0]) / c[0]  # a sheet with more leaves on it needs less of it
        if level < 0: return math.sqrt(full / sum(q[3] ** 2 for q in self.near))
        return math.sqrt(full * c[0] / c[1] * (1 - self.kept, 0.71, 0.66)[level] / sum(q[3] ** 2 for q in self.whole[level]))

    def on(self, level, b, t):
        """Place and direction at the share t of a branch as this level draws it."""
        P = self.lines[level][b][0]; ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); x = t * ls[-1]; i = min(int(np.searchsorted(ls, x, 'right')) - 1, len(P) - 2)
        return P[i] + (P[i + 1] - P[i]) * (x - ls[i]) / max(ls[i + 1] - ls[i], 1e-9), unit(P[i + 1] - P[i])

    def foliage(self, level):
        m = Mesh(); R = np.random.default_rng([7, level, self.size])
        if self.ruled: cards = self.whole[level] + (self.near if level == 0 else [])
        elif level == 0: cards = self.near
        else:
            want = round((CARDS1, CARDS2)[level - 1][self.size] * (2.2 if self.ruled else 1)); mids = np.array([c[0] + c[1] * c[3] * 0.5 for c in self.near])
            # an even subset: farthest from those already chosen, in order of a grown spacing
            pick = [int(np.argmax(mids[:, 1]))]; d = np.linalg.norm(mids - mids[pick[0]], axis=1)
            while len(pick) < min(want, len(mids)): i = int(np.argmax(d)); pick.append(i); d = np.minimum(d, np.linalg.norm(mids - mids[i], axis=1))
            both = [cover(self.name, x) for x in ('bare', 'leaf')]; thinner = both[0][0] / both[0][1] if self.ruled else math.sqrt(both[0][0] / both[0][1] * both[1][0] / both[1][1]); s0 = sum(c[3] ** 2 for c in self.near) * thinner
            k = math.sqrt(s0 / (sum(self.near[i][3] ** 2 for i in pick))) * (0.94, 0.9)[level - 1]
            cards = []; wood = np.array([self.on(level, b, t)[0] for b in self.drawn[level] for t in np.linspace(0.15, 1, max(2, min(9, int(b.length / 0.4))) if self.ruled else 9 if b.order == 1 else 4)])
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
    return json.loads((Path(__file__).parent / 'cover.json').read_text())[f"twig_{SPECIES[name]['twigs']}" if season == 'bare' and not SPECIES[name].get('needles') else f"leaf_{SPECIES[name].get('leaves', name)}"]


def main():
    only = ARGS[1].split(',') if len(ARGS) > 1 and not ARGS[1].startswith('-') else list(SPECIES)
    seeds = [int(x) for x in ARGS[2].split(',')] if len(ARGS) > 2 and ARGS[2][0].isdigit() else None
    far = None
    if FAR:
        sys.path.insert(0, str(Path(__file__).parent)); import far as farmod; far = farmod.Studio(TEX, WORK / 'far')
    for name in only:
        t0 = time.time(); arrays, info = {}, []
        for size in range(3):
            for seed in seeds or (CONIFERS if SPECIES[name].get('needles') else SEEDS)[size]:
                t = Tree(name, seed, size); vid = f"{name}_{'sml'[size]}{seed}"
                lods = [(t.woods[l].arrays(), t.foliage(l).arrays()) for l in range(3)]
                P = lods[0][1]['pos']; W = np.concatenate([lods[0][0]['pos'], P])
                rad = float(np.percentile(np.hypot(P[:, 0], P[:, 2]), 95)); top = float(P[:, 1].max())
                info.append(dict(id=vid, size=size, shape=t.shape, height=round(top, 3), crownRadius=round(rad, 3), triangles=[len(w['idx']) + len(f['idx']) for w, f in lods], wood=[len(w['idx']) for w, _ in lods],
                                 leafFrom=round(float(np.percentile(P[:, 1], 0.3)), 2), crownFrom=round(float(np.percentile(P[:, 1], 5)), 2), trunk=round(float(np.interp(1.3, t.branches[0].p[:, 1], t.branches[0].r)), 3), thinnest=round(float(min(b.r[0] for b in t.branches)), 4), leaf=[round(t.leafy(l), 3) for l in range(3)], medium=[3 * t.cut, 6 * len(t.whole[0]), round(t.leafy(-1), 3), 6 * min(FINE[size], len(t.near))], branches=len(t.branches), drawn=[len(d) for d in t.drawn]))
                for l, parts in enumerate(lods):
                    for part, a in zip(('wood', 'cards'), parts):
                        for k, v in a.items(): arrays[f'{vid}/{l}/{part}/{k}'] = v
                if far: info[-1]['far'] = far.shoot(name, vid, SPECIES[name], lods, max(top, 2 * rad) * 1.04, t.leafy(-1), len(t.whole[0]))
                print(vid, info[-1]['triangles'], 'r', info[-1]['crownRadius'], 'h', info[-1]['height'], 'trunk', info[-1]['trunk'], 'thinnest', info[-1]['thinnest'], 'branches', info[-1]['branches'], 'drawn', info[-1]['drawn'], 'wood', info[-1]['wood'], 'medium', (info[-1]['medium'][0] + info[-1]['medium'][1] + info[-1]['medium'][3]) // 3, 'leaf', info[-1]['leaf'], flush=True)
        index, at = {}, 0
        with open(WORK / f'{name}.bin', 'wb') as f:
            for k, v in arrays.items(): f.write(v.tobytes()); index[k] = [at, v.size]; at += v.nbytes
        (WORK / f'{name}.json').write_text(json.dumps(dict(latin=SPECIES[name]['latin'], twigs=SPECIES[name]['twigs'], bark=SPECIES[name].get('bark', name), leaves=SPECIES[name].get('leaves', name), height=SPECIES[name]['h'][2], variants=info, index=index)))
        print(name, f'{time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__': main()

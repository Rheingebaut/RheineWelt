"""Grows the branches of a tree by rule: trunk, leaders, boughs, and every bough forks on until the wood is as thin as a finger.

The longest shoot that is still to come grows first and turns to where most room is left, so a crown fills evenly, all round and
without loops. Thickness comes last and from the outside in: what is thin carries little, and at every fork a branch gets as thin
as what it has given away asks for. Grow.py turns the lines into wood and hangs the twigs on them.
"""
import heapq, math
import numpy as np

# Half the width of the crown at every twentieth of the height, in parts of the height, as measured from the pictures of each kind.
# A crown is recognised from afar by this line: the lime's broad cone, the wide oak, the round chestnut, the low dome of an old beech.
WIDE = dict(lime=(0, 0, 0, 0, 0, 0.2, 0.35, 0.41, 0.435, 0.43, 0.43, 0.41, 0.37, 0.345, 0.32, 0.26, 0.21, 0.175, 0.13, 0.09, 0.02), oak=(0, 0, 0, 0, 0, 0.1, 0.27, 0.375, 0.42, 0.435, 0.455, 0.49, 0.49, 0.46, 0.42, 0.395, 0.34, 0.29, 0.23, 0.14, 0.03),
            maple=(0, 0, 0, 0, 0, 0.1, 0.22, 0.29, 0.32, 0.34, 0.365, 0.35, 0.33, 0.285, 0.255, 0.22, 0.185, 0.12, 0.09, 0.05, 0.01), plane=(0, 0, 0, 0, 0.05, 0.18, 0.27, 0.33, 0.4, 0.45, 0.45, 0.455, 0.455, 0.44, 0.425, 0.365, 0.3, 0.2, 0.16, 0.09, 0.03),
            chestnut=(0, 0, 0, 0, 0.27, 0.42, 0.45, 0.485, 0.495, 0.495, 0.475, 0.445, 0.415, 0.36, 0.32, 0.29, 0.265, 0.245, 0.2, 0.15, 0.03), birch=(0, 0, 0, 0, 0.18, 0.27, 0.31, 0.33, 0.365, 0.365, 0.35, 0.275, 0.22, 0.2, 0.18, 0.165, 0.16, 0.15, 0.12, 0.08, 0.02),
            beech=(0, 0, 0, 0, 0.06, 0.18, 0.25, 0.36, 0.395, 0.41, 0.43, 0.41, 0.39, 0.345, 0.295, 0.235, 0.2, 0.155, 0.115, 0.05, 0.01), pine=(0, 0, 0, 0, 0, 0, 0, 0, 0.06, 0.14, 0.17, 0.2, 0.21, 0.215, 0.21, 0.2, 0.19, 0.17, 0.14, 0.1, 0.03), spruce=(0.06, 0.175, 0.185, 0.18, 0.175, 0.168, 0.16, 0.15, 0.142, 0.133, 0.123, 0.114, 0.104, 0.094, 0.083, 0.072, 0.06, 0.048, 0.035, 0.021, 0.006),
            fruit=(0, 0, 0, 0, 0.1, 0.25, 0.36, 0.42, 0.45, 0.46, 0.46, 0.44, 0.41, 0.37, 0.32, 0.27, 0.22, 0.17, 0.12, 0.07, 0.02))
OLD = dict(beech=(0, 0, 0, 0.03, 0.25, 0.5, 0.58, 0.595, 0.59, 0.585, 0.565, 0.53, 0.46, 0.43, 0.39, 0.35, 0.3, 0.22, 0.12, 0.05, 0.02))
# degrees above level at which the lowest and the highest boughs leave, how far a bough turns up on its way; where the trunk parts into
# leaders (1 = runs through)
BROAD = dict(lime=(4, 60, 34, 1.0), oak=(2, 52, 14, 0.24), maple=(8, 58, 18, 1.0), plane=(14, 54, 6, 0.45), chestnut=(-4, 52, 22, 0.26), birch=(26, 62, -16, 1.0), beech=(8, 58, 14, 0.62), fruit=(14, 56, 14, 0.36), pine=(2, 50, 18, 1.0), spruce=(-24, 34, 22, 1.0))
# part: chance that a branch parts into two alike; tip: radius of the thinnest wood, metres; flat: how far shoots keep to one level, like a fan
HABIT = dict(lime=(0.1, 0.0046, 0.5), oak=(0.24, 0.0042, 0.1), maple=(0.16, 0.0036, 0.2), plane=(0.16, 0.0042, 0.1), chestnut=(0.1, 0.0052, 0.1), birch=(0.06, 0.0025, 0.0), beech=(0.1, 0.003, 0.6), fruit=(0.2, 0.0036, 0.1), pine=(0.12, 0.0062, 0.2), spruce=(0.04, 0.0042, 0.8))


def unit(v): return v / max(1e-9, float(np.linalg.norm(v)))


class Room:
    """How much wood there is around a place."""
    def __init__(self, H, cell): self.c = cell; self.n = int(2.4 * H / cell) + 3; self.g = np.zeros((self.n,) * 3, 'float32'); self.o = np.array([self.n / 2, 1, self.n / 2])
    def at(self, p): return tuple(np.clip((np.asarray(p) / self.c + self.o).astype(int), 1, self.n - 2))
    def add(self, P):
        for a, b in zip(P, P[1:]):
            for q in np.linspace(0.25, 0.75, 2): i, j, k = self.at(a + (b - a) * q); self.g[i, j, k] += float(np.linalg.norm(b - a)); self.g[i - 1:i + 2, j - 1:j + 2, k - 1:k + 2] += 0.2 * float(np.linalg.norm(b - a))
    def __call__(self, p): return float(self.g[self.at(p)])


def outline(low, full, wide):
    """The narrow cone of a street tree: half the width of the crown at every height."""
    y = np.arange(0, 1.0001, 0.05); foot = low - 0.03
    return np.array([0.0 if q < foot else wide * (max(0.0, (q - foot) / (full - foot)) ** 0.6 if q < full else 1.01 * max(0.0, 1 - ((q - full) / (1.0 - full)) ** 1.25)) + 0.004 for q in y])


def crown(t, Branch, slim, many):
    """Fills t.branches. slim: the measures of the pruned street tree of this kind; many: branches in all."""
    R, H, s = t.R, t.H, t.s; UP = np.array([0, 1.0, 0]); street = t.shape == 'slim'; old, two, lean = (t.shape == k for k in ('old', 'twin', 'leaning'))
    a0, a1, turn, parts = BROAD[t.name]
    if street: (low, full, wide, a0, a1, turn), parts = slim, 1.0; side = outline(low, full, wide)
    else: side = np.array(OLD.get(t.name, WIDE[t.name]) if old else WIDE[t.name], float); low = float(np.argmax(side > 0.12)) / 20 + 0.02; wide = float(side.max())
    if old: a0, parts = a0 - 8, min(parts, 0.22)
    low += R.uniform(-0.01, 0.02)
    t.base = low * H; t.rad = wide * H * 1.05
    t.sides = (side * R.uniform(0.94, 1.03) * (0.86 if lean else 1), side * R.uniform(0.94, 1.03) * (1.08 if lean else 1)); room = t.room = Room(H, 0.7)
    # trunk and leaders
    n = 24; top = 0.985 if parts > 0.7 and not two else 0.84 if old else 0.965; ys = np.linspace(0, top, n); ph = R.uniform(0, 6.283, 4); w = R.normal(0, 0.0034 if street else 0.007, 4)
    P = np.stack([sum(w[k] * (np.sin((5 + 8 * k) * ys + ph[k]) - math.sin(ph[k])) for k in (0, 1)), ys, sum(w[k + 2] * (np.sin((5 + 8 * k) * ys + ph[k + 2]) - math.sin(ph[k + 2])) for k in (0, 1))], 1)
    if lean: P[:, 0] += 0.11 * np.minimum(ys / 0.5, 1) ** 1.3 * (1 - 0.35 * np.clip((ys - 0.5) / 0.5, 0, 1))
    fork = (R.uniform(0.16, 0.27) if two else parts * R.uniform(0.85, 1.1)) if two or parts <= 0.7 else 1.0; turn0 = R.uniform(0, 6.283); leaders = 1 if two or old else 0 if fork >= 1 else int(R.integers(1, 3))
    if leaders:  # above the fork the trunk is a leader as the others are and leaves the middle
        out = np.array([math.cos(turn0), 0, -math.sin(turn0)]); up = np.clip((ys - fork) / (top - fork), 0, 1); P += np.outer(up ** 0.8 * (0.1 if two else 0.07 if old else 0.13 * wide / 0.35), out)
    trunk = Branch(P * H, 0, None, 0, 0.0); t.branches.append(trunk); stems = [trunk]; t.fork = fork * H if leaders else 0.75 * H
    for i in range(leaders):
        y = min(0.8, fork * (1 if i == 0 else R.uniform(1.0, 1.35))); at = y / top; p, _ = trunk.point(at); az = turn0 + math.pi if two else turn0 + (i + 1) * 2 * math.pi / (leaders + 1) + R.normal(0, 0.25)
        d = np.array([math.cos(az), 0, -math.sin(az)]); goal = (R.uniform(0.74, 0.82) if old else R.uniform(0.78, 0.89)) * H; e0 = math.radians(R.uniform(66, 74) if two or old else R.uniform(44, 56)); X = [p]; a, b = R.uniform(0, 6.283, 2)
        for k in range(14):
            q = (k + 0.5) / 14; e = e0 + (math.radians(78) - e0) * min(1, q * 1.5); v = unit(d * math.cos(e) + UP * math.sin(e) + 0.16 * (math.sin(7 * q + a) - math.sin(a)) * np.cross(d, UP) + 0.12 * (math.sin(8 * q + b) - math.sin(b)) * d)
            X.append(X[-1] + v * (goal - p[1]) / 14 * 1.06)
        c = Branch(np.array(X), 1, trunk, at, R.random()); c.lead = True; t.branches.append(c); stems.append(c)
    for b in stems: room.add(b.p[b.p[:, 1] > 0.6 * t.base])
    made = reach(t, Branch, stems, side_rise=(a0, a1, turn), low=low, street=street, old=old)
    shoots(t, Branch, stems, made, many); thickness(t, street)


def reach(t, Branch, stems, side_rise, low, street, old):
    """Fills the outline as a real crown fills its room: free places draw the nearest wood towards them, and a place is taken when wood
    has come near. So every bough forks again and again and the shell closes. It is reckoned in a room pressed flat, where a bough that
    rises and turns up at its end is level; put back, all boughs of a tree rise as those of its kind do."""
    R, H, s = t.R, t.H, t.s; a0, a1, turn = side_rise; wide = t.rad; step = H * (0.0145 if street else 0.021); taken = step * (1.75 if street else 1.9 if not old else 2.1)
    def rise(y, rho): f = np.clip((y / H - low) / (0.95 - low), 0, 1) ** 0.55; return np.tan(np.radians(a0 + (a1 - a0) * f)) * rho * (1 + math.tan(math.radians(turn)) * rho / wide)
    # free places: even through the room, more of them towards the shell
    want = int((1000, 1800, 2800)[t.size] * (0.8 if street else 1)); free = []
    while len(free) < want:
        n = 6000; ang = R.uniform(0, 6.283, n); rho = wide * 1.1 * np.sqrt(R.random(n)); y = R.uniform(low - 0.02, 0.97, n) * H; up = y + rise(y, rho)
        for g, q, v, u in zip(ang, rho, y, up):
            if u > 0.995 * H: continue
            e = t.envelope(u, math.cos(g), math.sin(g)) - 0.022 * H
            if q < e and R.random() < (0.25 + 0.75 * (q / max(e, 1e-6)) ** 2) * (1 if e > 0.35 * wide else 3): free.append((math.cos(g) * q, v, math.sin(g) * q, min(taken, max(0.4 * step, 0.3 * e))))
    free = np.array(free[:want]); own = free[:, 3]; free = free[:, :3]  # where the crown is narrow places lie closer
    def level(p):  # the height in the flat room of a place on a stem
        rho = math.hypot(p[0], p[2]); y = p[1]
        for _ in range(12): y = 0.5 * y + 0.5 * (p[1] - float(rise(y, rho)))
        return y
    # wood that may shoot: places along the stems, as buds sit, not everywhere
    nodes, up, way, of = [], [], [], []
    for k, b in enumerate(stems):
        L = b.length; every = (0.02 if t.name == 'spruce' else 0.03 if street else 0.085 if old else 0.052) * H; at = np.cumsum(np.r_[R.uniform(0, 0.5), R.uniform(0.35, 1.65, int(L / every * 1.6))]) * every / L; at = at[at < 1]
        for q in at:
            p, d = b.point(min(q, 0.995))
            if p[1] > (low - 0.01) * H and p[1] < 0.985 * H and (k == 0 or q > 0.1): nodes.append((p[0], level(p), p[2])); up.append(-1); way.append(d * 0); of.append((b, float(q)))
    roots = len(nodes); nodes = [np.array(n, float) for n in nodes]; X = np.array(nodes); kids = [0] * roots
    turnup = 0.55 if old else 0.3; keep = 0.45 if old else 0.6
    near = np.full(len(free), 1e9); who = np.zeros(len(free), int); new = list(range(roots))
    for _ in range(140):
        d = np.linalg.norm(free[:, None] - np.array([nodes[i] for i in new])[None], axis=2); j = d.argmin(1); best = d[np.arange(len(free)), j]; closer = best < near; near[closer] = best[closer]; who[closer] = np.array(new)[j[closer]]
        left = near > own; free, near, who, own = free[left], near[left], who[left], own[left]
        if not len(free): break
        new = []
        for i in np.unique(who):
            if i < roots and kids[i] >= 1 or kids[i] >= 3:  # a bud shoots once: its places go to the next one
                mine = who == i; near[mine] = 1e9; continue
            if i < roots and of[i][0].lead:  # a leader's bud faces outwards: what lies inwards is for the middle
                out = nodes[i] * (1, 0, 1); m = free[who == i].mean(0) - nodes[i]
                if float(m @ out) < -0.25 * float(np.linalg.norm(m) * np.linalg.norm(out)): kids[i] = 1; near[who == i] = 1e9; continue
            pull = free[who == i] - nodes[i]; dist = np.linalg.norm(pull, axis=1); v = (pull / dist[:, None]).mean(0); v = unit(v + 1e-6) + keep * way[i] + R.normal(0, turnup, 3) * (0.7, 0.45, 0.7)
            if i < roots: v = unit(v) * (1, 0.3, 1)
            v = unit(v); x = nodes[i] + v * step; kids[i] += 1; nodes.append(x); up.append(int(i)); way.append(v); kids.append(0); of.append(None); new.append(len(nodes) - 1)
        lost = near > 1e8
        if lost.any():
            ok = np.array([i for i in range(len(nodes)) if not (i < roots and kids[i] >= 1) and kids[i] < 3]); P = np.array([nodes[i] for i in ok])
            for q in range(0, int(lost.sum()), 400): sel = np.where(lost)[0][q:q + 400]; d = np.linalg.norm(free[sel][:, None] - P[None], axis=2); j = d.argmin(1); near[sel] = d[np.arange(len(sel)), j]; who[sel] = ok[j]
        if not new: break
    # back into the real room; lines from the longest run of wood
    N = len(nodes); carry = np.ones(N); child = [[] for _ in range(N)]
    for i in range(N - 1, roots - 1, -1): carry[up[i]] += carry[i]; child[up[i]].append(i)
    def real(i): p = nodes[i]; rho = math.hypot(p[0], p[2]); return np.array([p[0], p[1] + (rise(p[1], rho) if of[i] is None else 0), p[2]])
    made = []
    def line(first, parent, at, order, p0):
        pts, ids, i = [p0], [], first
        while True:
            pts.append(real(i)); ids.append(i)
            if not child[i]: break
            i = max(child[i], key=lambda c: carry[c])
        P = np.array(pts)
        for _ in range(1 if old else 2): P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
        if len(P) > 3:  # knees: at each a shoot died and another went on
            bend = np.cumsum(R.normal(0, 1, P.shape), 0) * 0.35 + R.normal(0, 1, P.shape) * 0.65; bend *= np.minimum(1, np.arange(len(P)) / 2)[:, None]; bend -= np.linspace(0, 1, len(P))[:, None] * bend[-1]
            P = P + bend * step * s['kink'] / 25 * (0.45 if old else 0.3) * (0.4 if street else 1) * min(1, 0.35 + len(P) / 14)
            P[1:-1] = 0.6 * P[1:-1] + 0.2 * (P[:-2] + P[2:])
        b = Branch(P, order, parent, at, R.random()); t.branches.append(b); made.append(b); t.room.add(P)
        for k, i in enumerate(ids[:-1]):
            for c in child[i]:
                if c != ids[k + 1]: q = (k + 1) / (len(P) - 1); line(c, b, q, order + 1, P[k + 1])
    for i in range(roots):
        b, at = of[i]
        for c in child[i]: line(c, b, at, 1, b.point(min(at, 0.995))[0])
    return made


def shoots(t, Branch, stems, boughs, many):
    """Side branches of side branches. The longest to come is always next, so that at the end all are there down to one length."""
    R, H, s = t.R, t.H, t.s; part, _, flat = HABIT[t.name]; UP = np.array([0, 1.0, 0]); room, heap, k = t.room, [], 0; scale = H / 22
    def buds(b):
        nonlocal k
        L = b.length; stem = b.order == 0 or b.lead; lo = 0.2 if b.order == 1 and not stem else 0.12; last = R.choice([-1, 1])
        if stem: lo = max(0.1, (t.base + 0.02 * H - b.p[0, 1]) / (b.p[-1, 1] - b.p[0, 1]))
        n = max(1, round((L * (1 - lo) / ((0.45 if stem else 0.3 + 0.05 * L) * scale)) * R.uniform(0.9, 1.1)))
        for i in range(n):
            q = lo + (0.97 - lo) * (i + R.uniform(0.25, 0.75)) / n; l = (L * (0.62 * (1 - q) ** 0.8 + 0.1) + 0.1 if not stem else 1.7 * scale * (1.4 - 0.7 * q)) * R.uniform(0.7, 1.25)
            if not stem and R.random() < part and 0.25 < q < 0.8: l = L * (1 - q) * R.uniform(0.85, 1.1) + 0.1
            last = -last; k += 1
            if l > 0.2: heapq.heappush(heap, (-min(l, 0.07 * H), k, b, q, last))
    for b in stems + boughs: buds(b)
    while heap and len(t.branches) < many:
        l, _, b, q, hand = heapq.heappop(heap); l = -l; p, d = b.point(q); best = None; out = t.outward(p); lit = float(t.light(p)[0])
        l *= 0.6 + 0.4 * min(1.0, lit * 1.25)  # in the shade of the crown little lives
        level = unit(np.cross(d, UP) + 1e-6); second = np.cross(level, d)
        for g in range(8):
            a = math.radians(np.clip(s['a2'] * R.uniform(0.7, 1.15), 24, 66)); roll = R.normal(0, 0.45) + (0 if hand > 0 else math.pi) if R.random() < flat else R.uniform(0, 6.283)
            e = unit(d * math.cos(a) + (level * math.cos(roll) + second * math.sin(roll)) * math.sin(a)); x = p + e * l
            outside = math.hypot(x[0], x[2]) - t.envelope(x[1], x[0], x[2]) if x[1] < H else 1.0
            score = room(p + e * l * 0.6) + room(x) + 1.2 * max(0.0, outside) / l - 0.9 * float(e @ out) - 0.25 * hand * float(e @ level) - 0.35 * float(e[1]) + (3.0 if x[1] < t.base * 0.8 else 0)
            if best is None or score < best[0]: best = (score, e, outside)
        score, e, outside = best
        if outside > 0: l = max(0.5 * l, l - outside * 0.8)
        if l < 0.16: continue
        c = Branch(t.curve(p, e, d, l, int(np.clip(round(l / 0.32), 2, 7))), b.order + 1, b, q, R.random()); c.p[:, 1] = np.maximum(c.p[:, 1], min(p[1], t.base * 0.78)); t.branches.append(c); room.add(c.p); buds(c)


def thickness(t, street):
    """Radius of every branch from what it carries: the e-th powers add up at a fork. e is the one that ends in a trunk as thick as wanted."""
    s, H = t.s, t.H; tip = HABIT[t.name][1]; want = 0.0092 * H * (s['trunk'] / 0.3) ** 0.5 if street else s['trunk'] * H / 22 * (0.8, 0.92, 1.0)[t.size] * (2.1 if t.shape == 'old' else 1.0)
    trunk = t.branches[0]
    def run(e):
        for b in reversed(t.branches):
            n = len(b.p); step = np.concatenate([np.linalg.norm(np.diff(b.p, axis=0), axis=1), [0]]); A = np.cumsum((step * tip**e / 0.7)[::-1])[::-1] + tip**e; at = np.arange(n) / (n - 1)
            for c in b.kids: A = A + c.load * (at <= c.at + 1e-9)
            b.load = float(A[0]); b.r = A ** (1 / e)
        return float(np.interp(1.3, trunk.p[:, 1], trunk.r))
    a, b = 1.2, 3.2
    for _ in range(24): m = (a + b) / 2; a, b = (m, b) if run(m) > want else (a, m)
    t.power = (a + b) / 2; run(t.power); foot = np.clip(1 - trunk.p[:, 1] / max(t.base, 1), 0, 1); trunk.r = trunk.r * (1 + 0.1 * foot)
    if t.shape == 'old':  # a short thick body up to where it parts
        y = trunk.p[:, 1]; body = np.interp(1.3, y, trunk.r); trunk.r = np.where(y < t.fork, np.maximum(trunk.r, body * 0.92), np.minimum(trunk.r, body * np.interp(y, [t.fork, t.fork + 0.12 * H, H], [0.92, 0.5, 0.2])))

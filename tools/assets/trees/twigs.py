# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11", "numpy>=2", "scipy>=1.14"]
# ///
"""Draws the winter sheets of the model trees: bare twigs that fork again and again, down to a hair.

  uv run tools/assets/trees/twigs.py [out] [names,...]

Layout as in pictures.py: 4 x 2 tiles, each grows up from the middle of its lower edge; 0-4 the end of a branch for near trees,
5-7 a whole bough for the far levels; the small levels stand at the right. Nothing here has a midrib with side shoots left and
right: a branch gives its strength away at every fork, so its picture is a fan with a ragged edge. Every small level is
drawn anew with fewer lines, each as dark as before; only the smallest are a haze that keeps its share of the sky.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parents[3] / 'public/vegetation/trees')
T, K = 512, 4  # pixels of a tile; drawn so many times larger
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)

# metres: what a near tile shows; fork: degrees between a branch and its child; gap: metres between two buds that shoot;
# give: length of a child against what is left of its parent; up: how strongly ends turn to the light (-: they hang)
# cover: share of a near tile and of a bough tile that is wood; the two of a kind stand in the same proportion as those of its
# leaves need (grow.py, foliage), so a tree keeps its density from near to far in both seasons
# kink: degrees a branch turns at every fork; fine: thickness of the last twigs, metres; bud: size of a bud; pair: buds face each other
KINDS = {
    'fine': dict(metres=1.5, fork=46, gap=0.085, give=0.62, up=0.12, kink=10, fine=0.0021, bud=0.0032, pair=False, wood=(0.31, 0.25, 0.19), tip=(0.33, 0.25, 0.185), cover=(0.062, 0.096), light=0.028),
    'strong': dict(metres=1.6, fork=48, gap=0.10, give=0.64, up=0.15, kink=15, fine=0.0030, bud=0.0052, pair=False, wood=(0.31, 0.255, 0.195), tip=(0.325, 0.255, 0.19), cover=(0.054, 0.1), light=0.03),
    'birch': dict(metres=1.5, fork=24, gap=0.075, give=0.7, up=-0.45, kink=6, fine=0.0017, bud=0.0024, pair=False, wood=(0.30, 0.225, 0.19), tip=(0.32, 0.225, 0.185), cover=(0.052, 0.082), light=0.026),
}


def branches(R, s, big):
    """Lines of one tile in metres, foot at (0, 0), up is +y: points, thickness at each, how far out (0 the branch itself, 1 a last twig)."""
    size = 3.0 if big else s['metres']; gap = s['gap'] * (1.9 if big else 1.0); least = 0.16 if big else 0.05; out = []
    half = size * 0.49

    def grow(p, a, L, w, order, side):
        step = gap * 0.5; n = max(3, round(L / step)); x, y = p; pts, ws, own = [p], [w], a; due = gap * R.uniform(0.3, 0.8) if order else size * 0.05; wave = R.uniform(0, 6.28); bow = R.normal(0, 0.10)
        for i in range(n):
            q = (i + 1) / n; a += math.radians(R.normal(0, s['kink'] * 0.55)) + bow / n * 2 + 0.05 * math.sin(wave + 7 * q)
            a -= s['up'] * a * 0.16 if s['up'] > 0 else 0
            if s['up'] < 0 and order: a += (math.pi * np.sign(a or 1) - a) * -s['up'] * 0.05
            x += math.sin(a) * L / n; y += math.cos(a) * L / n; now = max(s['fine'] * (2.2 if big else 1), w * (1 - 0.72 * q))
            pts.append((x, y)); ws.append(now); due -= L / n
            if due > 0 or q > 0.93: continue
            due = gap * R.uniform(0.6, 1.5) * (1 if order < 2 else 0.8); left = L * (1 - q); long = left * s['give'] * R.uniform(0.55, 1.35) + 0.04 * (order < 3)
            for turn in ((side, -side) if s['pair'] else (side,)):
                if long < least: continue
                strong = R.random() < 0.1 and order < 2  # a true fork: both go on with nearly the same strength
                f = math.radians(s['fork'] * R.uniform(0.6, 1.35)) * (0.7 if strong else 1); l = min(long * (1.35 if strong else 1), left * 1.15 + 0.05)
                grow((x, y), a + turn * f, l, now * (0.85 if strong else 0.62), order + 1, -turn)
                if strong: a -= turn * f * 0.55; own = a
            side = -side if R.random() < 0.8 else side
        out.append((np.array(pts), np.array(ws), min(1.0, order / 3)))

    grow((0.0, 0.0), R.normal(0, 0.06), size * 0.93, s['fine'] * (8.5 if big else 5.0), 0, R.choice([-1, 1]))
    P = np.concatenate([o[0] for o in out]); k = min(1.0, half / np.percentile(abs(P[:, 0]), 99.7), size * 0.985 / P[:, 1].max()) if len(P) else 1
    return [(p * k, w, o) for p, w, o in out], size


def balanced(R, s, big):
    """Of many branches the one that fills its tile best: wide, both sides alike, nowhere a clump."""
    best = None
    for _ in range(40):
        lines, size = branches(R, s, big); P = np.concatenate([p[1:] for p, _, _ in lines]); L = np.concatenate([np.linalg.norm(np.diff(p, axis=0), axis=1) * w[1:] for p, w, _ in lines])
        H = np.histogram2d(P[:, 1] / size, P[:, 0] / size + 0.5, bins=8, range=((0, 1), (0, 1)), weights=L)[0] / size**2 * 64; total = H.mean(); side = abs(H[:, :4].sum() - H[:, 4:].sum()) / H.sum()
        bad = float(H.std() / total) + 1.5 * max(0, side - 0.12) + abs(math.log(total / s['cover'][big])) * 0.8 + 2 * max(0, 0.93 - P[:, 1].max() / size)
        if best is None or bad < best[0]: best = (bad, lines, size)
    return best[1:]


def tile(R, s, big):
    lines, size = balanced(R, s, big); state = R.bit_generator.state; k = 1.0
    for _ in range(4):  # a little thicker or thinner until the cover is right
        R.bit_generator.state = state; a, c = draw(R, lines, size, s, big, k); k *= float(np.clip((s['cover'][big] / a.mean()) ** 1.1, 0.5, 2))
    return a, c, lines, size


def draw(R, lines, size, s, big, thick, T=T, K=K):
    """The lines on T x T pixels. A small picture shows fewer of them, the longest, each still a line and as dark as in the large one: averaged they would be a grey smear."""
    N = T * K; px = N / size; cover, colour, tone = Image.new('L', (N, N)), np.zeros((T, T, 3)), None; least = 1.0 * K if T < 512 else 1; fine = 0.62 * K if T < 512 else 1  # the last twigs are half a pixel: there, but light
    g = ImageDraw.Draw(cover); shade = Image.new('RGB', (N, N)); h = ImageDraw.Draw(shade); wood, tip = np.array(s['wood']), np.array(s['tip'])
    long = lambda l: float(np.linalg.norm(np.diff(l[0], axis=0), axis=1).sum()); drawn = sorted(lines, key=lambda l: -l[2]); tint = {id(l): R.uniform(0.72, 1.18) for l in drawn}
    if T < 512:
        room = s['cover'][big] * thick * N * N; keep = set()
        for l in sorted(lines, key=lambda l: (l[2] > 0, -long(l))):
            room -= long(l) * px * max(fine if l[2] > 0.3 else least, float(l[1].mean()) * px)
            if room < 0: break
            keep.add(id(l))
        drawn = [l for l in drawn if id(l) in keep]; thick = 1.0
    for l in drawn:
        p, w, o = l; X = np.stack([N / 2 + p[:, 0] * px, N - 1 - p[:, 1] * px], 1); c = (wood * (1 - o) + tip * o) * tint[id(l)]; c8 = tuple(int(v) for v in np.clip(c * 255, 0, 255))
        for a, b, w0, w1 in zip(X, X[1:], w, w[1:]):
            z = max(round(fine if o > 0.3 else least), round((w0 + w1) / 2 * px * thick)); L = [tuple(a), tuple(b)]; g.line(L, fill=255, width=z); h.line(L, fill=c8, width=z + 6)
            if z > 3: r = z / 2; g.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], fill=255); h.ellipse([b[0] - r - 2, b[1] - r - 2, b[0] + r + 2, b[1] + r + 2], fill=c8)
        if o > 0.3 and not big and T == 512:  # buds
            for q in X[1::2]: r = s['bud'] * px / 2 * R.uniform(0.7, 1.1); g.ellipse([q[0] - r, q[1] - 1.5 * r, q[0] + r, q[1] + 1.5 * r], fill=255)
    a = np.asarray(cover, 'float32').reshape(T, K, T, K).mean((1, 3)) / 255; rgb = np.asarray(shade, 'float32') / 255
    m = (rgb.sum(-1) > 0).astype('float32'); c = (rgb * m[..., None]).reshape(T, K, T, K, 3).mean((1, 3)) / np.maximum(m.reshape(T, K, T, K).mean((1, 3)), 1e-3)[..., None]
    yy, xx = np.mgrid[0:T, 0:T]; a = a * np.clip(np.minimum(np.minimum(xx, T - 1 - xx), yy) / (4 if T == 512 else 1), 0, 1)
    return a, c


def spread(c, solid):
    i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); return c[i[0], i[1]]


def level_cover(a, cutoff): return float((a > cutoff).mean())


def sheet(name, s, seed):
    A = np.zeros((2 * T, 4 * T)); C = np.zeros((2 * T, 4 * T, 3)); known = []
    for i in range(8):
        y, x = i // 4 * T, i % 4 * T; A[y:y + T, x:x + T], C[y:y + T, x:x + T], *l = tile(np.random.default_rng([seed, i]), s, i >= 5); known.append(l)
    L = lin(C) @ np.array([0.2126, 0.7152, 0.0722]); C = srgb(np.clip(lin(C) * s['light'] / float((L * A).sum() / A.sum()), 0, 0.8)); C = spread(C, A > 0.3)
    strip = np.zeros((2 * T, 6 * T, 4)); strip[:, :4 * T, :3], strip[:, :4 * T, 3] = C, A; lv, la, x, y = C * A[..., None], A, 4 * T, 0; cov = []
    while lv.shape[0] > 1:
        lv = lv.reshape(lv.shape[0] // 2, 2, lv.shape[1] // 2, 2, 3).mean((1, 3)); la = la.reshape(la.shape[0] // 2, 2, la.shape[1] // 2, 2).mean((1, 3)); h, w = la.shape
        col = np.where(la[..., None] > 1e-3, lv / np.maximum(la[..., None], 1e-3), C[A > 0.5].mean(0)); col = spread(col, la > min(0.05, la.max() * 0.5)) if h > 4 else col
        out = la
        if h >= 64:  # lines still; below that a haze which keeps its share of the sky
            c = h // 2; out = np.zeros((h, w))
            for i, (lines, size) in enumerate(known):
                k = 1.0
                for _ in range(3): q = draw(np.random.default_rng(i), lines, size, s, i >= 5, k, c, 8)[0]; k *= float(np.clip(s['cover'][i >= 5] / max(q.mean(), 1e-6), 0.5, 2))
                out[i // 4 * c:i // 4 * c + c, i % 4 * c:i % 4 * c + c] = q
        strip[y:y + h, x:x + w, :3], strip[y:y + h, x:x + w, 3] = col, out; cov.append(round(float(out.mean()), 3)); y += h
    f = OUT / f'textures/twig_{name}.webp'; Image.fromarray((np.clip(strip, 0, 1) * 255 + 0.5).astype('uint8'), 'RGBA').save(f, quality=70, alpha_quality=80, exact=True, method=6)
    # a coarse sheet for the shadows: there twigs are cut out, and averaged cover would cast all or nothing
    R = np.random.default_rng(3); la = A.reshape(T, 2, 2 * T, 2).mean((1, 3)); cut = np.zeros((T, 3 * T, 4)); cut[..., :3] = 0.3; x, y = 0, 0; whole = float(A.mean())
    while la.shape[0] >= 1:
        h, w = la.shape; g = la * R.uniform(0.45, 1.55, la.shape); lo, hi = 0.2, 40.0
        for _ in range(18): m = (lo + hi) / 2; lo, hi = (m, hi) if level_cover(g * m, 0.45) < whole else (lo, m)
        cut[y:y + h, x:x + w, 3] = np.clip(g * hi, 0, 1); y, x = (0, 2 * T) if x == 0 else (y + h, x)
        if h == 1: break
        la = la.reshape(h // 2, 2, w // 2, 2).mean((1, 3))
    Image.fromarray((cut * 255 + 0.5).astype('uint8'), 'RGBA').save(OUT / f'textures/twig_{name}_cut.webp', quality=50, alpha_quality=90, exact=True, method=4)
    near = [round(float(np.r_[A[:T].ravel(), A[T:, :T].ravel()].mean()), 3), round(float(A[T:, T:].mean()), 3)]
    j = Path(__file__).parent / 'cover.json'; known = json.loads(j.read_text()); known[f'twig_{name}'] = near; j.write_text(json.dumps(known, indent=1, sort_keys=True) + '\n'); print(name, 'cover near/bough', near, 'levels', cov, f.stat().st_size)


for i, (k, s) in enumerate(KINDS.items()):
    if len(sys.argv) < 3 or k in sys.argv[2].split(','): sheet(k, s, 40 + i)

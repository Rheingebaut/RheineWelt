# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11", "numpy>=2", "scipy>=1.14", "scikit-image>=0.24"]
# ///
"""Reads the skeleton out of a picture of a bare tree seen from the side: trunk, boughs and branches as lines with their thickness.

  uv run tools/assets/trees/trace.py <folder with tree_<species>_<shape>.png> [folder for check pictures]

The pictures are generated (CREDITS.md) and only a pattern for the growth; nothing of them is shown in the game. What is wood is
told by its distance from the pale sky; its middle line is followed from the foot of the trunk, thick before thin, so that a twig
that crosses a bough does not become its fork. Writes skeletons.json, in parts of the tree's height, foot at 0,0: for each tree its
lines (parent, where on it, points x y, radii), thickest first, and the crown's outline to the left and right.
"""
import heapq, json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.morphology import skeletonize

SRC, OUT = Path(sys.argv[1]), Path(__file__).parent / 'skeletons.json'
CHECK = Path(sys.argv[2]) if len(sys.argv) > 2 else None
SHAPES = ('whole', 'twin', 'leaning', 'old')
UPSCALE = 2


def wood(im):
    """Distance from the sky, in the picture's own noise; the ground is cut off where the first line right across begins."""
    a = np.asarray(im.convert('RGB'), float); h, w, _ = a.shape
    sky = np.median(np.concatenate([a[:, :w // 30], a[:, -w // 30:]], 1), 1)                      # one colour per row, from the rims
    rows = np.abs(np.diff(nd.gaussian_filter1d(sky.mean(1), 1.5))); low = int(h * 0.8) + int(np.argmax(rows[int(h * 0.8):] > 3))
    sky = nd.gaussian_filter1d(sky[:low - 4], 20, axis=0); sky = np.concatenate([sky, np.repeat(sky[-1:], h - len(sky), 0)])
    d = a - sky[:, None]; far = np.sqrt((d.mean(-1) * 1.0) ** 2 + ((d - d.mean(-1, keepdims=True)) ** 2).sum(-1) * 3.0)
    return far, low


def foot(far, low):
    """The trunk's middle just above the ground, and how far down it reaches."""
    band = far[low - 60:low - 25].mean(0); solid = nd.binary_opening(band > 28, iterations=4); lab, n = nd.label(solid)
    i = 1 + int(np.argmax(nd.sum(solid, lab, range(1, n + 1)))); xs = np.nonzero(lab == i)[0]
    return int(xs.mean()), low


def trace(path):
    im = Image.open(path); far, low = wood(im); fx, fy = foot(far, low)
    h, w = far.shape
    twigs = far[:low - 3] > 16; twigs &= (nd.uniform_filter(twigs.astype(float), 9) > 0.12)
    top = int(np.nonzero(twigs.sum(1) > 2)[0][0]); H = float(fy + 12 - top)                               # the foot stands a little below the horizon
    m = np.asarray(Image.fromarray(far[:low].astype('float32')).resize((w * UPSCALE, low * UPSCALE), Image.Resampling.BICUBIC)) > 30
    m = nd.binary_closing(m, iterations=2)
    lab, _ = nd.label(m, np.ones((3, 3))); m = lab == lab[(fy - 30) * UPSCALE, fx * UPSCALE]
    holes, n = nd.label(~m); size = nd.sum(~m, holes, range(1, n + 1)); m |= np.isin(holes, 1 + np.nonzero(size < 60)[0])  # pale flakes inside a bough
    R = nd.distance_transform_edt(m); sk = skeletonize(m); ys, xs = np.nonzero(sk); id = -np.ones(m.shape, int); id[ys, xs] = np.arange(len(ys)); r = R[ys, xs]
    start = int(np.argmin((ys - (fy - 14) * UPSCALE) ** 2 + (xs - fx * UPSCALE) ** 2 * 0.5))
    # quickest way from the foot to every point, where thick wood is fast
    dist = np.full(len(ys), np.inf); prev = -np.ones(len(ys), int); dist[start] = 0; heap = [(0.0, start)]; order = []; done = np.zeros(len(ys), bool)
    while heap:
        d, i = heapq.heappop(heap)
        if done[i]: continue
        done[i] = True; order.append(i)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                Y, X = ys[i] + dy, xs[i] + dx
                if (dy or dx) and 0 <= Y < m.shape[0] and 0 <= X < m.shape[1] and id[Y, X] >= 0:
                    j = id[Y, X]; e = d + (dy * dy + dx * dx) ** 0.5 / (r[j] + 0.4) ** 1.6
                    if e < dist[j]: dist[j] = e; prev[j] = i; heapq.heappush(heap, (e, j))
    kids = {}
    for i in order[1:]: kids.setdefault(prev[i], []).append(i)
    mass = np.zeros(len(ys)); long = np.zeros(len(ys))
    for i in reversed(order):
        mass[i] += r[i] ** 2
        if prev[i] >= 0: mass[prev[i]] += mass[i]; long[prev[i]] = max(long[prev[i]], long[i] + 1)
    ahead = lambda i, k: i if k == 0 or i not in kids else ahead(max(kids[i], key=lambda j: mass[j]), k - 1)
    lines = []; todo = [(start, -1, 0)]
    while todo:
        i, parent, at = todo.pop(0); run = [i]; mine = len(lines); lines.append(None); off = []
        while run[-1] in kids:
            c = kids[run[-1]]
            if len(c) > 1:  # what goes on is the thickest that keeps the direction
                p0 = run[max(0, len(run) - 25)]; d0 = np.array([ys[run[-1]] - ys[p0], xs[run[-1]] - xs[p0]], float); d0 /= np.linalg.norm(d0) + 1e-9
                def good(j):
                    q = ahead(j, 24); d1 = np.array([ys[q] - ys[run[-1]], xs[q] - xs[run[-1]]], float); d1 /= np.linalg.norm(d1) + 1e-9
                    return mass[j] ** 0.6 * (0.55 + 0.45 * float(d0 @ d1)) * (0.6 + 0.4 * float(-d1[0]) if parent < 0 else 1)
                best = max(c, key=good); off += [(j, len(run) - 1) for j in c if j != best and long[j] > 0.022 * H * UPSCALE]
            else: best = c[0]
            run.append(best)
        P = np.stack([(xs[run] / UPSCALE - fx) / H, (fy + 12 - ys[run] / UPSCALE) / H], 1); q = r[run] / UPSCALE / H
        lines[mine] = [parent, at, P, q]; todo += [(j, mine, k) for j, k in off]
    left, right = [], []
    for y in np.arange(0, 1.0001, 0.04):
        a = int(fy + 12 - (y + 0.02) * H); b = int(fy + 12 - (y - 0.02) * H); s = np.nonzero(twigs[max(0, a):max(1, min(b, low - 3))].sum(0) > 0)[0] if a < low - 4 else np.array([fx])
        left.append(round(float((fx - np.percentile(s, 1)) / H), 3) if len(s) else 0.0); right.append(round(float((np.percentile(s, 99) - fx) / H), 3) if len(s) else 0.0)
    return im, lines, left, right, (fx, fy + 12, H)


def thin(P, q, much):
    """As few points as keep the line within `much` of where it was."""
    keep = {0, len(P) - 1}
    def split(a, b):
        if b - a < 2: return
        t = np.linspace(0, 1, b - a + 1)[:, None]; d = P[b] - P[a]; n = np.linalg.norm(d); v = P[a:b + 1] - P[a]
        off = np.abs(v[:, 0] * d[1] - v[:, 1] * d[0]) / n if n > 1e-9 else np.linalg.norm(v, axis=1); k = a + int(np.argmax(off))
        if off.max() > much: keep.add(k); split(a, k); split(k, b)
    split(0, len(P) - 1); return sorted(keep)


out = {}
sys.setrecursionlimit(20000)
for f in sorted(SRC.glob('tree_*_*.png')):
    name, _, shape = f.stem[5:].partition('_')
    if shape not in SHAPES: continue  # the slender street trees stand in front of houses: grow.py has their measures
    im, lines, left, right, (fx, fy, H) = trace(f); new, got = {}, []
    for k, (parent, at, P, q) in enumerate(lines):
        n = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); near = slice(min(6, len(q) - 1), max(7, len(q) // 3)); thick = float(np.median(q[near]))
        if parent >= 0 and (parent not in new or n[-1] < 0.05 or thick < 0.0016 or (P[0][1] < 0.09 and P[-1][1] < 0.12)): continue  # too small, or a root
        S = np.stack([nd.gaussian_filter1d(P[:, i], min(11, len(P) / 9), mode='nearest') for i in (0, 1)], 1); S += (P[0] - S[0]) * np.linspace(1, 0, len(P))[:, None] ** 3; Q = nd.gaussian_filter1d(q, 8, mode='nearest'); Q = np.minimum.accumulate(nd.grey_closing(Q, int(0.22 * H)) if parent <= 0 and n[-1] > 0.5 else Q)  # where twigs run together the picture shows a thick end
        keep = thin(S, Q, 0.0026); new[k] = len(got)
        got.append([new.get(parent, -1), [round(float(x), 4) for x in lines[parent][2][at]] if parent >= 0 else None, [[round(float(x), 4), round(float(y), 4), round(float(t), 4)] for (x, y), t in zip(S[keep], Q[keep])]])
    out[f'{name}_{shape}'] = dict(lines=got, left=left, right=right)
    print(f.stem, 'lines', len(got), 'height px', round(H), 'width', max(left) + max(right), flush=True)
    if CHECK:
        CHECK.mkdir(parents=True, exist_ok=True); g = Image.blend(im.convert('RGB'), Image.new('RGB', im.size, 'white'), 0.55); d = ImageDraw.Draw(g); col = ['red', 'blue', 'green', 'darkorange', 'purple', 'black']
        rank = []
        for par, _, pts in got:
            rank.append(0 if par < 0 else rank[par] + 1); X = [(fx + x * H, fy - y * H) for x, y, _ in pts]; d.line(X, fill=col[min(rank[-1], 5)], width=max(2, round(2 * H * np.median([p[2] for p in pts]) * 0.7)))
        g.save(CHECK / f'{f.stem}.jpg', quality=85)
OUT.write_text(json.dumps(out, separators=(',', ':')) + '\n'); print(OUT.stat().st_size // 1000, 'kB')

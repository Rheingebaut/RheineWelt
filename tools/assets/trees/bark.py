# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11", "numpy>=2", "scipy>=1.14"]
# ///
"""Bark of the model trees, reckoned and not photographed: a height for every spot first, then colour and normals out of it.

  uv run tools/assets/trees/bark.py [species,...] [folder for a lit preview]

Heights are true millimetres on a square of `metres`, so furrows are as deep as on the tree. Everything joins to itself. The
picture stands upside down, as the game reads it: row 0 is at the foot of the trunk.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree

OUT = Path(__file__).parents[3] / 'public/vegetation/trees/textures'
N = 1024
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a * (1 - t) + b * t
U, V = np.meshgrid((np.arange(N) + 0.5) / N, (np.arange(N) + 0.5) / N)  # across, along the trunk


class Bark:
    def __init__(self, seed): self.R = np.random.default_rng(seed)

    def noise(self, across, along, low=0.35):
        """Smooth noise with about so many swells over the picture, mean 0, spread 1."""
        k = np.fft.fftfreq(N) * N; q = np.hypot(k[None, :] / across, k[:, None] / along)
        f = np.fft.fft2(self.R.normal(size=(N, N))) * np.exp(-q**2) * (1 - np.exp(-((q / low) ** 2))); a = np.fft.ifft2(f).real
        return (a - a.mean()) / a.std()

    def plates(self, across, along, warp=0.25, uneven=0.42):
        """Cells drawn out along the trunk: distance from the nearest seam (in cell widths), number of the cell, and its own chance."""
        i, j = np.meshgrid(np.arange(across), np.arange(along)); n = i.size
        p = np.stack([i + 0.5 + self.R.uniform(-uneven, uneven, i.shape), j + 0.5 * (i % 2) + self.R.uniform(-uneven, uneven, i.shape)], -1).reshape(-1, 2) % (across, along)
        copies = np.concatenate([p + (dx * across, dy * along) for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
        x = U * across + warp * self.noise(across * 0.3, along * 1.3) + 0.05 * self.noise(across * 1.5, along * 7) + 0.02 * self.noise(across * 6, along * 20)
        y = V * along + warp * 0.5 * self.noise(across * 0.4, along * 0.8) + 0.03 * self.noise(across * 3, along * 9)
        d, k = cKDTree(copies).query(np.stack([x.ravel(), y.ravel()], 1), k=2, workers=2)
        a, b = copies[k[:, 0]], copies[k[:, 1]]
        seam = ((d[:, 1] ** 2 - d[:, 0] ** 2) / 2 / np.maximum(np.linalg.norm(b - a, axis=1), 1e-6)).reshape(N, N)
        cell = (k[:, 0] % n).reshape(N, N)
        return seam, cell, self.R.random(n)[cell]


def furrowed(b, across, along, depth, gap, warp, chips, chip_depth, tilt=0.0, top=(0.2, 0.18, 0.155), deep=(0.05, 0.038, 0.03), fissure=0.6):
    """Ridges between furrows. chips: small plates on the ridges (across, along)."""
    seam, _, own = b.plates(across, along, warp)
    wide = gap * (1 + 0.2 * b.noise(across * 0.6, along * 1.5))
    ridge = step(0.01, np.clip(wide, 0.06, None), seam)
    s2, c2, own2 = b.plates(*chips, warp * 1.1); crack = step(0.0, 0.16, s2)
    fibre = b.noise(180, 14); grain = b.noise(260, 160)
    h = depth * (ridge * (0.78 + 0.22 * own) + 0.12 * b.noise(across * 0.5, along * 0.7)) + chip_depth * ridge * (crack * 0.7 + own2 * 0.7 + tilt * (seam * 1.0)) + 0.35 * fibre * (0.4 + 0.6 * ridge) + 0.22 * grain
    t = np.clip(ridge * (0.55 + 0.45 * crack), 0, 1)[..., None]
    c = mix(np.array(deep), np.array(top), t)
    c = c * (1 + 0.2 * (own2 - 0.5) + 0.16 * (own - 0.5) + 0.09 * fibre + 0.07 * grain)[..., None]
    grey = step(0.2, 1.6, b.noise(6, 4) + 0.5 * b.noise(40, 40))[..., None] * t
    c = mix(c, c.mean(-1, keepdims=True) * np.array([1.08, 1.1, 1.04]) * 1.15, grey * 0.6)
    return h, c


def lime(b): return furrowed(b, 27, 5, 10, 0.24, 0.17, (46, 30), 1.6, top=(0.19, 0.175, 0.148), deep=(0.085, 0.072, 0.058))
def oak(b): return furrowed(b, 18, 5, 18, 0.24, 0.18, (36, 34), 3.0, top=(0.18, 0.163, 0.138), deep=(0.075, 0.06, 0.047))
def maple(b): return furrowed(b, 34, 6, 6, 0.22, 0.17, (44, 36), 1.0, top=(0.18, 0.163, 0.136), deep=(0.085, 0.07, 0.055))


def chestnut(b):
    """Irregular scales that come off at their edges, one over the other."""
    seam, _, own = b.plates(15, 6, 0.3); s2, _, own2 = b.plates(27, 15, 0.3)
    edge, e2 = step(0.0, 0.14, seam), step(0.0, 0.1, s2); lift = step(0.5, 0.05, seam)
    fibre, grain = b.noise(150, 20), b.noise(260, 180)
    h = 7 * edge * (0.55 + 0.45 * own) + 2.4 * edge * lift + 3.2 * e2 * own2 + 0.4 * fibre + 0.3 * grain
    t = (edge * (0.4 + 0.6 * e2))[..., None]
    c = mix(np.array([0.065, 0.049, 0.038]), mix(np.array([0.2, 0.165, 0.135]), np.array([0.17, 0.165, 0.15]), own[..., None]), t)
    return h, c * (1 + 0.45 * (own2 - 0.5) + 0.08 * fibre + 0.08 * grain)[..., None]


def plane(b):
    """Flakes that came off at different times: colour from a picture of such bark (plane_flakes.webp), the steps between the coats
    reckoned from it. Freshly bare is cream and lies deepest, then olive, then the old grey-brown coat on top."""
    c = np.asarray(Image.open(Path(__file__).parent / 'plane_flakes.webp').convert('RGB').resize((N, N), Image.Resampling.LANCZOS), 'float32') / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); l = c @ np.array([0.2126, 0.7152, 0.0722])
    slow = nd.gaussian_filter(l, 90, mode='wrap'); c = c * (l.mean() / slow)[..., None] ** 0.8; l = c @ np.array([0.2126, 0.7152, 0.0722]); flat = nd.median_filter(l, 9, mode='wrap')
    green = nd.median_filter(c[..., 1] - 0.5 * (c[..., 0] + c[..., 2]), 9, mode='wrap'); lo, hi = np.percentile(flat, [30, 72])
    bare = step(lo + 0.45 * (hi - lo), lo + 0.75 * (hi - lo), flat); olive = step(np.percentile(green, 45), np.percentile(green, 75), green) * (1 - bare); old = 1 - np.maximum(bare, olive)
    h = nd.gaussian_filter(2.4 * olive + 4.6 * old, 1.2, mode='wrap') + 0.25 * b.noise(10, 8) + 0.1 * b.noise(200, 200)
    c = c * (1 + 0.5 * bare[..., None] * np.array([1.0, 0.95, 0.8])) * mix(np.ones(3), np.array([1.0, 1.02, 0.72]), olive[..., None]) * mix(np.ones(3), np.array([1.02, 0.95, 0.8]), old[..., None])
    return h, c


def birch(b):
    """Paper-white with cross lines (lenticels), thin peeling bands, a few black scars."""
    R = b.R; h = 0.25 * b.noise(6, 30) + 0.1 * b.noise(120, 220)
    c = np.zeros((N, N, 3)) + (0.62, 0.6, 0.55); c = c * (1 + 0.05 * b.noise(5, 9) + 0.04 * b.noise(30, 160))[..., None]
    c = mix(c, np.array([0.56, 0.47, 0.38]), 0.45 * step(0.7, 2.0, b.noise(4, 16))[..., None])
    dark = np.zeros((N, N))
    def mark(x, y, w, t, k):
        dx = (U - x + 0.5) % 1 - 0.5; dy = (V - y + 0.5) % 1 - 0.5; nonlocal dark
        near = (np.abs(dx) < w * 1.4) & (np.abs(dy) < t * 4); rag = ragged[near]
        q = 1 - np.sqrt((dx[near] / w) ** 2 + (dy[near] / t) ** 2) + rag * 0.2
        dark[near] = np.maximum(dark[near], k * step(0.0, 0.35, q))
    ragged = b.noise(60, 200)
    for _ in range(260): mark(R.random(), R.random(), R.uniform(0.006, 0.028) * R.choice([1, 1, 2.2]), R.uniform(0.0014, 0.0034), R.uniform(0.55, 1.0))
    for _ in range(13): mark(R.random(), R.random(), R.uniform(0.025, 0.075), R.uniform(0.007, 0.018), 1.0)
    peel = np.zeros((N, N))
    for _ in range(26):  # a band whose rim curls up
        y0, x0, w = R.random(), R.random(), R.uniform(0.05, 0.2); dx = np.abs((U - x0 + 0.5) % 1 - 0.5); dy = (V - y0 - 0.004 * b_wave(U, R) + 0.5) % 1 - 0.5
        peel += step(w, w * 0.8, dx) * np.exp(-np.clip(dy, 0, 1) / 0.006) * (dy > 0)
    h = h + 0.9 * peel - 1.2 * dark; c = c * (1 - 0.16 * np.clip(peel, 0, 1))[..., None]
    return h, mix(c, np.array([0.035, 0.03, 0.028]), dark[..., None])


def b_wave(x, R): p = R.uniform(0, 6.283, 3); return sum(np.sin(2 * np.pi * k * x + p[i]) for i, k in enumerate((3, 7, 13)))


def beech(b):
    """Smooth from afar; from near slow swells, folds and wrinkles across, warts, short cracks, pale lichen."""
    slow = b.noise(4, 3); wrinkle = b.noise(7, 90); grain = b.noise(240, 240); fold = step(1.2, 2.3, b.noise(5, 46)); wart = step(1.9, 2.8, b.noise(46, 60)); crack = step(1.5, 2.4, b.noise(70, 9))
    I, J = np.mgrid[0:N, 0:N]; dy = (6 * b.noise(6, 5) + 2.5 * b.noise(17, 13)).astype(int); dx = (6 * b.noise(5, 12) + 2.5 * b.noise(11, 30)).astype(int)  # nothing on a trunk runs dead straight
    wrinkle, fold, crack = (q[(I + dy) % N, (J + dx) % N] for q in (wrinkle, fold, crack)); crack = crack * step(-0.2, 1.0, b.noise(5, 4))
    h = 5 * slow + 0.5 * wrinkle + 0.15 * grain - 2.6 * fold + 1.6 * wart - 1.0 * crack
    c = np.zeros((N, N, 3)) + (0.285, 0.275, 0.25); c = c * (1 + 0.09 * slow + 0.06 * wrinkle + 0.05 * grain - 0.42 * fold - 0.25 * crack + 0.12 * wart)[..., None]
    lichen = step(0.6, 1.5, b.noise(9, 8) + 0.6 * b.noise(60, 60))[..., None]; damp = step(0.4, 1.8, b.noise(8, 2.5))[..., None]
    return h, mix(mix(c, np.array([0.33, 0.35, 0.32]), 0.55 * lichen), np.array([0.13, 0.135, 0.12]), 0.25 * damp)


# metres of the square; mean brightness (linear); normals: size, and how much steeper than true, for a picture blurs them
SPECIES = {
    'lime': (lime, 1.5, 0.13, 1024, 1.5), 'maple': (maple, 1.3, 0.125, 1024, 1.6), 'oak': (oak, 1.5, 0.115, 1024, 1.2), 'chestnut': (chestnut, 1.4, 0.12, 1024, 1.4),
    'plane': (plane, 1.5, 0.21, 1024, 2.2), 'birch': (birch, 1.0, 0.48, 512, 1.4), 'beech': (beech, 1.6, 0.14, 1024, 1.8),
}


def main():
    only = sys.argv[1].split(',') if len(sys.argv) > 1 else list(SPECIES)
    for i, (name, (make, metres, light, size, steep)) in enumerate(SPECIES.items()):
        if name not in only: continue
        h, c = make(Bark(40 + i)); c = np.clip(c, 0.008, 0.85)
        # light does not reach into a crack: what lies below its surroundings is darker
        px = metres * 1000 / N; pit = sum(nd.gaussian_filter(h, s / px, mode='wrap') - h for s in (4, 12)) / 2
        c = c * np.exp(-np.clip(pit, -1, 8) * 0.075)[..., None]
        c = np.clip(c * light / (c @ np.array([0.2126, 0.7152, 0.0722])).mean(), 0.006, 0.85)
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px) * steep; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px) * steep
        n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)  # y runs with the rows, as the picture's own direction does in the game
        k = N // size; small = n.reshape(size, k, size, k, 3).mean((1, 3))
        Image.fromarray((srgb(c) * 255 + 0.5).astype('uint8')).save(OUT / f'bark_{name}.webp', quality=84, method=5)
        Image.fromarray(((small * 0.5 + 0.5) * 255 + 0.5).astype('uint8')).save(OUT / f'bark_{name}_n.webp', quality=86, method=5)
        print(name, 'height', round(float(np.ptp(h)), 1), 'mm, steepest 5 %:', round(float(np.degrees(np.arccos(np.percentile(n[..., 2], 5))))), 'degrees')
        if len(sys.argv) > 2:
            L = np.array([-0.62, 0.45, 0.65]); lit = np.clip(n @ (L / np.linalg.norm(L)), 0, 1) * 1.3 + 0.3
            Image.fromarray((np.clip(srgb(c * lit[..., None] * 1.6), 0, 1) * 255).astype('uint8')[::-1]).save(Path(sys.argv[2]) / f'{name}.png')


main()

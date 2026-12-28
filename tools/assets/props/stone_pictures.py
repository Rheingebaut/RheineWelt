# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""The skin of painted, weathered sandstone for all statues: `uv run tools/assets/props/stone_pictures.py` writes color.jpg, orm.jpg
and normal.jpg into public/models/props/stone/. Drawn by numbers only, tiles in both directions, no photo goes in. One tile is 0.6 m wide on
upright faces and 0.42 m on level ones (box mapping in shapes.py), so the pores stand closer where rain falls.
Height in millimetres: open pores of 2 to 10 mm, paint flaked off in small islands down to the porous stone, hair cracks, brush marks."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT = Path(__file__).resolve().parents[3] / "public/models/props/stone"
N, MM = 512, 600 / 512  # pixels, millimetres each
R = np.random.default_rng(1756)
soft = lambda a, s: gaussian_filter(a, s, mode="wrap")  # noqa: E731


def noise(size):
    """Smooth field with waves of about `size` pixels, mean 0, spread 1."""
    a = soft(R.normal(size=(N, N)), size / 2.5)
    return (a - a.mean()) / a.std()


def pores(count, low, high, where, depth):
    """Round to oval pits, small ones far more often than large ones; `where` = field that says how likely a place is."""
    out = np.zeros((N, N))
    p = where.reshape(-1) / where.sum()
    for at in R.choice(N * N, count, p=p):
        r = (low + (high - low) * R.random() ** 3) / MM / 2
        k = int(np.ceil(r * 1.8)) + 1
        y, x = np.mgrid[-k:k + 1, -k:k + 1] + R.uniform(-.5, .5, (2, 1, 1))
        a, e = R.uniform(0, np.pi), R.uniform(.6, 1)
        u, v = x * np.cos(a) + y * np.sin(a), (-x * np.sin(a) + y * np.cos(a)) / e
        d = np.hypot(u, v) / r * (1 + .12 * np.sin(2 * np.arctan2(v, u) + R.uniform(0, 6)) + .07 * np.sin(5 * np.arctan2(v, u)))
        pit = np.clip(1.25 - d, 0, 1) ** .7 * depth * min(1, r * MM / 2.5)
        iy, ix = np.ix_((np.arange(-k, k + 1) + at // N) % N, (np.arange(-k, k + 1) + at % N) % N)
        out[iy, ix] = np.maximum(out[iy, ix], pit)
    return out


def crack(length):
    out, p, a = np.zeros((N, N)), R.uniform(0, N, 2), R.uniform(0, 6.3)
    for _ in range(length):
        a += R.normal(0, .22)
        p = p + (np.sin(a), np.cos(a))
        out[int(p[0]) % N, int(p[1]) % N] = 1
    return soft(out, .6) * 1.7


def main():
    wide, mid = noise(90), noise(26)
    flake = np.clip((mid + .7 * noise(9) + .5 * wide - 2.15) / .35, 0, 1)  # islands without paint
    pits = np.maximum(pores(5200, 2, 5, np.exp(.6 * wide), 1.5), pores(420, 4.5, 11, np.exp(.8 * wide + .5 * mid), 3.2))
    pits = np.maximum(pits, pores(5200, 1.5, 4, flake + .004, 1.2))
    cracks = np.clip(sum(crack(int(n)) for n in R.uniform(60, 260, 7)), 0, 1)
    brush = soft(R.normal(size=(N, N)), (.8, 7))
    height = 1.1 * wide + .8 * mid * .6 + .42 * noise(7) + .22 * noise(2.5) + .10 * brush / brush.std() - pits - .7 * flake - .8 * cracks
    gy, gx = [(np.roll(height, -1, i) - np.roll(height, 1, i)) / (2 * MM) for i in (0, 1)]
    n = np.dstack([-gx, gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    dark = np.clip(pits / 2.0, 0, 1)
    stone = np.array([.70, .645, .56]) * (1 + .10 * noise(3)[..., None])
    c = np.ones((N, N, 3)) * (.955 + .022 * noise(40) + .012 * noise(4))[..., None]
    c = c + (stone - c) * (flake * .7)[..., None]
    c = c * (1 - .34 * dark - .20 * cracks)[..., None] * (1 - np.array([0, .01, .04]) * dark[..., None])
    srgb = np.clip(c, 0, 1) ** (1 / 2.2)
    rough = np.clip(.90 + .06 * dark + .05 * flake, 0, 1)
    save = lambda a, name, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype("u1")).save(OUT / name, quality=q, subsampling=0)  # noqa: E731
    OUT.mkdir(parents=True, exist_ok=True)
    save(srgb, "color.jpg", 84)
    save(np.dstack([1 - .6 * dark, rough, np.zeros_like(rough)]), "orm.jpg", 80)
    save(n * .5 + .5, "normal.jpg", 88)
    print("bare", round(float((flake > .5).mean()), 3), "pores", round(float((dark > .3).mean()), 3), [(f.name, f.stat().st_size) for f in OUT.iterdir()])


if __name__ == "__main__":
    main()

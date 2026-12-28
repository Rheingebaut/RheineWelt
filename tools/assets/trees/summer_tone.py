# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.3.5", "pillow==12.0.0"]
# ///
"""Gives the leaves of the model trees the summer green of the older trees.

    uv run tools/assets/trees/summer_tone.py     (last, after pictures.py, far.py and far_sheet.py)

The pictures of the leaves came out olive to brown: as much red as green. In June the trees looked like October, and the far
trees' shader (src/world/vegetation/forest.ts), which tells leaves from wood by green over red, took whole crowns for wood.
Each kind is brought to the mean colour of the older picture of its kind, half way in brightness; wood stays as it is.
A second run changes nothing: a kind whose green already leads is left alone.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

VEG = Path(__file__).resolve().parents[3] / 'public/vegetation'
LIKE = {'birch': 'birch', 'maple': 'plane', 'lime': 'lime', 'plane': 'plane', 'chestnut': 'chestnut', 'oak': 'oak'}  # beech is green already
LUM = np.array([0.2126, 0.7152, 0.0722], 'float32')


def linear(c):
    return np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c < 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def read(path):
    a = np.asarray(Image.open(path).convert('RGBA'), 'float32') / 255
    return linear(a[..., :3]).astype('float32'), a[..., 3]


def leafy(c):
    """1 = leaf, 0 = wood: leaves have little blue."""
    return np.clip((0.62 - c[..., 2] / np.maximum(c[..., 0], 1e-4)) / 0.17, 0, 1)


def factor(c, a, like):
    old, oa = read(VEG / f'textures/{LIKE[like]}_leaf.webp')
    want = old[oa > 0.5].mean(0)
    have = c[(a > 0.5) & (leafy(c) > 0.5)].mean(0)
    if have[1] / have[0] > 0.93 * want[1] / want[0]:
        return None
    f = want / have
    return f / ((have * f) @ LUM / (have @ LUM)) * np.sqrt((want @ LUM) / (have @ LUM))


def tone(c, f):
    return c * (1 + (f - 1) * leafy(c)[..., None])


def write(path, c, a, quality, alpha=100, method=6):
    Image.fromarray((np.dstack([srgb(c), a]) * 255 + 0.5).astype('uint8'), 'RGBA').save(path, quality=quality, alpha_quality=alpha, exact=True, method=method)


own = json.loads((VEG / 'trees/manifest.json').read_text())
for kind in LIKE:
    path = VEG / f'trees/textures/leaf_{kind}.webp'
    c, a = read(path)
    f = factor(c, a, kind)
    print(kind, 'stays' if f is None else f.round(2))
    if f is not None:
        write(path, tone(c, f), a, 92)

path = VEG / 'trees/textures/far_leaf.webp'
c, a = read(path)
rows, blocks = own['far']['rows'], own['far']['blocks']
h, w = c.shape[0] // rows, c.shape[1] // blocks
changed = False
for kind in LIKE:
    cells = [np.s_[(r % rows) * h:(r % rows + 1) * h, (r // rows) * w:(r // rows + 1) * w] for r in {v['impostor']['row'] for v in own['species'][kind]['variants'] if v.get('impostor')}]
    f = factor(np.concatenate([c[s] for s in cells]), np.concatenate([a[s] for s in cells]), kind)
    print('far', kind, len(cells), 'rows', 'stay' if f is None else f.round(2))
    for s in cells if f is not None else []:
        c[s] = tone(c[s], f)
        changed = True
if changed:
    write(path, c, a, 86, 50, 4)  # as far_sheet.py saves it: under 5 MB

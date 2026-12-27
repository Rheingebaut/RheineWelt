"""The railings of one design (src/world/barriers/railings.ts): cast posts with a ball on a collar and three round rails
beside water, the same posts with upright bars beside paths and playgrounds (1 m, and 1.4 m), tubes on stairs.
  blender -b --python tools/assets/finer/railings.py      -> public/models/finer/railings.glb
A panel runs from x = 0 to 2, a post stands at 0 and reaches 0.2 m into the ground. The paint is in the models: dark
green, chalky where hands and rain wear it, rust at the joints, moss and dirt at the foot; the game only tints it."""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

clear()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/models/finer/railings.glb')
BASE, WORN, RUST, DIRT = (0.012, 0.050, 0.030), (0.045, 0.092, 0.066), (0.105, 0.040, 0.016), (0.030, 0.036, 0.018)
mix = lambda a, b, t: tuple(x + (y - x) * max(0, min(1, t)) for x, y in zip(a, b))


def worn(joints=(), foot=True):
    def at(p, n):
        c = mix(BASE, WORN, 0.55 * max(0, n[1]) + 0.35 * max(0, rough(p, 5.0, 3)))
        rust = max(0, rough(p, 17.0, 9) - 0.22) * 1.6
        for j in joints:
            rust += 0.45 * max(0, 1 - abs(p[1] - j) / 0.035) * max(0, 0.5 + rough(p, 23.0, 1))
        if foot:
            rust += 0.4 * max(0, 1 - max(0, p[1]) / 0.12) * max(0, 0.25 + rough(p, 14.0, 5))
            c = mix(c, DIRT, 0.7 * max(0, 1 - p[1] / 0.2))
        return mix(c, RUST, rust)
    return at


def cast(name, rails, high):
    """A turned post: square foot, base, a boss where each rail goes through, a ball on a collar. `high` = top rail."""
    prof = [q for q in [(0.075, 0.018), (0.052, 0.045), (0.050, 0.10), (0.056, 0.116), (0.040, 0.145), (0.033, 0.20)] if q[1] < rails[0] - 0.052]
    for y in rails:
        prof += [(0.032, y - 0.050), (0.045, y - 0.026), (0.045, y + 0.026), (0.031, y + 0.050)]
    prof = [q for k, q in enumerate(prof) if k == 0 or q[1] > max(v[1] for v in prof[:k])]
    prof += [(q, high + y) for q, y in [(0.046, 0.085), (0.046, 0.100), (0.026, 0.112), (0.025, 0.126), (0.044, 0.152), (0.047, 0.176), (0.038, 0.202), (0, 0.222)]]
    near = Part(f'{name}.near').put(lathe(prof, 10), worn(rails), angle=50, part=None)
    near.put(box((0.17, 0.22, 0.17), (0, -0.095, 0)), worn(), angle=30, part=None)
    far = Part(f'{name}.far').put(lathe([(0.055, -0.1), (0.036, 0.15), (0.034, high + 0.1), (0.045, high + 0.17), (0, high + 0.22)], 4), BASE, angle=30, part=None)
    return near, far


def bar(part, x0, x1, y, r, sides, colour):
    part.put(tube([(x0, y, 0), (x1, y, 0)], r, sides), colour, angle=60, part=None)


def barred(name, high):
    """Upright bars between a low rail and the hand rail."""
    near, far = Part(f'{name}.near'), Part(f'{name}.far')
    low, hand = 0.12, high - 0.10
    top = hand
    bar(near, 0, 2, hand, 0.023, 8, worn([], False))
    bar(far, 0, 2, hand, 0.026, 4, BASE)
    bar(near, 0, 2, low, 0.018, 8, worn([], False))
    bar(far, 0, 2, low, 0.02, 4, BASE)
    n = 17  # 11.8 cm apart: no child's head goes through
    for i in range(n):
        x = (i + 0.5) * 2 / n
        near.put(tube([(x, low, 0), (x, top, 0)], 0.0085, 6), worn([low, top], False), angle=60, part=None)
    for i in range(8):
        x = (i + 0.5) / 4
        far.raw([(x - 0.014, low, 0), (x + 0.014, low, 0), (x + 0.014, top, 0), (x - 0.014, top, 0)], (0, 0, 1), BASE, [(0, 0)] * 4, [(0, 0, 0)] * 4)
    return [near, far, *cast(f'{name}.post', [low, hand], hand)]


def railed():
    near, far = Part('rails.near'), Part('rails.far')
    ys = [(0.24, 0.017), (0.57, 0.017), (0.90, 0.024)]
    for y, r in ys:
        n = 8  # points along it, so that rust and chalk show
        near.put(tube([(2 * i / n, y, 0) for i in range(n + 1)], r, 8), worn([], False), angle=60, part=None)
        bar(far, 0, 2, y, r * 1.1, 4, BASE)
    return [near, far, *cast('rails.post', [y for y, _ in ys], 0.90)]


def stairs():
    near, far = Part('tube.near'), Part('tube.far')
    top, ys = 0.95, [(0.95, 0.0215), (0.64, 0.0135), (0.33, 0.0135)]
    for y, r in ys:
        bar(near, 0, 2, y, r, 8, worn([], False))
        bar(far, 0, 2, y, r * 1.15, 4, BASE)
    post = Part('tube.post.near').put(tube([(0, -0.15, 0), (0, top, 0)], 0.0215, 8), worn([]), angle=60, part=None)
    post.put(lathe([(0.055, 0.0), (0.055, 0.012), (0.03, 0.02), (0.022, 0.03)], 10), worn(), angle=40, part=None)
    simple = Part('tube.post.far').put(tube([(0, -0.1, 0), (0, top, 0)], 0.024, 4), BASE, angle=30, part=None)
    # beyond the last post the hand rail bends down and back to the rail below: nothing ends open
    c, r = 0.11, (top - ys[1][0]) / 2
    loop = [(0, top, 0)] + [(c + r * math.sin(a), top - r + r * math.cos(a), 0) for a in [k * math.pi / 8 for k in range(9)]] + [(0, top - 2 * r, 0)]
    end = Part('tube.end.near').put(tube(loop, 0.0205, 8), worn([], False), angle=60, part=None)
    end_far = Part('tube.end.far').put(tube([loop[0], loop[3], loop[7], loop[-1]], 0.022, 4), BASE, angle=30, part=None)
    return [near, far, post, simple, end, end_far]


export(OUT, barred('bars', 1.0) + barred('tall', 1.4) + railed() + stairs())

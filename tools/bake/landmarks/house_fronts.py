"""Parts of street fronts that several houses share: walls with real openings, windows with bars, courses of stone, cornices."""
import numpy as np
from city import WARM, lit
from geom import box, fill, lin, rect, reveal, shade, tri2d, wall

PANES = [lin(c) for c in ("#3B4B55", "#2E3B44", "#4C5F69", "#26313A")]
WHITE_ = lin("#E9E8E2")


def pane(m, f, ring, n, col, glow):
    p, i = tri2d([np.asarray(ring, float)])
    m.add("glass", f(p[:, 0], p[:, 1], n)[i], col, uv=lit(i.size, WARM, -glow))


def window(m, f, op, rng, far, deep=.3, bars=(2, 2), frame=WHITE_, on=.4, stone=None):
    """What fills an opening: glass, its bars and the depth of the wall. Far away only the glass, laid on the wall."""
    glow = rng.uniform(.4, 1.0) if rng.random() < on else .04
    col = shade(PANES[rng.integers(4)], rng.uniform(.85, 1.15))
    if far:
        return pane(m, f, op.ring(), .03, col, glow)
    pane(m, f, op.ring(), -deep, col, glow)
    if stone is not None:
        reveal(m, "stone", f, op.ring(), deep, stone)
    a, b = op.t - op.w / 2, op.t + op.w / 2
    for i in range(bars[0] + 1):
        t = np.clip(a + op.w * i / bars[0], a + .04, b - .04)
        top = op.top(t)
        if top - op.y0 > .1:
            box(m, "trim", f, t - .04, t + .04, op.y0, top, -deep, -deep + .08, frame, "flr")
    for j in range(bars[1] + 1):
        y = np.clip(op.y0 + (op.y1 - op.rise - op.y0) * j / bars[1], op.y0 + .04, op.y1 - .04)
        box(m, "trim", f, a, b, y - .04, y + .04, -deep, -deep + .08, frame, "ftd")


def front(m, mat, f, t0, t1, y0, y1, ops, col, far):
    """A wall with its openings cut out; far away one closed face."""
    if far or not ops:
        return rect(m, mat, f, t0, t1, y0, y1, 0, col)
    wall(m, mat, f, t0, t1, y0, y1, ops, col)


def courses(m, f, t0, t1, y0, y1, ops, col, rng, far, w=1.3, h=.62, n=.02, gap=.03, mat="stone", spread=.08):
    """Blocks of stone, each a little different, laid on the wall; none where an opening is."""
    if far:
        return
    k = max(1, round((y1 - y0) / h))
    ys = np.linspace(y0, y1, k + 1)
    for j in range(k):
        x = np.r_[t0, np.arange(t0 + w * (.5 if j % 2 else 1), t1 - .2, w), t1]
        for a, b in zip(x, x[1:]):
            cut = [(a, b)]
            for o in ops:
                if ys[j + 1] > o.y0 + .02 and ys[j] < o.y1 - .02:
                    l, r = o.t - o.w / 2, o.t + o.w / 2
                    cut = [q for u, v in cut for q in ((u, min(v, l)), (max(u, r), v)) if q[1] - q[0] > .08]
            for u, v in cut:
                rect(m, mat, f, u + gap / 2, v - gap / 2, ys[j] + gap / 2, ys[j + 1] - gap / 2, n, shade(col, rng.uniform(1 - spread, 1 + spread)))


def surround(m, f, op, w, deep, col, far, sill=True, mat="stone"):
    """Raised frame of stone round a straight window."""
    if far:
        return
    a, b, c, d = op.t - op.w / 2, op.t + op.w / 2, op.y0, op.y1
    for q in ((a - w, a, c - (w if sill else 0), d + w), (b, b + w, c - (w if sill else 0), d + w), (a, b, d, d + w), *(((a, b, c - w, c),) if sill else ())):
        box(m, mat, f, *q, 0, deep, col, "flrtd")


def cornice(m, f, t0, t1, y, high, deep, col, far, teeth=0.0, faces="ftdlr", mat="stone"):
    """Ledge in two steps, with a row of teeth (their distance) under it."""
    box(m, mat, f, t0, t1, y + high * .45, y + high, 0, deep, col, faces)
    if far:
        return
    box(m, mat, f, t0, t1, y, y + high * .45, 0, deep * .55, shade(col, .95), faces)
    if teeth:
        for t in np.arange(t0 + teeth / 2, t1 - teeth / 4, teeth):
            box(m, mat, f, t - teeth * .28, t + teeth * .28, y - teeth * .55, y, 0, deep * .5, shade(col, .92), "flrd")


def gable(m, f, t, w, y, h, deep, col, round_=False, mat="stone"):
    """Pediment over a window, pointed or as a flat arch."""
    k = np.linspace(-1, 1, 9 if round_ else 3)
    top = h * (1 - k ** 2) if round_ else h * (1 - np.abs(k))
    up = [(t + w / 2 * a, y + .16 + b) for a, b in zip(k, top)]
    fill(m, mat, f, [np.array([(t - w / 2, y), (t + w / 2, y), *up[::-1]])], deep * .6, col)
    box(m, mat, f, t - w / 2, t + w / 2, y, y + .16, 0, deep, col, "flrtd")
    for (a, p), (b, q) in zip(up, up[1:]):
        m.add(mat, f([a, b, b, a, b, a], [p, q, q, p, q, p], [deep, deep, 0, deep, 0, 0]), shade(col, 1.05))
        m.add(mat, f([a, b, b, a, b, a], [p - .14, q - .14, q, p - .14, q, p], [deep] * 6), shade(col, 1.02))

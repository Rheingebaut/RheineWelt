# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "shapely", "mapbox-earcut", "pillow"]
# ///
"""A detached house with a slate gable, garage and front garden, as a model of its own (switch `houseModels`, docs/dev/house-models.md).

    uv run tools/assets/house-models/slate_gable.py [--soup FILE.npz]

Writes slate-gable.glb (far) and slate-gable-near.glb to public/models/house-models/ and the slate picture to
public/textures/house-models/scales/. `--soup` also writes the triangles for an offline render.

Frame: u along the front from its left corner, v up from the ground there, w out to the street; metres. Plan from the open
building data, heights and looks from own photographs, which are not part of the model. Parts named `lay…` have v = metres
above the ground: the game lays them on it.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools/bake/landmarks"))
from geom import UP, Frame, Mesh, box, fill, lin, rect, shade, write_glb  # noqa: E402

ORIGIN = np.array([901.47, 42.59, 633.72])  # left corner of the front
ALONG = np.array([2.72, 0, 9.07])
FR = Frame(ORIGIN, ALONG)
WIDE, DEEP, STEP_BACK, WING = 9.47, 12.03, 5.04, 2.17
GARAGE = 3.93

WHITE, PLINTH, SLATE = lin("#DEDEDA"), lin("#565D68"), lin("#74777C")
TILE, VERGE = lin("#403B39"), lin("#433E3C")
GREY, DARK, STEEL, ZINC = lin("#6A6866"), lin("#23262A"), lin("#A9ABAA"), lin("#83898D")
SILL, YELLOW, GREEN = lin("#683A30"), lin("#B99A66"), lin("#1C5241")
DOOR = lin("#C9CCC4")
WARM = 7

# slate against roof tiles, left of the ridge, from the photographs: swept out over the wide left bay
EDGE = [(-.12, 2.42), (.0, 2.5), (.42, 2.8), (.8, 2.94), (1.1, 3.06), (1.4, 3.23), (1.8, 3.48), (2.11, 3.69), (2.6, 4.12), (3.0, 4.52), (3.35, 4.92), (4.11, 5.82), (5.64, 7.68)]
RIGHT = [(5.64, 7.68), (WIDE, 3.03), (WIDE + .16, 2.84)]
THICK = .19  # roof tiles above it


def at(u, v, w):
    return FR(u, v, w)


def face(m, mat, pts, col, out=None, uv=None):
    """A flat piece with corners (u, v, w), turned to look along `out` (u, v, w)."""
    P = np.array([at(*p) for p in pts])
    k = [(0, i, i + 1) for i in range(1, len(P) - 1)]
    n = sum(np.cross(P[b] - P[a], P[c] - P[a]) for a, b, c in k)
    if out is not None and n @ (out[0] * FR.t + out[1] * UP + out[2] * FR.n) < 0:
        k = [(a, c, b) for a, b, c in k]
    idx = [i for t in k for i in t]
    c = np.asarray(col, float)
    m.add(mat, P[idx], col if c.ndim == 1 else c[idx], uv=None if uv is None else np.array(uv, float)[idx])


def outward(line, d):
    """The line moved by d to its left (up and out for the roof)."""
    p = np.array(line, float)
    e = np.diff(p, axis=0)
    e /= np.linalg.norm(e, axis=1)[:, None]
    n = np.column_stack([-e[:, 1], e[:, 0]])
    a, b = np.vstack([n[:1], n]), np.vstack([n, n[-1:]])
    return p + d * (a + b) / np.maximum(1 + (a * b).sum(1), .4)[:, None]


def lengths(p):
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.asarray(p, float), axis=0), axis=1))])


def band_of_slates(m, line, wide, w, col, turned=1):
    """Slates that follow an edge: `line` in the wall's plane, the band lies below or beside it."""
    a, b, s = np.array(line, float), outward(line, -wide * turned), lengths(line)
    for i in range(len(a) - 1):
        face(m, "scales", [(*a[i], w), (*a[i + 1], w), (*b[i + 1], w), (*b[i], w)], col, (0, 0, 1),
             [(0, s[i]), (0, s[i + 1]), (wide, s[i + 1]), (wide, s[i])])


def sheet(m, line, w0, w1, col, mat="tiles"):
    """Roof skin along a line, its courses running through."""
    s = lengths(line)
    for i in range(len(line) - 1):
        d = np.subtract(line[i + 1], line[i])
        up = (-d[1], d[0], 0) if d[0] > 0 else (d[1], -d[0], 0)
        face(m, mat, [(*line[i], w0), (*line[i + 1], w0), (*line[i + 1], w1), (*line[i], w1)], col, up,
             [(w0, s[i]), (w0, s[i + 1]), (w1, s[i + 1]), (w1, s[i])])
        if not m.far:  # boards below, or one looks through the roof from the garden
            n = np.array(up[:2]) / np.linalg.norm(d) * -.03
            a, b = np.add(line[i], n), np.add(line[i + 1], n)
            face(m, "trim", [(*a, w0 - .02), (*b, w0 - .02), (*b, w1 + .02), (*a, w1 + .02)], shade(VERGE, .6), (-up[0], -up[1], 0))
            if i in (0, len(line) - 2):  # their front at the eaves
                q, k = (line[0], a) if i == 0 else (line[-1], b)
                face(m, "trim", [(*q, w0), (*k, w0), (*k, w1), (*q, w1)], shade(VERGE, .8), (np.sign(q[0] - 5) or 1, 0, 0))


def verge(m, line, w, rng, thick=THICK, out=.13, back=.12):
    """Edge tiles, each a little over the next."""
    p, s = np.array(line, float), lengths(line)
    n = 1 if m.far else max(1, round(s[-1] / .36))
    if m.far:
        q = outward(line, thick)
        for i in range(len(p) - 1):
            face(m, "trim", [(*p[i], w + out), (*p[i + 1], w + out), (*q[i + 1], w + out), (*q[i], w + out)], VERGE, (0, 0, 1))
        return
    ends = np.column_stack([np.interp(np.linspace(0, s[-1], n + 1), s, p[:, k]) for k in (0, 1)])
    for a, b in zip(ends, ends[1:]):
        d = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([-d[1], d[0]])
        if nrm[1] < 0:
            nrm = -nrm
        low, high = (a, b) if a[1] < b[1] else (b, a)
        lift = .008  # the lower end of a tile lies on the one below
        low2 = low - (high - low) / np.linalg.norm(high - low) * .03
        c = shade(VERGE, rng.uniform(.8, 1.25))
        A, B, C, D = low2 - nrm * .03, high - nrm * .03, high + nrm * thick, low2 + nrm * (thick + lift)
        f, r = w + out, w - back
        side = np.sign((high - low)[0]) or 1
        face(m, "trim", [(*A, f), (*B, f), (*C, f), (*D, f)], c, (0, 0, 1))
        face(m, "trim", [(*D, f), (*C, f), (*C, r), (*D, r)], shade(c, 1.1), (*nrm, 0))
        face(m, "trim", [(*A, f), (*D, f), (*D, r), (*A, r)], shade(c, .95), (-side, -1, 0))
        face(m, "trim", [(*A, f), (*B, f), (*B, w), (*A, w)], shade(c, .5), (0, -1, 0))


def pane(m, fr, t0, t1, y0, y1, n, col, light=.18):
    """Tinted glass: shows `col` by day and mirrors the sky, a warm room at night (landmarks.ts, code 7, negative = shiny)."""
    m.add("glass", fr([t0, t1, t1, t0, t1, t0], [y0, y0, y1, y0, y1, y1], n), col, uv=[(WARM, -light)] * 6)


def window(m, fr, t0, t1, y0, y1, deep, col, kind, light=.2, reveal=None, mat="trim", bar=False):
    """Hole of a window with its sides, frame and what hangs behind the pane."""
    net, room = lin("#A9ADAD"), lin("#23272B")
    if m.far:
        rect(m, "trim", fr, t0, t1, y0, y1, .02, col)
        pane(m, fr, t0 + .09, t1 - .09, y0 + .09, y1 - .09, .03, shade(net, .55), light)
        return
    if reveal is not None:
        for a, b, c, d in (((t0, y0), (t0, y1), 1, 0), ((t1, y0), (t1, y1), -1, 0), ((t0, y1), (t1, y1), 0, -1), ((t0, y0), (t1, y0), 0, 1)):
            P = fr([a[0], b[0], b[0], a[0]], [a[1], b[1], b[1], a[1]], [0, 0, -deep, -deep])
            q = np.cross(P[1] - P[0], P[2] - P[0]) @ (c * fr.t + d * UP)
            i = [0, 1, 2, 0, 2, 3] if q > 0 else [0, 2, 1, 0, 3, 2]
            m.add(mat, P[i], shade(reveal, .55 if d < 0 else .8))
    f = .075
    for a, b, c, d in ((t0, t0 + f, y0, y1), (t1 - f, t1, y0, y1), (t0 + f, t1 - f, y0, y0 + f), (t0 + f, t1 - f, y1 - f, y1)):
        box(m, "trim", fr, a, b, c, d, -deep, -deep + .06, col, "flrtd")
    if bar:
        box(m, "trim", fr, (t0 + t1) / 2 - .05, (t0 + t1) / 2 + .05, y0 + f, y1 - f, -deep, -deep + .065, col, "flr")
    a, b, c, d = t0 + f, t1 - f, y0 + f, y1 - f
    if kind == "net":  # a net curtain in folds, dark at one side
        k = 11
        x = np.linspace(a, b, k + 1)
        for i in range(k):
            pane(m, fr, x[i], x[i + 1], c, d, -deep + .015, shade(net, [.95, .82, .89][i % 3]) if i else room, light)
    elif kind == "blind":  # pleated blind below, net above
        mid = c + (d - c) * .5
        for i in range(8):
            y = c + (mid - c) * i / 8
            pane(m, fr, a, b, y, y + (mid - c) / 8, -deep + .015, shade(lin("#4C5156"), [.7, 1.15][i % 2]), light * .5)
        for i in range(7):
            x = a + (b - a) * i / 7
            pane(m, fr, x, x + (b - a) / 7, mid, d, -deep + .015, shade(net, [.92, .8][i % 2]), light)
    elif kind == "frost":
        pane(m, fr, a, b, c, d, -deep + .015, lin("#8D979B"), light)
    else:
        pane(m, fr, a, b, c, d, -deep + .015, room, light)


def side(u, w, way):
    """Frame of a wall across the front, seen from outside: way -1 looks to the left (t grows to the street), +1 to the right."""
    return Frame(at(u, 0, w), FR.n if way < 0 else -FR.n)


def gutter(m, u, v, w0, w1, r=.065):
    """Half round, zinc, along w."""
    k = 3 if m.far else 6
    a = np.linspace(np.pi, 2 * np.pi, k + 1)
    ring = [(u + r * np.cos(x), v + r * np.sin(x)) for x in a]
    for p, q in zip(ring, ring[1:]):
        mid = ((p[0] + q[0]) / 2 - u, (p[1] + q[1]) / 2 - v, 0)
        face(m, "trim", [(*p, w0), (*q, w0), (*q, w1), (*p, w1)], ZINC, mid)
        if not m.far:
            face(m, "trim", [(*p, w0), (*q, w0), (*q, w1), (*p, w1)], shade(ZINC, .4), (-mid[0], -mid[1], 0))
    if not m.far:
        for w, o in ((w0, 1), (w1, -1)):
            face(m, "trim", [(*p, w) for p in ring], shade(ZINC, 1.1), (0, 0, o if w0 > w1 else -o))


def pipe(m, u, w, v0, v1, r=.05):
    if m.far:
        return
    a = np.linspace(0, 2 * np.pi, 7)
    for p, q in zip(a, a[1:]):
        face(m, "trim", [(u + r * np.cos(p), v0, w + r * np.sin(p)), (u + r * np.cos(q), v0, w + r * np.sin(q)), (u + r * np.cos(q), v1, w + r * np.sin(q)), (u + r * np.cos(p), v1, w + r * np.sin(p))], ZINC, (np.cos((p + q) / 2), 0, np.sin((p + q) / 2)))


def hole(t0, t1, y0, y1):
    return np.array([(t0, y0), (t0, y1), (t1, y1), (t1, y0)])


# ------------------------------------------------------------------ the house
UPPER = ((4.26, 5.20, 3.76, 4.83), (6.01, 6.94, 3.76, 4.83))
SMALL, LARGE = (1.50, 2.16, .80, 1.71), (6.35, 7.27, 1.09, 2.24)
ENTRY = (3.92, 5.48, .29, 2.41)
PORT = (10.33, 12.71, .06, 2.18)
FOOT = 3.05  # slate begins


def roof_line():
    return [tuple(p) for p in outward(EDGE + RIGHT[1:], THICK - .01)]


def front(m, rng):
    holes = [] if m.far else [hole(*SMALL), hole(*LARGE), hole(*ENTRY)]
    left = [p for p in EDGE if 0 <= p[0] <= 1.1]
    under = [(0, .3), (WIDE, .24), (WIDE, FOOT)] + [(p[0], p[1] + .02) for p in reversed(left)]
    fill(m, "render", FR, [np.array(under)] + holes, 0, WHITE)
    gable = [(1.09, FOOT), (WIDE, FOOT)] + [(u, v) for u, v in reversed(EDGE) if u > 1.1]
    fill(m, "scales", FR, [np.array(gable)] + ([] if m.far else [hole(*h) for h in UPPER]), .04, SLATE)
    if not m.far:
        face(m, "trim", [(1.09, FOOT, 0), (WIDE, FOOT, 0), (WIDE, FOOT, .05), (1.09, FOOT, .05)], shade(SLATE, .3), (0, -1, 0))
        # rows on edge: at the foot, over the windows, along the roof
        band_of_slates(m, [(1.3, FOOT + .19), (WIDE - .02, FOOT + .19)], .2, .062, shade(SLATE, .92))
        band_of_slates(m, [(3.5, 5.12), (7.72, 5.12)], .17, .055, shade(SLATE, .85))
        band_of_slates(m, [p for p in EDGE if p[0] > 1.2], .24, .07, shade(SLATE, 1.02))
        band_of_slates(m, RIGHT[:2], .24, .07, shade(SLATE, 1.02))
    # plinth, down into the ground, open at the garage door
    door = [] if m.far else [(PORT[1], .235), (PORT[1], PORT[2]), (PORT[0], PORT[2]), (PORT[0], .235)]
    fill(m, "trim", FR, [np.array([(0, -.6), (WIDE + GARAGE, -.6), (WIDE + GARAGE, .23), *door, (0, .31)])], .015, PLINTH)
    for (t0, t1, y0, y1), light in zip(UPPER, (.3, .02)):
        window(m, FR.at(0, 0, .04), t0, t1, y0, y1, .36, DARK, "net", light, SLATE, "trim")
        if not m.far:
            box(m, "trim", FR, t0 - .03, t1 + .03, y0 - .035, y0, .02, .1, DARK)
    for (t0, t1, y0, y1), light in ((SMALL, .12), (LARGE, .3)):
        window(m, FR, t0, t1, y0, y1, .13, GREY, "blind", light, WHITE, "render")
        if m.far:
            box(m, "trim", FR, t0 - .07, t1 + .13, y0 - .05, y0, 0, .06, SILL, "ft")
        else:
            x = np.linspace(t0 - .06, t1 + .16, round((t1 - t0 + .22) / .115) + 1)
            for a, b in zip(x, x[1:]):
                box(m, "trim", FR, a + .003, b - .003, y0 - .045, y0 + .005, -.13, .07, shade(SILL, rng.uniform(.75, 1.25)), "flrt")
    entry(m)


def entry(m):
    t0, t1, y0, y1 = ENTRY
    mid = t0 + .68
    if m.far:
        rect(m, "trim", FR, t0, t1, y0, y1, .02, GREY)
        pane(m, FR, t0 + .07, mid - .04, y0 + .1, y1 - .07, .03, lin("#3A434A"), .4)
        box(m, "trim", FR, 3.55, 5.97, 2.64, 2.78, 0, .3, STEEL, "ft")
        return
    d = -.12
    for a, b, c in (((t0, y0), (t0, y1), (1, 0)), ((t1, y0), (t1, y1), (-1, 0)), ((t0, y1), (t1, y1), (0, -1))):
        face(m, "render", [(*a, 0), (*b, 0), (*b, d), (*a, d)], shade(WHITE, .75), (*c, 0))
    f = .07
    for a, b, c, e in ((t0, t0 + f, y0, y1 - f), (mid - .04, mid + .04, y0, y1 - f), (t1 - f, t1, y0, y1 - f), (t0, t1, y1 - f, y1), (t0 + f, mid - .04, y0, y0 + .1)):
        box(m, "trim", FR, a, b, c, e, d, d + .07, GREY, "flrtd")
    pane(m, FR, t0 + f, mid - .04, y0 + .1, y1 - f, d + .03, lin("#47535A"), .5)
    a, b, lo, hi = mid + .05, t1 - f - .01, y0 + .02, y1 - f - .01
    fill(m, "trim", FR, [np.array([(a, lo), (b, lo), (b, hi), (a, hi)]), hole(a + .36, a + .52, y0 + .33, y1 - .37)], d + .05, shade(GREY, .93))
    rect(m, "trim", FR, a, b, lo, hi, d + .015, DARK)
    # thin groove round the leaf, and the light in it
    for p, q, r, s in ((a + .07, b - .07, lo + .1, lo + .112), (a + .07, b - .07, hi - .112, hi - .1), (a + .07, a + .082, lo + .1, hi - .1), (b - .082, b - .07, lo + .1, hi - .1)):
        rect(m, "trim", FR, p, q, r, s, d + .053, shade(GREY, .45))
    pane(m, FR, a + .36, a + .52, y0 + .33, y1 - .37, d + .035, lin("#5E6A70"), .5)
    box(m, "trim", FR, a + .13, a + .165, .87, 1.62, d + .1, d + .135, STEEL)
    for y in (.98, 1.5):
        box(m, "trim", FR, a + .137, a + .158, y, y + .02, d + .05, d + .1, STEEL, "lrtd")
    # canopy: a slim bar on the wall holds a pane of glass
    k = np.linspace(-np.pi / 2, np.pi / 2, 6)
    ring = [(2.70 + .055 * np.sin(x), .02 + .09 * np.cos(x)) for x in k]
    for (v0, w0), (v1, w1) in zip(ring, ring[1:]):
        face(m, "trim", [(3.55, v0, w0), (5.97, v0, w0), (5.97, v1, w1), (3.55, v1, w1)], STEEL, (0, (v0 + v1) / 2 - 2.7, w0 + w1))
    for u, o in ((3.55, -1), (5.97, 1)):
        face(m, "trim", [(u, 2.645, 0)] + [(u, *p) for p in ring] + [(u, 2.755, 0)], shade(STEEL, .8), (o, 0, 0))
    lo, hi = (.03, 2.765), (.98, 2.60)
    for v, o in ((0, -1), (.014, 1)):
        face(m, "pane", [(3.6, lo[1] + v, lo[0]), (5.92, lo[1] + v, lo[0]), (5.92, hi[1] + v, hi[0]), (3.6, hi[1] + v, hi[0])], lin("#A9C3BC"), (0, o, 0))
    face(m, "trim", [(3.6, hi[1], hi[0]), (5.92, hi[1], hi[0]), (5.92, hi[1] + .014, hi[0]), (3.6, hi[1] + .014, hi[0])], lin("#4F7F74"), (0, 0, 1))
    for u, o in ((3.6, -1), (5.92, 1)):
        face(m, "trim", [(u, lo[1], lo[0]), (u, hi[1], hi[0]), (u, hi[1] + .014, hi[0]), (u, lo[1] + .014, lo[0])], lin("#4F7F74"), (o, 0, 0))
    # letter box and bell, blank
    box(m, "trim", FR, 5.83, 6.23, 1.26, 1.52, 0, .11, WHITE)
    face(m, "trim", [(5.83, 1.52, .11), (6.23, 1.52, .11), (6.23, 1.64, .05), (5.83, 1.64, .05)], shade(WHITE, 1.05), (0, 1, 1))
    for u, o in ((5.83, -1), (6.23, 1)):
        face(m, "trim", [(u, 1.52, 0), (u, 1.52, .11), (u, 1.64, .05), (u, 1.64, 0)], shade(WHITE, .9), (o, 0, 0))
    rect(m, "trim", FR, 5.87, 6.19, 1.505, 1.515, .112, shade(GREY, .6))
    box(m, "trim", FR, 5.66, 5.75, 1.43, 1.65, 0, .025, WHITE, "flrt")


def garage(m):
    t0, t1, y0, y1 = PORT
    e = WIDE + GARAGE
    top = 2.72
    notch = [] if m.far else [(t0, .235), (t0, y1), (t1, y1), (t1, .235)]
    fill(m, "render", FR, [np.array([(WIDE + .004, .24), *notch, (e, .23), (e, top), (WIDE + .004, top)])], 0, WHITE)
    right = side(e, 0, 1)
    rect(m, "render", right, 0, 11.9, -.6, top, 0, WHITE)
    rect(m, "render", Frame(at(e, 0, -11.9), -FR.t), 0, GARAGE, -.6, top, 0, WHITE)
    rect(m, "render", side(WIDE, -11.9, -1), 0, .02, 0, .02, 0, WHITE)
    face(m, "trim", [(WIDE, top, 0), (e, top, 0), (e, top, -11.9), (WIDE, top, -11.9)], lin("#4A4B4B"), (0, 1, 0))
    for fr, a, b in ((FR, WIDE, e + .03), (right, -.03, 11.9)):
        box(m, "trim", fr, a, b, top - .06, top + .07, -.12, .035, ZINC, "ftd" if m.far else "fbtdlr")
    if m.far:
        rect(m, "trim", FR, t0, t1, .1, y1, .03, shade(DOOR, .85))
        return
    d = -.2
    for a, b, c in (((t0, y0), (t0, y1), (1, 0)), ((t1, y0), (t1, y1), (-1, 0)), ((t0, y1), (t1, y1), (0, -1))):
        face(m, "render", [(*a, .015), (*b, .015), (*b, d), (*a, d)], shade(WHITE, .7), (*c, 0))
    face(m, "paving", [(t0, y0, .015), (t1, y0, .015), (t1, y0, d), (t0, y0, d)], lin("#5A5852"), (0, 1, 0))
    f = .085
    for a, b, c, h in ((t0, t0 + f, y0, y1 - f), (t1 - f, t1, y0, y1 - f), (t0, t1, y1 - f, y1)):
        box(m, "trim", FR, a, b, c, h, d, d + .07, lin("#555B60"), "flrtd")
    k, a, b = 25, t0 + f, t1 - f
    x = np.linspace(a, b, k + 1)
    for i in range(k):
        g, p, q = (x[i + 1] - x[i]) * .16, d + .045, d + .028
        ys = (y0 + .03, y1 - f)
        for u0, u1, n0, n1, c in ((x[i], x[i] + g, q, p, .72), (x[i] + g, x[i + 1] - g, p, p, 1), (x[i + 1] - g, x[i + 1], p, q, .82)):
            face(m, "trim", [(u0, ys[0], n0), (u1, ys[0], n1), (u1, ys[1], n1), (u0, ys[1], n0)], shade(DOOR, c), (0, 0, 1))
    box(m, "trim", FR, 11.49, 11.55, .72, .78, d + .04, d + .08, DARK)
    box(m, "trim", FR, 10.11, 10.18, 1.2, 1.28, 0, .06, STEEL)


def roofs(m, rng):
    line = roof_line()
    k = next(i for i, p in enumerate(line) if p[0] > 5.6)
    left, right = line[:k + 1], line[k:]
    sheet(m, left, .12, -DEEP - .12, TILE)
    sheet(m, right, .12, -DEEP - .12, TILE)
    verge(m, EDGE, .04, rng)
    verge(m, RIGHT, .04, rng)
    if not m.far:  # the ridge: half round tiles
        r = line[k]
        a = np.linspace(-.35, np.pi + .35, 7)
        for p, q in zip(a, a[1:]):
            face(m, "trim", [(r[0] + .15 * np.cos(p), r[1] - .07 + .15 * np.sin(p), .16), (r[0] + .15 * np.cos(q), r[1] - .07 + .15 * np.sin(q), .16), (r[0] + .15 * np.cos(q), r[1] - .07 + .15 * np.sin(q), -DEEP - .15), (r[0] + .15 * np.cos(p), r[1] - .07 + .15 * np.sin(p), -DEEP - .15)], VERGE, (np.cos((p + q) / 2), np.sin((p + q) / 2), 0))
        face(m, "trim", [(r[0] + .15 * np.cos(p), r[1] - .07 + .15 * np.sin(p), .16) for p in a], shade(VERGE, .8), (0, 0, 1))
        # dark underside of the eaves at the left side
        face(m, "trim", [(-.14, 2.44, .1), (.02, 2.52, .1), (.02, 2.52, -STEP_BACK), (-.14, 2.44, -STEP_BACK)], shade(VERGE, .5), (0, -1, 0))
    gutter(m, -.2, 2.6, .1, -STEP_BACK)
    gutter(m, WIDE + .25, 2.98, .1, -4.1)
    # the back gable: nobody has a picture of it, plain
    fb = Frame(at(WIDE, 0, -DEEP), -FR.t)
    fill(m, "render", fb, [np.array([(0, -.6), (WIDE, -.6), (WIDE, 2.5), (WIDE - 1.1, 3.06), (0, 3.03)])], 0, WHITE)
    fill(m, "scales", fb, [np.array([(0, 3.03), (WIDE - 1.1, 3.06)] + [(WIDE - u, v) for u, v in EDGE if u > 1.1])], .03, SLATE)
    for t0, t1, y0, y1 in ((2.6, 3.6, 3.8, 4.9), (4.6, 5.6, 3.8, 4.9), (1.0, 2.6, .9, 2.2), (4.2, 6.4, .3, 2.3)):
        rect(m, "trim", fb, t0, t1, y0, y1, .045, GREY)
        pane(m, fb, t0 + .08, t1 - .08, y0 + .08, y1 - .08, .055, lin("#2B3238"), .2)


def height(u, line):
    p = np.array(line)
    return float(np.interp(u, p[:, 0], p[:, 1]))


def dormers(m, rng):
    line = roof_line()
    # ---- left: long, over the swept roof
    f, b, eave, slope = -.75, -7.4, 4.47, .49
    top = lambda u: eave + slope * u  # noqa: E731
    u = 0
    while top(u) > height(u, line) and u < 5.5:
        u += .02
    meet = u
    foot = [(q, height(q, line) - .05) for q in np.linspace(0, meet, 3 if m.far else 9)]
    for w, o, on in ((f, 1, FR), (b, -1, None)):
        ring = [(0, 2.45)] + foot[1:] + [(0, eave)]
        if on:
            fill(m, "scales", FR, [np.array(ring)], w, SLATE)
        else:
            fill(m, "scales", Frame(at(0, 0, w), -FR.t), [np.array([(-p, q) for p, q in ring])[::-1]], 0, SLATE)
    wall = side(0, b, -1)
    wins = [(5.0 - .1, 5.7, 3.42, 4.3), (1.85, 3.5, 3.35, 4.22)]
    fill(m, "scales", wall, [np.array([(0, 2.62), (f - b, 2.62), (f - b, eave), (0, eave)])] + ([] if m.far else [hole(*h) for h in wins]), 0, SLATE)
    for (t0, t1, y0, y1), kind in zip(wins, ("frost", "room")):
        window(m, wall, t0, t1, y0, y1, .12, DARK, kind, .1, SLATE, bar=kind == "room")
        if not m.far:
            box(m, "trim", wall, t0 - .03, t1 + .03, y0 - .04, y0, -.05, .06, STEEL)
    skin = [(-.36, top(-.36)), (0, top(0)), (meet, top(meet))]
    skin = [tuple(p) for p in outward(skin, .16)]
    sheet(m, skin, f + .1, b - .1, TILE)
    if not m.far:
        band_of_slates(m, [(0, eave), (meet - .25, top(meet - .25))], .22, f + .02, shade(SLATE, 1.05))
        face(m, "scales", [(-.36, top(-.36), f + .05), (0, eave, f + .05), (0, eave - .24, f + .05), (-.33, top(-.36) - .16, f + .05)], shade(SLATE, .9), (0, 0, 1))
        face(m, "trim", [(-.36, top(-.36) - .02, f), (0, eave - .02, f), (0, eave - .02, b), (-.36, top(-.36) - .02, b)], shade(VERGE, .5), (0, -1, 0))
        # lead along the foot of the cheek
        s = [(q, height(q, line) + .012) for q in np.linspace(.1, meet, 12)]
        for p, q in zip(s, s[1:]):
            face(m, "trim", [(*p, f), (*q, f), (*q, f + .13), (*p, f + .13)], ZINC, (0, 1, 0))
            face(m, "trim", [(*p, f + .012), (*q, f + .012), (q[0], q[1] + .06, f + .012), (p[0], p[1] + .06, f + .012)], ZINC, (0, 0, 1))
    verge(m, [(-.36, top(-.36)), (0, top(0)), (meet, top(meet))], f, rng, thick=.2)
    gutter(m, -.44, top(-.36) + .1, f + .06, b)
    pipe(m, -.1, b + .25, 2.5, 4.35)
    # ---- right: shorter, set back
    f, b, face_u, eave = -4.15, -8.1, WIDE - .1, 5.12
    top = lambda u: eave + .45 * (face_u - u)  # noqa: E731
    r = line[next(i for i, p in enumerate(line) if p[0] > 5.6):]
    u = face_u
    while top(u) > height(u, r):
        u -= .02
    ring = [(u, height(u, r) - .05), (face_u, height(face_u, r) - .1), (face_u, eave)]
    fill(m, "scales", FR, [np.array(ring)], f, SLATE)
    fill(m, "scales", Frame(at(0, 0, b), -FR.t), [np.array([(-p, q) for p, q in ring])[::-1]], 0, SLATE)
    wall = side(face_u, f, 1)
    w = (1.0, 2.7, 3.95, 4.85)
    fill(m, "scales", wall, [np.array([(0, 2.9), (f - b, 2.9), (f - b, eave), (0, eave)])] + ([] if m.far else [hole(*w)]), 0, SLATE)
    window(m, wall, *w, .12, DARK, "room", .1, SLATE, bar=True)
    skin = [tuple(p) for p in outward([(u, top(u)), (face_u, eave), (face_u + .34, top(face_u + .34))], .16)]
    sheet(m, skin, f + .1, b - .1, TILE)
    verge(m, [(u, top(u)), (face_u + .34, top(face_u + .34))], f, rng, thick=.2)
    gutter(m, face_u + .42, top(face_u + .34) + .1, f + .06, b)
    pipe(m, face_u + .1, f - .2, 3.1, 4.95)
    # ---- on the roof: chimney, solar panels
    ch = Frame(at(5.95, 0, -6.3), FR.t)
    box(m, "clinker", ch, 0, .5, 6.8, 8.75, 0, .5, shade(YELLOW, .8), "fblr")
    box(m, "trim", ch, -.05, .55, 8.75, 8.83, -.05, .55, lin("#6B6A66"))
    solar(m, r)


def solar(m, r):
    a, b = np.array(r[0]), np.array(r[1])
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]])
    if n[1] < 0:
        n = -n
    P = lambda s, h, w: (*(a + d * s + n * h), w)  # noqa: E731
    rows, cols = (.75, 5.45), (-.55, -3.75)
    k, c = (1, 1) if m.far else (3, 3)
    S, W = np.linspace(*rows, k + 1), np.linspace(*cols, c + 1)
    face(m, "trim", [P(rows[0], .1, cols[0]), P(rows[1], .1, cols[0]), P(rows[1], .1, cols[1]), P(rows[0], .1, cols[1])], STEEL if not m.far else lin("#1B2027"), (*n, 0))
    for s0, s1, w0, w1, o in ((rows[0], rows[1], cols[0], cols[0], (0, 0, 1)),):
        face(m, "trim", [P(s0, .02, w0), P(s1, .02, w0), P(s1, .11, w0), P(s0, .11, w0)], shade(STEEL, .8), o)
    face(m, "trim", [P(rows[1], .02, cols[0]), P(rows[1], .11, cols[0]), P(rows[1], .11, cols[1]), P(rows[1], .02, cols[1])], shade(STEEL, .5), (*d, 0))
    if m.far:
        return
    for i in range(k):
        for j in range(c):
            q = [P(S[i] + .02, .112, W[j] - .02), P(S[i + 1] - .02, .112, W[j] - .02), P(S[i + 1] - .02, .112, W[j + 1] + .02), P(S[i] + .02, .112, W[j + 1] + .02)]
            face(m, "glass", q, lin("#141A24"), (*n, 0), [(WARM, -.001)] * 4)


def left_side(m, rng):
    """Yellow brick behind the front, the lean-to wing, and what stands on it."""
    wall = side(0, -STEP_BACK, -1)
    fill(m, "clinker", wall, [np.array([(0, -.6), (STEP_BACK, -.6), (STEP_BACK, 2.62), (0, 2.62)])], 0, YELLOW)
    if not m.far:  # bricks tooth into the render at the corner; a round lamp
        for i in range(17):
            box(m, "clinker", side(0, 0, -1), -.02 - .09 * (i % 2), 0, .02 + i * .15, .095 + i * .15, 0, .012, shade(YELLOW, rng.uniform(.8, 1.15)), "flrtd")
        lamp = side(0, -STEP_BACK, -1)
        box(m, "trim", lamp, 1.7, 1.86, 1.95, 2.17, 0, .1, WHITE)
        pipe(m, -.1, -STEP_BACK + .12, -.3, 2.55)
    a, b = -WING, -7.3
    front_ = FR.at(0, 0, -STEP_BACK)
    fill(m, "clinker", front_, [np.array([(a, -.6), (0, -.6), (0, 2.6), (a, 1.98)])], 0, YELLOW)
    for w0, w1, mat, h, col in ((-STEP_BACK, b, "clinker", 1.98, YELLOW), (b, -DEEP, "render", 2.3, WHITE)):
        rect(m, mat, side(a, w1, -1), 0, w0 - w1, -.6, h, 0, col)
    skin = [(a - .2, 1.98), (0.1, 2.7)]
    sheet(m, [tuple(p) for p in outward(skin, .1)], -STEP_BACK + .12, b, TILE)
    verge(m, skin, -STEP_BACK, rng, thick=.16)
    gutter(m, a - .27, 2.04, -STEP_BACK + .1, b)
    # further back: slate over the wing, its roof rising to the house
    top = lambda u: 3.5 + .42 * (u - a)  # noqa: E731
    fill(m, "scales", FR.at(0, 0, b), [np.array([(a, 1.9), (.4, 1.9), (.4, top(.4)), (a, top(a))])], 0, SLATE)
    rect(m, "scales", side(a, -DEEP, -1), 0, b + DEEP, 2.3, top(a), 0, SLATE)
    line, end = roof_line(), 0
    while top(end) > height(end, line):
        end += .02
    foot = [(u, height(u, line) - .05) for u in np.linspace(end, 0, 3 if m.far else 9)]
    ring = [(a, 2.3), (a, top(a)), *foot[:1], *foot[1:], (0, 2.3)]
    fill(m, "scales", Frame(at(0, 0, -DEEP), -FR.t), [np.array([(-p, q) for p, q in ring])], -.02, SLATE)
    rect(m, "render", Frame(at(0, 0, -DEEP), -FR.t), 0, -a, -.6, 2.3, 0, WHITE)
    sheet(m, [tuple(p) for p in outward([(a - .25, top(a - .25)), (end, top(end))], .14)], b + .1, -DEEP - .1, TILE)
    verge(m, [(a - .25, top(a - .25)), (end, top(end))], b, rng, thick=.18)
    gutter(m, a - .33, top(a - .25) + .06, b + .12, -DEEP)
    pipe(m, a - .06, b - .15, 0, top(a) - .1)


# ------------------------------------------------------------------ the garden
def fence(m, rng):
    """Mesh panels woven with dark green strips, and the gate at the wall."""
    top, end, w = 1.83, -6.55, -.14
    x = [end, end + (end + 1.32) * -.5, -1.32]
    for a, b in ((x[0], x[1]), (x[1], x[2])):
        weave(m, a + .03, b - .03, .04, top - .03, w, rng)
    for p in x[:2]:
        box(m, "trim", FR, p - .03, p + .03, -.4, top, w - .03, w + .03, shade(GREEN, .8), "flrt")
    for p in (-1.29, -.07):
        box(m, "trim", FR, p - .04, p + .04, -.4, top + .06, w - .04, w + .04, GREEN, "flrt")
    g0, g1 = -1.2, -.16
    if m.far:
        rect(m, "trim", FR, g0, g1, .05, 1.45, w, GREEN)
        return
    for a, b, c, d in ((g0, g0 + .04, .1, 1.74), (g1 - .04, g1, .1, 1.74), (g0, g1, .06, .1), (g0, g1, 1.74, 1.78)):
        box(m, "trim", FR, a, b, c, d, w - .02, w + .02, shade(GREEN, 1.15))
    weave(m, g0 + .05, g1 - .05, .11, 1.4, w, rng)
    weave(m, g0 + .05, g1 - .05, 1.59, 1.73, w, rng)
    for i in range(20):  # open mesh above
        t = g0 + .07 + i * .048
        box(m, "trim", FR, t, t + .005, 1.38, 1.6, w, w + .005, shade(GREEN, 1.5), "f")
    for y in (1.44, 1.49, 1.54):
        box(m, "trim", FR, g0 + .04, g1 - .04, y, y + .006, w, w + .008, shade(GREEN, 1.5), "ftd")
    box(m, "trim", FR, g0 - .02, g0 + .05, .9, 1.08, w + .02, w + .05, STEEL)
    box(m, "trim", FR, g0 + .02, g0 + .15, 1.0, 1.02, w + .06, w + .08, STEEL)


def weave(m, a, b, y0, y1, w, rng):
    if m.far:
        for o in (1, -1):
            face(m, "trim", [(a, y0, w), (b, y0, w), (b, y1, w), (a, y1, w)], GREEN, (0, 0, o))
        return
    k = max(1, round((y1 - y0) / .2))
    y = np.linspace(y0, y1, k + 1)
    for i in range(k):
        c = shade(GREEN, rng.uniform(.85, 1.15))
        # each strip bulges a little: light above, dark below
        mid = (y[i] + y[i + 1]) / 2
        for o in (1, -1):
            face(m, "trim", [(a, y[i] + .008, w), (b, y[i] + .008, w), (b, mid, w + .012 * o), (a, mid, w + .012 * o)], shade(c, .93), (0, 0, o))
            face(m, "trim", [(a, mid, w + .012 * o), (b, mid, w + .012 * o), (b, y[i + 1] - .008, w), (a, y[i + 1] - .008, w)], c, (0, 0, o))
    for v in y:
        box(m, "trim", FR, a, b, v - .006, v + .006, w - .016, w + .016, shade(GREEN, 2.1), "fbt")


def flat(m, mat, u0, u1, w0, w1, v, col):
    P = at([u0, u1, u1, u0, u1, u0], v, [w0, w0, w1, w0, w1, w1])
    n = np.cross(P[1] - P[0], P[2] - P[0])
    turn = slice(None) if n[1] > 0 else [0, 2, 1, 3, 5, 4]
    c = np.asarray(col, float)
    m.add(mat, P[turn], col if c.ndim == 1 else c[turn])


def ground_sheet(m, mat, u0, u1, w0, w1, v, col, step=.5):
    """In fields, so that it can follow the ground."""
    us, ws = (np.linspace(a, b, max(1, int(np.ceil((b - a) / step))) + 1) for a, b in ((u0, u1), (w0, w1)))
    for a, b in zip(us, us[1:]):
        for c, d in zip(ws, ws[1:]):
            flat(m, mat, a, b, c, d, v, col)


MIX = [lin(c) for c in ("#A98A6B", "#9C7C62", "#8A7466", "#B39A7E", "#75685F", "#94796A", "#6B625D", "#A58D76")]


JOINT = .006  # the joints lie this much lower: a deeper step turns black in the ambient occlusion


def pavers(m, u0, u1, w0, w1, v, rng, along=False):
    """Mixed beige-brown pavers in courses."""
    if m.far:
        return ground_sheet(m, "paving", u0, u1, w0, w1, v, tuple(np.mean(MIX, 0) * .95), 2)
    a0, a1, b0, b1 = (w0, w1, u0, u1) if not along else (u0, u1, w0, w1)
    k = max(1, round((a1 - a0) / .24))
    for i in range(k):
        s, e = a0 + (a1 - a0) * i / k, a0 + (a1 - a0) * (i + 1) / k
        t = b0
        while t < b1 - .01:
            n = min(b1, t + rng.choice([.24, .32, .4]))
            if b1 - n < .12:
                n = b1
            c = np.array(MIX[rng.integers(len(MIX))]) * rng.uniform(.85, 1.12)
            q = (t + .004, n - .004, s + .004, e - .004) if not along else (s + .004, e - .004, t + .004, n - .004)
            flat(m, "paving", *((t, n, s, e) if not along else (s, e, t, n)), v - JOINT, lin("#4B443E"))
            # the mix runs through a stone: its ends differ
            d = (c + np.array(MIX[rng.integers(len(MIX))])) / 2 * rng.uniform(.75, 1.1)
            flat(m, "paving", *q, v, [c, d, d, c, d, c] if along == (rng.random() < .5) else [d, d, c, d, c, c])
            t = n


def old_pavers(m, u0, u1, w0, w1, v, rng, red=None):
    """Concrete pavers of 20 by 10 cm in pairs that turn from field to field; moss in the joints. `red`: is this field red?"""
    if m.far:
        return ground_sheet(m, "paving", u0, u1, w0, w1, v, lin("#5D5A54"), 2)
    nu, nw = round((u1 - u0) / .2), round((w1 - w0) / .2)
    du, dw = (u1 - u0) / nu, (w1 - w0) / nw
    for i in range(nu):
        for j in range(nw):
            u, w = u0 + i * du, w0 + j * dw
            is_red = red and red(u + du / 2, w + dw / 2)
            for h in (0, 1):
                g = .005
                q = (u + g, u + du - g, w + h * dw / 2 + g, w + (h + 1) * dw / 2 - g) if (i + j) % 2 else (u + h * du / 2 + g, u + (h + 1) * du / 2 - g, w + g, w + dw - g)
                full = (u, u + du, w + h * dw / 2, w + (h + 1) * dw / 2) if (i + j) % 2 else (u + h * du / 2, u + (h + 1) * du / 2, w, w + dw)
                flat(m, "paving", *full, v - JOINT, lin("#3B4426"))
                c = shade(lin("#663F3B") if is_red else lin("#595651"), rng.uniform(.75, 1.2))
                flat(m, "paving", *q, v, c)


def in_red(u, w):
    """Two stepped rhombs in the drive; the first has an open middle."""
    a, b = round(abs(u - 11.5) / .2 - .01), round(abs(w - 3.85) / .2 - .01)
    if a + b <= 4 and a <= 3 and b <= 4:
        return not (a == 0 and b == 0)
    a, b = round(abs(u - 11.6) / .2 - .01), round(abs(w - .85) / .2 - .01)
    return a + 2 * b <= 4


def garden(m, rng):
    m.group = "lay"
    v = .045
    kerb = lin("#4B4C54")
    pavers(m, -.12, WIDE - .03, .02, .95, v, rng, along=False)
    pavers(m, 4.5, 5.75, .95, 4.9, v, rng)
    old_pavers(m, -1.35, -.35, -.1, 4.9, v - .005, rng)
    old_pavers(m, 9.55, 13.35, 0, 4.9, v, rng, in_red)
    # step
    s0, s1, sw = 3.85, 5.9, 1.12
    box(m, "trim", FR, s0, s1, -.2, .23, 0, sw, kerb, "flr")
    if m.far:
        flat(m, "paving", s0, s1, 0, sw, .235, MIX[0])
    else:
        for a, b, c, d in ((s0, s1, sw - .08, sw), (s0, s0 + .08, 0, sw - .08), (s1 - .08, s1, 0, sw - .08)):
            flat(m, "trim", a, b, c, d, .235, kerb)
        pavers(m, s0 + .08, s1 - .08, 0, sw - .08, .236, rng)
    ground_sheet(m, "gravel", 3.95, 4.45, sw, 4.8, .06, lin("#3B3D42"))
    if not m.far:
        for i in range(260):  # single stones on top
            u, w, r, t = rng.uniform(3.98, 4.42), rng.uniform(sw + .04, 4.76), rng.uniform(.018, .034), rng.uniform(0, 6.3)
            P = [(u + r * np.cos(t + k * 2.09) * 1.2, .06, w + r * np.sin(t + k * 2.09)) for k in range(3)]
            tip = (u + r * .3 * np.cos(t), .06 + r * 1.1, w + r * .3 * np.sin(t))
            c = shade(lin("#4A4C52"), rng.uniform(.6, 1.6))
            for a, b in zip(P, P[1:] + P[:1]):
                face(m, "trim", [a, b, tip], c, (a[0] + b[0] - 2 * u, .03, a[2] + b[2] - 2 * w))
    for a, b, c, d in ((3.88, 3.95, sw, 4.86), (4.45, 4.5, sw, 4.86), (3.88, 4.5, 4.8, 4.87), (5.75, 5.83, sw, 4.9)):
        long = d - c > b - a
        n = 1 if m.far else max(1, round((d - c if long else b - a) / 1.0))
        for i in range(n):
            q = (a, b, c + (d - c) * i / n + .003, c + (d - c) * (i + 1) / n - .003) if long else (a, b, c, d)
            box(m, "trim", FR, q[0], q[1], -.1, .1, q[2], q[3], shade(kerb, rng.uniform(.85, 1.2)), "flrt" if m.far else "fblrt")
    box(m, "paving", FR, 9.45, 9.55, -.1, .085, 0, 4.9, lin("#77756C"), "flrt")
    box(m, "paving", FR, 13.35, 13.42, -.1, .085, 0.02, 4.9, lin("#77756C"), "flrt")
    for u, w in ((4.17, 1.35), (4.17, 2.75), (4.17, 4.1)):
        box(m, "trim", FR, u - .035, u + .035, 0, .37, w - .035, w + .035, shade(STEEL, .62), "flrbt")
        if m.far:
            continue
        c = lin("#C9D2D2")
        P = at([u - .035, u + .035, u + .035, u - .035], 0, [w + .035, w + .035, w - .035, w - .035])
        for i in range(4):
            a, b = P[i], P[(i + 1) % 4]
            for k, (y0, y1) in enumerate(((.375, .43), (.43, .47), (.47, .53))):
                q = np.array([a + UP * y0, b + UP * y0, b + UP * y1, a + UP * y1])
                m.add("glass", q[[0, 1, 2, 0, 2, 3]], shade(c, [.7, 1.1, .85][k]), uv=[(WARM, -5.0)] * 6)
        m.add("glass", (P + UP * .53)[[0, 1, 2, 0, 2, 3]], c, uv=[(WARM, -5.0)] * 6)
    # manhole cover in the lawn
    k = 10 if m.far else 24
    a = np.linspace(0, 2 * np.pi, k + 1)
    for p, q in zip(a, a[1:]):
        for r0, r1, y, c in ((.27, .35, .05, lin("#3B3734")), (0, .27, .045, lin("#6F685F"))):
            pts = [(-2.65 + r * np.cos(x), y, 2.35 + r * np.sin(x)) for r, x in ((r0, p), (r1, p), (r1, q), (r0, q))]
            face(m, "paving", pts if r0 else pts[1:], c, (0, 1, 0))
    m.group = "house"


def build(far):
    m = Mesh(far)
    m.group, m.base, m.eave = "house", ORIGIN[1], ORIGIN[1] + 40  # far above: a fresh coat without streaks
    rng = np.random.default_rng(1957)
    front(m, rng)
    garage(m)
    roofs(m, rng)
    dormers(m, rng)
    left_side(m, rng)
    fence(m, rng)
    garden(m, rng)
    return m


# ------------------------------------------------------------------ the slate picture
SIZE, FIELD, ROWS, COLS = 512, 1.6, 14, 8


def scales():
    """Slates in scale pattern: courses of 11 cm, each slate 20 cm wide with a round lower right corner. Tiles without a seam."""
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    row_h, col_w = 1 / ROWS, 1 / COLS
    best, tone, edge = np.full((SIZE, SIZE), -1.0), np.zeros((SIZE, SIZE)), np.zeros((SIZE, SIZE))

    def cloud(cells, seed):
        g = np.random.default_rng(seed).uniform(-1, 1, (cells, cells))
        a, b = x * cells, y * cells
        i, j = np.floor(a).astype(int), np.floor(b).astype(int)
        u, v = a - i, b - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        G = lambda p, q: g[q % cells, p % cells]  # noqa: E731
        return (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v

    wob = cloud(9, 1) * .0035
    # picture row 0 is the top; an upper course covers the lower one
    for r in range(-1, ROWS + 1):
        off = ((r % ROWS) * .37 % 1) * col_w
        look = np.random.default_rng(100 + r % ROWS)
        for c in range(COLS):
            j1, j2, t, p = look.uniform(-.006, .006), look.uniform(-.004, .004), look.normal(0, 1), look.uniform()
            for k in (-1, 0, 1):
                x0, bottom = (c + k * COLS) * col_w + off + j1, (r + 1) * row_h + j2
                u, v = (x + wob - x0) / col_w, (bottom + wob - y) / row_h  # 0..1 over its width, metres up from its foot in courses
                rad = .45
                corner = np.where((u > 1 - rad) & (v < rad * 1.15), np.hypot((u - 1 + rad) / rad, (rad * 1.15 - v) / (rad * 1.15)), 0)
                own = (u >= 0) & (u < 1.04) & (v >= 0) & (v < 1.9) & (corner <= 1)
                near = np.minimum.reduce([np.minimum(v * row_h, (1.04 - u) * col_w), np.where(corner > 0, (1 - corner) * rad * row_h, 9)])
                # later in the row lies under the one before; a lower course lies under the upper one
                h = 1000 - r * 10 - (u * .8) - v * .5
                put = own & (h > best)
                best[put], edge[put] = h[put], near[put]
                tone[put] = np.clip(t * .09 + (.25 if p > .92 else 0) - (.12 if p < .12 else 0), -.3, .4)
    fine = cloud(64, 3) * .5 + cloud(128, 4) * .5
    vein = np.clip(cloud(23, 5) * cloud(47, 6) * 3, 0, 1)
    lum = .40 * (1 + tone) * (1 + .10 * fine) + .10 * vein
    rim = np.exp(-edge / .0045)
    lum *= 1 - .8 * rim
    lum += .10 * np.exp(-((edge - .009) / .004) ** 2)  # split edge catches light
    lum = np.clip(lum, .03, 1)
    rgb = np.stack([lum * .985, lum * 1.0, lum * 1.02], -1).clip(0, 1)
    # relief: each slate rises towards its lower edge and drops there
    high = 1 - np.exp(-edge / .004) + .05 * fine + .10 * vein
    gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * 1.1
    gy = (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * 1.1
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    out = ROOT / "public/textures/house-models/scales"
    out.mkdir(parents=True, exist_ok=True)
    srgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055)
    Image.fromarray((srgb * 255 + .5).astype("u1")).save(out / "albedo.webp", quality=88, method=6)
    Image.fromarray(((n * .5 + .5) * 255 + .5).astype("u1")).save(out / "normal.webp", quality=90, method=6)
    mean = [round(float(v), 4) for v in rgb.reshape(-1, 3).mean(0)]
    (out.parent / "materials.json").write_text(json.dumps({"scales": {"size": [FIELD, FIELD], "normalSize": [FIELD, FIELD], "roughness": .75, "meanLinear": mean}}, indent=1) + "\n")


MATERIALS = {k: {"rough": .9} for k in ("render", "scales", "tiles", "clinker", "paving", "gravel", "trim", "glass", "pane")}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--soup")
    a = p.parse_args()
    scales()
    out = ROOT / "public/models/house-models"
    out.mkdir(parents=True, exist_ok=True)
    for far, name in ((True, "slate-gable.glb"), (False, "slate-gable-near.glb")):
        m = build(far)
        used = {k[1] for k in m.b}
        got = write_glb(out / name, m, ORIGIN, {k: v for k, v in MATERIALS.items() if k in used}, "house-models")
        by = {f"{g} {k}": sum(len(x[0]) for x in v) for (g, k), v in sorted(m.b.items())}
        print(name, sum(got.values()), "triangles,", (out / name).stat().st_size, "bytes", by)
        if a.soup and not far:
            np.savez_compressed(a.soup, **{f"{g}|{k}|{n}": np.concatenate([x[i] for x in v]) for (g, k), v in m.b.items() for i, n in enumerate(("P", "N", "uv", "c", "a"))})


if __name__ == "__main__":
    main()

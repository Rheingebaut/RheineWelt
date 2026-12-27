"""Builds the bodies of the trams, near, middle and far, without textures: colours are in the points.
  blender -b --python tools/assets/vehicles/trams/build.py -- --out public/models/vehicles/trams.glb
The lengths are those of src/traffic/stock/parts.ts: the driving rules count on them. Doors, windows, bogies and roof stand
as on the silver low-floor cars of the city; own drawing after photographs, without badges, letters or numbers."""
import argparse, math, pathlib, sys
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from skin import Geo, Side, disc, inside, lin, rect, write_glb

NEAR, MID, FAR = 0, 1, 2
SILVER, PALE, RED, BAND, RUBBER = "#8d9296", "#969b9f", "#b5121a", "#1d2024", "#0b0c0e"
GLASS, FARGLASS = "#ffffff", "#141a1e"
GREY, STEEL, YELLOW = "#6b7175", "#8b8f92", "#c79a1e"
UNDER = "#141516"
CREAM, OLDRED = "#c8be98", "#980f12"
LENGTH = dict(low_head=8.3, low_short=3.9, low_mid=3.9, low_long=5.9, low_tail=8.3, new_head=8.2, new_tail=8.2, new_short=3.8, new_long=6.1, old_front=9.6, old_middle=6.6, old_rear=9.6)
WIRE = 5.4


class Form:
    """Section and nose. `along` = -z on the side; round the nose it counts metres of the bend."""
    def __init__(s, W, y0, yw, top, half, cab, tuck, bulge, lean, D=.62, m=2.9, n=3., back=.2, face=.06):
        s.W, s.y0, s.yw, s.top, s.half, s.cab, s.tuck, s.bulge, s.lean, s.D, s.m, s.face = W, y0, yw, top, half, cab, tuck, bulge, lean, D, m, face
        # so far the front goes back over the roof that it meets the sides in one line
        s.set = D - lean(top) if cab else 0.
        s.turn = half - .66
        s.back = half - back
        s.zs = -half + face + D
        s.nose = -s.zs if cab else math.inf
        t = np.linspace(0, math.pi / 2, 400)
        def arc(x, y):
            l = np.concatenate(([0], np.cumsum(np.hypot(np.diff(x), np.diff(y))))); return x, y, l
        c, d = np.clip(np.cos(t), 0, 1), np.clip(np.sin(t), 0, 1); c[-1] = 0
        s.rx, s.ry, s.rl = arc(c ** (2 / n) * W * s.w(yw), yw + d ** (2 / n) * (top - yw))
        s.nx, s.nz, s.nl = arc(c ** (2 / m), d ** (2 / m) * D / W)
        s.nl = s.nl * W
        s.a0, s.a1 = -s.back, (s.nose + s.nl[-1] if cab else s.back)
        s.v1 = yw + s.rl[-1]

    def w(s, y):
        """Share of the full width at a height."""
        w = 1.
        if y < s.tuck[0]: w -= s.tuck[1] * ((s.tuck[0] - y) / (s.tuck[0] - s.y0)) ** 2
        if y > s.bulge[0]: w -= s.bulge[1] * ((y - s.bulge[0]) / (s.yw - s.bulge[0])) ** 2
        return w

    def at(s, side):
        def f(a, v):
            if v <= s.yw: x, y, up = s.W * s.w(v), v, 0.
            else:
                x, y = np.interp(v - s.yw, s.rl, s.rx), np.interp(v - s.yw, s.rl, s.ry)
                up = s.set * (1 - x / s.rx[0])
            if a <= s.nose: return np.array((side * x, y, -a))
            l = a - s.nose
            k, g = np.interp(l, s.nl, s.nx), np.interp(l, s.nl, s.nz) * s.W / s.D
            return np.array((side * x * k, y, s.zs + g * (s.lean(y) + up - s.D)))
        return f

    def front(s, x):
        """`along` for a place x metres from the middle of the face."""
        return s.nose + float(np.interp(-x / s.W, -s.nx, s.nl))
    def roof(s, x): return s.yw + float(np.interp(-x, -s.rx, s.rl))


def panes(a, b, wide=1.65, post=.06):
    n = max(1, round((b - a) / wide))
    return [(a + (b - a) * k / n + post / 2, a + (b - a) * (k + 1) / n - post / 2) for k in range(n)]


def side_of(g, f, side, level, base):
    s = Side(f.at(side), f.a0, f.a1, f.y0, f.v1, base)
    s.nose = f.nose
    rows = {NEAR: (.06, .13, .2, .28, .38, .55, .8), MID: (.1, .22, .4, .7), FAR: (.18, .5)}[level]
    for r in rows: s.cut((f.a0, f.yw + r * f.rl[-1]), (f.a1, f.yw + r * f.rl[-1]))
    for y in (f.tuck[0], f.bulge[0], f.yw): s.cut((f.a0, y), (f.a1, y))
    if level == NEAR:
        for y in (f.y0 + (f.tuck[0] - f.y0) * .5, (f.bulge[0] + f.yw) / 2): s.cut((f.a0, y), (f.a1, y))
    if f.cab:
        s.cut((f.nose, f.y0), (f.nose, f.v1))
        for k in {NEAR: np.linspace(0, 1, 17)[1:-1], MID: (.12, .25, .38, .55, .78), FAR: (.2, .45)}[level]:
            s.cut((f.nose + k * f.nl[-1], f.y0), (f.nose + k * f.nl[-1], f.v1))
        for y in {NEAR: np.arange(f.y0 + .15, f.yw, .22), MID: np.arange(f.y0 + .3, f.yw, .5), FAR: (1.1, 2.)}[level]:
            s.cut((f.nose, y), (f.a1, y))
    return s


def ends(g, f, level, z, out, dark="#26292c"):
    """Closes a body where it meets the next one, with a passage near by."""
    n = {NEAR: 7, MID: 4, FAR: 2}[level]
    prof = [(f.W * f.w(y), y) for y in (f.y0, f.tuck[0], f.bulge[0], f.yw)] + [(float(np.interp(k * f.rl[-1], f.rl, f.rx)), float(np.interp(k * f.rl[-1], f.rl, f.ry))) for k in (np.arange(1, n + 1) / n) ** 1.6]
    away = (0, 1.7, z - out)
    if level == FAR:
        for (xa, ya), (xb, yb) in zip(prof, prof[1:]): g.quad((-xa, ya, z), (xa, ya, z), (xb, yb, z), (-xb, yb, z), dark, out=away)
        return
    hole, lo, hi = .62, f.floor, f.floor + 2.02
    for (xa, ya), (xb, yb) in zip(prof, prof[1:]):
        for s in (-1, 1):
            if yb <= lo + 1e-6 or ya >= hi: g.quad((0, ya, z), (s * xa, ya, z), (s * xb, yb, z), (0, yb, z), dark, out=away)
            else:
                ca, cb = max(ya, lo), min(yb, hi)
                w = lambda y: xa + (xb - xa) * (y - ya) / max(1e-6, yb - ya)
                g.quad((s * hole, ca, z), (s * w(ca), ca, z), (s * w(cb), cb, z), (s * hole, cb, z), dark, out=away)
                if ca > ya: g.quad((0, ya, z), (s * xa, ya, z), (s * w(ca), ca, z), (0, ca, z), dark, out=away)
                if cb < yb: g.quad((0, cb, z), (s * w(cb), cb, z), (s * xb, yb, z), (0, yb, z), dark, out=away)


def window(s, z0, z1, y0, y1, level, r=.1, ring=.035, vent=None, frame=RUBBER):
    a0, a1 = -z1, -z0
    if level == FAR: return s.add(rect(a0 + .03, y0 + .03, a1 - .03, y1 - .03), FARGLASS, "glass")
    seg = 5 if level == NEAR else 2
    s.add(rect(a0, y0, a1, y1, r, seg), frame)
    s.add(rect(a0 + ring, y0 + ring, a1 - ring, y1 - ring, r - ring * .5, seg), GLASS, "glass", .016 if level == NEAR else 0., frame)
    if vent:
        s.add(rect(a0 + ring, vent - .016, a1 - ring, vent + .016), frame)
        if level == NEAR: s.add(rect((a0 + a1) / 2 - .012, vent, (a0 + a1) / 2 + .012, y1 - ring), frame)


# ------------------------------------------------------------------ inside
def seat(g, x, y, z, way, cloth, level, shell="#3b4146"):
    """One place; `way` -1 looks to -z. People sit with their feet at (x, y, z)."""
    b, w = -way, .205
    def bx(x0, y0, z0, x1, y1, z1, c, bevel=0., skip="b"): g.box(x0, y0, min(z0, z1), x1, y1, max(z0, z1), c, "room", bevel, skip)
    bx(x - w, y + .36, z - b * .2, x + w, y + .45, z + b * .22, cloth[0], .02 if level == NEAR else 0)
    bx(x - w, y + .4, z + b * .2, x + w, y + 1.02, z + b * .27, cloth[0], 0)
    bx(x - w + .05, y + 1.02, z + b * .21, x + w - .05, y + 1.18, z + b * .26, cloth[1], 0)
    if level == NEAR:
        bx(x - .05, y, z - .12, x + .05, y + .36, z + .12, shell, 0, "bt")
        g.tube([(x - .13, y + 1.17, z + b * .25), (x - .11, y + 1.25, z + b * .27), (x + .11, y + 1.25, z + b * .27), (x + .13, y + 1.17, z + b * .25)], .012, YELLOW, 4, "room")


def room(g, f, level, win, doors, z0, z1, sill, head, cloth, seats, bogie, cab):
    """What one sees through the glass: floor, ceiling with its lights, lining, seats, poles. Lit from above in its colours,
    for at night it is drawn as bright as they say."""
    fl, ce, x = f.floor, head + .2, f.W - .07
    wall, low, dark = "#8d9192", "#5b6063", "#33373a"
    g.quad((-x, fl, z0), (x, fl, z0), (x, fl, z1), (-x, fl, z1), "#3a3e41", "room", (0, 0, 0))
    g.quad((-x, ce, z0), (x, ce, z0), (x, ce, z1), (-x, ce, z1), "#b9bab4", "room", (0, 9, 0))
    for s in (-.55, .55): g.box(s - .08, ce - .05, z0 + .1, s + .08, ce, z1 - .1, "#fffdf2", "room", 0, "t")
    for s in (-1, 1):
        inner = (s * 9, 1.7, 0)
        gaps = [(d - .66, d + .66) for d in doors.get(s, ())]
        cuts = sorted([z0, z1] + [q for a, b in gaps for q in (a, b)])
        for a, b in zip(cuts[::2], cuts[1::2]):
            if b - a > .05: g.quad((s * x, fl, a), (s * x, fl, b), (s * x, sill, b), (s * x, sill, a), low, "room", inner)
        g.quad((s * x, head, z0), (s * x, head, z1), (s * (x - .22), ce, z1), (s * (x - .22), ce, z0), wall, "room", inner)
        open_ = sorted(list(win[s]) + [(d - .64, d + .64) for d in doors.get(s, ())])
        at = z0
        for a, b in open_ + [(z1, z1)]:
            if a - at > .02: g.quad((s * x, sill, at), (s * x, sill, a), (s * x, head, a), (s * x, head, at), wall, "room", inner)
            at = max(at, b)
    # seats two and two, each half looking to the middle of the body
    places = []
    for s in (-1, 1):
        for a, b in rows_of(z0 + (.1 if cab else .12), z1 - .15, doors.get(s, ())):
            n = max(1, int((b - a) / .8))
            step = (b - a) / n
            for i in range(n):
                z = a + step * (i + .5)
                way = -1 if (i % 4 < 2 or n < 3) else 1
                y = fl + (.0 if bogie is None or abs(z - bogie) > 1.25 else .0)
                for k, off in enumerate((.26 if f.W > 1.18 else .34, .7)):
                    if s < 0 and k and f.W < 1.18: continue
                    seat(g, s * (x - off), y, z, way, cloth, level)
                    if not k: places.append([round(s * (x - off), 3), round(y, 3), round(z, 3), way])
        for d in doors.get(s, ()):
            for e in (-1, 1):
                p = (s * (x - .1), d + e * .74)
                g.tube([(p[0], fl, p[1]), (p[0], ce, p[1])], .017, YELLOW, 6 if level == NEAR else 4, "room")
                if level == NEAR:
                    # a pane beside the entrance, only its upper bar
                    g.tube([(s * (x - .1), fl + .9, p[1]), (s * (x - .72), fl + .9, p[1])], .014, YELLOW, 5, "room")
            g.tube([(s * .28, fl, d), (s * .28, ce, d)], .017, YELLOW, 6 if level == NEAR else 4, "room")
    if level == NEAR:
        for s in (-1, 1): g.tube([(s * .36, ce - .2, z0 + .15), (s * .36, ce - .2, z1 - .15)], .014, YELLOW, 5, "room")
    seats.extend(places)


def rows_of(z0, z1, doors):
    out, a = [], z0
    for d in sorted(doors) + [math.inf]:
        b = z1 if d == math.inf else d - .82
        if b - a > .7: out.append((a, b))
        a = d + .82
    return out


def cabin(g, f, wall, desk, level, seats, wide=.95, deep=.28):
    """The driver's place: desk, seat, wall behind him."""
    x, fl = f.W - .08, f.floor
    y1 = f.yw - .12
    g.quad((-x, fl, wall), (x, fl, wall), (x, y1, wall), (-x, y1, wall), "#2b2f32", "room", (0, 1.5, wall + 9))
    g.quad((-x, fl, wall + .04), (x, fl, wall + .04), (x, y1, wall + .04), (-x, y1, wall + .04), "#4a4f52", "room", (0, 1.5, wall - 9))
    z = -f.half + f.face
    g.quad((-x * .55, fl, z + .3), (x * .55, fl, z + .3), (x, fl, wall), (-x, fl, wall), "#1c1e20", "room", (0, 0, 0))
    g.quad((-x * .8, y1, z + .75), (x * .8, y1, z + .75), (x, y1, wall), (-x, y1, wall), "#4b4f51", "room", (0, 9, 0))
    g.box(-wide, fl, z + deep, wide, desk, z + deep + .34, "#17191b", "room", .05, "b")
    if level == NEAR:
        g.box(-.42, desk - .02, z + .5, .42, desk + .1, z + .68, "#24282b", "room", .04, "b")
        g.box(.5, desk - .06, z + .6, .66, desk + .02, z + .85, "#24282b", "room", 0, "b")
    seat(g, 0, fl + .12, z + 1.2, -1, ("#22262a", "#22262a"), level)
    seats.append([0, round(fl + .12, 3), round(z + 1.2, 3), -1, "driver"])


# ------------------------------------------------------------------ below and above
def bogie(g, z, base, r, wide, level, open_):
    """Two axles; `open_`: seen from the side, with frame, springs and brakes."""
    sides = {NEAR: 24, MID: 12, FAR: 8}[level]
    for dz in (-base / 2, base / 2):
        for s in (-1, 1):
            x = s * .76
            if level == FAR: g.drum(x, r, z + dz, r, .12, "#2b2927", "#242220", sides, faces=(s,)); continue
            g.drum(x, r, z + dz, r, .11, "#8f8a82", "#2f2c29", sides, faces=(s,))
            g.drum(x - s * .05, r, z + dz, r + .025, .02, "#57534d", "#2a2725", sides, faces=(s,))
            if level == NEAR:
                g.drum(x + s * .012, r, z + dz, r * .72, .11, "#3a3734", "#4a4641", 18, faces=(s,))
                g.drum(x + s * .05, r, z + dz, r * .3, .12, "#2a2826", "#6a655d", 12, faces=(s,))
        if level == NEAR: g.tube([(-.76, r, z + dz), (.76, r, z + dz)], .06, "#24221f", 8)
    if not open_ or level == FAR:
        if open_:
            for s in (-1, 1): g.box(s * wide - .05, r * .7, z - base / 2 - r, s * wide + .05, r * 1.6, z + base / 2 + r, "#1b1c1d")
        return
    for s in (-1, 1):
        x = s * wide
        # the frame is a beam that hangs down between the wheels
        g.box(x - .05, r * 1.05, z - base / 2 - .18, x + .05, r * 1.55, z + base / 2 + .18, "#232526", bevel=.02)
        g.box(x - .055, r * .55, z - .34, x + .055, r * 1.1, z + .34, "#1f2122")
        for dz in (-base / 2, base / 2):
            g.box(x - .07, r * .72, z + dz - .11, x + .07, r * 1.3, z + dz + .11, "#2e3031", bevel=.02)
            if level == NEAR:
                g.drum(x + s * .07, r, z + dz, .075, .04, "#4d4f50", "#5d5f60", 12, faces=(s,))
                k = dz * (1 - (r + .05) / abs(dz)); g.box(x - .07, r * .6, z + k - .04, x - .01, r * 1.2, z + k + .04, "#3a2f28")
        if level == NEAR:
            for dz in (-.17, .17):
                g.tube([(x + s * .03, r * 1.0, z + dz), (x + s * .03, r * 1.9, z + dz)], .06, "#3b3e40", 8)
                for k in range(4): g.tube([(x + s * .03, r * (1.1 + .2 * k), z + dz), (x + s * .03, r * (1.1 + .2 * k) + .025, z + dz)], .075, "#55585a", 8)
            g.tube([(x + s * .04, r * .8, z - base / 2 + .2), (x + s * .04, r * .62, z + base / 2 - .2)], .018, "#4b4d4e", 5)
    g.box(-wide + .05, r * .8, z - .3, wide - .05, r * 1.5, z + .3, UNDER)


def crate(g, x0, z0, x1, z1, y0, y1, level, colour=GREY, ribs=0):
    """A box on the roof, its sides going down into it, with cooling slots."""
    b = .035 if level == NEAR else .02 if level == MID else 0
    g.box(x0, y0 - .16, z0, x1, y1, z1, colour, bevel=b, skip="b")
    if level != NEAR: return
    g.box(x0 - .02, y0 - .16, z0 - .02, x1 + .02, y0 + .03, z1 + .02, "#3a3d40", skip="b")
    for s, x in ((-1, x0), (1, x1)):
        n = ribs
        for i in range(n):
            z = z0 + .12 + (z1 - z0 - .24) * (i + .5) / n
            w = (z1 - z0 - .24) / n * .3
            g.quad((x + s * .004, y0 + .07, z - w), (x + s * .004, y0 + .07, z + w), (x + s * .004, y1 - .06, z + w), (x + s * .004, y1 - .06, z - w), "#2b2e31", out=(0, y0, z))


def cowl(g, z0, z1, level, c="#737b80", up=3.68):
    """The grey hood over the driver with the cooling in it: a slope in front, slots at the sides, a small lamp."""
    m = (0, 3.3, (z0 + z1) / 2)
    lo, hi = [(-.8, z0), (.8, z0), (.98, z1), (-.98, z1)], [(-.72, z0 + .42), (.72, z0 + .42), (.78, z1 - .2), (-.78, z1 - .2)]
    for i in range(4):
        (ax, az), (bx, bz), (cx, cz), (dx, dz) = lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]
        g.quad((ax, 3.2, az), (bx, 3.2, bz), (cx, up, cz), (dx, up, dz), c, out=m)
    g.quad(*[(x, up, z) for x, z in hi], "#3f464b", out=m)
    if level != NEAR: return
    for s in (-1, 1):
        for i in range(8):
            z = z0 + .75 + i * (z1 - z0 - 1.3) / 7
            q = lambda y, d: ((lambda k, t: s * (.8 + .18 * k - (.08 + .12 * k) * t + .012))((z - z0) / (z1 - z0), (y - 3.2) / (up - 3.2)), y, z + d)
            g.quad(q(3.46, -.05), q(3.46, .05), q(up - .07, .05), q(up - .07, -.05), "#23282c", out=m)
    g.box(-.05, 3.5, z0 + .16, .05, 3.58, z0 + .3, "#1c1f21")
    g.drum(0, 3.54, z0 + .155, .032, .01, None, "#ffffff", 12, "z", "lamp", (-1,))


def single_arm(g, y, z, level):
    """Current collector with one bent arm, as the low cars have it: foot, lower arm, knee, upper arm, bow with two strips."""
    dark, k = "#2a2b2d", {NEAR: 8, MID: 5, FAR: 3}[level]
    knee = (y + .95, z + 1.05)
    if level != FAR:
        for s in (-1, 1):
            g.tube([(s * .42, y + .12, z - .55), (s * .42, y + .12, z + .55)], .028, dark, k)
            for dz in (-.5, .5):
                g.tube([(s * .42, y - .05, z + dz), (s * .42, y + .1, z + dz)], .045, "#7b3d2c", k)
        for dz in (-.5, -.1, .5): g.tube([(-.42, y + .12, z + dz), (.42, y + .12, z + dz)], .024, dark, k)
        if level == NEAR:
            g.drum(0, y + .17, z - .3, .06, .5, dark, dark, 10)
            g.tube([(.16, y + .16, z + .1), (.1, knee[0] - .3, knee[1] - .2)], .01, "#4a4c4e", 4)
    g.tube([(0, y + .14, z - .35), (0, knee[0], knee[1])], .042, dark, k)
    if level == NEAR: g.drum(0, knee[0], knee[1], .06, .2, dark, dark, 10)
    head = (WIRE - .1, z - .35)
    for s in (-1, 1):
        g.tube([(s * .06, knee[0], knee[1]), (s * .3, head[0], head[1])], .02, dark, max(3, k - 2))
    if level != FAR:
        g.tube([(-.3, head[0], head[1]), (.3, head[0], head[1])], .018, dark, k)
        if level == NEAR:
            g.tube([(-.24, head[0] - .3, head[1] + .25), (.24, head[0] - .3, head[1] + .25)], .012, dark, 4)
            g.tube([(0, y + .3, z - .15), (0, knee[0] - .06, knee[1] - .1)], .012, "#55585a", 4)
    bow(g, head, level)


def bow(g, head, level):
    y, z = head
    dark, strip = "#2a2b2d", "#1a1a1b"
    for dz in ((-.17, .17) if level != FAR else (0,)):
        pts = [(-.8, WIRE - .2, z + dz), (-.68, WIRE - .06, z + dz), (-.5, WIRE, z + dz), (.5, WIRE, z + dz), (.68, WIRE - .06, z + dz), (.8, WIRE - .2, z + dz)]
        g.tube(pts if level != FAR else pts[2:4], .018, strip if level != FAR else dark, 5 if level == NEAR else 3)
    if level == NEAR:
        for s in (-1, 1): g.tube([(s * .3, y, z - .17), (s * .3, y, z + .17)], .014, dark, 5)


def scissors(g, y, z, level):
    """The older kind: two arms that open like scissors."""
    dark, k = "#2f3133", {NEAR: 7, MID: 4, FAR: 3}[level]
    knee = y + .12 + (WIRE - y - .2) * .5
    out = (-.62, .62)
    if level != FAR:
        for s in (-1, 1): g.tube([(s * .62, y + .1, z - .75), (s * .62, y + .1, z + .75)], .03, dark, k)
        for dz in (-.7, 0, .7): g.tube([(-.62, y + .1, z + dz), (.62, y + .1, z + dz)], .028, dark, k)
        for s in (-1, 1):
            for dz in (-.6, .6):
                g.tube([(s * .62, y - .1, z + dz), (s * .62, y + .08, z + dz)], .05, "#7b3d2c", k)
    for e in (-1, 1):
        for x in out:
            g.tube([(x, y + .12, z + e * .3), (x * .92, knee, z + e * 1.12)], .03, dark, k)
            g.tube([(x * .92, knee, z + e * 1.12), (x * .55, WIRE - .1, z + e * .14)], .02, dark, max(3, k - 2))
        if level != FAR:
            g.tube([(-.6, knee, z + e * 1.12), (.6, knee, z + e * 1.12)], .02, dark, k)
            g.tube([(-.57, knee, z + e * 1.12), (.34, WIRE - .1, z + e * .14)], .011, dark, 4)
            g.tube([(.57, knee, z + e * 1.12), (-.34, WIRE - .1, z + e * .14)], .011, dark, 4)
    bow(g, (WIRE - .1, z), level)


def under(g, f, z0, z1, level, y=None):
    y = y or f.y0 + .03
    g.box(-f.W + .12, y, z0, f.W - .12, f.floor - .02, z1, UNDER, skip="t")


def lamp(s, a, y, r, level, surface="lamp", colour="#ffffff", ring="#4d5254", depth=.02):
    n = {NEAR: 18, MID: 10, FAR: 6}[level]
    if ring and level != FAR: s.add(disc(a, y, r * 1.28, n), ring, depth=-.004)
    s.add(disc(a, y, r, n), colour, surface, depth if level == NEAR else 0., "#5a5f62")


def around(f, pts):
    """Outline given in metres from the middle of the face."""
    return [(f.front(x), y) for x, y in pts]


def board(g, f, side, x1, y0, y1, level, off=.004):
    """Half of the display over the windscreen; it follows the bend."""
    n = 5 if level == NEAR else 2
    at = f.at(side)
    a = [f.front(x1 * (1 - i / n)) for i in range(n + 1)]
    for i in range(n):
        q = [at(a[i], y0), at(a[i + 1], y0), at(a[i + 1], y1), at(a[i], y1)]
        q = [p - np.array((0, 0, off)) for p in q]
        uv = [(.5 - p[0] / x1 / 2, v) for p, v in zip(q, (0, 0, 1, 1))]
        for t in ((0, 1, 2), (0, 2, 3)):
            p, w = [q[j] for j in t], [uv[j] for j in t]
            if np.cross(p[1] - p[0], p[2] - p[0])[2] > 0: p, w = p[::-1], w[::-1]
            g.tri("display", p, (np.array((0, 0, -1.)),) * 3, (1., 1., 1.), w)


def mirror(g, s, base, out, y0, y1, level, colour="#17191b"):
    """Arm and glass; `out` = middle of the glass."""
    if level != FAR: g.tube([base, (base[0] + s * .1, base[1] + .03, base[2] - .12), (out[0], y1 + .04, out[1]), (out[0], y1 - .05, out[1])], .018, colour, 6 if level == NEAR else 4)
    x, z = out
    g.box(x - .075, y0, z - .05, x + .075, y1, z + .05, colour, bevel=.02 if level == NEAR else 0)
    if level == NEAR: g.quad((x - .06, y0 + .03, z + .052), (x + .06, y0 + .03, z + .052), (x + .06, y1 - .05, z + .052), (x - .06, y1 - .05, z + .052), "#7d8a92", out=(x, y0, z))


# ------------------------------------------------------------------ the low-floor cars
def modern(id, level, seats, right, left, wheels, cab=False, collector=False, round_=False, tail=False):
    """`right`, `left`: middles of its doors, metres behind the middle of the body; `tail`: the end without a driver."""
    half = LENGTH[id] / 2
    lean = (lambda y: .2 * max(0, y - 1.02) + .035 * max(0, y - 1.02) ** 2 + .1 * max(0, .62 - y)) if round_ else (lambda y: .135 * max(0, y - 1.02) + .03 * max(0, y - 1.02) ** 2 + .1 * max(0, .62 - y))
    f = Form(1.2, .24, 2.92, 3.46, half, cab, (.8, .045), (2.45, .02), lean, D=1.4 if round_ else 1.2, m=2.7 if round_ else 3.2)
    f.floor = .36
    g = Geo()
    z0 = -half + .77 if cab else -f.back  # as `start` in trams.ts
    glass, panel = (z0 - .1, z0 + .95), (z0 + .95, z0 + 1.72)
    first, last = panel[1] + .12 if cab else -f.back + .18, f.back - .18
    # silver all round with a dark band of windows; the operator's red only as a field behind the driver's window
    body, skirt = SILVER, "#888d91"
    doors = {1: right, -1: left}
    win = {}
    for s in (-1, 1):
        S = side_of(g, f, s, level, lambda a, v: body)
        A0, A1 = f.a0, (f.turn - .02 if cab else f.a1)
        S.add(rect(A0, f.y0, A1, .72), skirt)
        if not round_: S.add(rect(A0, 1.22, -(panel[1] + .02) if cab else A1, 2.62), BAND)
        if level != FAR: S.add(rect(A0, .955, -panel[1] if cab else A1, .966), "#565b5f")
        S.add(rect(A0, f.roof(1.02), f.a1, f.v1), "#90959a")
        S.add(rect(A0, 2.615, A1, 2.645), "#4a5055")
        D = doors[s]
        w, a = [], first
        for d in D + [math.inf]:
            b = last if d == math.inf else d - .77
            # the later car has single windows in the silver, the short bodies one large one
            if round_ and not cab and not D: w += [(a + .5, b - .62)]
            elif b - a > .4: w += panes(a + .06, b - .06, 2.4, .2) if round_ else panes(a, b)
            a = d + .77
        win[s] = w
        for i, (a, b) in enumerate(w): window(S, a, b, 1.3, 2.56, level, vent=2.16 if i % 2 == 0 and b - a > .9 else None)
        for d in D:
            if level != FAR: S.add(rect(-d - .7, .34, -d + .7, 2.6, .04, 2 if level == NEAR else 0), RUBBER)
            for a, b in ((d - .655, d - .018), (d + .018, d + .655)):
                deep = .022 if level == NEAR else 0.
                leaf = SILVER
                if level == FAR:
                    S.add(rect(-b, .4, -a, 2.54), leaf); S.add(rect(-b + .13, .84, -a - .13, 2.4), FARGLASS, "glass"); continue
                S.add(rect(-b, .41, -a, 2.55, .02, 1), leaf, depth=deep)
                # a silver leaf with one tall pane in a black frame, a grille at the feet
                S.add(rect(-b + .1, .8, -a - .1, 2.45, .06, 3 if level == NEAR else 1), RUBBER, depth=deep)
                S.add(rect(-b + .125, .825, -a - .125, 2.425, .045, 3 if level == NEAR else 1), GLASS, "glass", deep + (.012 if level == NEAR else 0))
                if level == NEAR:
                    for k in range(4): S.add(rect(-b + .16, .5 + k * .05, -a - .16, .52 + k * .05), "#4b5054", depth=deep)
                if level == NEAR:
                    m = -(b - .042) if a < d - .1 else -(a + .042)
                    S.add(disc(m, 1.22, .036, 12), "#c9cdce", depth=deep - .008); S.add(disc(m, 1.22, .024, 10), "#a3151a", depth=deep - .012)
            S.add(rect(-d - .64, .345, -d + .64, .405), "#2a2d30")
        if level == NEAR:
            for q in ((f.a0 + .1,) + ((f.a1 - .1,) if not cab else ())): S.add(rect(q - .006, f.y0, q + .006, 2.95), "#33373a")
            # flaps in the skirt, their joints and locks
            for a, b in rows_of(first - .1, last + .1, D):
                if b - a < .9: continue
                m, h = (a + b) / 2, min(1.5, b - a) / 2
                S.add(rect(-m - h, .3, -m + h, .69, .02, 2), "#43484b"); S.add(rect(-m - h + .009, .309, -m + h - .009, .681, .018, 2), skirt)
                for e in (-1, 1): S.add(disc(-m + e * (h - .09), .64, .014, 8), "#2a2d2f")
        if level != FAR:
            q = -(f.back - .35)
            S.add(rect(q - .05, .84, q + .05, .885, .015, 2), "#d9730e", depth=-.012)
        if cab:
            # window of the driver, the red field behind it
            S.add([(-glass[1], 1.1), (-glass[0], 1.1), (-glass[0] - .06, 2.62), (-glass[1], 2.62)] if level == FAR else rect(-glass[1], 1.1, -glass[0], 2.62, .1, 4 if level == NEAR else 2), RUBBER)
            S.add(rect(-glass[1] + .05, 1.16, -glass[0] - .05, 2.56, .08 if level != FAR else 0, 4 if level == NEAR else 2), FARGLASS if level == FAR else GLASS, "glass", .014 if level == NEAR else 0)
            if level == NEAR: S.add(rect(-glass[0] - .42, 1.2, -glass[0] - .39, 2.52), RUBBER)
            S.add(rect(-panel[1], 1.1, -panel[0], 2.62), RED)
            face(S, g, f, s, level, round_, tail)
        S.build(g)
        if cab: board(g, f, s, .74, 2.6, 2.84, level)
    ends(g, f, level, f.back, 1)
    if not cab: ends(g, f, level, -f.back, -1)
    under(g, f, z0 + (.6 if cab else .05), f.back - .05, level)
    if level != FAR:
        g_z0 = panel[0] + .05 if cab else -f.back
        room(g, f, level, win, doors, g_z0, f.back, 1.3, 2.56, ("#31466f", "#41588a"), seats, None, cab)
        if cab: cabin(g, f, panel[0], 1.04, level, seats, .7 if round_ else .8, .36)
    # under the driver a small running bogie, the others are driven
    if cab: bogie(g, -half + 1.95, 1.1, .215, .92, level, False)
    elif wheels: bogie(g, 0, 1.8, .3, .92, level, False)
    top = 3.44
    if cab:
        if not tail: cowl(g, z0 + (-.12 if not round_ else .15), z0 + 2.3, level, "#8b9195" if round_ else "#737b80")
        if level != FAR: crate(g, -.7, 1.1, .7, 2.6, top, 3.66, level, GREY, 7)
        if level == NEAR:
            g.tube([(-.88, top - .02, z0 + .6), (-.88, top + .04, z0 + .9), (-.88, top + .04, f.back - .3)], .022, "#3a3d40", 6)
            g.tube([(.35, top, z0 + .55), (.35, top + .32, z0 + .5)], .008, "#1c1d1e", 4)
    elif collector:
        single_arm(g, top + .06, -.1, level)
        if level != FAR: crate(g, -.6, 1.0 if LENGTH[id] < 5 else 1.5, .6, 1.6 if LENGTH[id] < 5 else 2.5, top, 3.7, level, GREY, 4)
    else:
        l = half - .55
        crate(g, -.76, -l, .76, l if LENGTH[id] < 5 else -.1, top, 3.72, level, GREY, 8)
        if LENGTH[id] > 5: crate(g, -.6, .35, .6, l, top, 3.62, level, "#7b8285", 5)
        if level == NEAR: g.tube([(.88, top - .02, -f.back + .1), (.88, top + .04, -f.back + .3), (.88, top + .04, f.back - .3), (.88, top - .02, f.back - .1)], .022, "#3a3d40", 6)
    if cab and not tail:
        for s in (-1, 1): mirror(g, s, (s * 1.12, 2.7, z0 - .12), (s * 1.36, z0 - .3), 2.06, 2.42, level)
        if level == NEAR:
            z = -half + f.face
            g.tube([(-.1, 1.16, z - .02), (.05, 1.18, z + .0), (.62, 1.85, z + .11)], .012, RUBBER, 5)
            g.tube([(.3, 1.3, z + .015), (.76, 2.2, z + .24)], .011, RUBBER, 4)
    return g


def face(S, g, f, s, level, round_, tail):
    """The front: windscreen in a black mask, bumper, lamps."""
    n = 4 if level == NEAR else 2
    def field(w, y0, y1, r): return around(f, [(max(0, x), y) for x, y in rect(-w, y0, w, y1, r, 6 if level == NEAR else 2)])
    if round_:
        S.add(field(1.03, 1.14, 3.0, .17), RUBBER)
        S.add(field(.985, 1.185, 2.55, .13), FARGLASS if level == FAR else GLASS, "glass", .012 if level == NEAR else 0)
        # two lamps in one long opening
        n = 8 if level == NEAR else 3
        t = np.linspace(-math.pi / 2, math.pi / 2, n + 1)
        if level != FAR: S.add(around(f, [(.92 + .06 * math.cos(u), .95 + .06 * math.sin(u)) for u in t] + [(.62 - .06 * math.cos(u), .95 - .06 * math.sin(u)) for u in t]), "#15171a")
        what = ("tail", "#d3170c") if tail else ("lamp", "#ffffff")
        for x in (.9, .65): lamp(S, f.front(x), .95, .043, level, *what, ring=None)
        S.add(around(f, [(1.0, .655), (1.13, .665), (1.13, .7), (1.0, .69)]), "#d3170c", "tail")
        if level == NEAR: S.add(around(f, [(.66, .672), (1.0, .672), (1.0, .68), (.66, .68)]), "#565b5f")
        # the cushion in the middle
        def cushion(a, y):
            x = f.W * float(np.interp(a - f.nose, f.nl, f.nx))
            u, v = min(1, max(0, x / .68)), min(1, abs(y - .51) / .27)
            return -.15 * math.sqrt(max(0, (1 - u ** 6) * (1 - v ** 4)))
        S.add(around(f, [(0, .25), (.68, .25), (.68, .7), (.6, .78), (0, .78)]), "#8d9296", depth=cushion if level != FAR else 0, wall="#8d9296")
        if level != FAR:
            for y in (.3, .36, .45, .6, .68, .73, .76) if level == NEAR else (.4, .66): S.cut((f.front(.7), y), (f.a1, y))
            for x in (.66, .62, .56, .45, .3) if level == NEAR else (.6, .4): S.cut((f.front(x), .25), (f.front(x), .78))
    else:
        # a tall flat windscreen with narrow silver posts; the board stands behind its upper part
        S.add(field(1.04, 1.12, 3.02, .05), RUBBER)
        S.add(field(1.0, 1.165, 2.55, .04), FARGLASS if level == FAR else GLASS, "glass", .012 if level == NEAR else 0)
        # three round lamps one above the other: the end light, the headlamp, a small one
        lamp(S, f.front(.87), 1.0, .05, level, "tail", "#d3170c", "#1c1f21")
        lamp(S, f.front(.86), .878, .062, level)
        lamp(S, f.front(.75), .825, .024, level, "paint", "#7a4a14", "#1c1f21")
    if not round_:
        # the bumper: a wedge that grows out of the side towards the front, wider than the car, its edge bevelled
        a, y0 = f.turn - 1.75, f.y0
        top = lambda x: .53 + .22 * min(1, max(0, (x - a) / 1.75))
        def swell(x, y):
            t = min(1, max(0, (x - a) / 1.75)); h = top(x)
            return -.15 * t * min(1, max(0, (h - y) / .1), max(0, .35 + (y - y0) / .16))
        S.add([(a, y0), (f.a1, y0), (f.a1, .75), (f.turn, .75), (a, .53)], "#8d9296", depth=swell if level != FAR else 0, wall="#8d9296")
        if level != FAR:
            S.cut((a, .43), (f.turn, .65)); S.cut((f.turn, .65), (f.a1, .65)); S.cut((a, .345), (f.a1, .345))
        for k in ((.35, .7, 1.05, 1.4) if level == NEAR else (.8,) if level == MID else ()): S.cut((a + k, y0), (a + k, top(a + k)))


# ------------------------------------------------------------------ the older high-floor car
def old(id, level, seats):
    end = id[4:]
    half, cab = LENGTH[id] / 2, end != "middle"
    f = Form(1.17, .62, 2.72, 3.14, half, cab, (.95, .03), (2.3, .05), lambda y: .1 * max(0, y - 1.7) + .03 * max(0, y - 1.7) ** 2, D=.95, m=2.15, n=2.6, back=.16, face=.0)
    f.floor = .92
    g = Geo()
    ds = -1 if end == "rear" else 1
    start = -half + .8
    big = (start + .1, start + 1.35)
    doors = [start + 2.05, 2.9] if cab else [0.]
    first = big[1] + .25 if cab else -f.back + .2
    allw = panes(first, f.back - .2, 1.02, .14)
    e = [first] + [q for d in doors if d > first for q in (d - .8, d + .8)] + [f.back - .2]
    beside = [p for a, b in zip(e[::2], e[1::2]) if b - a > .4 for p in panes(a, b, 1.02, .14)]
    win = {ds: beside, -ds: allw}
    for s in (-1, 1):
        S = side_of(g, f, s, level, lambda a, v: CREAM)
        S.add(rect(f.a0, f.roof(1.0), f.a1, f.v1), "#767c7a")
        S.add(rect(f.a0, .98, f.a1, 1.5), OLDRED)
        S.add(rect(f.a0, 2.6, f.a1, 2.655), OLDRED)
        D = doors if s == ds else []
        for a, b in win[s]:
            window(S, a, b, 1.74, 2.53, level, r=.11, ring=.028, frame=RUBBER)
            if level == FAR: continue
            # the upper part slides: bright frames
            S.add(rect(-b + .03, 2.27, -a - .03, 2.295), "#a7aaa8")
            if level == NEAR:
                m = -(a + b) / 2
                S.add(rect(m - .012, 2.29, m + .012, 2.5), "#a7aaa8"); S.add(rect(-b + .03, 2.487, -a - .03, 2.502), "#a7aaa8")
        for d in D:
            if level != FAR: S.add(rect(-d - .68, .74, -d + .68, 2.57, .06, 3 if level == NEAR else 1), RUBBER)
            for k in ((-.655, -.335), (-.325, -.02), (.02, .325), (.335, .655)):
                a, b = d + k[0], d + k[1]
                deep = .03 if level == NEAR else 0.
                if level == FAR:
                    S.add(rect(-b, .78, -a, 2.55), CREAM); S.add(rect(-b + .05, 1.0, -a - .05, 2.42), FARGLASS, "glass"); continue
                S.add(rect(-b, .8, -a, 2.55), CREAM, depth=deep)
                for y0, y1 in ((.96, 1.56), (1.68, 2.44)):
                    S.add(rect(-b + .045, y0 - .015, -a - .045, y1 + .015, .08, 3 if level == NEAR else 1), RUBBER, depth=deep)
                    S.add(rect(-b + .06, y0, -a - .06, y1, .07, 3 if level == NEAR else 1), GLASS, "glass", deep + (.008 if level == NEAR else 0))
            S.add(rect(-d - .68, .66, -d + .68, .74), "#3c3f41")
            if level == NEAR:
                S.add(disc(-d + .8, 1.42, .05, 14), "#cfcaa8"); S.add(disc(-d + .8, 1.42, .03, 12), "#8a8c55", depth=-.008)
        if level != FAR:
            q = -(f.back - .28)
            for y in (1.98, 2.12): S.add(rect(q - .03, y, q + .03, y + .1, .01, 1), "#c2410c", depth=-.014)
        if level == NEAR: S.add(rect(f.a0 + .24, f.y0, f.a0 + .248, 2.72), "#7f7a64")
        if cab:
            window(S, big[0], big[1], 1.62, 2.53, level, r=.12, ring=.03)
            far = level == FAR
            # two panes with a post between them, their outer corners round
            def screen(w, y0, y1, r, post): return around(f, [(max(post, q), y) for q, y in rect(-w, y0, w, y1, r, 6 if level == NEAR else 2)])
            S.add(screen(.985, 1.585, 2.575, .24, 0), RUBBER)
            S.add(screen(.95, 1.62, 2.54, .21, .03), FARGLASS if far else GLASS, "glass", .014 if level == NEAR else 0)
            # the red band dips to a point under the windscreen
            S.add(around(f, [(0, 1.5), (0, 1.36), (.12, 1.36), (.5, 1.5)]), OLDRED)
            lamp(S, f.front(.62), 1.22, .095, level, ring="#b9bbb8")
            lamp(S, f.front(.86), 1.22, .05, level, "tail", "#d3170c", ring="#8d8f8c")
            S.add([(f.nose + .1, .64), (f.a1, .64), (f.a1, .8), (f.nose + .1, .8)], "#26282a", depth=(lambda x, y: -.055 * min(1, max(0, (x - f.nose - .1) / .35))) if level != FAR else 0, wall="#26282a")
        S.build(g)
        if cab: board(g, f, s, .46, 2.6, 2.8, level, .012)
    ends(g, f, level, f.back, 1)
    if not cab: ends(g, f, level, -f.back, -1)
    # below: the frame, boxes between the bogies
    wheels = [-half + 2.3] if cab else [-half + .1, half - .1]
    g.box(-1.0, .66, -f.back + (.9 if cab else .05), 1.0, f.floor - .02, f.back - .05, UNDER, skip="t")
    if level != FAR and cab:
        for s in (-1, 1):
            g.box(s * .98 - .06, .34, .2, s * .98 + .06, .68, 1.7, "#2a2c2d", bevel=.02, skip="t")
            g.box(s * .96 - .06, .4, 1.95, s * .96 + .06, .68, 3.0, "#242628", bevel=.02, skip="t")
    for z in wheels: bogie(g, z, 1.8, .33, .95, level, True)
    if level != FAR:
        z0 = big[1] + .12 if cab else -f.back
        room(g, f, level, win, {ds: doors, -ds: []}, z0, f.back, 1.74, 2.53, ("#5a2f22", "#6b3a2b"), seats, None, cab)
        if cab: cabin(g, f, z0 - .06, 1.58, level, seats, .66, .3)
    top = 3.12
    if level != FAR:
        for z in ((-1.2, 1.4) if end != "front" else (3.0,)):
            crate(g, -.5, z, .5, z + 1.1, top, 3.42, level, "#4d5355", 6)
        if level == NEAR:
            for s in (-1, 1): g.tube([(s * .72, top - .03, -half + 1.3), (s * .72, top + .05, -half + 1.6), (s * .72, top + .05, f.back - .2)], .018, "#3a3d3e", 5)
    if end == "front":
        scissors(g, top + .1, -half + 3.4, level)
        if level != FAR: crate(g, -.45, 1.0, .45, 2.1, top, 3.4, level, "#4d5355", 6)
    if cab:
        for s in (-1, 1): mirror(g, s, (s * 1.0, 2.5, -half + .55), (s * 1.32, -half + .2), 1.98, 2.3, level)
        if level == NEAR:
            for x in (-.45, .5): g.tube([(x, 1.6, -half + .03), (x + .22, 2.15, -half + .1)], .011, RUBBER, 5)
            g.tube([(-.2, .68, -half - .1), (.2, .68, -half - .1)], .035, "#1c1e1f", 6)
    return g


def rib(level, kind):
    """One fold of the bellows, 7 cm deep, its middle at 0: put one behind the other from body to body they bend with the track."""
    g = Geo()
    f = Form(1.12, .5, 2.86, 3.3, 2, False, (.7, .03), (2.4, .03), None) if kind != "old" else Form(1.06, .72, 2.6, 2.98, 2, False, (.95, .03), (2.3, .03), None, n=2.6)
    n = {NEAR: 7, MID: 4, FAR: 2}[level]
    p = [(f.W * f.w(y), y) for y in (f.y0, f.yw)] + [(float(np.interp(k * f.rl[-1], f.rl, f.rx)), float(np.interp(k * f.rl[-1], f.rl, f.ry))) for k in (np.arange(1, n + 1) / n) ** 1.3]
    ring = [(x, y) for x, y in p] + [(-x, y) for x, y in p[-2::-1]]
    c = (0, 1.8)
    def shrunk(x, y, d):
        l = math.hypot(x - c[0], y - c[1]); return x - (x - c[0]) / l * d, y - (y - c[1]) / l * d
    outer, inner = lin("#3b3f43"), lin("#0d0e10")
    steps = ((-.036, .055, inner), (-.012, .0, outer), (.012, .0, outer), (.036, .055, inner)) if level == NEAR else ((-.036, .05, inner), (0, 0, outer), (.036, .05, inner))
    for a, b in zip(ring, ring[1:]):
        for (z0, d0, c0), (z1, d1, c1) in zip(steps, steps[1:]):
            q = [np.array((*shrunk(*a, d0), z0)), np.array((*shrunk(*b, d0), z0)), np.array((*shrunk(*b, d1), z1)), np.array((*shrunk(*a, d1), z1))]
            nn = np.cross(q[2] - q[0], q[3] - q[1]); nn /= np.linalg.norm(nn)
            cs = [c0, c0, c1, c1]
            if np.dot(nn, sum(q) / 4 - np.array((0, 1.8, 0))) < 0: q, nn, cs = q[::-1], -nn, cs[::-1]
            for t in ((0, 1, 2), (0, 2, 3)): g.tri("paint", [q[i] for i in t], (nn,) * 3, tuple(cs[i] for i in t))
    return g


BODIES = {
    "low_head": lambda l, q: modern("low_head", l, q, [-.93, 2.9], [], True, cab=True),
    "low_tail": lambda l, q: modern("low_tail", l, q, [], [1.1], True, cab=True, tail=True),
    "low_short": lambda l, q: modern("low_short", l, q, [], [], True),
    "low_mid": lambda l, q: modern("low_mid", l, q, [], [], True, collector=True),
    "low_long": lambda l, q: modern("low_long", l, q, [-1.2, 1.2], [], False),
    # two doors on the right, one on the left; turned round at the other end that makes four a side
    "new_head": lambda l, q: modern("new_head", l, q, [-.9, 2.2], [-.9], True, cab=True, round_=True),
    "new_tail": lambda l, q: modern("new_tail", l, q, [-.9, 2.2], [-.9], True, cab=True, round_=True, tail=True),
    "new_short": lambda l, q: modern("new_short", l, q, [], [], True, round_=True),
    "new_long": lambda l, q: modern("new_long", l, q, [0.], [0.], False, collector=True, round_=True),
    "old_front": lambda l, q: old("old_front", l, q), "old_middle": lambda l, q: old("old_middle", l, q), "old_rear": lambda l, q: old("old_rear", l, q),
}
#: Most triangles of one body, near, middle, far.
BUDGET = (14000, 4800, 1200)

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); ap.add_argument("--only", default="")
    o = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    nodes, seats = {}, {}
    for id, make in BODIES.items():
        if o.only and not id.startswith(o.only): continue
        row = []
        for level, name in enumerate(("near", "mid", "far")):
            q = []
            g = nodes[f"{id}.{name}"] = make(level, q)
            if level == NEAR: seats[id] = q
            n = sum(g.count().values()); row.append(n)
            assert n <= BUDGET[level], f"{id} {name}: {n} triangles"
            z = [float(p[2]) for b in g.bags.values() for t in b for p in t[0]]
            assert max(map(abs, z)) < LENGTH[id] / 2 + 1.6  # the bogies of the old one reach under the next body
        print(f"{id:11} near {row[0]:6} mid {row[1]:5} far {row[2]:5}", nodes[f"{id}.near"].count())
    for kind in ("low", "new", "old"):
        if o.only and not kind.startswith(o.only[:3]): continue
        for level, name in enumerate(("near", "mid", "far")): nodes[f"rib_{kind}.{name}"] = rib(level, kind)
    write_glb(o.out, nodes, {"seats": seats})
    print("written", pathlib.Path(o.out).stat().st_size)

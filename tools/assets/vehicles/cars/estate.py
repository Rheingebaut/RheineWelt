"""The estate every game starts in: a design of our own, no real car. Run it in Blender, which brings the triangulation:
  Blender -b --factory-startup -P tools/assets/vehicles/cars/estate.py -- <work folder>
then node tools/vendor/pack_cars.mjs <work folder> public/models/vehicles/own
Axles, wheels, steering wheel and outer size are those of the driving values (src/player/profiles.ts) and of the hull for blows."""
import json, math, struct, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from skin import Body, Geo, Net, Top, Wall, curve, dense, inside, lin, ring, rounded, smax, smin, step, strip, write_glb  # noqa: E402

ROOT = Path(__file__).resolve().parents[4]
OUT = Path(sys.argv[sys.argv.index("--") + 1]); OUT.mkdir(parents=True, exist_ok=True)
T0 = time.time()
AXLE, HUB, ARCH = 1.30, .35, .398

# ------------------------------------------------------------ the body
sec = curve([(.15, -.066), (.30, -.046), (.45, -.018), (.60, -.002), (.70, .0), (.775, -.004), (.80, -.013), (.90, -.052), (1.0, -.095), (1.6, -.36)], .018)
plan = curve([(-2.4, .80), (-2.0, .868), (-1.6, .908), (-1.1, .922), (0, .926), (1.1, .926), (1.6, .915), (2.0, .880), (2.4, .82)], .16)
nose = curve([(.12, 2.10), (.24, 2.175), (.34, 2.205), (.46, 2.212), (.555, 2.203), (.60, 2.172), (.66, 2.150), (.74, 2.118), (.80, 2.085), (.95, 1.98)], .016)
tail = curve([(.12, 2.12), (.26, 2.195), (.42, 2.232), (.585, 2.236), (.625, 2.205), (.70, 2.200), (.90, 2.196), (1.0, 2.170), (1.2, 2.10)], .016)
deck = curve([(-2.3, .690), (-2.12, .775), (-2.0, .822), (-1.8, .880), (-1.5, .945), (-1.2, .993), (-1.0, 1.018), (-.5, 1.040), (1.0, 1.052), (2.3, 1.052)], .06)
roof = curve([(-.6, 1.400), (-.35, 1.432), (0, 1.463), (.4, 1.479), (.9, 1.481), (1.4, 1.470), (1.75, 1.448), (2.1, 1.41)], .10)
hatch = curve([(.85, 2.215), (1.0, 2.172), (1.1, 2.108), (1.2, 2.032), (1.3, 1.950), (1.4, 1.862), (1.55, 1.72)], .035)
width = curve([(.85, .868), (.95, .838), (1.1, .782), (1.25, .717), (1.4, .640), (1.5, .580)], .03)
taper = curve([(-1.2, -.020), (-.4, 0), (1.0, 0), (1.7, -.022), (2.2, -.06)], .12)


def shape(x, y, z):
    a = np.abs(x)
    side = a - plan(z) - sec(y)
    for at in (-AXLE, AXLE):  # the metal comes out round the wheels
        r = np.hypot(z - at, y - HUB)
        side = side - .014 * np.exp(-((r - ARCH) / .045) ** 2) * step(.02, .10, y - .16)
    front = -z - nose(y) + .27 * x * x
    back = z - tail(y) + .17 * x * x
    # bonnet: crowned, with a raised middle that narrows to the grille
    edge = .40 + .30 * step(-2.1, -1.1, z)
    bulge = .011 * (1 - step(edge - .012, edge + .050, a)) * step(-2.14, -2.02, z) * (1 - step(-1.35, -1.0, z))
    top = (y - deck(z) + .128 * x * x - bulge) * .97
    low = smax(smax(smax(side, front * .93, .20), back * .95, .15), top, .050)
    flank = a - width(y) - taper(z)
    glass = .880 * (y - 1.000) - .475 * (z + 1.075 - .16 * x * x)
    over = y - roof(z) + .072 * x * x
    gate = (z - hatch(y) + .15 * x * x) * .78
    cabin = smax(smax(smax(flank * .92, gate, .10), over, .075), glass, .040)
    return smin(low, np.maximum(cabin, .885 - y), .022)  # its slopes end inside the lower body


body = Body(shape)
wall, top = Wall(body, -1.72, 1.72), Top(body)
S = wall.side
F = lambda x, y: (wall.end_x(x, y), y)
R = lambda x, y: (wall.end_x(x, y, rear=True), y)
LOW = .205


# ------------------------------------------------------------ where the wall ends and the top begins
def ridge():
    s = np.unique(np.concatenate([np.arange(0, wall.end, .022), [wall.end]]))
    ys = np.arange(.60, 1.52, .004)
    q = np.stack(np.meshgrid(s, ys, indexing="ij"), -1)
    p = wall.place(q.reshape(-1, 2)).reshape(*q.shape[:2], 3)
    n = body.normal(np.nan_to_num(p).reshape(-1, 3)).reshape(p.shape)
    steep = (n[..., 1] < .76) & ~np.isnan(p[..., 0])
    y = np.zeros(len(s))
    for i in range(len(s)):
        ok = np.where(steep[i])[0]
        gap = np.where(~steep[i][ok[0]:])[0]
        z = p[i, ok[0], 2]
        first = ys[ok[0] + (gap[0] if len(gap) else 0) - 1]
        y[i] = first if z < -1.06 else ys[ok[-1]]
        if -1.06 <= z < -1.0: y[i] = np.nan
    bad = np.isnan(y); y[bad] = np.interp(s[bad], s[~bad], y[~bad])
    k = np.exp(-.5 * (np.arange(-4, 5) / 1.6) ** 2); k /= k.sum()
    y = np.convolve(np.pad(y, 4, mode="reflect"), k, "valid")
    q = np.stack([s, y], 1); p = wall.place(q)
    ok = ~np.isnan(p).any(1)
    return q[ok], p[ok]


RQ, RP = ridge()
RP[0, 0] = RP[-1, 0] = 0
rim_y = lambda s: float(np.interp(s, RQ[:, 0], RQ[:, 1]))
SIDE = (RP[:, 2] > -1.9) & (RP[:, 2] < 1.75)
rim_x = lambda z: float(np.interp(z, RP[SIDE, 2], RP[SIDE, 0]))

print("ridge", len(RQ), f"{time.time() - T0:.1f} s")

out = {k: Geo() for k in ("skin", "both")}  # right half, to be mirrored; and pieces that stand alone
skin, both = out["skin"], out["both"]
BLACK, SOFT, DARK = "#0b0c0d", "#1a1b1c", "#050506"

# ------------------------------------------------------------ the wall
outline = [(float(s), LOW) for s in np.arange(0, wall.end, .03)] + [(wall.end, LOW)] + [tuple(q) for q in RQ[::-1]]
w = Net(wall, dense(outline, .035), fine=(.09, .011), bend=4.6, lined=.93)
beside = lambda pts: [(S(z, y), y) for z, y in pts]

# lower edge all round, unpainted
w.add([(0, LOW), (wall.end, LOW), (wall.end, .262), (S(1.72), .262), (S(1.2), .250), (S(-1.2), .250), (S(-1.72), .256), (0, .256)], "plastic", "#1b1c1d", .004)
# windows: a black band with the panes set into it
def pane_top(z): return min(1.372 - .012 * abs(z - .5), rim_y(S(z, 1.3)) - .050)
def windows(z0, z1, low, drop=0.):
    z = np.linspace(z0, z1, 26)
    return z, [pane_top(v) - drop for v in z], [low + .016 * (v + .8) for v in z]
z, hi, lo = windows(-.83, 1.60, .982)
band = [(a, b) for a, b in zip(z, lo)] + [(1.70, lo[-1] + .004), (1.60, 1.30), (1.55, hi[-2] - .006)] + [(a, b) for a, b in zip(z[::-1], hi[::-1]) if a < 1.53 and b > np.interp(a, z, lo) + .02]
w.add(rounded(beside(band), .012), "trim", BLACK, .003)
def pane(z0, z1, z2=None, z3=None, r=.02):
    """Lower edge z0..z1, upper edge z2..z3."""
    z2, z3 = z0 if z2 is None else z2, z1 if z3 is None else z3
    a = np.linspace(0, 1, 16)
    low = [(z0 + (z1 - z0) * t, .996 + .016 * (z0 + (z1 - z0) * t + .8)) for t in a]
    high = [(z2 + (z3 - z2) * t, pane_top(z2 + (z3 - z2) * t) - .016) for t in a[::-1]]
    p = low + high
    return rounded(beside(p), [r if i in (0, 15, 16, 31) else 0 for i in range(32)])
PANES = [pane(-.600, .150, -.385), pane(.262, .960, None, .985), pane(1.062, 1.655, 1.050, 1.520, .035)]
for p in PANES: w.add(p, None, BLACK, .007)
# doors
def sill(z): return .292
front_door = [(-.795, sill(0)), (-.830, .42), (-.842, .62), (-.846, .93)] + [(z, rim_y(S(z, 1.2)) - .017) for z in np.linspace(-.80, .206, 24) if rim_y(S(z, 1.2)) - .017 > .95] + [(.206, sill(0))]
rear_door = [(.206, sill(0)), (.206, rim_y(S(.206, 1.3)) - .017)] + [(z, rim_y(S(z, 1.3)) - .017) for z in np.linspace(.30, .985, 12)] + [(1.012, 1.30), (1.022, 1.0), (1.012, .86)] + [(AXLE + .468 * math.cos(a), HUB + .468 * math.sin(a)) for a in np.linspace(math.radians(118), math.radians(176), 10)] + [(.800, sill(0))]
for d in (front_door, rear_door): w.seam(rounded(beside(d + d[:1]), .03, closed=False), depth=.0075)
# round the wheels: open, with the metal turned in
for at in (-AXLE, AXLE):
    a = np.linspace(-.42, math.pi + .42, 44)
    arch = [(at + ARCH * math.cos(t), HUB + ARCH * math.sin(t)) for t in a]
    arch = [(z, max(y, LOW - .05)) for z, y in arch]
    lip = [(at + (ARCH + .011) * math.cos(t), HUB + (ARCH + .011) * math.sin(t)) for t in a]
    w.add(beside([(z, max(y, LOW - .05)) for z, y in lip]), "paint", (1, 1, 1), .0035)
    w.add(beside(arch), "plastic", "#08090a", .34, wall=("plastic", "#0c0d0e"), along=(-1, 0, 0))
# handles: a hollow with a bar over it
for z0 in (.045, .800):
    w.add(rounded([(S(z0 - .088), .858), (S(z0 + .088), .862), (S(z0 + .088), .900), (S(z0 - .088), .896)], .018), "paint", (.55, .55, .55), .014, wall=("paint", (.5, .5, .5)))
# front bumper and wing
w.seam(rounded([(S(-1.692), .560), (S(-1.79), .592), (S(-1.835), .683)], .03, closed=False))
# the face
UP, IN = .752, .405
lamp = rounded([F(IN + .030, .640), F(.60, .634), F(.745, .650), (S(-1.80), .690), (S(-1.735), .752), (S(-1.80), .772), F(.760, .764), F(.60, .751), F(IN + .012, .738)], [.02, .05, .06, .05, .012, .05, .05, .06, .02])
lip_ = [(v, min(.768, rim_y(v) - .007)) for v in np.linspace(0, F(.745, .70)[0], 30)]
w.seam(lip_, .0055, .012)
w.add(lamp, "trim", "#141617", .055, wall=("chrome", "#4c5053"))
grille = rounded([(-.05, .640), F(IN - .030, .640), F(IN - .008, .690), F(IN - .012, .744), (-.05, .748)], [0, .03, .03, .02, 0])
w.add(grille, "chrome", "#8d9194", -.003, wall=("chrome", "#6b6f72"))
inner = rounded([(-.05, .653), F(IN - .040, .653), F(IN - .021, .692), F(IN - .025, .732), (-.05, .736)], [0, .024, .024, .014, 0])
w.add(inner, "trim", "#030303", .050, wall="#0a0b0c")
for y in (.674, .696, .718): w.add([(-.05, y - .0045), F(IN - .030, y - .0045), F(IN - .030, y + .0045), (-.05, y + .0045)], "trim", "#17181a", .010, wall="#101112")
# the bumper: a wide low mouth, a hollow with a fog lamp on each side
w.add(rounded([(-.05, .276), F(.44, .276), F(.485, .330), F(.465, .398), (-.05, .398)], [0, .03, .03, .03, 0]), "trim", "#030303", .060, wall="#0d0e0f")
for y in (.306, .337, .368): w.add([(-.05, y - .005), F(.452, y - .005), F(.452, y + .005), (-.05, y + .005)], "plastic", "#161718", .016, wall="#0d0e0f")
FOG = (.640, .345)
w.add(rounded([F(.545, .292), F(.715, .300), F(.745, .372), F(.700, .404), F(.560, .398), F(.530, .345)], .025), "plastic", "#121314", .030, wall=("plastic", "#0b0c0d"))
w.add(rounded([(-.05, .430), F(.275, .430), F(.275, .560), (-.05, .560)], [0, .012, .012, 0]), "paint", (1, 1, 1), .005, wall=("paint", (.6, .6, .6)))

# the tail
light = rounded([R(.560, .742), R(.70, .735), (S(1.955), .752), (S(1.900), .800), (S(1.835, 1.0), .990), (S(1.90, 1.0), 1.020), R(.700, 1.022), R(.628, 1.000), R(.585, .880)], [.015, .04, .04, .03, .02, .02, .03, .03, .06])
hatch_line = rounded([(wall.end + .05, .628), R(.52, .628), R(.548, .72), R(.572, .88), R(.612, 1.0), R(.622, 1.10), R(.615, 1.24), R(.590, 1.34), (R(.575, 1.35)[0], 1.44)], .035, closed=False)
w.seam([(S(1.700), .600), (S(1.90), .632), R(.72, .640), R(.52, .628)], .0045)
w.seam(hatch_line, .005, .012)
w.add(light, "trim", "#4a080a", .002, wall="#120304")
w.add(rounded([R(.574, .757), R(.700, .751), (S(1.950), .766), (S(1.918), .800), R(.715, .812), R(.578, .812)], .014), "light_tail", "#a01214", .004, wall="#160506")
w.add(rounded([R(.578, .868), R(.690, .866), (S(1.925), .868), (S(1.885), .905), R(.700, .905), R(.590, .905)], .008), "light_ind_r", "#a8611f", .004, wall="#160506")
w.add(rounded([R(.572, .822), R(.690, .820), R(.715, .858), R(.580, .858)], .008), "light_reverse", "#d9dcdd", .004, wall="#160506")
w.add(rounded([R(.603, .916), R(.700, .916), (S(1.90, 1.0), .916), (S(1.868, 1.0), 1.004), R(.700, 1.010), R(.634, .990)], .012), "light_brake", "#b01416", .004, wall="#160506")
w.add(rounded([(wall.end + .05, 1.030), R(.560, 1.030), R(.585, 1.075), R(.570, 1.235), R(.530, 1.338), (wall.end + .05, 1.352)], [0, .04, .03, .05, .05, 0]), "trim", BLACK, .002)
REAR = rounded([(wall.end + .05, 1.052), R(.535, 1.052), R(.556, 1.090), R(.540, 1.228), R(.503, 1.319), (wall.end + .05, 1.332)], [0, .03, .03, .05, .04, 0])
w.add(REAR, None, BLACK, .005)
w.add([(wall.end + .05, 1.362), R(.150, 1.361), R(.150, 1.373), (wall.end + .05, 1.374)], "light_brake", "#a81315", .001)
w.add(rounded([(wall.end + .05, .752), R(.315, .752), R(.330, .800), R(.315, .902), (wall.end + .05, .908)], [0, .02, .03, .02, 0]), "paint", (1, 1, 1), .018, wall=("paint", (.5, .5, .5)))
w.add(rounded([(wall.end + .05, LOW - .01), R(.560, LOW - .01), R(.530, .322), (wall.end + .05, .330)], [0, 0, .04, 0]), "plastic", "#141516", .010)
w.add(rounded([R(.590, .405), R(.735, .407), R(.735, .437), R(.590, .435)], .006), "trim", "#7c0c0e", -.002)
w.build(skin)
print("wall", skin.count(), f"{time.time() - T0:.1f} s")

# ------------------------------------------------------------ the top
rp = [(float(max(p[0], 0)), float(p[2])) for p in RP]
t = Net(top, dense(rp, .035), fine=(.09, .011), bend=4.2, lined=.93)
xs = np.linspace(0, 1, 14)
foot = lambda x: -1.072 + .165 * x * x          # lower edge of the windscreen
rear_edge = lambda x: foot(x) - .095            # of the bonnet
BX = lambda z: rim_x(z) - (.022 + .030 * step(-1.5, -1.95, z))
hood_side = [(BX(z), z) for z in np.linspace(-1.93, -1.16, 24)]
xe = BX(-1.10)
t.add([(-.05, rear_edge(0))] + [(xe * a, rear_edge(xe * a)) for a in xs[1:]] + [(xe - .004, foot(xe) + .012)] + [(xe * a, foot(xe * a) + .012) for a in xs[::-1][1:]] + [(-.05, foot(0) + .012)], "plastic", "#101112", .010, wall=("plastic", "#08090a"))
for k in range(9):  # slots of the air intake
    x = .10 + k * .055; t.add(rounded([(x, rear_edge(x) + .030), (x + .036, rear_edge(x + .036) + .030), (x + .036, rear_edge(x + .036) + .050), (x, rear_edge(x) + .050)], .004), "plastic", "#020202", .018, wall=("plastic", "#050505"))
t.seam([(-.05, rear_edge(0))] + [(xe * a, rear_edge(xe * a)) for a in xs[1:]], .006, .016)
t.seam(rounded([(rim_x(-1.985) + .02, -1.985), (BX(-1.955), -1.955)] + hood_side + [(xe, rear_edge(xe))], .02, closed=False), .005, .013)
zt = -.315
in_x = lambda z: rim_x(z) - .024
def screen(d):
    """Outline of the windscreen, drawn in by d."""
    a = [(-.05, foot(0) + d)]
    lx = in_x(-1.0) - d
    a += [(lx * k, foot(lx * k) + d) for k in xs[1:]]
    a += [(in_x(z) - d, z) for z in np.linspace(foot(lx) + d + .02, zt - .03 - d, 18)]
    hx = in_x(zt - .02) - d - .012
    return a + [(hx * k, zt - .018 * k * k - d) for k in xs[::-1][1:-1]] + [(-.05, zt - d)]
t.add(screen(0), "plastic", BLACK, .003, wall=("plastic", "#08090a"))
SCREEN = screen(.032)
t.add(SCREEN, None, BLACK, .005, wall=("plastic", "#08090a"))
t.seam([(-.05, zt + .012), (.3, zt + .010), (in_x(zt) - .03, zt - .004)], .004, .006)
t.add(strip(dense([(rim_x(z) - .058, z) for z in np.linspace(-.28, 1.60, 24)], .05, False), .011), "trim", "#121314", .004)
t.seam([(-.05, 1.800), (.35, 1.797), (rim_x(1.74) + .05, 1.780)], .005, .010)
t.build(skin)
print("top", skin.count(), f"{time.time() - T0:.1f} s")

# ------------------------------------------------------------ panes, lamps
GLASS = (1, 1, 1)
for p in PANES: Net(wall, p, fine=(.12, .03), bend=9, base=("glass", GLASS), depth=.007).build(skin)
half = lambda p, x: [(min(a, x), b) for a, b in p]
Net(wall, half(REAR, wall.end), fine=(.10, .03), bend=9, base=("glass", GLASS), depth=.005).build(skin)
Net(top, [(max(a, 0), b) for a, b in SCREEN], fine=(.10, .03), bend=9, base=("glass", GLASS), depth=.005).build(skin)
Net(wall, lamp, fine=(.03, .008), bend=5, base=("lamp_glass", GLASS), depth=.0015).build(skin)
def on_front(x, y): return wall.place([F(x, y)])[0]
def eye(at, r, back, lit="light_head"):
    """A round lamp: bright ring, dark step, clear lens."""
    p = on_front(*at) + np.array((0, 0, back))
    skin.turned("chrome", p, (0, 0, -1), [(r * .90, -.030), (r * 1.02, .002), (r, .006), (r * .93, .006), (r * .88, -.004)], "#d4d8db", 30)
    skin.turned("trim", p, (0, 0, -1), [(r * .89, -.004), (r * .72, -.018)], "#0c0d0e", 26)
    skin.turned("chrome", p, (0, 0, -1), [(r * .74, -.018), (r * .70, -.012), (r * .64, -.012)], "#b9bdc0", 26)
    skin.turned(lit, p, (0, 0, -1), [(r * .65, -.014), (r * .60, -.002), (r * .46, .007), (r * .25, .013), (.0002, .015)], "#e9eef0", 26)
eye((.505, .694), .046, .030)
eye((.632, .699), .050, .044)
# the indicator: an amber piece in the outer corner, behind the same cover
amber = rounded([(S(-1.905), .678), (S(-1.835), .694), (S(-1.775), .744), (S(-1.835), .757), (S(-1.885), .752)], [.012, .03, .012, .02, .012])
Net(wall, amber, fine=(.03, .01), bend=6, base=("light_ind_r", "#b46a22"), depth=.018).build(skin)
# a bright line along the upper edge of the lamp
Net(wall, strip(rounded([F(.440, .730), F(.60, .742), F(.735, .752)], .04, closed=False), .006), fine=(.03, .01), base=("chrome", "#c9cdd0"), depth=.012).build(skin)
p = on_front(*FOG) + np.array((0, 0, .020))
skin.turned("chrome", p, (.12, 0, -1), [(.041, -.02), (.041, .002), (.038, .005), (.035, .002), (.027, -.014), (.0005, -.022)], "#6d7275", 26)
skin.turned("lamp_glass", p, (.12, 0, -1), [(.036, .002), (.027, .006), (.0005, .009)], GLASS, 24)

# ------------------------------------------------------------ fittings of both sides
for z0 in (.045, .800):
    a = np.linspace(-1, 1, 13)
    q = wall.place([(S(z0 + .098 * k), .884 + .003 * k) for k in a])
    lift = np.array([.016 - .016 * abs(k) ** 5 for k in a])
    skin.tube("paint", q + np.stack([lift + .002, a * 0, a * 0], 1), .0125 - .004 * np.abs(a) ** 6, (1, 1, 1), 10, 1.0)
# mirror: a shell with a flat back, on a foot at the corner of the window
def mirror():
    c, h = np.array((.893, 1.012, -.612)), np.array((.090, .062, .078))
    u = np.linspace(0, 1, 9)[:, None]; b = np.linspace(0, 2 * math.pi, 26, endpoint=False)[None]
    s = lambda v, p: np.sign(v) * np.abs(v) ** p
    r = (1 - (1 - u) ** 2.6 * .9995) ** .42
    x, y = s(np.cos(b), .52), s(np.sin(b), .60)
    p = np.stack([x * r * h[0] * (1 - .10 * y), y * r * h[1] * (1 - .10 * x), -(1 - u) * h[2] * (1 - .25 * x) * np.ones_like(b) + 0 * b], 2) + c
    skin.net("paint", p, (1, 1, 1), closed=True)
    e = p[-1]; f = c + (e - c) * (.93, .90, 1) + np.array((0, 0, .004)); g = f - np.array((0, 0, .010))
    ring_ = lambda q: np.concatenate([q, q[:1]])
    m = np.array((0, 0, 1.))
    for one, two, col in ((e, f, BLACK), (f, g, BLACK)): skin.quads("trim", ring_(one)[:-1], ring_(one)[1:], ring_(two)[1:], ring_(two)[:-1], col)
    skin.add("trim", np.stack([np.tile(g.mean(0), (26, 1)), ring_(g)[:-1], ring_(g)[1:]], 1), np.tile(m, (26, 3, 1)), "#20262a")
    skin.tube("trim", [(.800, .985, -.640), (.835, .975, -.632), (.872, .968, -.622), (.890, .975, -.615)], [.030, .024, .021, .018], BLACK, 10, .7)
mirror()
for part in skin.bags["paint"][-2:]:  # smooth, and outwards
    e = (part[0] - np.array((.893, 1.012, -.612))) / np.array((.090, .062, .078))
    n = np.sign(e) * np.abs(e) ** np.array((2.3, 2.0, 1.5)) / np.array((.090, .062, .078))
    part[1][:] = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    bad = (np.cross(part[0][:, 1] - part[0][:, 0], part[0][:, 2] - part[0][:, 0]) * part[1].sum(1)).sum(1) < 0
    for a in part: a[bad] = a[bad][:, ::-1]
# a black corner before the front pane, where the mirror stands, is part of the band. Rails on the roof
def on_top(x, z): return top.place([(x, z)])[0]
zs = np.linspace(-.12, 1.52, 22)
rail = np.array([on_top(rim_x(z) - .058, z) for z in zs]); rail[:, 1] += .034 * np.minimum(1, np.minimum(np.arange(22), np.arange(22)[::-1]) / 1.6) ** .5
skin.tube("plastic", rail, .0125, "#17181a", 8, 1.0)
for z in (.55, 1.0): q = on_top(rim_x(z) - .058, z); skin.tube("plastic", [q + (0, -.004, 0), q + (0, .030, 0)], .012, "#17181a", 6)
# underside, from the lower edge inwards; under it the road is dark anyway
s = np.linspace(0, wall.end, 120); q = wall.place(np.stack([s, s * 0 + LOW + .002], 1))
for at in (-AXLE, AXLE): q[np.abs(q[:, 2] - at) < ARCH - .02, 0] = .565
m = q * (0, 1, 1)
skin.quads("plastic", q[:-1], q[1:], m[1:], m[:-1], "#0a0a0b", normals=(np.tile((0., -1, 0), (119, 1)),) * 4)
left = skin.mirror(lambda s: {"light_ind_r": "light_ind_l"}.get(s, s))
allof = Geo().join(skin).join(left)

# ------------------------------------------------------------ what there is once
def blade(a, b, bend, flat):
    """An arm with its rubber, lying on the glass."""
    k = np.linspace(0, 1, 9)[:, None]
    line = np.array(a) * (1 - k) + np.array(b) * k
    q = np.array([on_top(abs(x), z) * (np.sign(x) if x else 1, 1, 1) for x, z in line[:, [0, 2]]]) + (0, bend, 0)
    allof.tube("plastic", q, flat, "#0c0d0e", 6)
blade((-.62, 0, -1.02), (-.05, 0, -.985), .010, .006); blade((.02, 0, -1.035), (.56, 0, -.955), .010, .006)
blade((.02, 0, -1.11), (-.32, 0, -1.000), .018, .005); blade((.66, 0, -1.07), (.30, 0, -.995), .018, .005)
g = [wall.place([R(x, y)])[0] * (k, 1, 1) + (0, .004, .012) for x, y, k in ((.0, 1.045, 1), (.13, 1.075, -1), (.27, 1.090, -1), (.36, 1.095, -1))]
allof.tube("trim", g, [.012, .008, .006, .005], "#0c0d0e", 8)
p = on_top(0, 1.55); allof.tube("trim", [p, p + (0, .012, .010), p + (0, .055, .075), p + (0, .115, .165)], [.017, .009, .004, .003], "#0c0d0e", 8)
allof.turned("chrome", (-.47, .262, 2.205), (0, -.08, 1), [(.026, -.10), (.027, .010), (.025, .013), (.022, .010), (.021, -.09)], "#8b8e90", 20)

p = wall.place([R(.001, .893)])[0]; allof.block("chrome", (0, .893, p[2] - .002), (.285, .0085, .011), "#a4a8ab", power=8, rows=8, cols=28)
# plates: frame and board; the picture is the one of the car's old file, made for this game
def board(y, rear):
    p = wall.place([R(0.001, y - .05), R(0.001, y + .05)] if rear else [F(0.001, y - .05), F(0.001, y + .05)])
    k = 1 if rear else -1
    z = (max if rear else min)(p[0][2], p[1][2]) + k * .008
    allof.block("trim", (0, y, z), (.267, .062, .0065), "#0b0c0d", power=14, rows=8, cols=28)
    g = Geo(); z += k * .0085; w_, h = .258, .054
    c = np.array([(-w_, -h, 0), (w_, -h, 0), (w_, h, 0), (-w_, h, 0)], float) * (k, 1, 1)
    uv = np.array([(.5, .1055), (1, .1055), (1, 0), (.5, 0)], float)  # one of the plates on the picture
    n = np.tile((0, 0, float(k)), (2, 3, 1))
    g.add("plate", np.stack([c[[0, 1, 2]], c[[0, 2, 3]]]), n, (1, 1, 1), np.stack([uv[[0, 1, 2]], uv[[0, 2, 3]]]))
    return (0, y, z), g
plates = [("plate_front", *board(.494, False)), ("plate_rear", *board(.822, True))]

# inside: plain, for whoever has no cabin made in code (src/vehicles/file-cabins.ts puts a better one in its place)
room = Geo()
CLOTH, PANEL = "#3b3e43", "#17181a"
for x, z in ((-.40, -.02), (.40, -.02)):
    room.block("interior", (x, .42, z), (.25, .09, .26), CLOTH); room.block("interior", (x, .72, z + .27), (.24, .32, .075), CLOTH, turn=.22); room.block("interior", (x, 1.10, z + .355), (.12, .075, .045), CLOTH)
room.block("interior", (0, .42, .86), (.62, .09, .26), CLOTH); room.block("interior", (0, .72, 1.13), (.62, .30, .07), CLOTH, turn=.2)
room.block("interior", (0, .84, -.80), (.72, .13, .24), PANEL, cols=28); room.block("interior", (0, .24, .45), (.72, .02, 1.45), PANEL, power=10)
wheel = Geo(); a = np.linspace(0, 2 * math.pi, 29); c, q = math.cos(.42), math.sin(.42)
tilt = lambda v: np.array([(x, y * c + z * q, z * c - y * q) for x, y, z in v])
wheel.tube("interior", tilt([(.178 * math.cos(t_), .178 * math.sin(t_), 0) for t_ in a]), .014, PANEL, 8)
wheel.tube("interior", tilt([(-.17, 0, 0), (0, -.012, -.01), (.17, 0, 0)]), .017, PANEL, 6); wheel.tube("interior", tilt([(0, -.17, 0), (0, 0, -.01)]), .015, PANEL, 6)
wheel.block("interior", (0, 0, 0), (.055, .05, .03), PANEL)


# wheels: the game turns its own deep ones to these sizes (src/vehicles/rims.ts); these are for whoever has that switched off
def one(side):
    g = Geo(); k = (side, 0, 0); r, h = HUB, .1025
    g.turned("tyre", (0, 0, 0), k, [(r - .012, -h * .99), (r, -h * .75), (r, h * .75), (r - .012, h * .94), (.31, h), (.27, h * .98), (.250, h * .84)], "#1a1a1b", 40)
    g.turned("rim", (0, 0, 0), k, [(.252, h * .80), (.248, h * .92), (.236, h * .82), (.226, h * .30)], "#ffffff", 40)
    for i in range(5):
        t_ = i * math.tau / 5; u = np.array((0, math.cos(t_), math.sin(t_))); v = np.array((0, -math.sin(t_), math.cos(t_)))
        a = np.array([(.03, .052, .45), (.12, .036, .60), (.235, .046, .74)])
        p = np.stack([[u * r_ + v * w_ * e + np.array(k) * (h * d - (.012 if abs(e) > .8 else 0)) for e in (-1, -.6, .6, 1)] for r_, w_, d in a])
        g.net("rim", p, "#ffffff", flip=side < 0)
    g.turned("rim", (0, 0, 0), k, [(.066, h * .2), (.064, h * .47), (.03, h * .50), (.0005, h * .50)], "#ffffff", 20)
    g.turned("rim_dark", (0, 0, 0), k, [(.227, h * .3), (.215, -h * .2), (.0005, -h * .2)], "#ffffff", 24)
    return g


BASE = lambda c, rough, metal=0: {"pbrMetallicRoughness": {"baseColorFactor": [*c, 1] if len(c) == 3 else list(c), "roughnessFactor": rough, "metallicFactor": metal}}
def lamp_of(name, power, colour): return {**BASE((1, 1, 1), .18), "extras": {"night": name, "nightIntensity": power}, "emissiveFactor": colour, "extensions": {"KHR_materials_emissive_strength": {"emissiveStrength": 0}}}
MATERIALS = {
    "paint": BASE((.0069954, .0193824, .0512695), .42, .35), "trim": BASE((1, 1, 1), .45), "plastic": BASE((1, 1, 1), .75), "chrome": BASE((1, 1, 1), .1, 1), "interior": BASE((1, 1, 1), .92),
    "glass": {**BASE((.035, .042, .042, .42), .04), "alphaMode": "BLEND"}, "lamp_glass": {**BASE((.7, .75, .78, .10), .04), "alphaMode": "BLEND"},
    "light_head": lamp_of("head", 6, [1, .9, .74]), "light_tail": lamp_of("tail", 1.6, [1, .02, .01]), "light_brake": lamp_of("brake", 7, [1, .03, .015]), "light_reverse": lamp_of("reverse", 3, [1, .97, .9]),
    "light_ind_l": lamp_of("ind_l", 5, [1, .33, .01]), "light_ind_r": lamp_of("ind_r", 5, [1, .33, .01]),
    "plate": {"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "roughnessFactor": .45, "metallicFactor": 0}},
    "tyre": BASE((1, 1, 1), .85), "rim": BASE((.56, .58, .60), .3, .9), "rim_dark": BASE((.03, .032, .035), .75),
    "contact_shadow": {**BASE((0, 0, 0, .5), .6), "alphaMode": "BLEND", "extensions": {"KHR_materials_unlit": {}}},
}


def picture(file, material):
    """The picture of one material out of a file of ours."""
    b = (ROOT / "public/models/vehicles" / file).read_bytes(); n = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + n]); bin_ = b[28 + n:]
    tex = j["textures"][next(m for m in j["materials"] if m["name"] == material)["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
    i = j["images"][tex.get("extensions", {}).get("EXT_texture_webp", tex).get("source", tex.get("source"))]; v = j["bufferViews"][i["bufferView"]]
    return bin_[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]], i["mimeType"]


shade = Geo(); c = np.array([(-1.4, 0, -2.7), (1.4, 0, -2.7), (1.4, 0, 2.7), (-1.4, 0, 2.7)], float)
shade.quads("contact_shadow", c[:1], c[1:2], c[2:3], c[3:], (1, 1, 1), normals=(np.array([[0., 1, 0]]),) * 4)
order = ["glass", "lamp_glass"]
allof.bags = {**{k: v for k, v in allof.bags.items() if k not in order}, **{k: v for k, v in allof.bags.items() if k in order}}
tree = ["car_player", None, None, [
    ["body", None, allof, [["cabin_interior", None, room, []], ["steering_wheel", (-.408, .918, -.386), wheel, []], *[[n_, at, g_, []] for n_, at, g_ in plates]]],
    *[[f"wheel_{n_}", (x * .8, HUB, z * AXLE), one(x), []] for n_, x, z in (("fl", -1, -1), ("fr", 1, -1), ("rl", -1, 1), ("rr", 1, 1))],
    ["contact_shadow", (0, .012, 0), shade, []]]]
write_glb(OUT / "car_player.glb", tree, MATERIALS, [picture("car_player.near.glb", "plate")], extras={"ownLamps": 1})
print("written", sum(allof.count().values()), allof.count(), f"{time.time() - T0:.1f} s")

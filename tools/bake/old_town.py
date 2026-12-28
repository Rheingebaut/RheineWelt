"""House fronts and roofs of an old town, for facade_gen.py: narrow upright windows with small panes and stone frames, brick and
coloured plaster, pubs and shops with a plain word over the door, dormers on steep roofs, stepped and curved gables, open booths.

Which houses: everything inside the outline of one district (content/districts.json of the region). Houses outside it are built
exactly as without this file. Shapes and heights stay those of the state's building model; only general words, never a business name.
Everything here is ordinary wall geometry in materials the houses already use, so the shared kit of parts does not change.
"""
import json
import zlib

import mapbox_earcut as earcut
import numpy as np
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

UP = np.array([0.0, 1.0, 0.0])
TRADE_KINDS = ("restaurant", "cafe", "fast_food", "pharmacy", "bank", "bar", "pub", "post_office", "nightclub", "ice_cream", "biergarten", "hotel", "hostel", "gallery", "arts_centre")
SERVICE = ("cafe", "fast_food", "ice_cream", "hairdresser", "beauty", "gallery", "bank", "travel_agency")  # tables or an empty room behind the pane, not shelves
PUBS = ("pub", "bar", "nightclub", "biergarten", "brewery", "restaurant", "hotel", "hostel")
WORDS = {
    "pub": "KNEIPE", "brewery": "BRAUHAUS", "bar": "BAR", "nightclub": "CLUB", "biergarten": "BIERGARTEN", "restaurant": "RESTAURANT", "fast_food": "IMBISS",
    "cafe": "CAFÉ", "ice_cream": "EISDIELE", "hotel": "HOTEL", "hostel": "HOTEL", "gallery": "GALERIE", "art": "GALERIE", "arts_centre": "GALERIE",
    "clothes": "MODE", "boutique": "MODE", "shoes": "SCHUHE", "jewelry": "SCHMUCK", "watches": "UHREN", "optician": "OPTIKER", "bag": "TASCHEN", "books": "BÜCHER",
    "tea": "TEE", "coffee": "KAFFEE", "chocolate": "SCHOKOLADE", "confectionery": "SÜSSWAREN", "pastry": "KONDITOREI", "toys": "SPIELWAREN", "gift": "GESCHENKE",
    "antiques": "ANTIQUITÄTEN", "tobacco": "TABAK", "e-cigarette": "TABAK", "alcohol": "WEINE", "wine": "WEINE", "deli": "FEINKOST", "travel_agency": "REISEN",
    "telecommunication": "TELEFONE", "mobile_phone": "TELEFONE", "interior_decoration": "WOHNEN", "furniture": "MÖBEL", "houseware": "HAUSRAT", "cosmetics": "KOSMETIK",
    "perfumery": "PARFÜMERIE", "beauty": "KOSMETIK", "bakery": "BÄCKEREI", "butcher": "METZGEREI", "seafood": "FISCH", "cheese": "KÄSE", "florist": "BLUMEN",
    "hairdresser": "FRISEUR", "kiosk": "KIOSK", "convenience": "KIOSK", "pharmacy": "APOTHEKE", "chemist": "DROGERIE", "bank": "BANK", "post_office": "POST",
    "supermarket": "LEBENSMITTEL", "beverages": "GETRÄNKE", "stationery": "PAPIER", "sports": "SPORT", "outdoor": "SPORT", "music": "MUSIK", "photo": "FOTO",
    "bookmaker": "WETTEN", "second_hand": "TRÖDEL", "craft": "HANDWERK", "tailor": "SCHNEIDEREI", "dry_cleaning": "REINIGUNG", "souvenirs": "ANDENKEN",
}
FILL_IN = ["pub", "pub", "bar", "restaurant", "fast_food", "souvenirs", "clothes", "gallery", "cafe", None, None]  # trades for houses of the pedestrian streets without a mapped one

# lanes where nearly every door is a pub: houses without a mapped place, and mapped shops of an unknown kind, get one
PUB_LANES = {"Bolkerstraße", "Kurze Straße", "Ratinger Straße", "Berger Straße", "Andreasstraße", "Hunsrückenstraße", "Mertensgasse", "Schneider-Wibbel-Gasse", "Rheinstraße", "Hafenstraße"}
PLAIN_SIGNS = ("bakery", "pharmacy", "hairdresser", "florist", "kiosk", "cafe", "restaurant", "fast_food", "beverages", "beauty", "post_office", "bicycle", "driving_school", "supermarket", "convenience", "massage")
FILL_PUBS = ["pub", "pub", "pub", "pub", "bar", "bar", "restaurant", "restaurant", "fast_food", None]

# plaster: colour, weight
PLASTER = [((0.92, 0.91, 0.87), 4), ((0.91, 0.86, 0.73), 3), ((0.85, 0.70, 0.44), 2), ((0.89, 0.79, 0.53), 2), ((0.84, 0.62, 0.50), 1.5), ((0.78, 0.55, 0.49), 1),
           ((0.64, 0.31, 0.26), 1), ((0.83, 0.56, 0.36), 1.2), ((0.72, 0.75, 0.66), 1), ((0.71, 0.76, 0.79), 1)]
BRICKS = [((0.50, 0.33, 0.27), "brick"), ((0.56, 0.40, 0.32), "brick"), ((0.46, 0.31, 0.26), "brick"), ((0.39, 0.29, 0.26), "clinker"), ((0.45, 0.33, 0.29), "clinker")]
STONES = [(0.56, 0.58, 0.59), (0.76, 0.69, 0.56), (0.92, 0.91, 0.87), (0.92, 0.91, 0.87)]
WOODWORK = [(0.10, 0.20, 0.14), (0.30, 0.09, 0.09), (0.24, 0.14, 0.08), (0.11, 0.14, 0.20), (0.13, 0.12, 0.11)]
CLOTHS = [(0.50, 0.10, 0.11), (0.12, 0.27, 0.18), (0.86, 0.80, 0.66), (0.16, 0.20, 0.32), (0.74, 0.30, 0.12)]
LETTERS = [(0.90, 0.78, 0.42), (0.94, 0.92, 0.85)]
INK, PALE = (0.22, 0.08, 0.07), (0.78, 0.77, 0.73)  # letters on a pale board
OLD_DOORS = [(0.10, 0.20, 0.14), (0.28, 0.09, 0.09), (0.30, 0.17, 0.09), (0.13, 0.15, 0.19), (0.40, 0.25, 0.14)]

# plain capital letters as strokes: (lines, width); height 1
GLYPHS = {
    "A": ([[(0, 0), (.32, 1), (.64, 0)], [(.12, .36), (.52, .36)]], .64), "B": ([[(0, 0), (0, 1), (.34, 1), (.48, .88), (.48, .64), (.34, .53), (0, .53)], [(.34, .53), (.54, .4), (.54, .14), (.38, 0), (0, 0)]], .54),
    "C": ([[(.56, .82), (.42, 1), (.2, 1), (0, .76), (0, .24), (.2, 0), (.42, 0), (.56, .18)]], .56), "D": ([[(0, 0), (0, 1), (.3, 1), (.56, .74), (.56, .26), (.3, 0), (0, 0)]], .56),
    "E": ([[(.46, 1), (0, 1), (0, 0), (.46, 0)], [(0, .52), (.4, .52)]], .46), "F": ([[(.46, 1), (0, 1), (0, 0)], [(0, .52), (.4, .52)]], .46),
    "G": ([[(.56, .82), (.42, 1), (.2, 1), (0, .76), (0, .24), (.2, 0), (.42, 0), (.58, .2), (.58, .46), (.34, .46)]], .58), "H": ([[(0, 0), (0, 1)], [(.54, 0), (.54, 1)], [(0, .52), (.54, .52)]], .54),
    "I": ([[(0, 0), (0, 1)]], .04), "K": ([[(0, 0), (0, 1)], [(.52, 1), (0, .42)], [(.17, .61), (.56, 0)]], .56), "L": ([[(0, 1), (0, 0), (.44, 0)]], .44),
    "M": ([[(0, 0), (0, 1), (.34, .3), (.68, 1), (.68, 0)]], .68), "N": ([[(0, 0), (0, 1), (.54, 0), (.54, 1)]], .54), "O": ([[(.2, 0), (0, .24), (0, .76), (.2, 1), (.44, 1), (.64, .76), (.64, .24), (.44, 0), (.2, 0)]], .64),
    "P": ([[(0, 0), (0, 1), (.36, 1), (.52, .86), (.52, .62), (.36, .48), (0, .48)]], .52), "Q": ([[(.2, 0), (0, .24), (0, .76), (.2, 1), (.44, 1), (.64, .76), (.64, .24), (.44, 0), (.2, 0)], [(.4, .24), (.66, -.06)]], .66),
    "R": ([[(0, 0), (0, 1), (.36, 1), (.52, .86), (.52, .62), (.36, .48), (0, .48)], [(.3, .48), (.56, 0)]], .56), "S": ([[(.5, .84), (.36, 1), (.16, 1), (0, .86), (0, .66), (.5, .36), (.5, .14), (.34, 0), (.14, 0), (0, .16)]], .5),
    "T": ([[(0, 1), (.6, 1)], [(.3, 1), (.3, 0)]], .6), "U": ([[(0, 1), (0, .24), (.2, 0), (.38, 0), (.58, .24), (.58, 1)]], .58), "V": ([[(0, 1), (.3, 0), (.6, 1)]], .6),
    "W": ([[(0, 1), (.2, 0), (.42, .72), (.64, 0), (.84, 1)]], .84), "Z": ([[(0, 1), (.54, 1), (0, 0), (.54, 0)]], .54), "Y": ([[(0, 1), (.3, .5), (.6, 1)], [(.3, .5), (.3, 0)]], .6),
}
MARKED = {"Ä": "A", "Ö": "O", "Ü": "U", "É": "E"}
GAP = 0.36


def dice(key):
    return np.random.default_rng(zlib.crc32(("old" + key).encode()))


def pick(r, items):
    return items[int(r.integers(len(items)))]


def district_outline(path, name):
    """Outline of one district from the region's content: each ring is its first corner, then the steps."""
    for d in json.loads(path.read_text())["districts"]:
        if d["name"] == name:
            return unary_union([Polygon(np.cumsum(np.array(r, float).reshape(-1, 2), 0)).buffer(0) for r in d["rings"]])
    raise SystemExit(f"no district {name} in {path}")


# ================================================================== which houses, and how they look
def mark(b, outline):
    """b.old: "house" = gets the old fronts, "new" = a later building between them, "booth" = small open stand, None = outside."""
    b.old = None
    if outline is None or not outline.contains(Point(b.centre[0], b.centre[1])):
        return
    if b.fn in ("51009_1700", "51002_1400") and 3 <= b.area <= 14 and b.height > 2.4 and (b.fn == "51002_1400" or not any(f.party for f in b.facades)):
        b.old = b.kind = "booth"
    elif b.kind in ("home", "work", "public"):
        steep = b.pitched and b.slope > 20
        b.old = "house" if b.area >= 24 and b.height > 4 and (steep and b.area < 520 or b.area < 260 and b.eaves - b.ground > 7) else "new"
        b.old = b.over.get("old", b.old)
        true_eaves(b)


def true_eaves(b):
    """Where hardly any wall ends level, the state's model gives no eaves: take the usual top of the free walls."""
    free = [f for f in b.facades if f.grounded and not f.hidden]
    total = sum(f.L for f in free)
    if free and sum(f.L for f in free if f.flat_top is not None) < 0.4 * total:
        b.eaves = max(b.eaves, float(np.percentile(np.concatenate([f.top for f in free]), 35)))


def paint(b, colour):
    """Material and colour: the measured wall colour picks among the paints that are usual here."""
    if b.old is None or b.kind not in ("home", "work", "public") or "colour" in b.over or "material" in b.over:
        return
    if b.old == "new":  # later houses: their own colour, a little warmer than the hazy photo
        if b.mat == "render":
            b.wall = tuple(float(v) for v in np.clip(np.array(b.wall) * (1.035, 0.985, 0.915), 0, 0.95))
            for f in b.facades:
                f.col = b.wall
        return
    r = dice(b.id + "paint")
    seen = np.array(colour["wall"], float) if colour and colour.get("ok") else None
    if b.mat in ("brick", "clinker") or r.random() < 0.34:
        b.wall, b.mat = pick(r, BRICKS)
    else:
        w = np.array([k for _, k in PLASTER], float)
        if seen is not None:
            c = np.array([p for p, _ in PLASTER])
            chroma = lambda v: (v - v.mean(-1, keepdims=True)) * 2.2  # noqa: E731  haze washes the colours out
            d = ((chroma(seen[None]) * 1.4 - chroma(c)) ** 2).sum(1) + 0.4 * (seen.mean() - c.mean(1)) ** 2
            w *= np.exp(-d / 0.06)
        b.wall, b.mat = PLASTER[int(r.choice(len(PLASTER), p=w / w.sum()))][0], "render"
    b.wall = tuple(float(v) for v in np.clip(np.array(b.wall) * r.uniform(0.94, 1.03), 0, 0.95))
    for f in b.facades:
        f.col = b.wall


def style(b, g):
    """Proportions; g is shared by a row of equal houses."""
    if b.old not in ("house", "new") or b.kind not in ("house", "block", "townhouse", "work", "public"):
        return
    s, r = b.st, dice(b.id + "style")
    s["blinds"] = s["shutters"] = False
    if b.old == "new" or b.part:
        if b.kind in ("house", "block"):
            s["w_main"], s["w_small"], s["bay"], s["win_h"] = 1.26, 1.13, g.uniform(2.1, 2.6), 1.55
        return
    b.kind = "townhouse"
    s["bay"], s["storey"], s["sill"], s["win_h"] = g.uniform(1.75, 2.2), g.uniform(3.05, 3.35), 0.72, g.uniform(1.6, 1.95)
    s["w_main"] = s["w_small"] = g.uniform(1.04, 1.2)
    s["type"] = "win2x" if g.random() < 0.65 else "win2t"
    s["surround"], s["cornice"] = r.random() < 0.85, True
    s["raise"], s["eave"], s["verge"] = 0.18, 0.28, 0.05
    s["frame"] = (0.93, 0.93, 0.91) if r.random() < 0.88 else pick(r, [(0.12, 0.22, 0.16), (0.30, 0.17, 0.10)])
    s["door_col"] = pick(r, OLD_DOORS)
    s["stone"] = STONES[2] if b.wall[0] - b.wall[2] < 0.12 and r.random() < 0.3 else pick(r, STONES)
    s["arch"] = r.random() < 0.55


def trades(gen):
    """What is on the ground floor: the mapped place, else on pedestrian streets mostly an invented one."""
    lanes = [ln for ln, c in zip(gen.roads, gen.road_class) if c in ("pedestrian", "living_street")]
    pubs = [ln for ln, n in zip(gen.roads, gen.road_name) if n in PUB_LANES]
    for b in gen.buildings:
        b.fill = FILL_IN
        if b.old is None:
            continue
        r = dice(b.id + "trade")
        b.trade = b.shop
        if b.front is not None:
            p = b.front.point(b.front.free_mid, 0, 1.0)
            if any(ln.distance(Point(p[0], p[2])) < 11 for ln in pubs):
                b.fill = FILL_PUBS
                if b.trade and b.trade not in WORDS:
                    b.trade = "pub"
                if b.old == "new" and b.shop and b.shop not in PLAIN_SIGNS:
                    b.shop = "restaurant"  # later houses have the general shop fronts, where every other kind is a "Fachgeschäft" with shelves
        if b.trade == "pub" and b.area > 240:
            b.trade = "brewery"
        if b.trade is None and b.old == "house" and b.front is not None and b.front.L > 3.4 and b.height > 6 and b.eaves - b.ground > 5:
            p = b.front.point(b.front.free_mid, 0, 1.0)
            if (b.fill is FILL_PUBS or any(ln.distance(Point(p[0], p[2])) < 11 for ln in lanes)) and r.random() < 0.8:
                b.trade = pick(r, b.fill) or "plain"
        if b.trade and not b.shop:
            b.shop = b.trade  # no dustbins beside a shop door


# ================================================================== fronts
def letters(f, u, y, width, height, word, col, out):
    """A word centred on u, bottom at y, at most `width` wide."""
    x, parts = 0.0, []
    for ch in word:
        lines, w = GLYPHS[MARKED.get(ch, ch)]
        g = [LineString(q).buffer(0.085, cap_style=2, join_style=2, mitre_limit=2.5) for q in lines]
        if ch in "ÄÖÜ":
            g += [Polygon([(w / 2 + d - .07, 1.14), (w / 2 + d + .07, 1.14), (w / 2 + d + .07, 1.3), (w / 2 + d - .07, 1.3)]) for d in (-.17, .17)]
        elif ch == "É":
            g.append(Polygon([(w / 2 - .06, 1.13), (w / 2 + .08, 1.13), (w / 2 + .22, 1.34), (w / 2 + .06, 1.34)]))
        for q in g:
            parts.append((x, q))
        x += w + GAP
    x -= GAP
    k = min(height, width / x)
    b, gen = f.b, f.gen
    mid = f.point(u, y)
    buf = gen.near[(*gen.cell(b, mid[0], mid[2]), "trim")]
    for x0, q in parts:
        rings = [np.array(o.coords)[:-1] for o in (q.exterior, *q.interiors)]
        flat = np.vstack(rings)
        idx = earcut.triangulate_float64(np.ascontiguousarray(flat), np.cumsum([len(o) for o in rings]).astype(np.uint32)).reshape(-1, 3)
        a, c, d = flat[idx[:, 0]], flat[idx[:, 1]], flat[idx[:, 2]]
        neg = (c[:, 0] - a[:, 0]) * (d[:, 1] - a[:, 1]) - (c[:, 1] - a[:, 1]) * (d[:, 0] - a[:, 0]) < 0
        idx[neg] = idx[neg][:, ::-1]
        uu, yy = u + (flat[:, 0] + x0 - x / 2) * k, y + flat[:, 1] * k
        buf.add(f.org + np.outer(uu, f.t) + np.outer(yy, UP) + f.n * out, f.n, np.column_stack([uu - f.u0, yy - b.ground]), idx, col)
    gen.stats["(old town: words)"] += 1


def window(f, c, w, a, h, street):
    """One upright window; on the street side in a stone frame, with a flat arch where the two upper corners of the opening are filled."""
    s, b = f.b.st, f.b
    own, s["surround"] = s["surround"], False
    f.win(c, w, a, h, main=False, kind=None if street else "win2t", box=dice(f"{b.id}{round(c, 1)}{round(a, 1)}").random() < 0.07)
    s["surround"] = own
    if not street:
        return
    if own:
        f.put("surround", c, a, w, h, tint2=s["stone"])
    if s["arch"]:
        rise, col = 0.17 * w, s["stone"] if own else f.col
        R = (w * w / 4 + rise * rise) / (2 * rise)
        y = lambda u: a + h - rise + (np.sqrt(R * R - (u - c) ** 2) - (R - rise))  # noqa: E731
        P = f.point
        us = [c + w * k for k in (-.5, -.3, 0, .3, .5)]
        q = [([P(l, y(l) - .02, 0.024), P(o, y(o) - .02, 0.024), P(o, a + h, 0.024), P(l, a + h, 0.024)], f.n) for l, o in zip(us, us[1:])]
        f.gen.quads(b, "trim" if own else b.mat, q, col)


def layout(f):
    """Even rows of upright windows on every free wall; on the street side a shop or pub below. True = this wall is done."""
    b = f.b
    if b.old != "house" or b.part or b.kind != "townhouse":
        return False
    if not f.grounded and (f.L <= 2.2 or np.percentile(f.top, 40) - np.percentile(f.low, 60) <= 2.6):
        return False  # a dormer front
    s, r = b.st, dice(f"{b.id}/{b.facades.index(f)}")
    street = f.role == "front" or f.open_dist >= 4 and f.role == "side"
    trade = getattr(b, "trade", None) if f.grounded and street and f.L > 2.6 else None
    doors = f.doors() if f.grounded and (f is b.front or b.entr) else []
    for ru0, ru1 in f.runs():
        Lr = ru1 - ru0
        if Lr < 1.35:
            continue
        k = max(1, int(round(Lr / s["bay"])))
        sp = Lr / k
        w = min(s["w_main"], sp - 0.42)
        cs = [ru0 + sp * (i + 0.5) for i in range(k)]
        blank = f.role != "front" and f.open_dist < 2.5 or w < 0.5
        placed = np.zeros((s["n"], k), bool)
        shops = shop_row(f, ru0, ru1, doors, trade, r) if trade else []
        for fl in range(s["n"]):
            for i, c in enumerate(cs):
                a = s["floor0"] + fl * s["sh"] + s["sill"]
                if fl == 0 and (any(abs(d[0] - c) < (d[1] + w) / 2 + 0.2 for d in doors) or any(u0 < c < u1 for u0, u1 in shops)):
                    placed[fl, i] = True
                elif not blank and f.fits(c, w, a, a + s["win_h"], 0.18):
                    window(f, c, w, a, s["win_h"], street)
                    placed[fl, i] = True
        f.gable_windows(ru0, ru1)
        f.far_grid(ru0, ru1, placed, w / sp, k)
        if street and b.over.get("grid"):
            grid(f, ru0, ru1, sp, k, b.over["grid"])
    if f.role == "front" and s["n"] > 1:
        f.bands()
    f.plinth(doors)
    f.gen.stats["(old town: walls)"] += 1
    return True


def grid(f, u0, u1, sp, k, col):
    """A framework of flat beams over the wall above the ground floor: posts between the windows, a beam below each row and one along the top."""
    s, P, q, h = f.b.st, f.point, [], 0.11
    y0, top = s["floor0"] + s["sh"], lambda u: float(np.interp(u, f.us, f.top))
    box = lambda a, c, lo_a, lo_c, hi_a, hi_c: q.append(([P(a, lo_a, 0.05), P(c, lo_c, 0.05), P(c, hi_c, 0.05), P(a, hi_a, 0.05)], f.n))  # noqa: E731
    for i in range(k + 1):
        c = float(np.clip(u0 + sp * i, u0 + h, u1 - h))
        if top(c) > y0 + 1:
            box(c - h, c + h, y0, y0, top(c - h), top(c + h))
    us = np.linspace(u0, u1, 4 * k + 1)
    for a, c in zip(us, us[1:]):
        for n in range(1, s["n"] + 3):
            y = s["floor0"] + n * s["sh"]
            if min(top(a), top(c)) > y + 0.3:
                box(a, c, y - h, y - h, y + h, y + h)
        box(a, c, top(a) - 2 * h, top(c) - 2 * h, top(a), top(c))
    f.gen.quads(f.b, "trim", q, col, far=True)


def shop_row(f, u0, u1, doors, trade, r):
    """One shop or pub; a long front holds several beside each other. Returns the stretches that have one."""
    n = 1 if u1 - u0 < 17 else int(round((u1 - u0) / 11))
    cuts = [u0]
    for i in range(1, n):
        c = u0 + (u1 - u0) * i / n
        for d in doors:  # a wall between two shops stands beside a door, not in it
            if abs(d[0] - c) < d[1] / 2 + 0.3:
                c = d[0] + np.copysign(d[1] / 2 + 0.3, c - d[0] or 1)
        cuts.append(c)
    cuts.append(u1)
    own, out = int(np.argmin([abs((a + c) / 2 - (f.b.front.free_mid if f is f.b.front else (u0 + u1) / 2)) for a, c in zip(cuts, cuts[1:])])), []
    # a front in several planes is still one house: its trade is written once on this side, the other planes get neighbours
    whole = f is f.b.front or f.b.front is None or float(f.n @ f.b.front.n) < 0.7
    for i, (a, c) in enumerate(zip(cuts, cuts[1:])):
        mine = [d for d in doors if a < d[0] < c]
        kind = trade if i == own and whole else pick(dice(f"{f.b.id}trade{i}" + ("" if whole else str(f.b.facades.index(f)))), f.b.fill) or "plain"
        if ground_floor(f, a, c, mine, kind, r, "" if i == own else str(i)):
            out.append((a, c))
    return out


def ground_floor(f, u0, u1, doors, trade, r, nth=""):
    """Shop panes or a panelled pub front between the doors, with one board and one word above. False if there is no room."""
    b, s, gen = f.b, f.b.st, f.gen
    top = min(3.42, s["raise"] + s["sh"] - 0.06)
    m = (f.us > u0) & (f.us < u1)
    g = float(np.median(f.g[m]))
    if top < 2.9 or (f.low[m] > g + 0.8).mean() > 0.4 or np.ptp(f.g[m]) > 1.2:
        return False
    look = dice(b.id + "front" + nth)
    wood, cloth, ink = pick(look, WOODWORK), pick(look, CLOTHS), pick(look, LETTERS)
    board = wood if look.random() < 0.7 else PALE
    pub = trade in PUBS or trade == "plain" and look.random() < 0.3
    edges = [u0 + 0.12]
    for c, w, *_ in sorted(d[:2] for d in doors):
        edges += [c - w / 2 - 0.16, c + w / 2 + 0.16]
    edges.append(u1 - 0.12)
    spans, done = [(a, c) for a, c in zip(edges[::2], edges[1::2]) if c - a > 1.0], []
    for a0, a1 in spans:
        n = max(1, int(round((a1 - a0) / (1.95 if pub else 3.1))))
        sp = (a1 - a0) / n
        for i in range(n):
            c = a0 + sp * (i + 0.5)
            gg = f.at(f.g, c)
            if pub:
                w, a, h = min(sp - 0.36, 1.6), gg + 0.85, g + top - 0.62 - gg - 0.85
                if w > 0.6 and h > 1 and f.fits(c, w, a, a + h, 0.1, 0.1, -0.2):
                    f.opening("win2x" if w > 1 else "win1", c, w, a, h, tint2=wood, flags=2)
                    f.zone(c, w, a, h, 0)
                    done.append((c, w, gg, a))
            else:
                w, h = sp - 0.3, g + top - gg - 0.1
                if w > 0.8 and h > 2.4 and f.fits(c, w, gg + 0.12, gg + 0.1 + h, 0.1, 0.05, -0.25):
                    f.opening("shop", c, w, gg + 0.1, h, tint2=board, seed=int(NO_CURTAIN[int(r.integers(len(NO_CURTAIN)))]), flags=2 if trade in SERVICE else 1, p=1.0)
                    f.zone(c, w, gg + 0.1, h, 0)
                    done.append((c, w, gg, gg + 0.1))
    if not done:
        return False
    if pub:
        light = tuple(min(1.0, v * 1.5 + 0.03) for v in wood)
        for c, w, gg, a in done:  # panel under the window, posts beside it
            gen.strip(f, c - w / 2, c + w / 2, gg + 0.02, a - 0.05, 0.05, wood)
            gen.strip(f, c - w / 2 + 0.12, c + w / 2 - 0.12, gg + 0.2, a - 0.2, 0.065, light)
            for side in (-1, 1):
                gen.strip(f, c + side * (w / 2 + 0.09) - 0.09, c + side * (w / 2 + 0.09) + 0.09, gg + 0.02, g + top - 0.5, 0.08, wood)
        gen.strip(f, u0 + 0.06, u1 - 0.06, g + top - 0.5, g + top - 0.02, 0.10, wood)
        gen.strip(f, u0 + 0.02, u1 - 0.02, g + top - 0.03, g + top + 0.05, 0.17, light)
    word = WORDS.get(trade)
    if word:
        c, w, *_ = ((u0 + u1) / 2, u1 - u0 - 0.5) if pub else max(done, key=lambda d: (round(d[1], 1), -abs(d[0] - (u0 + u1) / 2)))
        letters(f, c, g + top - 0.39, w - 0.2, 0.27, word, INK if board is PALE and not pub else ink, 0.115 if pub else 0.08)
    if look.random() < (0.35 if pub else 0.5) and f.open_dist >= 3:
        for c, w, gg, _ in done:
            f.put("awning", c, g + top - 0.5, w + 0.2, 0.5, 1.25, tint2=cloth)
    if word and f.role == "front" and look.random() < 0.6:
        f.put("signarm", u0 + 0.2, g + top + 0.2, 0.1, 0.6, 0.85, tint2=wood)
    gen.stats[f"(old town: {'pub' if pub else 'shop'} fronts)"] += 1
    f.done_shop = True
    return True


NO_CURTAIN = [i for i in range(256) if ((i / 255 + 0.003) * 7.31) % 1 > 0.77]  # as in facade_gen.py


# ================================================================== roofs
def dormers(gen, b, ring, n, plane, slope, hdir, y_low, col):
    """A row of small gabled dormers on a steep slope, only where they fit fully. True if there are any."""
    if b.old != "house" or not 33 < slope < 66:
        return False
    g = Polygon(ring[:, [0, 2]]).buffer(-0.2)
    if g.is_empty or g.geom_type != "Polygon":
        return False
    r, s = dice(f"{b.id}{round(float(n[0]), 2)}{round(float(n[2]), 2)}"), b.st
    if dice(b.id + "dormers").random() < 0.12:
        return False
    run = np.hypot(n[0], n[2])
    down, tan = np.array([n[0], 0, n[2]]) / run, run / n[1]
    y_high = float(ring[:, 1].max())
    u = ring @ hdir
    origin = ring[int(np.argmin(ring[:, 1]))]
    w, face = 1.18, 1.3
    if y_high - y_low < 2.9 or np.ptp(u) < 2.4:
        return False
    base = lambda uu, y: origin + hdir * (uu - origin @ hdir) - down * ((y - origin[1]) / tan) + UP * (y - origin[1])  # noqa: E731  point of the slope
    count = 0
    for level in range(2 if y_high - y_low > 6.5 else 1):
        y0 = y_low + 0.55 + level * 2.9
        yt, yr = y0 + face, y0 + face + 0.5
        k = int((np.ptp(u) - 1.0) / (2.3 + 0.5 * level))
        for i in range(k):
            c = u.min() + np.ptp(u) * (i + 0.5) / k
            pts = [base(c + o, y) for o in (-w / 2 - 0.15, w / 2 + 0.15) for y in (y0, yt)] + [base(c, yr)]
            if not all(contains_xy(g, p[0], p[2]) and abs(float(gen.hm.at(p[0], p[2])) - plane(p[0], p[2])) < 0.3 for p in pts):
                continue
            dormer(gen, b, base, c, w, y0, yt, yr, hdir, down, tan, col)
            count += 1
    gen.stats["(old town: dormers)"] += count
    return count > 0


def dormer(gen, b, base, c, w, y0, yt, yr, h, down, tan, col):
    s, f0 = b.st, base(c, y0)
    P = lambda u, y, d: f0 + h * u + UP * (y - y0) - down * d  # noqa: E731  d = metres into the roof
    white, cheek = s["frame"] if s["frame"][0] > 0.5 else (0.9, 0.89, 0.85), tuple(0.8 * v for v in col)
    ww, a, wh, l = 0.8, y0 + 0.12, 1.06, w / 2
    q = [([P(-l, y0 - 0.1, 0), P(-ww / 2, y0 - 0.1, 0), P(-ww / 2, yt, 0), P(-l, yt, 0)], down), ([P(ww / 2, y0 - 0.1, 0), P(l, y0 - 0.1, 0), P(l, yt, 0), P(ww / 2, yt, 0)], down),
         ([P(-ww / 2, y0 - 0.1, 0), P(ww / 2, y0 - 0.1, 0), P(ww / 2, a, 0), P(-ww / 2, a, 0)], down), ([P(-ww / 2, a + wh, 0), P(ww / 2, a + wh, 0), P(ww / 2, yt, 0), P(-ww / 2, yt, 0)], down),
         ([P(-l, yt, 0), P(l, yt, 0), P(0, yr, 0), P(0, yr, 0)], down)]
    gen.quads(b, "trim", q, white, far=True)
    gen.put(b, "win1", P(0, a, 0), down, ww, wh, tint1=white, tint2=white)
    e1, e2, lip, o = (yt - y0) / tan, (yr - y0) / tan, 0.12, 0.14
    gen.quads(b, "tiles", [([P(sg * l, y0, 0), P(sg * l, yt, e1), P(sg * l, yt, e1), P(sg * l, yt, 0)], h * sg) for sg in (-1, 1)], cheek, far=True)
    drop = o * (yr - yt) / l
    for sg in (-1, 1):
        m = UP * l + h * sg * (yr - yt)
        m = m / np.linalg.norm(m)
        gen.quads(b, "tiles", [([P(sg * (l + o), yt - drop + 0.05, -lip), P(sg * (l + o), yt - drop + 0.05, max(e1 - drop / tan, 0)), P(0, yr + 0.05, e2), P(0, yr + 0.05, -lip)], m)], col, far=True)
        gen.quads(b, "trim", [([P(sg * (l + o), yt - drop - 0.07, -lip), P(sg * (l + o), yt - drop + 0.05, -lip), P(0, yr + 0.05, -lip), P(0, yr - 0.07, -lip)], down)], white)


def gables(gen, b):
    """Free gable walls: a stone coping, and on the street sometimes a stepped or curved gable standing up in front of the roof."""
    if b.old != "house" or not b.pitched or b.part:
        return
    s = b.st
    for f in b.facades:
        if f.hidden or f.flat_top is not None or f.L < 3.6 or f.free_share < 0.6:
            continue
        rise = float(f.top.max() - min(f.top[0], f.top[-1]))
        if rise < 1.6 or abs(f.top[0] - f.top[-1]) > 0.45 * rise or f.cov.max() > f.top.max() - 0.5:
            continue
        r = dice(f"{b.id}gable")
        kind = "plain" if f.role != "front" or f.L > 13 else pick(r, ["plain", "steps", "steps", "curve", "curve"])
        mid, top, half = float(f.us[int(np.argmax(f.top))]), float(f.top.max()), f.L / 2
        if abs(mid - (f.u0 + f.u1) / 2) > 0.2 * f.L:
            kind = "plain"
        roof = lambda u: float(np.interp(u, f.us, f.top))  # noqa: E731
        if kind == "steps":
            k = max(3, int(round(rise / 0.95)))
            us = sorted({f.u0, f.u1, *(mid + sg * half * j / k for j in range(1, k) for sg in (-1, 1))})
            segs = [(a, c, max(roof(a), roof(c)) + 0.32, max(roof(a), roof(c)) + 0.32) for a, c in zip(us, us[1:]) if c - a > 0.05]
        else:
            us = np.linspace(f.u0, f.u1, 17 if kind == "curve" else 5)
            us = np.sort(np.append(us[np.abs(us - mid) > 0.15], mid))
            # an S-shaped line: bulges in the lower half, narrows under a round top
            swing = lambda u: 0.2 + (0.13 * rise * abs(np.sin(2 * np.pi * min(abs(u - mid) / half, 1.0))) if kind == "curve" else 0)  # noqa: E731
            y = [roof(u) + swing(u) for u in us]
            segs = list(zip(us, us[1:], y, y[1:]))
        P, front, stone, back = f.point, [], [], []
        for a, c, ya, yc in segs:
            front.append(([P(a, roof(a + 0.02) - 0.15, 0.025), P(c, roof(c - 0.02) - 0.15, 0.025), P(c, yc, 0.025), P(a, ya, 0.025)], f.n))
            back.append(([P(a, roof(a + 0.02) - 0.15, -0.28), P(c, roof(c - 0.02) - 0.15, -0.28), P(c, yc, -0.28), P(a, ya, -0.28)], -f.n))
            t = np.array(P(c, yc) - P(a, ya))
            up = np.cross(f.n, t) if np.cross(f.n, t)[1] > 0 else -np.cross(f.n, t)
            up = up / np.linalg.norm(up)
            stone.append(([P(a, ya + 0.09, 0.09), P(c, yc + 0.09, 0.09), P(c, yc + 0.09, -0.32), P(a, ya + 0.09, -0.32)], up))
            stone.append(([P(a, ya - 0.03, 0.09), P(c, yc - 0.03, 0.09), P(c, yc + 0.09, 0.09), P(a, ya + 0.09, 0.09)], f.n))
        for (a, c, ya, yc), (_, e, yd, _) in zip(segs, segs[1:]):  # sides of the steps
            if abs(yd - yc) > 0.05:
                sg = 1 if yc > yd else -1
                front.append(([P(c, min(yc, yd), 0.025), P(c, min(yc, yd), -0.28), P(c, max(yc, yd), -0.28), P(c, max(yc, yd), 0.025)], f.t * sg))
        gen.quads(b, b.mat, front, f.col, far=True)
        gen.quads(b, b.mat, back, f.col)
        gen.quads(b, "trim", stone, s["stone"], far=kind != "plain")
        gen.stats[f"(old town: gables, {kind})"] += 1


# ================================================================== booths
def booth(gen, b):
    """A pub terrace or market stand instead of a solid grey block: counter, posts and a cloth roof on the mapped outline."""
    rect = b.foot.minimum_rotated_rectangle
    if rect.geom_type != "Polygon":
        return
    c = np.array(rect.exterior.coords)[:4]
    if np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1]) > 0:
        c = c[::-1]
    r, m = dice(b.id), c.mean(0)
    wood, cloth = tuple(1.7 * v + 0.05 for v in pick(r, WOODWORK)), pick(r, CLOTHS)
    g = [float(gen.ground(*p)) for p in c]
    low, top = min(g), max(g) + 2.35
    at = lambda p, y, k=1.0: np.array([m[0] + (p[0] - m[0]) * k, y, m[1] + (p[1] - m[1]) * k])  # noqa: E731
    counter, posts, roof, edge = [], [], [], []
    for i in range(4):
        p, q = c[i], c[(i + 1) % 4]
        e = np.array([q[0] - p[0], 0, q[1] - p[1]])
        ln = np.linalg.norm(e)
        if ln < 0.3:
            return
        n = np.cross(UP, e / ln)
        n = n if n @ np.array([(p + q)[0] / 2 - m[0], 0, (p + q)[1] / 2 - m[1]]) > 0 else -n
        counter += [([at(p, low - 0.3), at(q, low - 0.3), at(q, low + 1.0), at(p, low + 1.0)], n), ([at(p, low - 0.3, .9), at(q, low - 0.3, .9), at(q, low + 1.0, .9), at(p, low + 1.0, .9)], -n),
                    ([at(p, low + 1.0, 1.03), at(q, low + 1.0, 1.03), at(q, low + 1.0, .88), at(p, low + 1.0, .88)], UP)]
        roof.append(([at(p, top, 1.16), at(q, top, 1.16), at(q, top + 0.55, 0.12), at(p, top + 0.55, 0.12)], (n * 0.35 + UP) / np.hypot(1, 0.35)))
        roof.append(([at(p, top - 0.02, 1.16), at(q, top - 0.02, 1.16), at(q, top + 0.53, 0.12), at(p, top + 0.53, 0.12)], -UP))
        edge.append(([at(p, top - 0.22, 1.16), at(q, top - 0.22, 1.16), at(q, top, 1.16), at(p, top, 1.16)], n))
        a = at(p, 0, 0.96)
        gen.put(b, "post", (a[0], g[i], a[2]), (0, 0, 1), 0.1, top + 0.1 - g[i], 0.1, tint2=wood)
    gen.quads(b, "trim", counter, wood, far=True)
    gen.quads(b, "trim", roof, cloth, far=True)
    gen.quads(b, "trim", edge, tuple(0.8 * v for v in cloth), far=True)
    gen.stats["(old town: booths)"] += 1

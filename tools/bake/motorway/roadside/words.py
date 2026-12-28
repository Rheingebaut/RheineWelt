"""Motorway roadside: the words on the direction signs, from the mapped destinations (OpenStreetMap, as `ways` in alignment.json).

A junction has two sides. What leaves: `destination` and `destination:ref` of the slip road, else the lanes before the split
that turn off. What goes on: the lane that stays on the road in `destination:lanes` before the split; else the next place
along the carriageway where the map names a far town of this road (`TOWNS`), else the last one before. Only where the map
names none at all is the general course used (`course`).
"""
import re

REF = re.compile(r"[AB] \d+")
BEFORE, NEAR, AFTER = 1500.0, 600.0, 30000.0  # metres: how far lane destinations before a split, and along the carriageway, are looked for
# road: the far towns towards (east, west) for the roads that run across, towards (north, south) for the others
# the one town of the general course, for where the map is silent: towards (east, west) or (north, south)
CITIES = {"A 1": ("Dortmund", "Köln"), "A 3": ("Oberhausen", "Köln"), "A 44": ("Velbert", "Mönchengladbach"), "A 57": ("Krefeld", "Köln"), "A 59": ("Düsseldorf", "Leverkusen"),
          "A 535": ("Velbert", "Wuppertal"), "L 418": ("W.-Ronsdorf", "Düsseldorf")}
ACROSS = {"A 44", "A 46", "A 52", "L 418"}
TOWNS = {
    "A 1": (("Dortmund", "Bremen", "Oberhausen"), ("Köln", "Koblenz", "Euskirchen", "Aachen")),
    "A 3": (("Oberhausen", "Arnheim", "Düsseldorf", "Duisburg"), ("Köln", "Frankfurt am Main", "Frankfurt a.M.")),
    "A 44": (("Essen", "Velbert", "Düsseldorf"), ("Mönchengladbach", "Aachen", "Düsseldorf")),
    "A 46": (("Düsseldorf", "Wuppertal", "Dortmund", "Bremen"), ("Düsseldorf", "Neuss", "Heinsberg", "Aachen")),
    "A 52": (("Düsseldorf", "Essen"), ("Düsseldorf", "Mönchengladbach", "Roermond")),
    "A 57": (("Neuss", "Krefeld", "Nimwegen"), ("Neuss", "Köln")),
    "A 59": (("Düsseldorf", "Duisburg"), ("Leverkusen", "Köln")),
    "A 535": (("Velbert", "Essen"), ("Wuppertal",)),
    "L 418": (("W.-Ronsdorf",), ("Düsseldorf",)),
}
split = lambda v: [t.strip() for t in re.split(r"[;,]", v or "") if t.strip() and t.strip() != "none"]
numbers = lambda names: [r for r in dict.fromkeys(names) if REF.fullmatch(r)]


def tidy(places):
    """`-Universität` behind `Düsseldorf-Zentrum` means Düsseldorf-Universität; no name twice."""
    out, town = [], ""
    for p in places:
        if p.startswith("-") and town:
            p = town + p
        elif "-" in p:
            town = p.split("-")[0]
        if p and p not in out:
            out.append(p)
    return out


def tag(w, key):
    """A tag of one of a line's ways, in the line's direction."""
    t = w["tags"]
    return t.get(key) or t.get(f"{key}:{'backward' if w.get('reversed') else 'forward'}") or ""


def lanes(w):
    """[(places, numbers, turn)] of each lane, left to right; [] without `destination:lanes`."""
    d = tag(w, "destination:lanes")
    if not d:
        return []
    d = d.split("|")
    r, t = (tag(w, "destination:ref:lanes").split("|"), tag(w, "turn:lanes").split("|"))
    return [(tidy(split(v)), numbers(split(r[i] if i < len(r) else "")), t[i] if len(t) == len(d) else "") for i, v in enumerate(d)]


def stays(w, ref, gone):
    """The places of the lane that stays on the road: one with the road's own number, else the leftmost. `gone`: what leaves here."""
    rows = lanes(w)
    if not rows:
        return tidy(split(tag(w, "destination")))
    own = [r for r in rows if ref in r[1] and r[0]]
    for places, refs, turn in own or rows[:1]:
        if places and not (refs and ref and ref not in refs) and not (turn and "through" not in turn and ("right" in turn or "left" in turn)):
            if not (gone and set(places) <= set(gone)):
                return places
    return []


def leads(link):
    """(numbers, places) a slip road leads to, from its first way that says so; from its lanes where no way says it for the whole road."""
    ways = link.d["ways"]
    for w in ways:
        refs, places = numbers(split(tag(w, "destination:ref"))), tidy(split(tag(w, "destination")))
        if refs or places:
            return refs, places
    for w in ways:
        rows = lanes(w)
        places = tidy([p for r in rows for p in r[0]])
        if places:
            return numbers([v for r in rows for v in r[1]]), places
    return [], []


# `Varresbeck` on the carriageway is `Wuppertal-Varresbeck` on the slip road
short = lambda names: {re.sub(r"^(Wuppertal|Düsseldorf|D|Köln|Neuss|Leverkusen|LEV)-", "", p) for p in names}


def side(line, at):
    """0 towards east or north, 1 towards west or south, by the course over some kilometres, not by one bend."""
    d = line.at(min(line.L, at + 3000)) - line.at(max(0, at - 3000))
    return 0 if (d[0] > 0 if (line.ref or "").split(";")[0] in ACROSS else d[1] < 0) else 1


def course(line, at):
    """Only where the map names nothing: the far town of the road. On the A 46 and A 52 it depends on where one is: Düsseldorf
    comes before Neuss for who drives west from east of the Rhine, and after it for who drives east from west of it."""
    ref, k = (line.ref or "").split(";")[0], side(line, at)
    x = float(line.at(at)[0])
    if ref == "A 46":
        return ["Wuppertal" if x > -3000 else "Düsseldorf"] if k == 0 else ["Düsseldorf" if x > -3000 else "Heinsberg" if x < -14000 else "Neuss"]
    if ref == "A 52":
        return ["Essen" if x > -5000 else "Düsseldorf"] if k == 0 else ["Mönchengladbach"]
    return [CITIES[ref][k]] if ref in CITIES else []


def onward(line, at, gone):
    """(places, basis) of the road that goes on past the split at `at`; `gone` = places that leave there."""
    ref, ways = (line.ref or "").split(";")[0], line.d["ways"]
    # the lanes before this split: those that name something that leaves here
    for w in sorted((w for w in ways if at - BEFORE < w["to"] and w["from"] < at - 1), key=lambda w: -w["to"]):
        rows = lanes(w)
        # about this split: it names what leaves here, or it ends shortly before and has arrows that turn off
        if (short(gone) & short(p for r in rows for p in r[0])) or (w["to"] > at - NEAR and any("right" in r[2] for r in rows)):
            places = stays(w, ref, gone)
            if places:
                return places, "lanes before the split"
    far = TOWNS.get(ref, ((), ()))[side(line, at)]
    after = sorted((w for w in ways if w["to"] > at + 1 and w["from"] < at + AFTER), key=lambda w: w["from"])
    before = sorted((w for w in ways if at - AFTER < w["to"] <= at + 1), key=lambda w: -w["to"])
    for basis, found in (("mapped further along", after), ("mapped before", before)):
        for w in found:
            places = [p for p in stays(w, ref, ()) if p in far]
            if places:
                return places, basis
    return course(line, at), "course"

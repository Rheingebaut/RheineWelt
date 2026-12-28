#!/usr/bin/env python3
"""What stands on the sign of every bus and tram stop (src/world/stops/): name, platform, lines and where they go.

Poles come from the worlds' map points (`bus_stop`, `tram_stop`) and from the traffic signs' facts for the south, lines
from the region's timetables of 2005 (traffic/*.json). A line belongs to the pole of the same name that lies nearest to
the place where it halts, the right side of its way first. Where no line of 2005 halts, the numbers on the map stand, but only
plain three-digit ones: what is lettered (U71, M3, SB50) got its number after 2005.
Usage: stop_signs.py <region folder> <signs.json of the south> <world folder> [<world folder> ...]
"""
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

# Heinrich-Heine-Allee; pictures show the lit boxes at tram stops round it, further out the yellow frame (docs/stops-2005.md)
CENTRE, BOXES = (-6430.0, -8050.0), 2200.0
REACH = 80.0
MOST = 8


def flat(name):
    return re.sub(r"[^a-z0-9äöüß]", "", name.lower().replace("strasse", "straße").replace("str.", "straße"))


def halts(region):
    """(name, x, z, ux, uz, ref, to) of every halt of 2005."""
    for f in ("city-lines", "tram-lines", "rails/lines"):
        for l in json.loads((region / f"content/traffic/{f}.json").read_text())["lines"]:
            if not re.fullmatch(r"\d{3}", l["ref"]):
                continue  # the S-Bahn has stations of its own
            if "steps" in l:
                p, x, z = [], 0, 0
                for a, b in zip(l["steps"][::2], l["steps"][1::2]):
                    x, z = x + a, z + b
                    p.append((x / 10, z / 10))
            else:
                p = list(zip(l["line"][::3], l["line"][2::3]))
            for s in l["stops"]:
                left = s["s"]
                for a, b in zip(p, p[1:]):
                    d = math.dist(a, b)
                    if d > 0 and (left <= d or b is p[-1]):
                        u = ((b[0] - a[0]) / d, (b[1] - a[1]) / d)
                        yield s["name"], a[0] + u[0] * left, a[1] + u[1] * left, *u, l["ref"], l["to"]
                        break
                    left -= d


def main():
    region, south, worlds = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), sys.argv[3:]
    poles = {}
    for w in worlds:
        for f in sorted(Path(w).glob("tiles/*/data.json")):
            for p in json.loads(f.read_text()).get("points", []):
                if p["kind"] in ("bus_stop", "tram_stop") and p.get("name"):
                    poles.setdefault(p["id"], p)
    mapped = list(poles.values())
    for s in south["stops"]:  # the same rule and the same id as in src/world/dressing/place-signs.ts
        if all(math.hypot(p["x"] - s["x"], p["z"] - s["z"]) >= 25 for p in mapped):
            i = f"stop:{math.floor(s['x'] + 0.5)}_{math.floor(s['z'] + 0.5)}"
            poles.setdefault(i, {"id": i, "kind": "bus_stop", "name": s["cell"].removeprefix("stop:"), "x": s["x"], "z": s["z"]})
    by = defaultdict(list)
    for p in poles.values():
        by[flat(p["name"])].append(p)
    lines, lost = defaultdict(dict), 0
    for name, x, z, ux, uz, ref, to in halts(region):
        best = None
        for p in by.get(flat(name), []):
            d = math.hypot(p["x"] - x, p["z"] - z)
            aside = (p["z"] - z) * ux - (p["x"] - x) * uz  # to the right of the way
            cost = d + (40 if aside < -1.5 else 0)
            if d < REACH and (best is None or cost < best[0]):
                best = (cost, p)
        if best:
            lines[best[1]["id"]].setdefault(ref, to)
        else:
            lost += 1
    out, bare = {}, 0
    for i, p in sorted(poles.items()):
        own = sorted(lines[i].items())
        if not own:
            own = [(r, "") for r in sorted({l["ref"] for l in p.get("lines", []) if re.fullmatch(r"7\d\d|8\d\d", l["ref"])})]
        bare += not own
        box = p["kind"] == "tram_stop" and math.hypot(p["x"] - CENTRE[0], p["z"] - CENTRE[1]) < BOXES
        ref = p.get("ref", "")
        platform = ref if re.fullmatch(r"\d{1,2}", ref) else ""
        out[i] = [p["name"], platform, "box" if box else "flag", *(q for l in own[:MOST] for q in l)]
    head = {"credit": "© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)",
            "operator": {"invented": "Düssellinie", "name": "Rheinbahn"},
            "about": "id of the pole: name, platform, kind, then line and destination by turns (tools/traffic/stop_signs.py)"}
    body = ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in out.items())
    f = region / "content/traffic/stop-signs.json"
    f.write_text(json.dumps(head, ensure_ascii=False)[:-1] + ',\n"stops":{\n' + body + "\n}}\n")
    print(f"{len(out)} poles, {sum(v[2] == 'box' for v in out.values())} boxes, {sum(bool(lines[i]) for i in out)} with lines of 2005, {bare} without any; {lost} halts without a pole; {f.stat().st_size} bytes")


main()

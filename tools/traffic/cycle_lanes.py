"""Cycle lanes painted on the carriageway, from the open map: which street has one on which side (src/world/road-paint/ paints them).

    python3 tools/traffic/cycle_lanes.py <map.osm.pbf> [<out.json> [<world folder>]]

Writes regions/de-0211-duesseldorf/content/traffic/cycle-lanes.json: two letters for each street of the map, its left and its right
side in the direction it is drawn. `e` = a lane of its own (solid line), `a` = an advisory lane (dashed line), `-` = none. A capital
letter on the left: bicycles there ride the way the street is drawn, as in most one-way streets.
The line of a street and its width come from the baked world, which has the same numbers; so no place is stored here.
Needs the standard library only: the map file is read by hand.
"""
import json
import re
import struct
import sys
import zlib
from pathlib import Path

CREDIT = "© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)"
STREETS = ("primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "trunk", "service")


def varint(b, i):
    value = shift = 0
    while True:
        c = b[i]
        i += 1
        value |= (c & 127) << shift
        if c < 128:
            return value, i
        shift += 7


def fields(b):
    """Number and value of each field of a protobuf message."""
    i = 0
    while i < len(b):
        key, i = varint(b, i)
        kind = key & 7
        if kind == 0:
            value, i = varint(b, i)
        else:
            size = {1: 8, 5: 4}.get(kind)
            if size is None:
                size, i = varint(b, i)
            value = b[i:i + size]
            i += size
        yield key >> 3, value


def numbers(b):
    out, i = [], 0
    while i < len(b):
        value, i = varint(b, i)
        out.append(value)
    return out


def ways(path):
    """Number and tags of each way in a .osm.pbf."""
    with open(path, "rb") as f:
        while head := f.read(4):
            header = dict(fields(f.read(struct.unpack(">I", head)[0])))
            blob = dict(fields(f.read(header[3])))
            if header[1] != b"OSMData":
                continue
            words, groups = [], []
            for n, value in fields(zlib.decompress(blob[3]) if 3 in blob else blob[1]):
                if n == 1:
                    words = [w.decode("utf8", "replace") for _, w in fields(value)]
                elif n == 2:
                    groups.append(value)
            for group in groups:
                for n, value in fields(group):
                    if n == 3:
                        way = dict(fields(value))
                        yield way[1], {words[k]: words[v] for k, v in zip(numbers(way.get(2, b"")), numbers(way.get(3, b"")))}


def sides(t):
    """The two letters of a street; None = no lane on the carriageway."""
    if t.get("highway", "").removesuffix("_link") not in STREETS or t.get("tunnel") == "yes":
        return None
    oneway = t.get("oneway") in ("yes", "1", "true", "-1")
    out = ""
    for side in ("left", "right"):
        tag = lambda what: t.get(f"cycleway:{side}{what}", t.get(f"cycleway:both{what}", t.get(f"cycleway{what}")))
        kind = tag("")
        # `cycleway=lane` on a one-way street is one lane, at the right-hand kerb
        if side == "left" and oneway and "cycleway:left" not in t and "cycleway:both" not in t:
            kind = None
        if kind != "lane":
            out += "-"
            continue
        letter = "a" if tag(":lane") == "advisory" else "e"
        against = t.get("cycleway:left:oneway") == "-1" or t.get("oneway:bicycle") == "no"
        out += letter.upper() if side == "left" and oneway and not against else letter
    return out if out != "--" else None


def main():
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parents[2] / "regions/de-0211-duesseldorf/content/traffic/cycle-lanes.json"
    found = {f"w{n}": s for n, t in ways(sys.argv[1]) if (s := sides(t))}
    if len(sys.argv) > 3:  # a world folder: only the streets that lie in it
        here = set()
        for f in Path(sys.argv[3]).glob("tiles/*/data.json"):
            here.update(re.findall(r'"id": ?"(w\d+)"', f.read_text()))
        found = {k: v for k, v in found.items() if k in here}
    text = json.dumps({"credit": CREDIT, "ways": dict(sorted(found.items()))}, ensure_ascii=False, separators=(",", ":"))
    out.write_text(text.replace('"ways":{', '"ways":{\n') + "\n")
    print(len(found), "streets,", sum(v.lower().count("e") for v in found.values()), "lanes,", sum(v.lower().count("a") for v in found.values()), "advisory lanes ->", out)


if __name__ == "__main__":
    main()

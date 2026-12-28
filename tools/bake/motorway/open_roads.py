"""Opens the roads of a motorway part for the route finder where the survey (tools/far.mjs) saw a wall that is none: it takes the wall
under a bridge's first metre, or the rail of the bridge above, for one across the road. The motorways of a part are opened as they are:
check.py has driven every lane of them. A piece of an ordinary road is opened only when the solids of the part show nothing in the way,
0.3 to 4.5 m above the road, over its whole length and one car's width. Called by finish.sh.

    python3 open_roads.py <joined world> <motorway part> [<further part> …]
"""
import json
import math
import os
import struct
import sys
from pathlib import Path

LOW, HIGH = 0.3, 4.5  # metres above the road
HALF = (-1.0, 0.0, 1.0)


def solids(path):
    b = path.read_bytes()
    nv, nt = struct.unpack_from("<II", b)
    v = struct.unpack_from(f"<{nv * 3}f", b, 8)
    i = struct.unpack_from(f"<{nt * 3}I", b, 8 + nv * 12)
    return [tuple(v[3 * k:3 * k + 3] for k in i[t:t + 3]) for t in range(0, nt * 3, 3)]


def heights(tris, x, z):
    """Heights of all solids at a place; an upright wall there counts by its ends."""
    out = []
    for a, b, c in tris:
        if min(a[0], b[0], c[0]) > x + 0.3 or max(a[0], b[0], c[0]) < x - 0.3 or min(a[2], b[2], c[2]) > z + 0.3 or max(a[2], b[2], c[2]) < z - 0.3:
            continue
        d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(d) < 1e-3:  # upright: near enough to be met
            out += [a[1], b[1], c[1]]
            continue
        u, v = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
        if u >= 0 and v >= 0 and u + v <= 1:
            out.append(u * a[1] + v * b[1] + (1 - u - v) * c[1])
    return out


def free(line, road, tris):
    """Whether nothing stands on a road (its points) where the part's own line says how high it lies; None when it is not one of the part's."""
    for (x0, z0), (x1, z1) in zip(road, road[1:]):
        n = max(1, math.ceil(math.dist((x0, z0), (x1, z1)) / 0.5))
        dx, dz = (x1 - x0) / n, (z1 - z0) / n
        d = math.hypot(dx, dz) or 1
        for k in range(n + 1):
            x, z = x0 + dx * k, z0 + dz * k
            y = line(x, z)
            if y is None:
                return None
            for o in HALF:
                if any(LOW < h - y < HIGH for h in heights(tris, x - dz / d * o, z + dx / d * o)):
                    return False
    return True


def main():
    world, parts = Path(sys.argv[1]), [Path(p) for p in sys.argv[2:]]
    file = world / "far/facts.json"
    if not file.exists():
        return
    facts, opened, shut, fast = json.loads(file.read_text()), 0, 0, 0
    for part in parts:
        pieces = {}
        for l in json.loads((part / "alignment.json").read_text())["lines"]:
            if l["kind"] == "road":
                p = list(zip(l["x"], l["z"], l["y"]))
                for a, b in zip(p, p[1:]):
                    pieces.setdefault((int(a[0] // 10), int(a[1] // 10)), []).append((a, b))

        def height(x, z):
            best = (4.0, None)
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    for a, b in pieces.get((int(x // 10) + i, int(z // 10) + j), []):
                        dx, dz = b[0] - a[0], b[1] - a[1]
                        f = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz or 1)))
                        d = math.hypot(a[0] + f * dx - x, a[1] + f * dz - z)
                        if d < best[0]:
                            best = d, a[2] + f * (b[2] - a[2])
            return best[1]

        for t in (t["id"] for t in json.loads((part / "manifest.json").read_text())["tiles"]):
            roads, tris = None, None
            for q in facts.get(t, []):
                if not q[2] and (q[3] is None or q[3] >= HIGH):
                    continue
                if roads is None:
                    roads = json.loads((world / "tiles" / t / "data.json").read_text())["roads"]
                r = roads[q[0]]
                if r["class"].startswith("motorway"):
                    q[2], q[3], fast = 0, None, fast + 1
                    continue
                if not q[2] or r["class"] not in ("trunk", "primary", "secondary", "tertiary"):
                    continue
                if tris is None:
                    solid = world / "tiles" / t / "buildings_col.bin"
                    tris = solids(solid) if solid.exists() else []
                p = r["line"] if isinstance(r["line"][0], list) else list(zip(r["line"][::2], r["line"][1::2]))
                if free(height, p, tris):
                    q[2], opened = 0, opened + 1
                else:
                    shut += 1
    if opened or fast:
        new = file.with_suffix(".new")
        new.write_text(json.dumps(facts, separators=(",", ":")))
        os.replace(new, file)
    print(fast, "pieces of motorway opened for the route finder")
    print(opened, "pieces of ordinary road opened for the route finder,", shut, "stay closed")


if __name__ == "__main__":
    main()

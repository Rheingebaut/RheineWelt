# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut"]
# ///
"""Opens a closure at the edge of the world (closed.py) in finished squares, for a further part that goes on there. The earlier part is
not changed: its squares are copied into the further part, without barrier, crosses, beacons and the signs that announce the closure, and
the manifest names them in `replaces`.

    uv run tools/bake/motorway/roadside/reopen.py <further stretch> <earlier package> --at line,x,z [--at …] [--signs square:n,n …]

`--at`: a line of the earlier alignment and a place near its closure (the lit crosses are `arrows` in roadside/<square>.json).
`--signs`: numbers of the announcing signs in the `signs` of a square's file: look at their faces first.
A further part that goes on from two earlier ones: once for each of them.
`--anew`: squares of the earlier part that the further part has baked itself, because a carriageway crosses their edge at an angle and the
earlier square ends with a slope where the outer lanes go on.
"""
import argparse
import json
import re
import shutil
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.append(str(Path(__file__).resolve().parents[1]))
import mesh as me  # noqa: E402

T = 500
KINDS = {"rail_white", "works_yellow", "bearing", "galvanised"}  # what closed.face builds
TYPES = {5120: "<i1", 5121: "<u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


class Closure:
    """The room of one closure: metres along from the barrier (positive behind it), metres from the line, height over the road."""

    def __init__(self, line, x, z, arrows):
        self.p = np.column_stack([line["x"], line["z"]])
        self.y, self.left, self.right, self.step = np.array(line["y"]), np.array(line["left"]), np.array(line["right"]), line["step"]
        s, off, _, k = self.place(np.array([[a[0], a[2]] for a in arrows]))
        near = np.abs(s - self.place(np.array([[x, z]]))[0][0]) < 60
        near &= (off > -self.left[k] - 1) & (off < self.right[k] + 1)
        near &= np.array([a[4] == 1 for a in arrows])
        if not near.any():
            raise SystemExit(f"no closure of line {line['id']} near {x}, {z}")
        d = self.p[k[near][0] + 1] - self.p[k[near][0]]
        r = np.array([a[3] for a in arrows])[near][0]
        self.way = 1 if d @ [np.sin(r), np.cos(r)] > 0 else -1
        self.s0 = float(np.median(s[near])) - self.way * 3.5

    def place(self, q):
        a, d = self.p[:-1], np.diff(self.p, axis=0)
        f = np.clip(((q[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1)
        gap = ((a + d * f[..., None] - q[:, None]) ** 2).sum(2)
        k = gap.argmin(1)
        i = np.arange(len(q))
        f, e = f[i, k], d[k]
        v = q - a[k] - e * f[:, None]
        return (k + f) * self.step, (v * np.column_stack([-e[:, 1], e[:, 0]])).sum(1) / np.hypot(*e.T), self.y[k] * (1 - f) + self.y[k + 1] * f, k

    def holds(self, p, a, b):
        """Points (n, 3) between a and b metres behind the barrier, over the paving."""
        inside, up = np.zeros(len(p), bool), np.full(len(p), np.inf)
        at = self.p[min(len(self.p) - 1, round(self.s0 / self.step))]
        near = np.flatnonzero(np.hypot(*(p[:, [0, 2]] - at).T) < 80)  # every point of a square against every station of a long line takes many GB
        if len(near):
            q = p[near]
            s, off, y, k = self.place(q[:, [0, 2]])
            u = (s - self.s0) * self.way
            inside[near] = (u > a) & (u < b) & (off > -self.left[k] - 0.8) & (off < self.right[k] + 0.8) & (q[:, 1] > y - 0.5) & (q[:, 1] < y + 4)
            up[near] = q[:, 1] - y
        return inside, up


def model(path, tile, closures):
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    g, blob = json.loads(b[20:20 + n]), b[28 + n:]

    def read(i):
        a = g["accessors"][i]
        v = g["bufferViews"][a["bufferView"]]
        w, t = WIDTH[a["type"]], np.dtype(TYPES[a["componentType"]])
        q = np.frombuffer(blob, t, v["byteLength"] // t.itemsize, v["byteOffset"]).reshape(a["count"], -1)[:, :w].astype(float)
        return q / {5120: 127, 5121: 255}[a["componentType"]] if a.get("normalized") else q

    soup, gone = me.Soup([tile]), {}
    for m in g["meshes"]:
        q = m["primitives"][0]
        at = q["attributes"]
        v = np.column_stack([read(at["POSITION"]), read(at["NORMAL"])[:, :3], read(at["TEXCOORD_0"]), read(at["TEXCOORD_1"])])
        tri = v[read(q["indices"]).astype(int).ravel()].reshape(-1, 3, 10)
        if m["name"] in KINDS:
            out = np.zeros(len(tri), bool)
            for c in closures:
                out |= c.holds(tri.reshape(-1, 10)[:, :3], -0.6, 6.4)[0].reshape(-1, 3).all(1)
            if out.any():
                gone[m["name"]] = int(out.sum())
            tri = tri[~out]
        if len(tri):
            soup.d[tile, m["name"]].append(tri.reshape(-1, 10))
    if gone:
        soup.write_glb(path, tile, g["scenes"][0]["extras"]["credit"])
    return gone


def solids(path, tile, closures):
    b = path.read_bytes()
    nv, nt = struct.unpack("<II", b[:8])
    v = np.frombuffer(b, "<f4", nv * 3, 8).reshape(-1, 3).astype(float)
    tri = v[np.frombuffer(b, "<u4", nt * 3, 8 + nv * 12)].reshape(-1, 3, 3)
    out = np.zeros(nt, bool)
    for c in closures:
        inside, up = c.holds(tri.reshape(-1, 3), -0.6, 6.4)
        out |= inside.reshape(-1, 3).all(1) & (np.abs(up.reshape(-1, 3)).max(1) > 0.12)  # the road itself stays
    if out.any():
        soup = me.Soup([tile])
        soup.col[tile].append(tri[~out])
        path.write_bytes(soup.solids(tile)[0])
    return int(out.sum()), int(nt - out.sum())


def meet(o, t, stay):
    """A road cut at the border to a square that stays ends there where the other half ends: a tenth of a metre apart they are two roads for the route finder."""
    path = o.stretch / "tiles" / t / "data.json"
    d, n = json.loads(path.read_text()), 0
    i, j = map(int, t.split("_"))
    ends = {}
    for q in ({f"{i + a}_{j + b}" for a in (-1, 0, 1) for b in (-1, 0, 1)} & stay):
        f = o.earlier / "tiles" / q / "data.json"
        for r in json.loads(f.read_text())["roads"] if f.exists() else []:
            ends.setdefault(r["id"], []).extend((tuple(r["line"][:2]), tuple(r["line"][-2:])))
    for r in d["roads"]:
        for k in (0, len(r["line"]) - 2):
            e = r["line"][k:k + 2]
            for g in ends.get(r["id"], []):
                if 0 < np.hypot(e[0] - g[0], e[1] - g[1]) < 0.5:
                    r["line"][k:k + 2] = g
                    n += 1
    if n:
        path.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    return n


def main():
    ap = argparse.ArgumentParser()
    ap._negative_number_matcher = re.compile(r"^-\d")  # a square west or north of the origin, -28_-7, is no option
    ap.add_argument("stretch", type=Path)
    ap.add_argument("earlier", type=Path)
    ap.add_argument("--at", action="append", default=[])  # none: only squares baked anew
    ap.add_argument("--signs", nargs="*", default=[])
    ap.add_argument("--anew", nargs="*", default=[])
    o = ap.parse_args()
    lines = {l["id"]: l for l in json.loads((o.earlier / "alignment.json").read_text())["lines"]}
    old, new = (json.loads((w / "manifest.json").read_text()) for w in (o.earlier, o.stretch))
    entry = {t["id"]: t for t in old["tiles"]}
    signs = {q.split(":")[0]: {int(n) for n in q.split(":")[1].split(",")} for q in o.signs}
    side = lambda t: json.loads((o.earlier / "roadside" / f"{t}.json").read_text())  # noqa: E731
    closures, squares = [], set(signs)
    for a in o.at:
        i, x, z = (float(v) for v in a.split(","))
        near = [f"{int(x // T) + p}_{int(z // T) + q}" for p in (-1, 0, 1) for q in (-1, 0, 1)]
        arrows = [v for t in near if (o.earlier / "roadside" / f"{t}.json").exists() for v in side(t)["arrows"]]
        c = Closure(lines[int(i)], x, z, arrows)
        closures.append(c)
        k = min(len(c.p) - 1, round(c.s0 / c.step))
        squares |= {f"{int(q[0] // T)}_{int(q[1] // T)}" for q in c.p[max(0, k - 5):k + 6]} & set(entry)
        print(f"closure of line {int(i)} at {c.s0:.1f} m, {'leading out' if c.way > 0 else 'coming in'}")
    again = {t["id"] for t in new["tiles"]} & set(entry)
    if again - set(o.anew):
        raise SystemExit(f"the further part has squares of the earlier one: {sorted(again - set(o.anew))}; say --anew if that is meant")
    squares -= again  # baked anew without the closure
    for t in sorted(again):
        if n := meet(o, t, set(entry) - again):
            print(f"{t}: {n} road ends moved to where the road of the next square ends")
    layers = [p for p in ("roadside", "structures", "weeds", "graffiti") if p in old]
    for t in sorted(squares):
        for part in ("tiles", "bridges"):
            shutil.rmtree(o.stretch / part / t, ignore_errors=True)
            if (o.earlier / part / t).exists():
                shutil.copytree(o.earlier / part / t, o.stretch / part / t)
        if n := meet(o, t, set(entry) - squares - again):
            print(f"{t}: {n} road ends moved to where the road of the next square ends")
        for part in layers:
            for f in (o.earlier / part).glob(f"{t}.*"):
                (o.stretch / part).mkdir(exist_ok=True)
                shutil.copy(f, o.stretch / part / f.name)
                new[part]["tiles"] = sorted({*new[part]["tiles"], t})
        d = side(t)
        for f in d["faces"]:
            if not (o.stretch / "roadside" / f).exists():
                shutil.copy(o.earlier / "roadside" / f, o.stretch / "roadside" / f)
        inside = lambda at, a, b: any(c.holds(np.array([at]), a, b)[0][0] for c in closures)  # noqa: E731
        kept = [s for n, s in enumerate(d["signs"]) if n not in signs.get(t, ()) and not (abs(s["face"][2] - 0.28) < 0.01 and inside([s["x"], s["y"], s["z"]], -12, -8))]
        arrows = [a for a in d["arrows"] if not (a[4] == 1 and inside(a[:3], 2, 5))]
        was = len(d["signs"]) - len(kept), len(d["arrows"]) - len(arrows)
        d |= {"signs": kept, "arrows": arrows}
        (o.stretch / "roadside" / f"{t}.json").write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
        glb, col = o.stretch / "bridges" / t / "bridges.glb", o.stretch / "tiles" / t / "buildings_col.bin"
        drawn = model(glb, t, closures) if glb.exists() else {}
        gone, left = solids(col, t, closures) if col.exists() else (0, 0)
        e = json.loads(json.dumps(entry[t])) | {"tris": left, "files": {f.name: f.stat().st_size for f in sorted((o.stretch / "tiles" / t).iterdir())}}
        new["tiles"] = [q for q in new["tiles"] if q["id"] != t] + [e]
        new["bridges"]["tiles"] = [q for q in new["bridges"]["tiles"] if q["id"] != t] + [q for q in old["bridges"]["tiles"] if q["id"] == t]
        print(f"{t}: {was[0]} signs, {was[1]} crosses, {gone} solid triangles taken away; drawn: {drawn}")
    new["bridges"]["bytes"] = sum(f.stat().st_size for f in (o.stretch / "bridges").rglob("*") if f.is_file())
    for part in layers:
        new[part]["bytes"] = sum(f.stat().st_size for f in (o.stretch / new[part]["path"]).iterdir() if f.is_file())
    notes = o.stretch / "roadside-lines.json"  # the traffic may go on there: metres along the earlier line (tools/traffic/motorway_lanes.py)
    d = json.loads(notes.read_text()) if notes.exists() else {}
    # with the place on the line: a part that goes on from a further one has other numbers in the joined world
    d["opened"] = d.get("opened", []) + [[int(float(a.split(",")[0])), round(c.s0, 1), *(round(float(v), 2) for v in c.p[min(len(c.p) - 1, round(c.s0 / c.step))])] for a, c in zip(o.at, closures)]
    notes.write_text(json.dumps(d))
    new["replaces"] = sorted(set(new.get("replaces", [])) | squares | again)
    (o.stretch / "manifest.json").write_text(json.dumps(new, ensure_ascii=False))


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy>=2", "scipy>=1.14", "shapely>=2"]
# ///
"""Repairs a tunnel mouth over which a street was laid into the open cut: an addition for a world, made from its own files.

The ground model knows no lid there, so the bake let the street above dip into the cut, put the tunnel's ceiling under it and dug the floor
metres deep below that: a ramp of 20 % at the mouth, and a ceiling a car hits. For each mouth of the job this tool

  1. draws the floor straight again between its two good ends, and takes walls, ceiling, lamps, marks and the ground below with it;
  2. gives the street above its height back, straight between two good places;
  3. lays the ground and the lid between them (a surface without steps between what is right around it);
  4. leads the open road before the mouth evenly onto the tunnel's floor and keeps the bank out of its lanes;
  5. takes bumps out of the ground of the open road (`bumps`: x, z, radius).

  uv run tools/bake/full_area/tunnel_mouth.py --world <world> --job regions/<id>/tools/tunnel_mouth.json --out <package>

Run it once on a world. The package holds whole squares: lay it over with tools/mix_world.py.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi
from scipy import sparse
from scipy.sparse.linalg import spsolve

import one_deck as o

ROOM = 4.56  # floor to ceiling, as tunnel_room.py makes it
TUBE = ("concrete", "soffit", "tunnel_lamp", "road_", "mark", "exit_", "sos_", "tunnel_")
FLAT = ("verge", "drive_", "pave_", "path_", "bank")
OVER = 0.04  # a drawn street over its ground
CELL = 1.0


class Line:
    def __init__(self, p):
        self.p = np.asarray(p, float)
        d = np.diff(self.p, axis=0)
        self.l = np.hypot(*d.T)
        self.d = d / self.l[:, None]
        self.s = np.r_[0, self.l.cumsum()]

    def on(self, x, z):
        """Metres along the line and beside it; beyond an end the way goes on straight."""
        q = np.stack([x, z], -1).astype(float)
        best, s, t = np.full(len(q), np.inf), np.zeros(len(q)), np.zeros(len(q))
        for k in range(len(self.d)):
            v = q - self.p[k]
            u = v @ self.d[k]
            c = np.clip(u, -np.inf if k == 0 else 0, np.inf if k == len(self.d) - 1 else self.l[k])
            far = np.hypot(*(v - c[:, None] * self.d[k]).T)
            m = far < best
            best[m], s[m], t[m] = far[m], self.s[k] + c[m], far[m]
        return s, t


def pieces(world, way, near):
    """The mapped line of a way, its pieces put together from the squares."""
    parts = []
    for t in near:
        f = world / "tiles" / t / "data.json"
        for r in json.loads(f.read_text())["roads"] if f.exists() else ():
            if r["id"] == way:
                parts.append(np.reshape(r["line"], (-1, 2)))
    k = int(np.argmax([min([np.hypot(*(p[0] - q[-1])) for q in parts if q is not p] or [9]) for p in parts]))
    out = [parts.pop(k)]
    while parts:
        k = int(np.argmin([np.hypot(*(p[0] - out[-1][-1])) for p in parts]))
        out.append(parts.pop(k)[1:])
    return Line(np.concatenate(out))


class Mouth:
    def __init__(self, world, job, files, changed, report):
        self.world, self.job, self.files, self.changed, self.report = world, job, files, changed, report
        x0, z0, x1, z1 = job["box"]
        self.squares = [f"{i}_{j}" for i in range(int(x0 // 500), int(x1 // 500) + 1) for j in range(int(z0 // 500), int(z1 // 500) + 1)]
        ring = [f"{i}_{j}" for i in range(int(x0 // 500) - 1, int(x1 // 500) + 2) for j in range(int(z0 // 500) - 1, int(z1 // 500) + 2)]
        self.x, self.z = np.arange(x0, x1 + 0.1, CELL), np.arange(z0, z1 + 0.1, CELL)
        X, Z = np.meshgrid(self.x, self.z)
        self.X, self.Z = X, Z
        tubes = {t["way"]: np.array(t["line"], float) for t in json.loads((world / "bridges" / "crossings.json").read_text())["tubes"]}
        self.tubes = []
        for way, (a, b) in job["floors"].items():  # from the mouth on: metres along the tube where the floor is right
            l = tubes[way]
            L = Line(l[:, [0, 2]])
            end = L.s[-1]
            way2 = job.get("before", {}).get(way)
            if way2:  # the tube's line goes on along the open road
                q = pieces(world, way2, ring).p
                m = l[0, [0, 2]] if a < end / 2 else l[-1, [0, 2]]
                q = q if np.hypot(*(q[0] - m)) < np.hypot(*(q[-1] - m)) else q[::-1]
                q = q[np.hypot(*(q - m).T) > 1]
                L = Line(np.concatenate([q[::-1], L.p]) if a < end / 2 else np.concatenate([L.p, q]))
                L.s = L.s - (L.s[len(q)] if a < end / 2 else 0)
            L.end = end
            S = Line(l[:, [0, 2]]).s
            old = lambda s, S=S, l=l: np.interp(s, S, l[:, 1])
            new = lambda s, old=old, a=a, b=b: np.where((a != b) & (s > min(a, b)) & (s < max(a, b)), np.interp(s, sorted((a, b)), [old(min(a, b)), old(max(a, b))]), old(s))
            self.tubes.append((L, old, new, a, b))
        self.street = pieces(world, job["street"]["way"], ring) if "street" in job else None
        self.delta = {}

    def glb(self, k):
        if k not in self.files:
            self.files[k] = o.read_glb((self.world / k).read_bytes())
        return self.files[k]

    def solid(self, k):
        if k not in self.files:
            self.files[k] = o.read_solid((self.world / k).read_bytes())
        return self.files[k]

    def heights(self, t):
        k = f"tiles/{t}/height.bin"
        if k not in self.files:
            self.files[k] = np.fromfile(self.world / k, "<f4").reshape(251, 251)
        return self.files[k]

    def lift(self, x, z, beside=5.4):
        """What the tube below a place goes up, its old floor, and whether one is there."""
        up, floor, there = np.zeros(len(x)), np.full(len(x), np.nan), np.zeros(len(x), bool)
        best = np.full(len(x), beside)
        for L, old, new, a, b in self.tubes:
            s, t = L.on(x, z)
            m = (t < best) & (s > max(min(a, b) - 40, -0.5)) & (s < min(max(a, b) + 40, L.end + 0.5))  # never the open road
            up[m], floor[m], there[m], best[m] = (new(s) - old(s))[m], old(s)[m], True, t[m]
        return up, floor, there

    def top(self):
        """The ground between the tunnel and the street above it."""
        if not self.street:
            self.over = self.on = self.known = np.zeros(self.X.shape, bool)
            self.T = np.zeros(self.X.shape)
            return
        c = self.job["street"]
        s, t = self.street.on(self.X.ravel(), self.Z.ravel())
        s, t = s.reshape(self.X.shape), t.reshape(self.X.shape)
        (sa, ya), (sb, yb) = c["from"], c["to"]
        f = np.clip((s - sa) / (sb - sa), 0, 1)
        road = ya + (yb - ya) * f
        on = (t < c["half"]) & (s >= sa) & (s <= sb)
        have = np.full(self.X.shape, np.nan)
        for q in self.squares:
            i, j = map(int, q.split("_"))
            m = (self.X >= i * 500) & (self.X <= i * 500 + 500) & (self.Z >= j * 500) & (self.Z <= j * 500 + 500)
            have[m] = ndi.map_coordinates(np.fromfile(self.world / "tiles" / q / "height.bin", "<f4").reshape(251, 251), [(self.Z[m] - j * 500) / 2, (self.X[m] - i * 500) / 2], order=1)
        over, cut = np.zeros(self.X.shape, bool), np.zeros(self.X.shape, bool)
        for L, _, _, a, b in self.tubes:
            u, v = L.on(self.X.ravel(), self.Z.ravel())
            cut |= ((v < 5.4) & ((u < 0) | (u > L.end))).reshape(self.X.shape)  # the open road before the mouth
            over |= ((v < 9.5) & (u > min(a, b)) & (u < max(a, b) + 6) if a < b else (v < 9.5) & (u < max(a, b)) & (u > min(a, b) - 6)).reshape(self.X.shape)
        beside = (t < c["half"] + 9) & (s > sa) & (s < sb)
        on &= ~cut
        free = (over | beside) & ~on & ~cut
        firm = ~free & ~on & (have > c["firm"])  # what is lower belongs to the open cut
        know = np.where(on, road, have)
        n = free.sum()
        num = np.full(free.shape, -1)
        num[free] = np.arange(n)
        J, I = np.nonzero(free)
        k, B, diag, rows, cols = np.arange(n), np.zeros(n), np.full(n, 1e-6), [], []
        for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            j, i = np.clip(J + dj, 0, free.shape[0] - 1), np.clip(I + di, 0, free.shape[1] - 1)
            inn, edge = free[j, i], (on | firm)[j, i]
            rows.append(k[inn])
            cols.append(num[j, i][inn])
            diag += inn | edge
            B[edge] += know[j, i][edge]
        rows, cols = np.concatenate(rows), np.concatenate(cols)
        A = sparse.coo_matrix((np.r_[-np.ones(len(rows)), diag], (np.r_[rows, k], np.r_[cols, k])), (n, n))
        out = np.where(on, road, np.nan)
        out[free] = spsolve(A.tocsc(), B + 1e-6 * c["to"][1])
        self.over = over
        self.report["street above"] = [round(float(ya), 2), round(float(yb), 2)]
        self.known = np.isfinite(out)
        j, i = ndi.distance_transform_edt(~self.known, return_distances=False, return_indices=True)
        self.T = out[j, i]
        self.on = on

    def before(self, x, z, half=4.3, far=28.0):
        """The even height of the open road before the mouth, NaN elsewhere: from the ground 28 m before it to the tunnel's floor."""
        out = np.full(len(x), np.nan)
        for L, old, new, a, b in self.tubes if self.job.get("before") else ():
            s, t = L.on(x, z)
            first = a < L.end / 2
            u = -s if first else s - L.end
            k = -far if first else L.end + far
            n = int(np.clip(np.searchsorted(L.s, k) - 1, 0, len(L.d) - 1))
            c = L.p[n] + L.d[n] * (k - L.s[n])
            y0, y1 = float(self.ground(c[:1], c[1:])[0]), float(new(a))
            m = (t < half) & (u > -4) & (u < far)  # and the first metres inside: no lip where the plates meet
            out[m] = np.where(u[m] > 0, y1 + (y0 - y1) * u[m] / far, new(s[m]) - 0.005)
        return out

    def ground(self, x, z):
        out = np.full(len(x), np.nan)
        for t in {(int(a // 500), int(b // 500)) for a, b in zip(x, z)}:
            H = np.fromfile(self.world / "tiles" / f"{t[0]}_{t[1]}" / "height.bin", "<f4").reshape(251, 251)
            m = (x // 500 == t[0]) & (z // 500 == t[1])
            out[m] = ndi.map_coordinates(H, [(z[m] - t[1] * 500) / 2, (x[m] - t[0] * 500) / 2], order=1)
        return out

    def hanging(self, C):
        """Which places hang in the room of a car."""
        up, floor, there = self.lift(C[:, 0], C[:, 2], beside=4.0)
        y = floor + up
        road = self.before(C[:, 0], C[:, 2], half=4.0)
        open_air = np.isfinite(road) & (C[:, 1] > road + 0.3) & (C[:, 1] < road + ROOM)
        return open_air | (there & (C[:, 1] > y + 0.3) & (C[:, 1] < y + ROOM - 0.2))

    def at(self, G, x, z, order=1):
        return ndi.map_coordinates(G.astype(float), [(z - self.z[0]) / CELL, (x - self.x[0]) / CELL], order=order, mode="nearest")

    def inside(self, x, z):
        return (x > self.x[0]) & (x < self.x[-1]) & (z > self.z[0]) & (z < self.z[-1])

    def move(self, P, tube=True, above=True, kind=""):
        """New heights of points (n, 3)."""
        x, y, z = P.T
        out = y.copy()
        inn = self.inside(x, z)
        up, floor, there = self.lift(x, z)
        low = tube & inn & there & (y < floor + ROOM + 0.35) & (y > floor - 1.6)
        if kind:  # the ceiling was laid under a lid that came down to it: here heights do not tell which is which
            below = kind.startswith(("concrete_light", "soffit", "tunnel_lamp"))
            low = low | (tube & inn & there & below) if below else low & (kind.startswith(TUBE) & (y < floor + 2.5) | (self.at(self.over, x, z, 0) < 0.5))
        out[low] += up[low]
        lid = above & inn & ~low & (self.at(self.known, x, z, 0) > 0.5) & ((y > np.nan_to_num(floor, nan=-99) + ROOM + 0.35) | (bool(kind) & (self.at(self.over, x, z, 0) > 0.5) & (y > np.nan_to_num(floor, nan=-99) + 2.5)))
        return out, low, lid

    def run(self):
        self.went = {}
        self.top()
        for t in self.squares:
            self.dug(t)
        for t in self.squares:
            k = f"bridges/{t}/bridges.glb"
            for p in self.glb(k)[1] if (self.world / k).exists() else ():
                self.part(p, k)
            for name in ("roads.glb", "markings.glb"):
                k = f"roads/{t}/{name}"
                if (self.world / k).exists():
                    for p in self.glb(k)[1]:
                        self.part(p, k, tube=False)
            for k in (f"tiles/{t}/buildings_col.bin", f"roads/{t}/collision.bin"):
                if (self.world / k).exists():
                    self.hard(k)

    def on_top(self, P, lid, lift):
        return np.where(lid, self.at(self.T, P[:, 0], P[:, 2]) + lift, 0)

    def part(self, p, k, tube=True):
        V = p["at"]["POSITION"][0]
        kind = (p["node"].get("extras") or {}).get("kind", "")
        P = V.astype(float)
        if not len(P) or not self.inside(P[:, 0], P[:, 2]).any():
            return
        new, low, lid = self.move(P, tube, kind=kind)
        up, floor, there = self.lift(P[:, 0], P[:, 2])
        level = floor + up
        if tube and kind.startswith(("road_", "mark")) and self.street:  # the old floor's waves go too
            m = low & (np.abs(P[:, 1] - floor) < 0.4)
            new[m] = level[m] + (0.012 if kind.startswith("mark") else 0)
        if tube and kind.startswith(("soffit", "concrete_light", "tunnel_lamp")) and self.street:
            high = low & (P[:, 1] > floor + 3.2) & (self.at(self.over, P[:, 0], P[:, 2], 0) > 0.5)
            if kind.startswith("tunnel_lamp"):
                column = np.unique(np.round(P[:, [0, 2]] * 100), axis=0, return_inverse=True)[1].ravel()
                top = np.full(column.max() + 1, -np.inf)
                np.maximum.at(top, column, P[:, 1])
                new[high] = (level + ROOM - 0.02 - np.minimum(top[column] - P[:, 1], 0.12))[high]
            else:
                new[high] = (level + ROOM)[high]
        if tube and self.street and kind.startswith(FLAT):  # nothing of the lid stays in the cut
            for L, _, _, a, b in self.tubes:
                s, t = L.on(P[:, 0], P[:, 2])
                u = s if a < L.end / 2 else L.end - s
                lid |= (t < 9.5) & (u > -0.3) & (u < abs(b - a)) & (P[:, 1] > floor + 0.6)
        open_road = self.before(P[:, 0], P[:, 2])
        m = np.isfinite(open_road) & (np.abs(P[:, 1] - open_road) < 0.7) & kind.startswith(("road_", "mark"))
        if tube:
            new[m] = open_road[m] + (0.015 if kind.startswith("mark") else 0.005)
        if not tube:  # a street: only the one above, and what is beside it at its height
            lid &= self.at(self.over | self.on, P[:, 0], P[:, 2], 0) > 0.5
            m = ~lid & (np.abs(P[:, 1] - self.ground(P[:, 0], P[:, 2])) < 0.6)
            new[m] += self.moved(P[m, 0], P[m, 2])
            m = np.isfinite(open_road) & (np.abs(P[:, 1] - open_road) < 0.9)
            new[m] = open_road[m] + (OVER if k.endswith("roads.glb") else OVER + 0.01)
        if kind.startswith(("road_", "drive_", "mark")) and tube:
            q = o.pieces(P, p["tri"])
            gone = np.zeros(len(p["tri"]), bool)
            for c in np.unique(q):  # plates laid over the steps of the dip
                v = np.unique(p["tri"][q == c])
                if kind.startswith("road_") and lid[v].mean() > 0.8:
                    gone |= q == c
            self.plates = getattr(self, "plates", []) + [P[p["tri"][gone]]]
            p["tri"] = p["tri"][~gone]
        lift = 0.02 if kind.startswith("mark") else 0.0
        if tube and kind == "concrete":  # the face of the mouth reaches up to the new lid
            face = lid | (low & (P[:, 1] > np.nan_to_num(self.lift(P[:, 0], P[:, 2])[1]) + ROOM + 0.05))
            lid = face & (self.at(self.known, P[:, 0], P[:, 2], 0) > 0.5)
            low = low & ~lid
        base = self.surface(k, kind)
        new = np.where(lid, self.at(self.T, P[:, 0], P[:, 2]) + base + lift, new)
        if tube:
            for a, y in zip(np.round(P * 200).astype(int), new):
                self.went[tuple(a)] = float(y)
        if tube and kind.startswith(FLAT) and len(p["tri"]):
            N = np.stack([P[:, 0], new, P[:, 2]], 1)[p["tri"]]
            gone = np.zeros(len(N), bool)
            for w in ((1 / 3, 1 / 3, 1 / 3), (0.8, 0.1, 0.1), (0.1, 0.8, 0.1), (0.1, 0.1, 0.8), (0.5, 0.5, 0), (0.5, 0, 0.5), (0, 0.5, 0.5)):
                gone |= self.hanging(np.einsum("k,nkd->nd", w, N))
            if gone.any():
                self.plates = getattr(self, "plates", []) + [P[p["tri"][gone]]]
                p["tri"] = p["tri"][~gone]
                self.changed.add(k)
                self.report["flaps taken out of the way"] = self.report.get("flaps taken out of the way", 0) + int(gone.sum())
        if np.abs(new - P[:, 1]).max() > 0.001:
            V[:, 1] = np.round(new, 3)
            self.changed.add(k)
            self.report[k.split("/")[-1] + " corners moved"] = self.report.get(k.split("/")[-1] + " corners moved", 0) + int((np.abs(new - P[:, 1]) > 0.001).sum())

    def moved(self, x, z):
        """How far the ground went up at a place."""
        out = np.zeros(len(x))
        for t, D in self.delta.items():
            i, j = map(int, t.split("_"))
            m = (x >= i * 500) & (x <= i * 500 + 500) & (z >= j * 500) & (z <= j * 500 + 500)
            out[m] = ndi.map_coordinates(D, [(z[m] - j * 500) / 2, (x[m] - i * 500) / 2], order=1)
        return out

    def surface(self, k, kind):
        """How far over the ground each kind of surface lies: a drawn street over the lid, grass under it."""
        return OVER if k.startswith("roads/") else -0.01 if kind.startswith(("verge", "bank")) else 0.0

    def hard(self, k):
        P, T = self.solid(k)
        if not self.inside(P[:, 0], P[:, 2]).any():
            return
        Q = P.astype(float)
        new, low, lid = self.move(Q, tube=k.startswith("tiles/"))
        if k.startswith("roads/"):
            lid &= self.at(self.on, Q[:, 0], Q[:, 2], 0) > 0.5
        gone = np.zeros(len(T), bool)
        S = np.concatenate(self.plates) if k.startswith("tiles/") and getattr(self, "plates", None) else np.zeros((0, 3, 3))
        if len(S):
            c = {tuple(v) for v in np.round(S.mean(1) * 50).astype(int)}
            m = self.inside(*Q[T].mean(1)[:, [0, 2]].T)
            for n in np.flatnonzero(m):
                a, b, d = np.round(Q[T[n]].mean(0) * 50).astype(int)
                gone[n] = any((a + u, b + v, d + w) in c for u in (-1, 0, 1) for v in (-2, -1, 0, 1) for w in (-1, 0, 1))
        # a house or fence that stands there keeps its height: only what lies flat is lid
        n = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
        flat = np.zeros(len(P), bool)
        flat[np.unique(T[np.abs(n[:, 1]) > 0.5 * np.linalg.norm(n, axis=1)])] = True
        lid &= flat | (np.nan_to_num(self.lift(Q[:, 0], Q[:, 2])[1]) > 0)
        new = np.where(lid, self.at(self.T, Q[:, 0], Q[:, 2]), new)
        if k.startswith("tiles/"):  # the solid copy of what is drawn goes where the picture went
            for n in np.flatnonzero(self.inside(Q[:, 0], Q[:, 2])):
                a, b, c = np.round(Q[n] * 200).astype(int)
                y = next((self.went[q] for q in ((a + u, b + v, c + w) for v in (0, -1, 1) for u in (0, -1, 1) for w in (0, -1, 1)) if q in self.went), None)
                if y is not None:
                    new[n] = y
            road = self.before(Q[:, 0], Q[:, 2])
            m = flat & np.isfinite(road) & (np.abs(Q[:, 1] - road) < 0.7)
            new[m] = road[m] + 0.005
        if np.abs(new - Q[:, 1]).max() > 0.001 or gone.any():
            P[:, 1] = new
            self.files[k] = (P, T[~gone])
            self.changed.add(k)

    def dug(self, t):
        """The ground: under the tube it goes up with the floor, beside it it is laid new."""
        H = self.heights(t)
        i, j = map(int, t.split("_"))
        X, Z = np.meshgrid(i * 500 + 2.0 * np.arange(251), j * 500 + 2.0 * np.arange(251))
        x, z, h = X.ravel(), Z.ravel(), H.ravel().astype(float)
        inn = self.inside(x, z)
        up, floor, there = self.lift(x, z, beside=8.5)
        low = inn & there & (np.abs(h - floor) < 1.5)
        new = h.copy()
        if self.street:
            new[low] = (floor + up)[low] - 0.09
        lid = inn & ~low & (self.at(self.known, x, z, 0) > 0.5)
        near = there & ~low  # the wall of the cut between tube and bank
        if self.street:
            new[lid] = np.where(near[lid] & (h[lid] < self.job["street"]["firm"]) & (self.at(self.on, x, z, 0)[lid] < 0.5), h[lid] + up[lid], self.at(self.T, x, z)[lid])
        road = self.before(x, z, half=5.6)  # a cell wider than the lanes, or the bank's first cell rises inside them
        m = np.isfinite(road)
        new[m] = road[m]
        for L, *_ in self.tubes if self.job.get("before") else ():  # farther out the road is right, only the bank stands in it
            along, off = L.on(x, z)
            m = ~np.isfinite(road) & (off < 5.6) & (((along < 0) & (along > L.s[0])) | ((along > L.end) & (along < L.s[-1])))
            if m.any():
                k = np.clip(np.searchsorted(L.s, along[m]) - 1, 0, len(L.d) - 1)
                c = L.p[k] + L.d[k] * (along[m] - L.s[k])[:, None]
                new[m] = np.minimum(new[m], self.ground(c[:, 0], c[:, 1]) + 0.05)
        for a, b, r in self.job.get("bumps", []):
            d = np.hypot(x - a, z - b)
            m, ring = d < r, (d >= r) & (d < r + 5)
            ring &= np.abs(h - np.median(h[ring])) < 0.25 if ring.any() else False  # not the walls of the cut
            if m.any() and ring.sum() > 6:
                A = np.stack([np.ones(ring.sum()), x[ring] - a, z[ring] - b], 1)
                c = np.linalg.lstsq(A, h[ring], rcond=None)[0]
                new[m] = c[0] + c[1] * (x[m] - a) + c[2] * (z[m] - b)
        diff = (new - h).reshape(251, 251)
        if np.abs(diff).max() < 0.002:
            return
        self.files[f"tiles/{t}/height.bin"] = new.reshape(251, 251).astype("<f4")
        self.changed.add(f"tiles/{t}/height.bin")
        self.delta[t] = diff
        k = f"bridges/{t}/edit.json"
        if (self.world / k).exists():
            e = self.files.setdefault(k, json.loads((self.world / k).read_text()))
            for d in e["settle"]["drops"]:
                d[2] = round(max(0.0, d[2] - float(diff[int(round((d[1] - j * 500) / 2)), int(round((d[0] - i * 500) / 2))])), 3)

    def tubes_now(self, crossings):
        out = []
        for t in crossings["tubes"]:
            for way, (L, old, new, a, b) in zip(self.job["floors"], self.tubes):
                if t["way"] == way and a != b:
                    s = L.on(np.array(t["line"])[:, 0], np.array(t["line"])[:, 2])[0]
                    out.append({**t, "line": [[p[0], round(p[1] + float(d), 2), p[2]] for p, d in zip(t["line"], new(s) - old(s))]})
        return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--job", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    if a.out.exists() and any(a.out.iterdir()):
        raise SystemExit(f"{a.out} is not empty")
    a.out.mkdir(parents=True, exist_ok=True)
    files, changed, report, tubes = {}, set(), {}, []
    crossings = json.loads((a.world / "bridges" / "crossings.json").read_text())
    for job in json.loads(a.job.read_text())["mouths"]:
        m = Mouth(a.world, job, files, changed, report.setdefault(job["name"], {}))
        m.run()
        tubes += m.tubes_now(crossings)
        print(job["name"], report[job["name"]])
    mine, n = o.write(a.world, a.out, files, changed, [], tubes)
    (a.out / "report.json").write_text(json.dumps(report, indent=1))
    print(len(mine), "squares,", n, "files changed:", *mine)


if __name__ == "__main__":
    main()

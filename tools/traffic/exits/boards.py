# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "pillow>=11", "scipy>=1.15"]
# ///
"""The boards that point into a closed exit: which of the motorway's signs get a cross.

  uv run tools/traffic/exits/boards.py <joined world> <cache folder of closed_exits.mjs>

Reads approaches.json there and writes boards.json: {closure: [[x, y, z, turn, width, height], ...]}. The files of the world hold the signs
as pictures only, without what they mean, so a board counts as one of the exit when its picture shows the arrow that points up to the
side: "Ausfahrt" at the gore, the board with the places before it, the one over the lane."""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SQUARE = 500
# metres beside the way to the exit, and smaller signs than this (small plates, end of the motorway) are left alone
BESIDE, WIDTH, HEIGHT = 16.0, 1.6, 0.6


def arrow(face, metres):
    """Is there a white arrow that points up and to the side in it? `metres` = height of the board."""
    v = np.asarray(face.convert("RGB")).astype(int)
    white = (v.min(axis=2) > 170)
    h, w = white.shape
    marks, n = ndimage.label(white, structure=np.ones((3, 3)))
    for k, box in enumerate(ndimage.find_objects(marks), 1):
        m = marks[box] == k
        a, b = m.shape
        # from steep to as wide as high, a good part of the board, and not its border
        if a < 6 or b > 0.9 * w or not 0.35 < b / a < 1.4 or a * metres / h < 0.28:
            continue
        for q in (m, m[:, ::-1]):
            i, j = np.mgrid[0:a, 0:b]
            u, t = j / b, i / a
            corner = q[(u > 0.62) & (t < 0.38)].mean()
            tail = q[(u < 0.3) & (t > 0.7)].mean()
            empty = max(q[(u < 0.25) & (t < 0.45)].mean(), q[(u > 0.6) & (t > 0.75)].mean())
            if corner > 0.55 and tail > 0.35 and empty < 0.12:
                return True
    return False


def main(world, cache):
    pictures, squares, seen = {}, {}, {}

    def signs(i, j):
        if (i, j) not in squares:
            f = world / "roadside" / f"{i}_{j}.json"
            squares[i, j] = json.loads(f.read_text()) if f.exists() else {"signs": [], "faces": []}
        return squares[i, j]

    out = {}
    for name, line in json.loads((cache / "approaches.json").read_text()).items():
        found = {}
        for (x1, z1), (x0, z0) in zip(line, line[1:]):  # the line runs backwards: from the second point to the first one drives
            length = math.hypot(x1 - x0, z1 - z0)
            if length < 0.1:
                continue
            dx, dz = (x1 - x0) / length, (z1 - z0) / length
            for i in range(int((min(x0, x1) - BESIDE) // SQUARE), int((max(x0, x1) + BESIDE) // SQUARE) + 1):
                for j in range(int((min(z0, z1) - BESIDE) // SQUARE), int((max(z0, z1) + BESIDE) // SQUARE) + 1):
                    t = signs(i, j)
                    for k, s in enumerate(t["signs"]):
                        page, middle, w, h, *uv = s["face"]
                        along, side = (s["x"] - x0) * dx + (s["z"] - z0) * dz, (s["x"] - x0) * -dz + (s["z"] - z0) * dx
                        # a face looks to -z at 0: it is read by who drives along its turn
                        if w < WIDTH or h < HEIGHT or not -2 < along < length + 2 or abs(side) > BESIDE or math.sin(s["r"]) * dx + math.cos(s["r"]) * dz < 0.8:
                            continue
                        file = t["faces"][page]
                        key = (file, *uv)
                        if key not in seen:
                            p = pictures.setdefault(file, Image.open(world / "roadside" / file).convert("RGB"))
                            face = p.crop((round(uv[0] * p.width), round(uv[1] * p.height), round(uv[2] * p.width), round(uv[3] * p.height)))
                            seen[key] = arrow(face, h)
                            face.save(cache / "faces" / f"{'arrow' if seen[key] else 'other'}-{len(seen)}.png")
                        if seen[key]:
                            radius = s["posts"][0][2] if s["posts"] else 0
                            found[i, j, k] = [round(s["x"], 2), round(s["y"] + middle, 2), round(s["z"], 2), round(s["r"], 3), w, h, round(0.036 + radius, 3)]
        if found:
            out[name] = list(found.values())
    (cache / "boards.json").write_text(json.dumps(out))
    print(f"{sum(map(len, out.values()))} boards at {len(out)} exits; {sum(seen.values())} of {len(seen)} pictures show the arrow (all in {cache / 'faces'})")


if __name__ == "__main__":
    (Path(sys.argv[2]) / "faces").mkdir(exist_ok=True)
    main(Path(sys.argv[1]), Path(sys.argv[2]))

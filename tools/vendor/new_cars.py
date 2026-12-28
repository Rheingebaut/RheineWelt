# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2"]
# ///
"""Measures the cars that have no older one of ours: size, axles, and the hulls they are for the physics.

    uv run tools/vendor/new_cars.py <folder with the unpacked files of ruhrside_cars.py>

Writes src/vehicles/bodies/new-cars.json. The hulls are read as in src/vehicles/solids.ts:
[z, height below, half the width there, height above, half the width there]."""
import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from ruhrside_cars import CARS, NEW_CARS  # noqa: E402

TYPES = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}


def triangles(path: Path) -> np.ndarray:
    """Every triangle but wheels, steering wheel and shadow, in the frame of the car."""
    data = path.read_bytes()
    n = struct.unpack("<I", data[12:16])[0]
    doc, blob = json.loads(data[20:20 + n]), data[28 + n:]

    def read(i: int, width: int) -> np.ndarray:
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(blob, TYPES[a["componentType"]], a["count"] * width, at).reshape(-1, width)

    out = []
    for node in doc["nodes"]:
        if "mesh" not in node or node.get("name", "").startswith(("wheel", "steering", "contact")):
            continue
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            at = read(p["attributes"]["POSITION"], 3) + np.array(node.get("translation", [0, 0, 0]))
            out.append(at[read(p["indices"], 1).reshape(-1, 3).astype(int)])
    return np.concatenate(out)


def samples(tri: np.ndarray, count: int = 400_000) -> np.ndarray:
    rng = np.random.default_rng(1)
    area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    t = tri[rng.choice(len(tri), count, p=area / area.sum())]
    a, b = rng.random((2, count, 1))
    flip = a + b > 1
    a, b = np.where(flip, 1 - a, a), np.where(flip, 1 - b, b)
    return t[:, 0] + a * (t[:, 1] - t[:, 0]) + b * (t[:, 2] - t[:, 0])


def measure(own: str, path: Path) -> dict:
    _, front, rear, half, radius, _ = CARS[own]
    p = samples(triangles(path))
    # mirrors, aerials and brushes stand out of the body: hardly any of its skin is there
    wide = float(np.quantile(np.abs(p[:, 0]), 0.985))
    top = float(np.quantile(p[:, 1], 0.997))
    z0, z1 = float(np.quantile(p[:, 2], 0.0008)), float(np.quantile(p[:, 2], 0.9992))
    low = max(0.3, radius * 0.9)
    belt = min(top, max(1.0, radius * 2.4)) if top > 1.3 else top
    lower, upper = [], []
    for z in np.linspace(z0 + 0.06, z1 - 0.06, 7):
        q = p[np.abs(p[:, 2] - z) < 0.09]
        if len(q) < 60:
            continue
        x, y = np.minimum(np.abs(q[:, 0]), wide), q[:, 1]
        high = float(np.quantile(y, 0.985))
        mid = min(belt, high)

        def half_at(h: float, x=x, y=y) -> float:
            near = x[np.abs(y - h) < 0.12]
            return float(np.quantile(near, 0.95)) if len(near) > 8 else 0.3

        lower.append([z, low, half_at(low + 0.15), mid - 0.03, half_at(mid - 0.08)])
        if high > belt + 0.2:
            upper.append([z, belt - 0.1, half_at(belt), high - 0.03, half_at(high - 0.06)])
    solid = [lower] + ([upper] if len(upper) > 1 else [])
    return {
        "size": [round(2 * wide, 2), round(top, 2), round(z1 - z0, 2)], "middle": round((z0 + z1) / 2, 3),
        "axles": [front, rear], "half": half, "radius": radius,
        "solid": [[[round(float(v), 2) for v in s] for s in part] for part in solid],
    }


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    book = {own: measure(own, folder / f"{own}.near.glb") for own in NEW_CARS}
    out = Path(__file__).parents[2] / "src/vehicles/bodies/new-cars.json"
    out.write_text("{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in book.items()) + "\n}\n")
    for k, v in book.items():
        print(k, v["size"], v["middle"], [len(s) for s in v["solid"]])

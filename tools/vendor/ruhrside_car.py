# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2"]
# ///
"""Turns a car file of ruhrside.com (their own packing round a GLB) into a plain GLB for this game.

  zstd -d <name>.glb -o car.raw && uv run tools/vendor/ruhrside_car.py car.raw public/vendor/ruhrside/<name>/<name>.glb

Taken over with the author's permission, see src/vendor/ruhrside/README.md. Their 72 materials become a few parts by what
they are made of, with the colour in the points: paint, chrome, metal, gloss, matte, glass, lens, head, tail, brake, amber.
Turned round so that it faces -z. Left out: badges, lettering of the number plates, engine and boot, the door as a part of
its own. Points: 16 bit positions, 8 bit normals and colours (KHR_mesh_quantization).
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

TYPES = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
# badge at the bow, on the lids, hubs and steering wheel, by number of the material; lettering of the plates
LEFT_OUT = {"amphibie": {18, 19, 20, 36, 37}}
# the rings round the badges, and the name in script on both wings: material, metres from the middle from and to, lowest and
# highest, from and to along the car (theirs: +z is ahead)
RINGS = {"amphibie": [(3, 0, 0.045, 0.82, 0.89, -2.2, -2.12), (3, 0, 0.045, 0.77, 0.86, 2.168, 2.2), (11, 0, 0.06, 0.77, 0.86, 2.17, 2.2), (3, 0.74, 0.82, 0.8, 0.925, 0.25, 0.62)]}
# their tyres get their black from a picture that is not taken over
RUBBER = np.array([0.021, 0.021, 0.022])


def unpacked(raw: bytes) -> bytes:
    """Undoes the reordering of their "RVSQ" files: bytes of a kind side by side, each as the difference to the one before."""
    if raw[:4] != b"RVSQ":
        raise SystemExit("not one of their files (unpack it with zstd first)")
    n = struct.unpack("<I", raw[4:8])[0]
    out = bytearray(raw[8 + n :])
    for at, size, stride, way, *more in json.loads(raw[8 : 8 + n]):
        if not size:
            continue
        rows = size // stride
        part = np.frombuffer(bytes(out[at : at + size]), np.uint8)
        if way in (1, 2):
            p = part.reshape(stride, rows)
            out[at : at + size] = (np.cumsum(p, axis=1, dtype=np.uint8) if way == 2 else p).T.tobytes()
        elif way in (3, 4):
            unit = 4 if way == 4 else more[0]
            p = part.reshape(stride // unit, unit, rows).astype(np.uint32)
            v = sum(p[:, k] << np.uint32(8 * k) for k in range(unit))
            step = (v >> np.uint32(1)) ^ (np.uint32(0) - (v & np.uint32(1)))
            q = np.cumsum(step, axis=1, dtype=np.uint32).T
            out[at : at + size] = ((q.astype(np.int32) * more[0]).astype("<f4") if way == 4 else q.astype(f"<u{unit}")).tobytes()
        else:
            raise SystemExit(f"packing {way} is not known here")
    return bytes(out)


class Glb:
    def __init__(self, data: bytes):
        n = struct.unpack("<I", data[12:16])[0]
        self.json, self.bin = json.loads(data[20 : 20 + n]), data[28 + n :]

    def read(self, i: int) -> np.ndarray:
        a = self.json["accessors"][i]
        v = self.json["bufferViews"][a["bufferView"]]
        got = np.frombuffer(self.bin, TYPES[a["componentType"]], a["count"] * WIDTH[a["type"]], v["byteOffset"]).reshape(a["count"], -1)
        if a["componentType"] == 5126 and "min" in a and np.abs(got.min(0) - a["min"]).max() > 1e-3:
            raise SystemExit(f"accessor {i} does not lie where the file says: unpacked wrongly")
        return got


def part_of(material: dict) -> str:
    name = material["name"].split(".")[0]
    p = material["pbrMetallicRoughness"]
    if name.endswith("paint"):
        return "paint"
    if name in ("glass", "lens_clear"):
        return {"glass": "glass", "lens_clear": "lens"}[name]
    if name in ("light_head", "light_tail", "light_amber"):
        return name[6:]
    if p["metallicFactor"] >= 0.6:
        return "chrome" if p["roughnessFactor"] < 0.25 else "metal"
    return "matte" if p["roughnessFactor"] >= 0.6 else "gloss"


def parts(glb: Glb, nodes: list[str], left_out: set[int], rings: list[tuple]) -> dict[str, list]:
    out: dict[str, list] = {}
    for node in glb.json["nodes"]:
        if node.get("name") not in nodes or "mesh" not in node:
            continue
        for p in glb.json["meshes"][node["mesh"]]["primitives"]:
            if p["material"] in left_out:
                continue
            m = glb.json["materials"][p["material"]]
            a = p["attributes"]
            colour = glb.read(a["COLOR_0"]).astype(float) / 255
            # their fourth number: how open the place is; inside the car it begins at 133
            low = 133 / 255 if m["name"].startswith("inner") else 0
            open_ = np.clip((colour[:, 3] - low) / (1 - low), 0, 1)
            base = RUBBER if m["name"].startswith("tyre") else np.array(m["pbrMetallicRoughness"]["baseColorFactor"][:3])
            shade = 1 if m["name"].startswith(("light", "lens", "glass")) else 0.5 + 0.5 * np.sqrt(open_)
            rgb = np.clip(colour[:, :3] * base * np.reshape(shade, (-1, 1) if np.ndim(shade) else ()), 0, 1)
            at, normal = glb.read(a["POSITION"]) * [-1, 1, -1], glb.read(a["NORMAL"]) * [-1, 1, -1]
            faces = glb.read(p["indices"]).reshape(-1, 3).astype(np.uint32)
            middle = (at * [-1, 1, -1])[faces].mean(1)
            for number, near, far, low, high, back, ahead in rings:
                if number == p["material"]:
                    x, y, z = middle.T
                    keep = ~((np.abs(x) >= near) & (np.abs(x) < far) & (y > low) & (y < high) & (z > back) & (z < ahead))
                    faces, middle = faces[keep], middle[keep]
            kind = part_of(m)
            if kind == "tail":
                # the outer half of each rear lamp burns with the lights, the inner one when it brakes
                x = np.abs(at[faces, 0]).mean(1)
                half = (x.min() + x.max()) / 2
                for k, own in (("tail", x >= half), ("brake", x < half)):
                    out.setdefault(k, []).append((at, normal, rgb, faces[own]))
            else:
                out.setdefault(kind, []).append((at, normal, rgb, faces))
    return out


def main(source: Path, target: Path) -> None:
    glb = Glb(unpacked(source.read_bytes()))
    left_out = LEFT_OUT.get(target.stem, set())
    chunks, views, accessors, meshes, nodes = [], [], [], [], []

    def put(data: np.ndarray, kind: str, what: int, **more) -> int:
        raw = data.tobytes()
        at = sum(map(len, chunks))
        stride = {"byteStride": data.shape[1] * data.itemsize} if what == 34962 else {}
        views.append({"buffer": 0, "byteOffset": at, "byteLength": len(raw), "target": what, **stride})
        chunks.append(raw + b"\0" * (-len(raw) % 4))
        accessors.append({"bufferView": len(views) - 1, "count": len(data), "type": kind, **more})
        return len(accessors) - 1

    groups = {
        "body": ["body_lod0_solid", "body_lod0_glass", "bonnet_lid", "boot_lid"],
        "body_far": ["body_lod1_solid", "body_lod1_glass"],
        "wheel": ["wheel_lod0"],
        "wheel_far": ["wheel_lod1"],
        "prop": ["prop_lod0"],
    }
    for group, names in groups.items():
        for kind, list_ in sorted(parts(glb, names, left_out, RINGS.get(target.stem, [])).items()):
            at = np.concatenate([p[0] for p in list_])
            normal = np.concatenate([p[1] for p in list_])
            rgb = np.concatenate([p[2] for p in list_])
            shift = np.cumsum([0, *(len(p[0]) for p in list_[:-1])])
            faces = np.concatenate([p[3] + s for p, s in zip(list_, shift)])
            used, new = np.unique(faces, return_inverse=True)
            if not len(used):
                continue
            size = 3.0
            q = np.round(at[used] / size * 32767).astype("<i2")
            q = np.hstack([q, np.zeros((len(q), 1), "<i2")])
            n = np.round(normal[used] / np.maximum(np.linalg.norm(normal[used], axis=1, keepdims=True), 1e-9) * 127).astype("i1")
            n = np.hstack([n, np.zeros((len(n), 1), "i1")])
            c = np.hstack([np.round(rgb[used] * 255).astype("u1"), np.full((len(used), 1), 255, "u1")])
            position = put(q, "VEC3", 34962, componentType=5122, normalized=True, min=(q.min(0)[:3]).tolist(), max=(q.max(0)[:3]).tolist())
            attributes = {"POSITION": position, "NORMAL": put(n, "VEC3", 34962, componentType=5120, normalized=True), "COLOR_0": put(c, "VEC4", 34962, componentType=5121, normalized=True)}
            big = len(used) > 65535
            index = put(new.reshape(-1, 1).astype("<u4" if big else "<u2"), "SCALAR", 34963, componentType=5125 if big else 5123)
            meshes.append({"name": f"{group}-{kind}", "primitives": [{"attributes": attributes, "indices": index}]})
            nodes.append({"name": f"{group}-{kind}", "mesh": len(meshes) - 1, "scale": [size] * 3})
            print(f"{group}-{kind:7} {len(faces):6} triangles {len(used):6} points, x {at[used, 0].min():.2f} … {at[used, 0].max():.2f}, y {at[used, 1].min():.2f} … {at[used, 1].max():.2f}, z {at[used, 2].min():.2f} … {at[used, 2].max():.2f}")
    data = b"".join(chunks)
    head = {
        "asset": {"version": "2.0", "generator": "tools/vendor/ruhrside_car.py", "copyright": "ruhrside.com, taken over with the author's permission"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": meshes,
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(data)}],
    }
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
    print(target, target.stat().st_size, "bytes")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))

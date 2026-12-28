# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2"]
# ///
"""Turns car files of ruhrside.com into vehicle files of this game, in the form of public/models/vehicles.

  uv run tools/vendor/ruhrside_cars.py <folder with their models/cars> <work folder> [id ...]
  node tools/vendor/pack_cars.mjs <work folder> public/vendor/ruhrside/cars

Taken over with the author's permission, see src/vendor/ruhrside/README.md. One car becomes three files:

  <id>.fine  about 100,000 triangles, for the player's car and the nearest few
  <id>.near  about 11,000, where the game's own near files were
  <id>.far   about 1,900

Nodes and materials carry the names the game knows (body_*, wheel_fl …, paint, trim, plastic, chrome, glass, light_* with
`night`, plate, interior, steering_wheel), so paint shop, lamps, plates, dents and dust work as on every other car. The body is
scaled as a whole until its axles are as far apart as in the driving values (src/vehicles/street.ts, src/player/profiles.ts).
Left out: badges, lettering, their number plates, engine, boot, open doors.
"""
import json
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from ruhrside_car import RUBBER, Glb, unpacked  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OWN = ROOT / "public/models/vehicles"
# ours: theirs, front and rear axle (z), half the track, radius of the wheels, ends of the exhaust pipes (in their file, turned to face -z)
CARS = {
    "car_hatch_a": ("kleinwagen", -1.275, 1.27, 0.755, 0.31, [(-0.46, 0.23, 1.9)]),
    "car_hatch_b": ("kompakt", -1.298, 1.298, 0.768, 0.316, [(-0.519, 0.322, 2.06), (-0.452, 0.322, 2.09)]),
    "car_saloon_a": ("altlimousine", -1.41, 1.4, 0.765, 0.325, [(-0.52, 0.28, 2.35)]),
    "car_estate_b": ("altkombi", -1.35, 1.35, 0.775, 0.33, [(-0.46, 0.285, 2.28)]),
    "car_suv_b": ("suv", -1.383, 1.383, 0.743, 0.37, [(-0.566, 0.36, 2.26), (0.566, 0.36, 2.26)]),
    "car_small_a": ("stadtflitzer", -1.172, 1.172, 0.66, 0.285, [(-0.45, 0.22, 1.72)]),
    "car_suv_a": ("budget", -1.352, 1.352, 0.81, 0.355, [(-0.46, 0.31, 2.04)]),
    "car_van_a": ("kleinbus", -1.518, 1.518, 0.796, 0.335, [(-0.46, 0.305, 2.36)]),
    "car_sport": ("fliessheck", -1.41, 1.4, 0.77, 0.33, [(-0.572, 0.28, 2.33), (0.572, 0.28, 2.33)]),
    "hatch_gti": ("altkompakt", -1.238, 1.238, 0.715, 0.297, [(-0.503, 0.266, 1.89)]),
    "hatch_2000": ("altwagen", -1.256, 1.256, 0.752, 0.317, [(-0.46, 0.29, 2.09)]),
    "saloon_v8": ("limousine", -1.427, 1.427, 0.785, 0.338, [(-0.508, 0.33, 2.3), (0.508, 0.33, 2.3)]),
    "gt_track": ("coupe", -1.177, 1.177, 0.745, 0.325, [(-0.437, 0.261, 2.14), (0.437, 0.261, 2.14)]),
    "bus_12m": ("bus", -3.3, 2.6, 1.06, 0.478, [(-0.46, 0.4, 5.29)]),
    "lorry": ("lkw", -2.35, 1.75, 0.975, 0.42, [(-0.62, 0.45, 0.6)]),
    "loeschfahrzeug": ("feuerwehr", -2.55, 1.6, 1.05, 0.5, [(-0.62, 0.45, 0.6)]),
    "rettungswagen": ("rettung", -2.3, 1.3, 0.83, 0.34, [(-0.6, 0.32, 0.9)]),
    "car_taxi": ("kombi", -1.35, 1.35, 0.775, 0.33, [(-0.738, 0.41, 2.2), (0.738, 0.41, 2.2)]),
}
# cars the game did not have: at their own size
NEW_CARS = {
    "crossover": ("crossover", -1.27, 1.31, 0.76, 0.335, [(-0.451, 0.35, 2.04), (0.451, 0.35, 2.04)]),
    "electric_car": ("stromer", -1.395, 1.385, 0.765, 0.35, []),
    "family_van": ("familienvan", -1.42, 1.39, 0.79, 0.328, [(-0.741, 0.363, 2.2), (0.741, 0.363, 2.2)]),
    "high_roof": ("hochdach", -1.31, 1.41, 0.79, 0.315, [(-0.46, 0.33, 2.05)]),
    "crew_van": ("mannschaftswagen", -1.7, 1.5, 0.85, 0.35, [(-0.46, 0.33, 2.53)]),
    "panel_van": ("transporter", -1.97, 1.65, 0.86, 0.36, [(-0.46, 0.34, 2.79)]),
    "parcel_van": ("paketwagen", -2.15, 1.6, 0.86, 0.36, [(-0.6, 0.32, 2.4)]),
    "old_bus": ("altbus", -1.135, 1.325, 0.785, 0.315, [(-0.19, 0.389, 2.28)]),
    "camper_bus": ("campingbus", -1.135, 1.325, 0.785, 0.315, [(-0.19, 0.389, 2.28)]),
    "small_oldtimer": ("kugel", -1.03, 1.02, 0.594, 0.262, [(-0.34, 0.21, 1.64)]),
    "motorhome_alcove": ("alkoven", -2.475, 1.575, 0.86, 0.36, [(-0.6, 0.32, 2.4)]),
    "motorhome": ("teilintegriert", -2.49, 1.51, 0.86, 0.36, [(-0.6, 0.32, 2.4)]),
    "beer_bike": ("beerbike", -1.85, 1.75, 0.81, 0.33, []),
    "sausage_van": ("wurstwagen", -1.95, 1.65, 0.85, 0.36, [(-0.6, 0.32, 2.4)]),
    "tow_truck": ("abschlepper", -2.5, 1.6, 1.025, 0.43, [(-0.62, 0.45, 0.6)]),
    "tanker": ("tanklaster", -2.5, 1.6, 1.025, 0.43, [(-0.62, 0.45, 0.6)]),
    "sweeper": ("kehrmaschine", -1.72, 1.23, 0.885, 0.36, [(-0.5, 0.35, 1.9)]),
    "dump_truck": ("muldenkipper", -2.45, 1.75, 1.42, 0.95, [(-0.9, 1.2, 1.0)]),
}
CARS |= NEW_CARS
# a fixed colour of the paint, and a sign from the game's own file that stands on the roof
TAXI = {"car_taxi": [0.7681511472425809, 0.6724431569510133, 0.43415363616478553, 1]}
# a wing of our own: half as wide, height, middle, deep, height of the boot below it
WINGS = {"gt_track": (0.66, 1.14, 1.72, 0.27, 0.84)}
# what glows, and how: as in the game's own files
NIGHT = {
    "light_head": ("head", 6, [1, 0.9, 0.74]), "light_tail": ("tail", 1.6, [1, 0.02, 0.01]), "light_brake": ("brake", 7, [1, 0.03, 0.015]),
    "light_roof": ("roof", 2, [1, 0.86, 0.45]), "light_ind_l": ("ind_l", 5, [1, 0.33, 0.01]), "light_ind_r": ("ind_r", 5, [1, 0.33, 0.01]), "light_blue_l": ("blue_l", 9, [0.03, 0.16, 1]), "light_blue_r": ("blue_r", 9, [0.03, 0.16, 1]), "light_reverse": ("reverse", 3, [1, 0.97, 0.9]),
}
# name: colour with opacity, roughness, metalness; None = the colour is in the points
LOOKS = {
    "paint": ([0.27, 0.287, 0.305, 1], 0.42, 0.35), "trim": (None, 0.45, 0), "plastic": (None, 0.75, 0), "chrome": (None, 0.1, 1), "rim": (None, 0.3, 0.9),
    "screen": (None, 0.05, 0), "livery": (None, 0.42, 0), "interior": (None, 0.92, 0), "tyre": (None, 0.85, 0), "far": (None, 0.7, 0), "glass_far": ([0.03, 0.035, 0.038, 1], 0.08, 0.2),
    "glass": ([0.035, 0.042, 0.042, 0.42], 0.04, 0), "lamp_glass": ([0.7, 0.75, 0.78, 0.16], 0.04, 0), "plate": ([1, 1, 1, 1], 0.45, 0), "contact_shadow": ([0, 0, 0, 0.5], 0.6, 0),
}
FLIP = np.array([-1, 1, -1])


def looks_of(m: dict) -> tuple[list[float], float, float]:
    p = m["pbrMetallicRoughness"]
    return p["baseColorFactor"][:3], p["metallicFactor"], p["roughnessFactor"]


def is_like(m: dict, colour: tuple, metal: float, rough: float) -> bool:
    c, me, ro = looks_of(m)
    return max(abs(a - b) for a, b in zip(c, colour)) < 0.012 and abs(me - metal) < 0.01 and abs(ro - rough) < 0.011


def is_letter(m: dict) -> bool:
    """The polished metal of badges and of the names on the lids."""
    return m["name"].startswith("tinted") and is_like(m, (0.87, 0.88, 0.9), 1, 0.2)


def is_ring(m: dict) -> bool:
    return m["name"].startswith("tinted") and is_like(m, (0.85, 0.86, 0.88), 1, 0.08)


def is_rim_of_badge(m: dict) -> bool:
    """The same ring in the lighter form."""
    return m["name"].startswith("tinted") and is_like(m, (0.5, 0.51, 0.53), 1, 0.32)


def is_enamel(m: dict) -> bool:
    c, metal, rough = looks_of(m)
    return m["name"].startswith("tinted") and metal == 0 and abs(rough - 0.22) < 0.001


def is_small_letter(m: dict) -> bool:
    """The grey metal of type names; the same is used for other small things, so only little pieces of it go."""
    return m["name"].startswith("tinted") and is_like(m, (0.6, 0.61, 0.63), 0.6, 0.27)


def pieces(at: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """A number for each triangle: the same for all that hang together."""
    u, back = np.unique(np.round(at, 4), axis=0, return_inverse=True)
    g = back.reshape(-1)[faces]
    root = np.arange(len(u))
    while True:
        low = root[g].min(1)
        new = root.copy()
        for k in range(3):
            np.minimum.at(new, g[:, k], low)
        new = new[new]
        if (new == root).all():
            return root[g[:, 0]]
        root = new


def split(at, normal, rgb, faces, height):
    """Cuts triangles along the line where `height` (one number for each point) is 0. Returns the points with the new ones, and the faces below and above."""
    side = height > 0
    k = side[faces].sum(1)
    low, high = [faces[k == 0]], [faces[k == 3]]
    more = [[at], [normal], [rgb]]
    n = len(at)
    for alone, count in ((True, 1), (False, 2)):
        f = faces[k == count]
        if not len(f):
            continue
        first = (side[f] == alone).argmax(1)
        a, b, c = (f[np.arange(len(f)), (first + i) % 3] for i in range(3))
        ends = []
        for q in (b, c):
            t = (height[a] / (height[a] - height[q]))[:, None]
            for store, v in zip(more, (at, normal, rgb)):
                store.append(v[a] + (v[q] - v[a]) * t)
            ends.append(np.arange(n, n + len(f)))
            n += len(f)
        ab, ac = ends
        (high if alone else low).append(np.stack([a, ab, ac], 1))
        (low if alone else high).extend([np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)])
    return *(np.concatenate(v) for v in more), np.concatenate(low), np.concatenate(high)


# the livery of the town's buses (docs/research/public-transport-looks.md): silver, a red face that comes round the corner, black from
# the windows up to the edge of the roof. Heights and the corner in metres of the finished bus.
RED, BAND = [0.527, 0.007, 0.011], [0.0035, 0.0038, 0.0045]
FACE, WINDOWS, REAR_WINDOW, EDGE = -5.64, 1.17, 1.5, 2.79


def bus_livery(parts: "dict[str, Part]") -> None:
    lists = parts.pop("paint").lists
    for name in ("paint", "livery", "screen"):
        parts.setdefault(name, Part())
    for at, normal, rgb, faces, _ in lists:
        cuts = [(at, normal, rgb, faces)]

        def cut(piece, measure):
            a, n, c, f = piece
            a, n, c, low, high = split(a, n, c, f, measure(a))
            return (a, n, c, low), (a, n, c, high)

        face, rest = cut(cuts[0], lambda a: a[:, 2] - FACE)
        under, over = cut(rest, lambda a: a[:, 1] - EDGE)
        low, band = cut(under, lambda a: a[:, 1] - np.where(a[:, 2] > 5.8, REAR_WINDOW, WINDOWS))
        for kind, (a, n, c, f), colour in (("livery", face, RED), ("paint", over, None), ("paint", low, None), ("screen", band, BAND)):
            if len(f):
                parts[kind].add(a, n, c if colour is None else c * colour, f)


# fire engine and ambulance: the paint of the whole body, and a band of another colour between two heights (as on the models of the game)
SERVICE = {"feuerwehr": ([0.527, 0.007, 0.008], None, None), "rettung": ([0.855, 0.855, 0.76], [0.578, 0.007, 0.005], (0.98, 1.36))}


def service_livery(parts: "dict[str, Part]", name: str) -> None:
    base, stripe, heights = SERVICE[name]
    out = parts.setdefault("livery", Part())
    for at, normal, rgb, faces, _ in parts.pop("paint").lists:
        if stripe is None:
            out.add(at, normal, rgb * base, faces)
            continue
        at, normal, rgb, low, rest = split(at, normal, rgb, faces, at[:, 1] - heights[0])
        out.add(at, normal, rgb * base, low)
        at, normal, rgb, band, high = split(at, normal, rgb, rest, at[:, 1] - heights[1])
        out.add(at, normal, rgb * stripe, band)
        out.add(at, normal, rgb * base, high)


def is_blue(m: dict) -> bool:
    """Glass of a blue lamp."""
    (r, g, b), metal, rough = looks_of(m)[0][:3], *looks_of(m)[1:]
    return m["name"].startswith("tinted") and metal == 0 and rough <= 0.45 and b > 0.15 and b > 2.8 * r and b > 1.9 * g


def bus_length(at: np.ndarray) -> np.ndarray:
    """Their bus is 10.9 m long; ours has 12 m. Longer between the axles and at both ends, not at the wheels, which stay round."""
    out = at * [1.015, 1.0, 1.015]
    out[:, 2] = np.interp(at[:, 2], [-5.48, -3.62, -2.18, 1.68, 3.12, 5.48], [-6.0, -4.03, -2.57, 1.87, 3.33, 6.0])
    return out


def is_number_of_bus(p: np.ndarray, m: dict) -> bool:
    """Their fleet number, black digits of a hand's breadth on the metal (ours comes from the game), and the maker's letter in front and behind."""
    size = np.sort(np.ptp(p, axis=0))
    if np.abs(p[:, 0]).max() < 0.13 and 0.8 < p[:, 1].min() and p[:, 1].max() < 1.45 and np.abs(p[:, 2]).min() > 5.3 and size[2] < 0.16 and m["name"].startswith("tinted"):
        return True
    return m["name"].startswith("tinted") and 0.055 < np.ptp(p[:, 1]) < 0.095 and size[0] < 0.012 and size[1] < 0.056 and size[2] < 0.095 and max(looks_of(m)[0]) >= 0.9


def kind_of(m: dict, inside: bool) -> str:
    name = m["name"].split(".")[0]
    _, metal, rough = looks_of(m)
    if name.endswith(("paint", "paint_top")):
        return "paint"
    if name == "light_bowl":
        return "chrome" if metal > 0.4 else "trim"
    fixed = {"glass": "glass", "lens_clear": "lamp_glass", "light_head": "light_head", "light_lens": "light_head", "light_drl": "light_head", "light_marker": "light_marker", "light_tail": "light_tail", "light_depth": "light_tail",
             "light_brake": "light_brake", "light_amber": "light_ind", "light_reverse": "light_reverse", "light_dial": "interior", "tyre": "tyre", "plate": "plate"}
    if name in fixed:
        return fixed[name]
    if inside:
        return "interior"
    if metal >= 0.4:
        return "chrome" if rough < 0.25 else "rim"
    return "screen" if rough <= 0.15 else "trim" if rough < 0.55 else "plastic"


class Part:
    """Points and triangles of one material."""

    def __init__(self):
        self.lists: list[tuple] = []

    def add(self, at, normal, rgb, faces, uv=None):
        self.lists.append((at, normal, rgb, faces, uv))

    @staticmethod
    def of(lists: dict) -> dict:
        out = {}
        for k, shapes in lists.items():
            out[k] = Part()
            for shape in shapes:
                out[k].add(*shape)
        return out

    def joined(self):
        shift = np.cumsum([0, *(len(p[0]) for p in self.lists[:-1])])
        at, normal, rgb = (np.concatenate([p[k] for p in self.lists]) for k in range(3))
        faces = np.concatenate([p[3] + s for p, s in zip(self.lists, shift)])
        uv = np.concatenate([p[4] for p in self.lists]) if self.lists[0][4] is not None else None
        used, new = np.unique(faces, return_inverse=True)
        return at[used], normal[used], rgb[used], new.reshape(-1, 3), uv[used] if uv is not None else None


class Car:
    def __init__(self, source: Path, name: str):
        self.glb = Glb(unpacked(subprocess.run(["zstd", "-dcq", str(source / f"{name}.glb")], capture_output=True, check=True).stdout))
        self.facts = next(c for c in json.loads((source / "index.json").read_text())["cars"] if c["name"] == name)
        self.badges = None

    def prims(self, nodes: list[str]):
        for node in self.glb.json["nodes"]:
            if node.get("name") not in nodes or "mesh" not in node:
                continue
            for p in self.glb.json["meshes"][node["mesh"]]["primitives"]:
                if p.get("mode", 4) != 4:  # the gaps between the panels, as lines
                    continue
                a = p["attributes"]
                m = self.glb.json["materials"][p["material"]]
                colour = self.glb.read(a["COLOR_0"]).astype(float) / 255 if "COLOR_0" in a else np.ones((self.glb.json["accessors"][a["POSITION"]]["count"], 4))
                yield m, self.glb.read(a["POSITION"]) * FLIP, self.glb.read(a["NORMAL"]) * FLIP, colour, self.glb.read(p["indices"]).reshape(-1, 3).astype(np.int64)

    def places_of_badges(self, nodes: list[str]) -> np.ndarray:
        """Middles of the enamelled plates of the badges."""
        out = [np.zeros((0, 3))]
        for m, at, _, _, faces in self.prims(nodes):
            if is_enamel(m):
                out.append(at[faces].mean(1))
        middles = np.concatenate(out)
        apart: list[np.ndarray] = []
        for q in middles:
            if not apart or min(np.abs(p - q).max() for p in apart) > 0.15:
                apart.append(q)
        return np.array([(lambda own: (own.min(0) + own.max(0)) / 2)(middles[np.abs(middles - q).max(1) <= 0.15]) for q in apart]).reshape(-1, 3)

    def is_lettering(self, m: dict, p: np.ndarray, size: np.ndarray) -> bool:
        """Names and emblems the general rules do not find, by car."""
        name, metal, z = self.facts["name"], looks_of(m)[1], p[:, 2]
        if name == "stromer":
            return metal >= 0.8 and size[2] < 0.045 and z.min() > 1.95 and 0.78 < p[:, 1].min() and p[:, 1].max() < 0.87 and np.abs(p[:, 0]).max() < 0.2
        if name == "hochdach":
            round_piece = metal >= 0.55 and size[2] < 0.17 and np.abs(z).min() > 1.9
            plate = max(looks_of(m)[0]) < 0.01 and size[2] < 0.1 and np.abs(p[:, 0]).max() < 0.05 and z.max() < -2.1 and 0.78 < p[:, 1].min() and p[:, 1].max() < 0.89  # what it sat on
            return plate or round_piece and (np.abs(p[:, 0]).max() < 0.08 or (0.25 < p[:, 0].min() and p[:, 0].max() < 0.45))
        if name in ("altbus", "campingbus"):
            return metal >= 0.8 and size[2] < 0.045 and z.min() > 2.1 and 0.88 < p[:, 1].min() and p[:, 1].max() < 0.97 and np.abs(p[:, 0]).min() > 0.3
        if name == "lkw":  # the weight on the doors: ours is a lorry of 7.5 t
            return size[0] < 0.012 and 0.06 < np.ptp(p[:, 1]) < 0.09 and np.abs(p[:, 0]).min() > 1.1 and 1.22 < p[:, 1].min() and p[:, 1].max() < 1.36 and -3.35 < z.min() and z.max() < -3.0
        if name == "kehrmaschine":  # the broom in a ring on its side
            return size[0] < 0.001 and metal == 0 and min(looks_of(m)[0]) > 0.9 and p[:, 0].min() > 0.95 and 1.4 < p[:, 1].min() and p[:, 1].max() < 1.9 and -0.8 < z.min() and z.max() < -0.3
        if name == "muldenkipper":
            if np.abs(p[:, 0]).min() > 1.7 and 0.46 < np.ptp(p[:, 1]) < 0.5 and size[0] < 0.12:
                return True  # on the sides of the tipping body
            return 0.12 < np.ptp(p[:, 1]) < 0.16 and 2.2 < p[:, 1].min() and p[:, 1].max() < 2.5 and z.max() < -3.6
        return False

    def cap_of(self, nodes: list[str]) -> str | None:
        """The material of the cap in the middle of a wheel."""
        for m, at, _, _, faces in self.prims(nodes):
            if is_ring(m) or is_letter(m):
                continue
            belongs = pieces(at, faces)
            for piece in np.unique(belongs):
                p = at[np.unique(faces[belongs == piece])]
                if 0.026 < np.hypot(p[:, 1], p[:, 2]).max() < 0.037 and max(looks_of(m)[0]) > 0.01:
                    return m["name"]
        return None

    def parts(self, nodes: list[str], place, simple=False) -> dict[str, Part]:
        out: dict[str, Part] = {}
        light = any("lod1" in n for n in nodes)
        # in the lighter form the badge is one small piece of any colour, where the full form has it
        badges = self.places_of_badges(nodes if not light else LEVELS["fine"][0])
        end = max(at[:, 2].max() for _, at, *_ in self.prims(nodes))
        cap = self.cap_of(nodes) if nodes[0].startswith("wheel") else None
        for m, at, normal, colour, faces in self.prims(nodes):
            dome = self.facts["name"] == "feuerwehr" and is_enamel(m) and at[:, 1].min() > 2.5  # the clear blue lamps on the roof of the cab
            if is_letter(m) or (is_enamel(m) and not dome):
                continue
            if not m["name"].startswith(("light", "lens", "plate", "glass")) and kind_of(m, False) != "paint":
                belongs = pieces(at, faces)
                stays = np.ones(len(faces), bool)
                row: list[tuple[float, int]] = []  # small pieces at the rear, beside the middle
                for piece in np.unique(belongs):
                    own = belongs == piece
                    p = at[np.unique(faces[own])]
                    size = np.sort(p.max(0) - p.min(0))
                    by_badge = len(badges) and np.abs(badges - (p.min(0) + p.max(0)) / 2).max(1).min() < (0.07 if is_rim_of_badge(m) else 0.04)
                    # rings and the dark plate below them, not the bars of the grille around it
                    at_badge = light and len(badges) and np.abs(badges - (p.min(0) + p.max(0)) / 2).max(1).min() < 0.05 and size[2] < 0.13
                    # a badge without enamel: metal in the middle of the front or the rear
                    middle_piece = light and is_rim_of_badge(m) and np.abs(p[:, 0]).max() < 0.065 and p[:, 1].min() > 0.5
                    # what sits on the cap in the middle of a wheel in another metal than the cap
                    on_cap = cap is not None and (np.hypot(p[:, 1], p[:, 2]).max() < 0.032 if m["name"] != cap else own.sum() < 6 and size[2] < 0.05)
                    on_cap = on_cap or (self.facts["name"] == "bus" and is_number_of_bus(p, m))
                    # the maker's letter on the front of a lorry, as large as a hand
                    on_cap = on_cap or (m["name"].startswith("tinted") and looks_of(m)[1] >= 0.5 and size[0] < 0.02 and size[2] < 0.2 and np.abs(p[:, 0]).max() < 0.13 and p[:, 1].min() > 0.75 and p[:, 2].max() < -3.6)
                    on_cap = on_cap or (nodes[0].startswith("wheel") and kind_of(m, False) != "tyre" and np.hypot(p[:, 1], p[:, 2]).min() > 0.7 * self.facts["wheelRadius"] and size[2] < 0.05)  # letters on the tyre
                    on_cap = on_cap or self.is_lettering(m, p, size)
                    if on_cap or at_badge or middle_piece or (by_badge and size[1] > (0 if is_rim_of_badge(m) else 0.028) and size[2] < (0.15 if size[0] > 0.012 else 0.12)) or (is_small_letter(m) and size[2] < 0.06):
                        stays[own] = False
                    elif size[2] < 0.075 and p[:, 2].min() > end - 0.4 and 0.55 < p[:, 1].mean() and 0.2 < abs(p[:, 0].mean()) < 0.75 and np.ptp(p[:, 1]) < 0.06:
                        row.append((p[:, 1].mean(), piece))
                for y, _ in row:  # four or more side by side: the name of the type
                    line = [q for h, q in row if abs(h - y) < 0.025]
                    if len(line) >= 4:
                        stays[np.isin(belongs, line)] = False
                faces = faces[stays]
            if not len(faces):
                continue
            middle = at[faces].mean(1)
            inside = colour[:, 3].min() >= 132.5 / 255 and not m["name"].startswith(("light", "lens", "glass", "plate"))
            kind = kind_of(m, inside)
            service = self.facts["name"] in SERVICE
            if service and m["name"].split(".")[0].endswith(("paint_wall", "paint_sheet")):
                kind = "paint"
            if service and (is_blue(m) or dome):
                kind = "light_blue"
            low = 133 / 255 if inside else 0
            open_ = np.clip((colour[:, 3:4] - low) / (1 - low), 0, 1)
            shade = 1 if m["name"].startswith(("light", "lens", "glass")) else 0.5 + 0.5 * np.sqrt(open_)
            base = RUBBER if kind == "tyre" else np.array(looks_of(m)[0])
            rgb = np.clip(colour[:, :3] * base * shade, 0, 1)
            if kind in ("glass", "lamp_glass"):
                rgb = np.ones_like(rgb)
            if kind == "light_blue":
                rgb = np.tile([0.012, 0.07, 0.42], (len(rgb), 1)) * np.clip(shade, 0.6, 1)
            if self.facts["name"] in ("feuerwehr", "lkw", "abschlepper", "tanklaster"):
                signal = (rgb[:, 1] > 0.2) & (rgb[:, 1] > 1.05 * rgb[:, 0]) & (rgb[:, 2] < 0.45 * rgb[:, 1])  # the yellow-green of warning foil
                rgb[signal] = 0.8 if service else 0.02  # the band of the fire engine is white here, the visor of the lorry dark
            if simple:
                kind = kind if kind == "light_blue" else {"paint": "paint", "glass": "glass_far", "plate": "far"}.get(kind, "far")
            if kind in ("light_ind", "light_blue"):
                for k, own in ((f"{kind}_l", middle[:, 0] < 0), (f"{kind}_r", middle[:, 0] >= 0)):
                    if own.any():
                        out.setdefault(k, Part()).add(place(at), normal, rgb, faces[own])
            elif kind == "light_head" and self.facts["name"] != "beerbike" and (middle[:, 2] > 0).any():  # white at the rear is for driving back
                for k, own in ((kind, middle[:, 2] <= 0), ("light_reverse", middle[:, 2] > 0)):
                    if own.any():
                        out.setdefault(k, Part()).add(place(at), normal, rgb, faces[own])
            else:
                out.setdefault(kind, Part()).add(place(at), normal, rgb, faces)
        return out


def brake_from_tail(parts: dict[str, Part]) -> None:
    """Rear lamps that are one red field: the upper half brakes."""
    if "light_brake" in parts or "light_tail" not in parts:
        return
    tail, brake = Part(), Part()
    for at, normal, rgb, faces, _ in parts["light_tail"].lists:
        y = at[faces].mean(1)[:, 1]
        up = y > (y.min() + y.max()) / 2
        for part, own in ((tail, ~up), (brake, up)):
            if own.any():
                part.add(at, normal, rgb, faces[own])
    if tail.lists and brake.lists:
        parts["light_tail"], parts["light_brake"] = tail, brake


def patches(lamp: Part) -> list[tuple[int, tuple]]:
    """Flat fields in the place of a lamp, one for each corner of the car: (end, points, normals, colours, triangles)."""
    at, normal, rgb, faces, _ = lamp.joined()
    a, b, c = (at[faces[:, k]] for k in range(3))
    middle = (a + b + c) / 3
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    out = []
    for end in (-1, 1):
        for x0, x1 in ((-9, -0.25), (-0.25, 0.25), (0.25, 9)):
            own = (np.sign(middle[:, 2]) == end) & (middle[:, 0] >= x0) & (middle[:, 0] < x1)
            looks = own & (normal[faces].mean(1)[:, 2] * end > 0.2)
            if not looks.any():
                continue
            n = (normal[faces].mean(1) * area[:, None])[looks].sum(0)
            n /= np.linalg.norm(n)
            u = np.cross([0, 1, 0], n)
            u /= np.linalg.norm(u)
            v = np.cross(n, u)
            p = at[np.unique(faces[looks])]
            pu, pv, pn = p @ u, p @ v, p @ n
            d = pn.mean() + 0.6 * (pn.max() - pn.mean())
            corners = np.array([u * i + v * j + n * d for i, j in ((pu.min(), pv.min()), (pu.max(), pv.min()), (pu.max(), pv.max()), (pu.min(), pv.max()))])
            shade = np.average(rgb[faces].mean(1)[looks], axis=0, weights=area[looks] + 1e-9)
            out.append((end, (corners, np.repeat(n[None], 4, 0), np.repeat(shade[None], 4, 0), np.array([[0, 1, 2], [0, 2, 3]]))))
    return out


def ours(file: str) -> tuple[dict, bytes]:
    b = (OWN / file).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), b[28 + n :]


def picture_of_ours(file: str, name: str) -> tuple[bytes, str]:
    """A picture as in one of the game's own files, byte by byte: the loader then keeps it only once."""
    j, data = ours(file)
    image = next(i for i in j["images"] if i["name"] == name)
    v = j["bufferViews"][image["bufferView"]]
    return data[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]], image["mimeType"]


def taxi_sign() -> tuple:
    """Points, normals, colours, triangles and picture points of the sign, its foot at the origin."""
    j, data = ours("car_taxi.near.glb")
    node = next(n for n in j["nodes"] if n["name"] == "light_roof")
    p = j["meshes"][node["mesh"]]["primitives"][0]

    def read(i: int) -> np.ndarray:
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        kind = np.dtype({5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[a["componentType"]])
        wide = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        step = v.get("byteStride") or wide * kind.itemsize
        raw = np.frombuffer(data, "u1", a["count"] * step - (step - wide * kind.itemsize), v.get("byteOffset", 0) + a.get("byteOffset", 0))
        out = np.array([raw[k * step : k * step + wide * kind.itemsize] for k in range(a["count"])]).copy().view(kind).reshape(-1, wide)
        return out / np.iinfo(kind).max if a.get("normalized") else out

    at = read(p["attributes"]["POSITION"]) * node["scale"]
    at = at - [0, at[:, 1].min(), 0]
    return at, read(p["attributes"]["NORMAL"]), np.ones((len(at), 3)), read(p["indices"]).reshape(-1, 3).astype(np.int64), read(p["attributes"]["TEXCOORD_0"])


def wing(half: float, y: float, z: float, deep: float, foot: float) -> dict[str, tuple]:
    """A fixed wing on two struts: the blade in the car's colour, end plates and struts black."""
    ring = [(np.cos(a) * 0.5, np.sin(a) * (0.055 if np.sin(a) > 0 else 0.11) * (1 - 0.6 * (np.cos(a) * 0.5 + 0.5))) for a in np.linspace(0, 2 * np.pi, 21)[:-1]]
    tilt = 0.14

    def tube(outline, xs):
        rows = [[(x, y0, z0) for z0, y0 in outline] for x in xs]
        n = len(outline)
        at, faces = np.array(rows).reshape(-1, 3), []
        for k in range(n):
            a, b = k, (k + 1) % n
            faces += [[a, b, n + a], [b, n + b, n + a]]
        for side, base in ((1, 0), (-1, n)):
            for k in range(1, n - 1):
                faces.append([base, base + k + 1, base + k] if side > 0 else [base, base + k, base + k + 1])
        at = at[np.array(faces)].reshape(-1, 3)
        normal = np.repeat(np.cross(at[1::3] - at[::3], at[2::3] - at[::3]), 3, 0)
        middle = at.mean(0)
        flip = (normal[::3] * (at.reshape(-1, 3, 3).mean(1) - middle)).sum(1) < 0
        f = np.arange(len(at)).reshape(-1, 3)
        f[flip] = f[flip][:, ::-1]
        normal[np.repeat(flip, 3)] *= -1
        return at, normal, np.ones((len(at), 3)), f

    blade = [(z + c * deep * np.cos(tilt) + h * np.sin(tilt), y + h * deep / 0.28 * 1.0 + c * deep * np.sin(tilt)) for c, h in ring]
    dark = []
    for x in (-half, half):
        dark.append(tube([(z - deep * 0.56, y - 0.09), (z + deep * 0.6, y - 0.09), (z + deep * 0.6, y + 0.075), (z - deep * 0.56, y + 0.03)], (x - 0.006, x + 0.006)))
    for x in (-half * 0.55, half * 0.55):
        dark.append(tube([(z - 0.075, foot), (z + 0.03, foot), (z + 0.06, y - 0.02), (z - 0.04, y - 0.02)], (x - 0.009, x + 0.009)))
    return {"paint": [tube(blade, (-half, half))], "trim": [(a, n, c * 0.012, f) for a, n, c, f in dark]}


def quad(middle, normal, wide, high):
    """A flat plate that looks along `normal`; the first cell of the picture lies on it, upright."""
    n = np.array([0, normal[1], normal[2]]) / np.hypot(normal[1], normal[2])
    right = np.array([-np.sign(n[2]) * -1.0, 0, 0])
    up = np.cross(n, right)
    p = np.array([middle + right * x * wide / 2 + up * y * high / 2 for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    uv = np.array([(0, 0.125), (0.5, 0.125), (0.5, 0), (0, 0)])
    return p, np.repeat(n[None], 4, 0), np.ones((4, 3)), np.array([[0, 1, 2], [0, 2, 3]]), uv


class Writer:
    def __init__(self, paint=None):
        self.paint = paint
        self.chunks, self.views, self.accessors, self.meshes, self.nodes, self.materials, self.known = [], [], [], [], [], [], {}
        self.images, self.textures = [], []

    def raw(self, data: bytes, **more) -> int:
        self.views.append({"buffer": 0, "byteOffset": sum(map(len, self.chunks)), "byteLength": len(data), **more})
        self.chunks.append(data + b"\0" * (-len(data) % 4))
        return len(self.views) - 1

    def put(self, data: np.ndarray, kind: str, target: int, **more) -> int:
        view = self.raw(data.tobytes(), target=target, **({"byteStride": data.shape[1] * data.itemsize} if target == 34962 else {}))
        self.accessors.append({"bufferView": view, "count": len(data), "type": kind, **more})
        return len(self.accessors) - 1

    def material(self, name: str) -> int:
        if name in self.known:
            return self.known[name]
        colour, rough, metal = LOOKS.get(name, (None, 0.18, 0))
        m = {"name": name, "pbrMetallicRoughness": {"baseColorFactor": colour or [1, 1, 1, 1], "roughnessFactor": rough, "metallicFactor": metal}}
        if name in NIGHT:
            night, level, glow = NIGHT[name]
            m |= {"extras": {"night": night, "nightIntensity": level}, "emissiveFactor": glow, "extensions": {"KHR_materials_emissive_strength": {"emissiveStrength": 0}}}
        if name in ("glass", "lamp_glass", "contact_shadow"):
            m["alphaMode"] = "BLEND"
        if name == "contact_shadow":
            m["extensions"] = {"KHR_materials_unlit": {}}
        if name == "paint" and self.paint:
            m["pbrMetallicRoughness"]["baseColorFactor"] = self.paint
            m["pbrMetallicRoughness"]["metallicFactor"] = 0
        if name in ("plate", "light_roof"):
            data, mime = picture_of_ours("car_taxi.near.glb", "plates" if name == "plate" else "taxi_sign")
            self.images.append({"name": name, "mimeType": mime, "bufferView": self.raw(data)})
            self.textures.append({"extensions": {"EXT_texture_webp": {"source": len(self.images) - 1}}})
            m["pbrMetallicRoughness"]["baseColorTexture"] = {"index": len(self.textures) - 1}
            if name == "light_roof":
                m["emissiveTexture"] = {"index": len(self.textures) - 1}
        self.materials.append(m)
        self.known[name] = len(self.materials) - 1
        return self.known[name]

    def mesh(self, name: str, material: str, part: Part) -> int:
        at, normal, rgb, faces, uv = part.joined()
        at = at.astype("<f4")
        n = np.round(normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9) * 127).astype("i1")
        attributes = {
            "POSITION": self.put(at, "VEC3", 34962, componentType=5126, min=at.min(0).tolist(), max=at.max(0).tolist()),
            "NORMAL": self.put(np.hstack([n, np.zeros((len(n), 1), "i1")]), "VEC3", 34962, componentType=5120, normalized=True),
        }
        if uv is not None:
            attributes["TEXCOORD_0"] = self.put(uv.astype("<f4"), "VEC2", 34962, componentType=5126)
        elif material not in ("glass", "lamp_glass", "contact_shadow", "glass_far"):
            c = np.hstack([np.round(rgb * 255).astype("u1"), np.full((len(rgb), 1), 255, "u1")])
            attributes["COLOR_0"] = self.put(c, "VEC4", 34962, componentType=5121, normalized=True)
        big = len(at) > 65535
        index = self.put(faces.reshape(-1, 1).astype("<u4" if big else "<u2"), "SCALAR", 34963, componentType=5125 if big else 5123)
        self.meshes.append({"name": name, "primitives": [{"attributes": attributes, "indices": index, "material": self.material(material)}]})
        self.nodes.append({"name": name, "mesh": len(self.meshes) - 1})
        return len(self.nodes) - 1

    def group(self, name: str, children: list[int], **more) -> int:
        self.nodes.append({"name": name, "children": children, **more})
        return len(self.nodes) - 1

    def write(self, target: Path, root: int) -> None:
        data = b"".join(self.chunks)
        head = {
            "asset": {"version": "2.0", "generator": "tools/vendor/ruhrside_cars.py", "copyright": "ruhrside.com, taken over with the author's permission"},
            "extensionsUsed": ["EXT_texture_webp", "KHR_materials_emissive_strength", "KHR_materials_unlit", "KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
            "scene": 0, "scenes": [{"nodes": [root]}], "nodes": self.nodes, "meshes": self.meshes, "materials": self.materials,
            "accessors": self.accessors, "bufferViews": self.views, "buffers": [{"byteLength": len(data)}],
            **({"images": self.images, "textures": self.textures} if self.images else {}),
        }
        text = json.dumps(head, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        target.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)


LEVELS = {
    "fine": (["body_lod0_solid", "body_lod0_glass", "bonnet_lid", "boot_lid", "boot_lid_glass"], "wheel_lod0"),
    "near": (["body_lod1_solid", "body_lod1_glass"], "wheel_lod1"),
    "far": (["body_lod2_solid", "body_lod2_glass"], "wheel_lod2"),
}


# further parts of a body, and other wheels at the rear
MORE = {"muldenkipper": "bed_lod{}"}
REAR_WHEELS = {"muldenkipper": "rear_lod{}"}


def main(source: Path, work: Path, only: list[str]) -> None:
    work.mkdir(parents=True, exist_ok=True)
    book_file = ROOT / "src/vehicles/bodies/book.json"
    book = json.loads(book_file.read_text()) if book_file.exists() else {}
    for own, (name, front, rear, half, radius, pipes) in CARS.items():
        if only and own not in only:
            continue
        car = Car(source, name)
        f = car.facts
        size = (rear - front) / (f["axleFront"] - f["axleRear"])
        shift = rear + f["axleRear"] * size
        place = bus_length if own == "bus_12m" else lambda at, s=size, z=shift: at * s + [0, 0, z]
        wheel_size = radius / f["wheelRadius"]
        if own == "bus_12m":
            size = 1.015
        out_by = f["track"] / 2 * size - half
        x, y, z = place(np.array([f["wheel"]]) * FLIP)[0]
        plates = {}
        tris = {}
        for level, (nodes, wheel) in LEVELS.items():
            w = Writer(TAXI.get(own))
            number = wheel[-1]
            if name in MORE:
                nodes = [*nodes, MORE[name].format(number)]
            parts = car.parts(nodes, place, simple=level == "far")
            children = []
            if own == "bus_12m":
                bus_livery(parts)
            if name in SERVICE:
                service_livery(parts, name)
            if level != "far":
                markers = parts.pop("light_marker", None)
                if markers:  # small lamps on tall bodies: with the head and tail lamps
                    for at, normal, rgb, faces, _ in markers.lists:
                        front_ones = at[faces].mean(1)[:, 2] < 0
                        for kind, own_end in (("light_head", front_ones), ("light_tail", ~front_ones)):
                            if own_end.any():
                                parts.setdefault(kind, Part()).add(at, normal, rgb, faces[own_end])
                brake_from_tail(parts)
                lamps = {k: p for k, p in parts.items() if k in NIGHT}
                if level == "fine":
                    full = lamps
                else:  # lamps the lighter form has left out
                    for k, p in full.items():
                        have = {int(np.sign(z)) for part in ([lamps[k]] if k in lamps else []) for z in part.joined()[0][:, 2]}
                        for lamp_end, field in patches(p):
                            if lamp_end not in have:
                                parts.setdefault(k, Part()).add(*field)
            # their number plates give the place of ours
            if level == "fine" and "plate" in parts:
                at, normal, _, faces, _ = parts["plate"].joined()
                a, b, c = (at[faces[:, k]] for k in range(3))
                cross = np.cross(b - a, c - a)
                for end, own_end in (("front", a[:, 2] < 0), ("rear", a[:, 2] >= 0)):
                    looks = own_end & (np.sign(normal[faces].mean(1)[:, 2]) == (-1 if end == "front" else 1))
                    n = (normal[faces].mean(1) * np.linalg.norm(cross, axis=1)[:, None])[looks].sum(0)
                    n /= np.linalg.norm(n)
                    p = at[np.unique(faces[own_end])]
                    middle = (p.min(0) + p.max(0)) / 2
                    middle = middle + n * (((p - middle) @ n).max() + 0.002)
                    plates[end] = (middle * [abs(middle[0]) > 0.12, 1, 1], n)
            parts.pop("plate", None)
            if level == "far":
                pass
            elif "interior" in parts:
                # the steering wheel by itself: the view from the seat puts one that turns in its place
                at, normal, rgb, faces, _ = parts.pop("interior").joined()
                off = at - [x, y, z]
                at_wheel = ((np.hypot(off[:, 0], off[:, 1]) < 0.215) & (off[:, 2] > -0.075) & (off[:, 2] < 0.12))[faces].all(1)
                rest = Part()
                rest.add(at, normal, rgb, faces[~at_wheel])
                children.append(w.mesh("cabin_interior", "interior", rest))
                if at_wheel.any():
                    turn = Part()
                    turn.add(off, normal, rgb, faces[at_wheel])
                    n = w.mesh("steering_wheel", "interior", turn)
                    w.nodes[n]["translation"] = [float(x), float(y), float(z)]
                    children.append(n)
            children += [w.mesh(k if k.startswith("light_") else f"body_{k}", k, p) for k, p in sorted(parts.items())]
            if level != "far":
                for end, (middle, n) in plates.items():
                    p = Part()
                    p.add(*quad(middle + n * (0.02 if level == "near" and own == "electric_car" else 0), n, 0.52, 0.11))
                    children.append(w.mesh(f"plate_{end}", "plate", p))
            if own in TAXI and level != "far":
                roof = np.concatenate([p[0][np.unique(p[3])] for p in parts["paint"].lists])
                mid = roof[(np.abs(roof[:, 0]) < 0.3) & (np.abs(roof[:, 2] + 0.1) < 0.5)]
                sign = Part()
                at, *rest = taxi_sign()
                sign.add(at + [0, mid[:, 1].max() - 0.012, -0.1], *rest)
                children.append(w.mesh("light_roof", "light_roof", sign))
            if own in WINGS:
                more = Part.of(wing(*WINGS[own]))
                children += [w.mesh(f"wing_{k}", k if level != "far" or k == "paint" else "far", p) for k, p in more.items()]
            top = [w.group("body", children)]
            turned = car.parts([wheel], lambda at: at * wheel_size, simple=level == "far")
            behind = car.parts([REAR_WHEELS[name].format(number)], lambda at: at * wheel_size, simple=level == "far") if name in REAR_WHEELS else turned
            for spot, side, z_at in (("fl", -1, front), ("fr", 1, front), ("rl", -1, rear), ("rr", 1, rear)):
                kids = []
                shift_out = (f.get("trackRear", f["track"]) if z_at == rear else f["track"]) / 2 * size - half
                for k, p in sorted((behind if z_at == rear else turned).items()):
                    q = Part()
                    for at, normal, rgb, faces, _ in p.lists:
                        t = np.array([1, 1, 1]) if side < 0 else FLIP
                        q.add(at * t + [side * shift_out, 0, 0], normal * t, rgb, faces)
                    kids.append(w.mesh(f"wheel_{spot}_{k}", k, q))
                top.append(w.group(f"wheel_{spot}", kids, translation=[side * half, radius, z_at], extras={"axle": "x", "radius": radius}))
            shade = Part()
            hx, h0, h1 = f["width"] * size / 2 + 0.4, front - 1.3, rear + 1.3
            shade.add(np.array([[-hx, 0.02, h0], [-hx, 0.02, h1], [hx, 0.02, h1], [hx, 0.02, h0]]), np.tile([0.0, 1, 0], (4, 1)), np.ones((4, 3)), np.array([[0, 1, 2], [0, 2, 3]]))
            top.append(w.mesh("contact_shadow", "contact_shadow", shade))
            w.write(work / f"{own}.{level}.glb", w.group(own, top, extras={"lod": level}))
            tris[level] = sum(a["count"] for a in w.accessors if a["type"] == "SCALAR") // 3
            print(f"{own:14} {name:14} {level:5} {tris[level]:7} triangles, x{size:.3f}, wheels {out_by * 1000:+.0f} mm out", {m["name"]: 0 for m in w.materials}.keys() if level == "near" else "")
        book[own] = {"steering": [round(float(v), 3) for v in (x, y, z)], "exhaust": [[round(float(v), 3) for v in place(np.array([p]))[0]] for p in pipes], "tris": tris}
    book_file.parent.mkdir(parents=True, exist_ok=True)
    book_file.write_text(json.dumps(dict(sorted(book.items())), indent=1) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:])

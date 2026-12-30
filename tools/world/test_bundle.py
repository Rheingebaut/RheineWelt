import gzip
import json
import os
import struct
import tempfile
import unittest
from pathlib import Path

import bundle


def read(world: Path, file: str) -> dict[str, bytes]:
    raw = gzip.decompress((world / "bundle" / file).read_bytes())
    n = struct.unpack("<I", raw[:4])[0]
    return {p: raw[4 + n + at : 4 + n + at + size] for p, (at, size) in json.loads(raw[4 : 4 + n])["files"].items()}


def lay(world: Path, files: dict[str, bytes], manifest: dict) -> None:
    for path, data in files.items():
        (world / path).parent.mkdir(parents=True, exist_ok=True)
        (world / path).write_bytes(data)
    (world / "manifest.json").write_text(json.dumps(manifest))


def mark(name: str, x: float) -> dict:
    return {"name": name, "path": f"landmarks/{name}", "anchor": [x, 0, 0], "near": ["near.glb"], "far": ["far.glb"]}


class Bundle(unittest.TestCase):
    def test_holds_the_small_files_and_the_start(self):
        with tempfile.TemporaryDirectory() as d:
            w = Path(d)
            lay(
                w,
                {"tiles/0_0/height.bin": b"hh", "tiles/0_0/ground.webp": b"pic", "barriers/0_0.json": b"[]", "landmarks/a/far.glb": b"L"},
                {"tileSize": 500, "tiles": [{"id": "0_0", "ix": 0, "iz": 0}], "landmarks": [mark("a", 9000)]},
            )
            bundle.main([d, "--start=10,10"])
            spec = json.loads((w / "manifest.json").read_text())["bundles"]
            self.assertEqual(read(w, spec["tiles"]["0_0"]), {"tiles/0_0/height.bin": b"hh", "barriers/0_0.json": b"[]"})
            self.assertEqual(read(w, spec["start"])["tiles/0_0/ground.webp"], b"pic")
            self.assertEqual(read(w, spec["start"])["landmarks/a/far.glb"], b"L")

    def test_start_pack_stays_below_its_limit_and_holds_the_most_useful(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as other:
            w = Path(d)
            tiles = [{"id": f"{ix}_0", "ix": ix, "iz": 0} for ix in (-1, 0, 1, 2)]
            files = {f"tiles/{t['id']}/ground.webp": os.urandom(100_000) for t in tiles}
            files |= {f"tiles/{t['id']}/height.bin": os.urandom(1000) for t in tiles}
            files |= {"tiles/0_0/buildings.glb": b"plain", "tiles/1_0/buildings.glb": b"plain", "houses/kit/kit.glb": b"kit", "landmarks/b/near.glb": os.urandom(1000), "landmarks/c/near.glb": b"far away"}
            lay(w, files, {"tileSize": 500, "tiles": tiles, "houses": {"tiles": ["0_0"]}, "landmarks": [mark("a", 1500), mark("b", 0), mark("c", 9000)]})
            # a joined world links to the landmarks of the world it was made from
            lay(Path(other), {"manifest.json": b"{}", "far.glb": os.urandom(1000), "near.glb": os.urandom(200_000)}, {})
            (w / "landmarks/a").symlink_to(other)

            def start(*more: str) -> tuple[int, dict[str, bytes]]:
                bundle.main([d, "--start=400,100", *more])
                file = json.loads((w / "manifest.json").read_text())["bundles"]["start"]
                return (w / "bundle" / file).stat().st_size, read(w, file)

            whole, everything = start()
            first = ["tiles/0_0/height.bin", "tiles/0_0/ground.webp", "landmarks/a/manifest.json", "landmarks/a/far.glb", "houses/kit/kit.glb"]
            self.assertEqual(list(everything)[:5], first)
            self.assertNotIn("tiles/0_0/buildings.glb", everything)  # the detailed houses stand there
            self.assertIn("tiles/1_0/buildings.glb", everything)
            self.assertNotIn("tiles/2_0/height.bin", everything)
            self.assertEqual(list(everything)[-2:], ["landmarks/b/near.glb", "landmarks/a/near.glb"])
            self.assertNotIn("landmarks/c/near.glb", everything)

            size, some = start("--start-limit=0.21")
            self.assertLessEqual(size, 210_000)
            self.assertLess(size, whole)
            self.assertEqual(list(some)[:5], first)
            self.assertIn("tiles/1_0/ground.webp", some)  # 100 m away, the other neighbour 400 m
            self.assertNotIn("tiles/-1_0/ground.webp", some)
            self.assertIn("landmarks/b/near.glb", some)  # small enough for what room is left
            for path, data in some.items():
                self.assertEqual(data, (w / path).read_bytes())

            bundle.main([d, "--start=400,100", "--start-limit=0"])
            self.assertNotIn("start", json.loads((w / "manifest.json").read_text())["bundles"])


if __name__ == "__main__":
    unittest.main()

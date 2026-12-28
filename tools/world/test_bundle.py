import gzip
import json
import struct
import tempfile
import unittest
from pathlib import Path

import bundle


class Bundle(unittest.TestCase):
    def test_holds_the_small_files_and_the_start(self):
        with tempfile.TemporaryDirectory() as d:
            w = Path(d)
            for path, data in {"tiles/0_0/height.bin": b"hh", "tiles/0_0/ground.webp": b"pic", "barriers/0_0.json": b"[]", "landmarks/a.glb": b"L"}.items():
                (w / path).parent.mkdir(parents=True, exist_ok=True)
                (w / path).write_bytes(data)
            (w / "manifest.json").write_text(json.dumps({"tileSize": 500, "tiles": [{"id": "0_0", "ix": 0, "iz": 0}]}))
            bundle.main([d, "--start=10,10"])
            spec = json.loads((w / "manifest.json").read_text())["bundles"]

            def read(file):
                raw = gzip.decompress((w / "bundle" / file).read_bytes())
                n = struct.unpack("<I", raw[:4])[0]
                return {p: raw[4 + n + at : 4 + n + at + size] for p, (at, size) in json.loads(raw[4 : 4 + n])["files"].items()}

            self.assertEqual(read(spec["tiles"]["0_0"]), {"tiles/0_0/height.bin": b"hh", "barriers/0_0.json": b"[]"})
            self.assertEqual(read(spec["start"])["tiles/0_0/ground.webp"], b"pic")
            self.assertEqual(read(spec["start"])["landmarks/a.glb"], b"L")


if __name__ == "__main__":
    unittest.main()

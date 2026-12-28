"""Trees of a finished world whose height is not theirs: the height picture ends at 45 m, and a "tree" that high was measured on the
tower, mast or chimney beside it (trees.py leaves such places out of new bakes). They get the middle height of the trees around them.

  python3 trees_too_high.py --world W --out ADDITION --tiles=IX_IZ ...     writes tiles/IX_IZ/trees.bin into ADDITION, reads W only"""
import argparse
import math
import statistics
import struct
from pathlib import Path

LIMIT, ROUND, GUESS = 4400, 60.0, 2  # cm; metres to look around; flag "height is assumed"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--world", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--tiles", nargs="+", required=True)
    a = ap.parse_args()
    for tile in a.tiles:
        raw = bytearray((a.world / "tiles" / tile / "trees.bin").read_bytes())
        T = [list(struct.unpack_from("<HHfHHBBBB", raw, 4 + 16 * i)) for i in range(struct.unpack_from("<I", raw)[0])]
        for i, t in enumerate(T):
            if t[3] < LIMIT:
                continue
            near = [q[3] for q in T if q[3] < LIMIT and math.dist(q[:2], t[:2]) < ROUND * 100]
            if not near:
                raise SystemExit(f"{tile}: no other tree near tree {i}")
            print(f"{tile} tree {i}: {t[3] / 100} m -> {(h := int(statistics.median(near))) / 100} m, crown {t[4] / 100} m")
            struct.pack_into("<HHfHHBBBB", raw, 4 + 16 * i, *t[:3], h, min(t[4], int(60 + .45 * h)), *t[5:7], t[7] | GUESS, t[8])
        f = a.out / "tiles" / tile / "trees.bin"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(raw)


if __name__ == "__main__":
    main()

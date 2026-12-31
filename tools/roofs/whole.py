"""Houses the bake left whole, dormers included, because they are open without them: they get no part from the small files.

The bake of the houses writes the list (one file for all its squares), after it took out the parts that `shared.py` marked:
{"version": 1, "squares": {"0_-1": {"of": .., "marks": ..}}, "houses": {id: {"square": .., "reason": ..}}}.
`of` is that of .roof.json (which reading of the city's model), `marks` the first 16 characters of the sha256 of `part` in .roof.npz.
"""
import hashlib
import json
from pathlib import Path

import numpy as np


def left_whole(file, marks, squares):
    """Ids of the listed houses. Ends the run if the list was not made with these marks, or lacks a square: dormers would stand twice, or not at all."""
    said = json.loads(Path(file).read_text())
    if said.get("version") != 1:
        raise SystemExit(f"{file}: version {said.get('version')}, not 1")
    for name in squares:
        if name not in said["squares"]:
            raise SystemExit(f"{file}: square {name} is not in it")
        of = json.loads((Path(marks) / f"{name}.roof.json").read_text())["of"]
        part = np.load(Path(marks) / f"{name}.roof.npz")["part"]
        now = {"of": of, "marks": hashlib.sha256(part.tobytes()).hexdigest()[:16]}
        for k, v in now.items():
            if said["squares"][name].get(k) != v:
                raise SystemExit(f"{file}: square {name} was made with other marks ({k} {said['squares'][name].get(k)}, here {v})")
    return set(said["houses"])

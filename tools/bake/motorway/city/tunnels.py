# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut"]
# ///
"""The structures of a renewed city motorway: its tunnels only. Bridges keep the decks they have (docs/dev/motorway.md, "Motorways inside the city").

    uv run tools/bake/motorway/city/tunnels.py <part of renew.py> <strip.pkl>
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "structures"))
from build import Builder


class Tunnels(Builder):
    def bridge(self, *_):
        """The city's deck stays."""


if __name__ == "__main__":
    Tunnels(Path(sys.argv[1]), sys.argv[2]).bake()

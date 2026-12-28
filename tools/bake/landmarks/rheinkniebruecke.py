"""Rheinkniebrücke (1969): the two free-standing steel pylons beside the deck with four parallel cables to each side, the steel girder with
an arm out to every cable, the pairs of round columns under the side span and the stone pier on the town's bank.
The deck, its railings and tracks belong to tools/bake/full_area/decks.py; its thin posts go with free_span.py."""
import numpy as np
from geom import box, lin, shade
from pylons import cables, column, frame, girder, pier, pylon
from schloss import Ctx

U = np.array([.5757, .8177])  # along the bridge towards the town
V = np.array([-U[1], U[0]])
MID = np.array([-7253.3, -7909.1])  # between the pylons
ANCHOR = (float(MID[0]), 0.0, float(MID[1]))
STEEL = lin("#4A5A5C")
# distance from the pylons, height of the deck, height on the pylon: from the surface model
LEVELS = [(63, 46.6, 69), (126, 46.6, 90.5), (189, 46.6, 112), (253, 46.6, 133), (-48.75, 46.4, 69), (-97.5, 46.2, 90.5), (-146.25, 45.8, 112), (-195, 45.3, 133)]
GIRDER, STONE = lin("#59625F"), lin("#9A9184")
WEST, TOWN = -238.0, 319.0  # ends of the girder: where the slip roads leave the deck, and the stone pier
COLUMNS = (-48.75, -97.5, -146.25, -195)  # one pair under each cable of the side span
DEPTH = 4.0  # lower edge of the girder under the road
DECK = [(-300, 45.0), (-200, 45.55), (-100, 46.0), (0, 46.2), (100, 46.4), (200, 46.45), (300, 46.3), (400, 45.2)]
deck = lambda s: float(np.interp(s, *zip(*DECK)))  # noqa: E731


def build(far, ground, lod):
    cx = Ctx(far, ground, lod)
    cx.m.group, cx.m.eave, cx.m.base = "pylone", 142, 26
    for s in (-1, 1):
        f = frame(MID + V * s * 16.3, U)
        pylon(cx, f, 26, 141, (1.9, 1.35), (1.45, 1.1), STEEL, far)
        cables(cx, f, s * -.95 * float(np.sign(f.n @ np.array([V[0], 0, V[1]]))), LEVELS, STEEL, far, .22)
        if not far:
            box(cx.m, "stone", f, -4.2, 4.2, 25, 30.2, -3.4, 3.4, lin("#8D8A82"), "flrbt")
    s = np.linspace(WEST, TOWN, 9 if far else 47)
    girder(cx, MID, U, s, deck, DEPTH, (-9.5, 10.5), -13.0, 15.0, GIRDER, far)
    for d, *_ in LEVELS:  # the arms that reach out to the cables
        g = frame(MID + U * d, U)
        for side in (() if far else (-1, 1)):
            a, b = sorted((side * 9.8, side * 17.6))
            box(cx.m, "trim", g, -1.9, 1.9, deck(d) - 2.3, deck(d) - 1.0, a, b, shade(GIRDER, .75), "flrbtd")
    for d in COLUMNS:
        g = frame(MID + U * d, U)
        for n in (-7.5, 8.5):
            column(cx, g, n, 1.2, float(ground(*(g(0, 0, n)[[0, 2]]))) - 1.5, deck(d) - DEPTH + .1, shade(GIRDER, .8), far)
    pier(cx, frame(MID + U * TOWN + V * 1.0, U), 3.4, 14.5, 26, deck(TOWN) - DEPTH, STONE, far, .97)
    return cx


NOTES = {"farDistance": 600, "skyline": True}
CREDITS = """Pylons, cables, girder and piers of the Rheinkniebrücke, state of 2005. Own model, built in code (tools/bake/landmarks/rheinkniebruecke.py).
Positions and heights: surface model nDOM50, terrain model DGM1, aerial photo DOP of Geobasis NRW, Datenlizenz Deutschland - Zero - 2.0.
Shape and colour after open photos from Wikimedia Commons (list: game-data/reference-photos/landmarks/rheinkniebruecke/CREDITS.txt); no photo is part of the model.
"""

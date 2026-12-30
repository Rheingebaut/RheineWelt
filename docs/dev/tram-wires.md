# Overhead line of the trams (switch `tramWires`)

Code: `src/world/tram-wires/`. Tests: `tests/unit/tram-wires.test.ts` (the last one reads real tiles of the whole city; `WIRES="<tile> <tile>"` chooses which, `OUT=<file>` writes what it found).

| File | What |
|---|---|
| `tracks.ts` | joins the mapped lines of a tile to long runs and says where along them a support is missing |
| `plan.ts` | which support stands there, and every wire as a list of straight pieces; runs in the street kit's worker |
| `mast-model.ts` | the two masts as models of the street kit (plain, and with the head of the tall street lamp) |
| `look.ts` | their shapes, and the mesh of the wires of a tile |

## The rules, each with its reason

- **Which tracks:** `tram` and `light_rail` of the map, not in a tunnel, not marked as without wire. Much of what everybody calls the tram is `light_rail` in the map.
- **Contact wire** 5.5 m over the rail, over the middle line of the track. It does not ask where masts stand, so two tiles always meet at their border. Above it the carrying wire: 1.2 m at a support, 0.45 m half way, joined by thin droppers. The border of a tile counts as half way. In a depot there is only the contact wire, inside a building none.
- **Supports** 28 m apart, down to 11 m in a curve: a wire runs straight between two supports and must stay over its track. Tracks up to 6.5 m apart share one.
- **Kind of support,** the cheapest that fits: a mast between two tracks (3.4 m of room, no lane, no path), one mast with an arm (up to 4.5 m), masts or house walls on both sides with a span wire, one mast with a long arm (up to 7.5 m), nothing.
- **A mast** takes the first free spot outwards from the track and may slide 4.5 m along it. Never on a lane, yard or track, in front of a lowered kerb, in a house, within 1 m of a trunk, 1.5 m of another post or 4 m of another mast, on the middle line of a way for walkers, or under a bridge.
- **Lamps:** a tall electric lamp that stands where a mast would is taken away; the mast stands in its place and carries its head and its light. Gas lamps stay.
- **Bridges:** on a deck the wires hang at the height of the deck, without masts. Under a deck the contact wire goes down below the beams, from 2 m before the bridge on. Where that leaves less than 4.4 m the map and the heights do not fit together; there the wire has a gap.

## Cost

Masts are copies in the lists of the street kit: its material, its near and far level, its shadow. The wires of a tile are one mesh and one draw call. The strips turn to the camera and keep half a pixel of width in the shader (`stripMaterial` in `src/world/power.ts`); beyond 260 m it folds them up. Nothing runs per picture in script.

## Watch out

- A mast belongs to the tile of its **track**, not of its foot: `tile-plan.ts` lets it through by its model. Otherwise a mast just over the border would stand in no tile.
- Lines are cut at the tile border. Never measure along a line of the neighbour: his supports would come out differently in his own plan.
- A mast falls like the tall street lamp (`mast-model.ts` takes the lamp's numbers): from about 50 km/h of a normal car, which loses about a quarter of its speed; slower, it stands. Nothing stops anybody on foot but a standing mast. The wires are a picture without a body and stay in the air until the tile comes back.

# A shopping arcade from a description

Switch: `arcadeHouse` (players: on, tests: off). Code: `src/world/arcade-house/`. Content: `regions/<id>/content/arcade-house/house.json`. In region 0211 these are the Schadow-Arkaden.

Two wings with a row of pillars, a round glass tower over the entrance in the notch between them, and the way through the house.

- `fronts`: a and b are the ends of a wing, the street on its right-hand side. `wing` has the heights of its storeys, `round` the rings of the tower as radius and height, `colours` the stone and glass.
- `passage` (`passage.ts`): the way through, as stretches with four corners each and rooms with open sides, dressed with a stone floor, shop fronts and a glass roof. The roof lies just under the height to which the bake cuts the houses (39.28 m above the sea), or their inner walls would hang into it. `ends`: its mouths to the streets behind, with a beam before the hollow over the roof and piers where a baked shop stood half in the way.
- **What goes:** canopies and the solid tower of the city model as outlines (`gone`), the plain lining of the baked way (`clear`).
- **Solid:** what goes takes pieces of the baked wall along, so the new fronts and the round of the entrance are solid themselves; the way in stays open.
- **Fittings:** `houses.ts` asks `hiddenByArcade` and leaves out windows and doors behind the new fronts and in the way; `deepFronts` leaves these houses alone.
- **Material:** that of the avenue (`boulevard/look.ts`). The name is asked for after all other words, because a word's place in the picture of letters is its number.

`__game.arcadeHouse.state()`. Test: `regions/de-0211-duesseldorf/tests/unit/arcade-house.test.ts`.

# The avenue itself: moat, bridges, arcades

Switch: `koenigsallee` (players: on, tests: off). Code: `src/world/koenigsallee/`. Content: `regions/<id>/content/koenigsallee/`. The shop fronts and the fountain are another part: [boulevard.md](boulevard.md).

Everything is laid over the world while it is read; no file of the world changes.

| File | What it does |
|---|---|
| `street.json`, `plan.ts` | water's edge and crest of both banks, bridges, paving, corridor of the trees; pure |
| `tile.ts` | what goes out of a tile as it is read: humps of tree crowns the survey took for trees (species 0), the railing by rule; and the floors of our bridges that come in |
| `ground.ts` | paves the promenade in the ground plan, in the picture worker, for baked plans too. Costs no draw call |
| `promenade()` in `plan.ts` | the same promenade on the street's own meshes, which lie over the ground plan: verges and pavements become one, through `layDriveways` in `streets.ts` |
| `street.ts` | stone kerb at the water, pipe railing at the crest |
| `bridges.ts` | footbridge of steel arches, road bridge with stone arch and balustrade |
| `arcades.json`, `walls.ts`, `arcades.ts` | the arcades: two wings of granite, the glass tower, the entrance |

- **What goes:** walls that the city model has across the moat, canopies and the solid tower go as outlines (`World.openings`, `gone`), decks and railings by `clear()`, plain concrete under the road bridge by kind (`plainGone`). What goes is gone drawn and solid; only `plainGone` is drawn only.
- **Solid:** what goes from the arcades takes pieces of the baked wall along, so the new fronts and the round of the entrance are solid themselves; the way in stays open and leads on into the baked passage.
- **Floors:** `slabs()` are added to the solid streets of the tile, so everybody who asks for the height gets them.
- **Fittings:** `houses.ts` asks `hiddenByArcades` and leaves out windows and doors behind the new fronts; `deepFronts` leaves these houses alone.
- **Material:** that of the avenue (`boulevard/look.ts`), no program of its own. The name of the arcades is asked for after all other words, because a word's place in the picture of letters is its number.
- One part at most is built per picture, within 700 m and while its ground is there. `__game.koenigsallee.state()` lists them with their triangles.

- **Cost** (2026-12-30, 1440 × 810, quality high, `?as=player` against `&off=koenigsallee`, median of 150 pictures): before the bridge at Benrather Straße 1446 draw calls and 7.71 million triangles against 1502 and 7.75; before the arcades 1023 and 4.96 against 1060 and 5.03; 279 programs both ways. The trees that go outweigh the 63,000 triangles that come.

Test: `regions/de-0211-duesseldorf/tests/unit/koenigsallee.test.ts`.

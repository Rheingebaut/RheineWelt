# A street with a canal down its middle

Switch: `canalStreet` (players: on, tests: off). Code: `src/world/canal-street/`. Content: `regions/<id>/content/canal-street/street.json`. In region 0211 that is the Königsallee; its shop fronts and fountain are another part, [boulevard.md](boulevard.md), and so are the arcades, [arcade-house.md](arcade-house.md).

Everything is laid over the world while it is read; no file of the world changes. The street runs from north to south: a place along it is a z.

| File | What it does |
|---|---|
| `street.json`, `plan.ts` | water's edge and crest of both banks, bridges, paving, corridor of the trees; pure |
| `tile.ts` | what goes out of a tile as it is read: humps of tree crowns the survey took for trees (species 0), the railing by rule; and the floors of our bridges that come in |
| `ground.ts` | paves the promenade in the ground plan, in the picture worker, for baked plans too. Costs no draw call |
| `promenade()` in `plan.ts` | the same promenade on the street's own meshes, which lie over the ground plan: verges and pavements become one, through `layDriveways` in `streets.ts` |
| `banks.ts` | stone kerb at the water, pipe railing at the crest |
| `bridges.ts` | footbridge of steel arches (`foot`), road bridge with stone arch and balustrade (`road`) |

- **What goes:** walls that the city model has across the canal go as outlines (`World.openings`, `gone`), decks and railings by `clear()`, plain concrete under the road bridge by kind (`plainGone`). What goes is gone drawn and solid; only `plainGone` is drawn only.
- **Floors:** `slabs()` are added to the solid streets of the tile, so everybody who asks for the height gets them. Both bridges have to lie in one tile.
- **Trees:** the foot of a mapped tree stands no farther down the bank than `trees.bank`. Roots on the slope and the shapes of a row are the tree part's business (`vegetation/plant.ts`, `pick-tree.ts`).
- **Material:** that of the avenue (`boulevard/look.ts`), no program of its own.
- `NearParts` (`src/world/near-parts.ts`) builds one part at most per picture, within 700 m and while its ground is there. `__game.canalStreet.state()` lists them with their triangles.

- **Cost** (2026-12-30, 1440 × 810, quality high, `?as=player` against both parts off, median of 150 pictures): before the bridge at Benrather Straße 1446 draw calls and 7.71 million triangles against 1502 and 7.75; before the arcades 1023 and 4.96 against 1060 and 5.03; 279 programs both ways. The trees that go outweigh the 63,000 triangles that come.

Test: `regions/de-0211-duesseldorf/tests/unit/canal-street.test.ts`.

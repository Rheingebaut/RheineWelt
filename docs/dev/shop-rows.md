# Rows of shops along a street

Switch: `shopRows` (players: on, tests: off). Code: `src/world/shop-rows/`. Content: `regions/<id>/content/shop-rows/rows.json`, **written by** the region's `tools/shop-rows/rows.py`.

For a street of small shops. Only the ground floor is new; the storeys above stay as they were baked. To design whole houses by hand use [street-fronts.md](street-fronts.md).

- `rows.py` finds the first house wall on each side as seen from the middle of the street (outlines in the tiles' `data.json`), lays the shops of OpenStreetMap onto it, and fills the rest with house doors and plain glass. The top of the ground floor lies below the lowest window of the first floor.
- The table beside it (`immermannstrasse.json`) gives a shop by its map id a look, an invented name and a Japanese word (`sign`). `at` moves a shop along the wall, `wide` sets its width, `canopy` lists houses with a concrete roof over the pavement, `extra` holds what the map does not have. Change the table and run the tool again; never edit `rows.json`.
- `STYLES` in `build.ts` says what a look has: board, window, curtain (noren), lanterns, bars, awning. `FURNITURE` in `plan.ts` says what stands before it; doors stay free.
- The new wall stands 0.5 m before the baked one. Fittings of the baked ground floor behind it are not drawn (`houses.ts` asks `covered`), and such a house gets no front garden (`isShopHouse`).
- The ground from such a wall to the street with cars is paved: `src/world/town.ts` counts it to the town centre, so the class picture, weeds, shrubs and gardens all know. This follows the content, not the switch. A ready ground plan in the world pack may be older than the rows: `ground.ts` lays the pavement over it in the picture worker, which needs no new bake.
- Material and pictures are the avenue's (`src/world/boulevard/look.ts`, `lettered`): the same shader program with a picture of letters of its own (`words.ts`). The picture throws an error when it is full: make `SHEET` higher.
- Japanese signs come from `public/fonts/shop-signs-jp.woff2`, which holds **only the signs used**. After a new word in the table make it again (below), or the system's font steps in.
- About 110 m of one side are a stretch: built in a worker, only while its tiles are there with all details, sent through the upload queue, then shown. Goods, glass and pavement things are drawn within 130 m, fronts within 420 m.
- `__game.shopRows.state()`: stretches built, rows, shops, triangles.

```sh
uv run regions/<id>/tools/shop-rows/rows.py --pbf <map> --world <world folder> --street immermannstrasse.json --out regions/<id>/content/shop-rows/rows.json
uv run --with fonttools --with brotli pyftsubset NotoSerifJP-Black.otf --text=<all signs of the table> --flavor=woff2 --layout-features='' --output-file=public/fonts/shop-signs-jp.woff2
```

Test: `regions/de-0211-duesseldorf/tests/unit/shop-rows.test.ts`.

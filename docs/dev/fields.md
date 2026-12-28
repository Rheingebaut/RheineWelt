# Farm fields (switch `fields`)

Real fields with what stands on them at Christmas. Code: `src/world/fields/`. Data: `regions/<id>/content/fields.json` ([format](../contracts/fields.md)). No file of the baked world changes; the part needs a world that loads by distance.

| Step | Where | When |
|---|---|---|
| outlines and crops | `tools/bake/fields.py` | once, from the state's open data |
| which field is where, metres to its edge | `map.ts`, in the tiles' worker | when a tile comes |
| colour, passes, wheel tracks, headland, grass edge painted into the ground picture | `paint.ts`, in the workers of near **and** far tiles | when a tile comes |
| rows, furrows, clods, pressed-in tracks | `ground.ts`, part of the ground's shader (`surfaces.ts`) | within 260 m |
| plants in the rows | `crops.ts`, one program, one mesh per shape and distance | within 42 m, up to 34 m above the ground |

- **All colours are in `look.ts`.** Painter, shader and plants take them from there, so that one fades into the other. Change a colour there and nowhere else.
- **The ground's shader has no room for another picture** (16 is the most). The field map lies in further numbers of the picture of ground classes.
- **Plots:** the tool cuts a field where the aerial photo shows strips (`strips` in `tools/bake/fields.py`); each has its own state, tone and growth.
- **Light and dark** (hollows, knolls, wet places) come from the photo: the painter compares it with the field's average `light`. The average is in the file and not taken from the tile, so that neighbouring tiles and the far picture agree.
- Rows are counted from the origin of the world, so they go on across a tile border. Wheel tracks lie every 24 m in the middle of a patch of plants; `TRACKS` in `data.ts` moves both.
- Wild grass keeps off a field through `tilledAt` (`tiles.ts`) and grows on the strip at its edge.
- The crops are those of autumn and winter. There are none for spring and summer yet: by `calendar.season()` the fields are then not shown. When that changes, near and far photos are written anew one after the other, into the textures that are there (`repaint` in `src/world/tiles/stream.ts`).
- Thin plants write no depth: the shade in corners (N8AO in `look.ts`) made black specks of single blades.
- Not included: grassland and set-aside land (`WINTER` in the tool lists what is taken), orchards, nurseries.

New data: `uv run tools/bake/fields.py --world <world folder> --cache <scratch folder> --out regions/<id>/content/fields.json`. Pictures: `node tools/shots/fields.mjs <folder> on`, again with `off`. Cost: `node tools/perf/farmland.mjs`. Tests: `tests/unit/fields.test.ts`.

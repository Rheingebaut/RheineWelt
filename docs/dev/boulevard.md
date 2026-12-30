# The avenue with its moat (switch `boulevard`)

`src/world/boulevard/` lays shop fronts, windows and a fountain over the baked world. No file of the world is changed. What is known of the real place and what is invented: `regions/de-0211-duesseldorf/docs/koenigsallee.md`.

| File | What |
|---|---|
| `plan.ts` | The fronts as frames (x along, y up, z out to the street), what is cut out of the old walls, things on the pavement. Pure |
| `tile.ts` | What is left out of the baked tile (`gone` in `store.json`): a mapped wall before the south windows, the porch of a hotel on the square |
| `plan.ts`: `worldHas` | A world with the landmark `carsch_haus` (`squareLandmark` in `store.json`) shows that model; our fronts of `square` stay away there |
| `cut.ts` | The fountain's place and cuts. Pure |
| `covers.ts` | What houses, landmarks and bridges ask while the world loads: carves, covered fittings, panes to leave out |
| `form.ts` | Triangle builder on top of the riverside's `Shape`: frames, sculpted skins, `swing` and `round` for parts that move |
| `look.ts` | Pictures, letters and the four materials |
| `goods.ts`, `toys.ts` | Goods in the windows; toy animals and their six scenes |
| `fronts.ts`, `store.ts`, `fountain.ts` | Shops and the storeys above them; the department store's windows; Triton, rocks, water |
| `make.ts`, `worker.ts` | One part as plain arrays, built in a worker |
| `people.ts` | Children and parents at the Christmas windows, shoppers |
| `index.ts` | Orders, hangs up and takes down the parts; `keepOff`, `state()` |

Content: `regions/<id>/content/boulevard/fronts.json` (place, height, style, shop, invented name and awning of each front) and `store.json` (bays; `christmas` = the scene shown then).

- **Covering the old front.** `carves()` go into the same table as the passages through houses, so walls get no new shader. Windows, doors, signs and balconies of the house kit under one of our fronts are set to size nought (`covered`). The store's panes are left out (`paneGone`).
- **Movement** happens in the vertex shader: each corner carries pivot, axis, angle and pace, so a whole window of toys is one drawing. A part can swing and go round at once, but not swing within a swing.
- **Christmas** is `marketsOpen()`, the condition of the Christmas markets.
- **Programs:** four of our own (standing, moving, glass, water), drawn once out of sight from the start.
- **The name on the store's roof** does not depend on the switch. The baked model (landmark `kaufhof`, `tools/bake/landmarks/kaufhof.py`, `name(…)`) carries the real one, as part of its glass. `withoutPanes` takes it out of both levels and `roof-name.ts` sets the name from `src/core/names.ts` there. The lasting cure is a new bake of that landmark without the lettering: the files of the world still contain it.
- **Names** go through `src/core/names.ts`. All words are asked for in one order (`allWords`), in the game and in the worker, because their places in the picture of letters depend on it; there is room for 128.
- The old walls stay the solids; ours stand 0.3 m before them. Where an old wall bulges out, the front's line in `fronts.json` is set before the bulge, or the wall covers our panes.

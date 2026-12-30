# Ground from the aerial photo

The map says that a pavement is there, seldom how wide it is, and at bends its line can be metres off. Before building the ground of a
place, read it off the state's open aerial photo (Geobasis NRW, DOP10, dl-de/zero-2-0, 10 cm a pixel; in `CREDITS.md`). Pictures of map
services are not ours to use.

1. Take the tile of the photo from the data folder (`node tools/paths.mjs`), or fetch it once. World to photo: east = x + 351000,
   north = 5669000 − z (UTM 32). Photos stay in the data folder, never in git.
2. Make a sheet from above: the photo with a grid of 5 m, beside it the ground as the game **lays** it (after `mend/` and
   `kerb-line.ts`, not the baked files), and its outlines over the photo.
3. Write down each difference in width, surface, verge, island and marking, with coordinates. Measure, do not guess: shade and
   treetops hide a kerb, then take the line from both sides of the shade.
4. Correct by rule what a rule can know (strip width = kerb to wall; surface from the cycle path data). What only the photo knows goes
   into the region's files: `ground/surveyed.json` (kerbs, paths behind them, lines), `ground/paving.json` (surfaces).
5. Make the sheet again. Look above all at the border of two tiles, where both halves of a kerb must come to one place.

## What went wrong on the way

- **The sheet must not flatter.** Our first drawing tool closed small gaps in the ground and so hid a real hole at the border of two
  tiles. Draw what is laid, leave gaps black.
- **Paint goes on top, islands go in.** Paint cut into the carriageway vanished wherever the tracks lay a surface of their own.
- **Look for the rule before the pattern.** The red-brown field at the kerb was first laid as a pattern of this one corner. It is a cycle
  path, and the map knows 350 stretches of it.
- **Raised islands need the traffic's consent.** Where cars of the game drive across, an island lies level with the carriageway.
- **A rule for the whole region is looked at in five other places, on and off, before it is offered.** Our cycle paths looked right at the
  crossing they were made for; two streets on, the edging of the pavement ran down their middle. The rule that paves the lawn at
  crossings paved 32,000 m², among it a long verge under trees. Count what a rule changes, then look at the largest places.
- **At 10 cm a pixel the photo shows widths and colours, not joints.** Which stones lie there it cannot say.
- **Compare with the state the request goes to.** Our preview had grit where main has slabs: half of the "before" was our own fault.
- **`paving.json`: the ring picks stretches of kerb, the band's metres say how deep.** A larger ring does not limit the depth.

The files `ground/surveyed.json` and `ground/paving.json` come with requests of their own (crossing Urdenbacher Allee / Benrather
Schloßallee); until they are in, the method holds for any hand file.

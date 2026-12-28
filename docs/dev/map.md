# The big map and the small one

`src/ui/map/`. The big map is one canvas: ground, cover, routes, symbols. The small one is a round canvas that turns with the camera.

## Why squares painted ahead

The world is 28 × 41 km with 71,000 pieces of street, 33,000 areas and 209,000 houses (2.2 million corners). That rules out two simple ways:

- **One picture of everything.** At 4,096 pixels it had one pixel for ten metres: a blur at every movement, until the view was painted again on the game's own thread.
- **SVG.** The browser would paint the same 2.2 million corners again at every zoom step, on top of keeping them as a document.

So the ground is drawn from the same vectors as before, but in squares of 512 pixels, by a worker. A frame of the open map only copies some dozen finished squares.

| File | What |
|---|---|
| `data.ts` | what there is to draw, from the map data of the tiles |
| `pack.ts` | the same as flat numbers for the worker; drops lines with invalid numbers |
| `levels.ts` | zoom steps, the squares of a view, what lies in the open, what is left out from afar. Pure |
| `drawing.ts`, `paint.ts`, `names.ts` | paint one square: ground, houses, names. In the worker |
| `hand.ts`, `worker.ts` | the worker, and the same code beside the game where a browser cannot do it |
| `pictures.ts` | asks for squares, keeps them, copies them onto the map |
| `index.ts`, `radar.ts` | the big map and the small one |

## Rules

- **Steps:** two double the scale (`zoomOf`). Step 0 is the zoom the map opens with, so it shows there pixel by pixel; at any other zoom the nearest step is stretched by 19 % at most, with its names.
- **While a square is missing** the squares of other steps show in its place. Only what the player has uncovered is painted (`inTheOpen`).
- **Ahead of time:** while he plays, the view of the map opened here, the land around it and the whole world are painted (`Pictures.ahead`), and the houses go to the worker a few milliseconds at a time (`feedAhead`).
- **From afar** (`DETAILS`) footpaths, driveways and what is smaller than about two pixels are left out, and corners that nobody could see.
- **Memory:** a square is 1 MB. 220 are kept while the map is open, 120 while it is closed (`KEEP`).
- **The worker paints with the processor**, not the graphics chip: that one belongs to the running game.
- **Small map:** its ground is one picture of 1.2 km (3 km in a race), asked for 140 m before it is needed. The old one stays until the new one is there. Tunnels for somebody inside one are drawn directly.

`__game.map().ground` tells the step, how many squares in view are `missing`, and how many are kept; `drawMs` is the script time of the last frame. Tests: `tests/unit/map-levels.test.ts`.

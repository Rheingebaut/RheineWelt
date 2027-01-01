# The light clock of the Rheinturm (switch `clockLamps`)

Code: `src/world/light-clock.ts`. Model: `tools/bake/landmarks/rheinturm.py`. The published model is corrected
as it is loaded; a model that is right already stays as it is, so the switch may stay on when the world is baked anew.

## How the clock is read

One line of 62 portholes, 2.45 m apart, on the side towards the old town. A group shows a digit by as many white lamps, from its lowest up.
From the top:

| Portholes (0 = lowest) | Group |
|---|---|
| 55, 56 | tens of hours |
| 45 to 53 | hours |
| 38 to 42 | tens of minutes |
| 28 to 36 | minutes |
| 21 to 25 | tens of seconds |
| 11 to 19 | seconds |

Between tens and units one porthole stays dark, between two groups two (`BETWEEN`); a ring of red lamps is at 27 and at 43. The dark ones light up amber for the
first second of every minute and for the first minute of every hour. Hours and minutes are the game's, seconds are real ones.

The places were measured on a photograph whose time is known: at 16:56:39 the gaps between the lit lamps must be 2, 5, 5, 3 and 5 steps of a porthole.
Which porthole is the first was counted on a photograph from below, between the two red rings (16 portholes).

## What to watch

- **A lamp is small.** At 300 m the lens is one or two pixels, and the pixels beside it win. The vertex shader lets a lit lens grow with the distance (`DOT`), up to
  0.95 m; more, and neighbours run together. For this each corner of a lens says in its first pane coordinate (4.254 to 4.294) where round the middle it lies.
- **The wall behind it must be dark.** The real shaft is bright at the foot and under the bowl only (`FLOOD`).
- No light and no material of its own: the lamps are glowing parts of the landmarks' one glass shader, so the number of programs stays the same.
- The simple model (from 650 m on, less on lower quality) has no lenses in the dark portholes: no amber there until it is baked anew.
- A test with made-up corners is not enough here: run a correction once over the real `near.glb` and `far.glb`. The first version did nothing on them and
  passed its tests.

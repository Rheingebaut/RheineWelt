# Where the game loses its time (first findings, 28 December 2026)

Measured with `tools/perf/player.mjs` on world pack 2026.12.28, with everything a player gets (`?as=player`).
These are **first numbers, not a baseline**: the machine (M2 Pro) ran on battery for the first tables, and on mains power where it says so. Most were taken once or a few times, with 4 to 7 GB of swap in use.
Under every table stand the power supply and the pixels drawn per point of the screen ("pixels"). Medium draws 1.3 on a Retina screen and 1 on a screen that has no more.
In some measurements the attached browser had lost its Retina setting; where it was not written down, it says so. The script now sets it (`--pixels=`) and writes it in every row.
The numbers were taken before main was merged in, on the state of commit 0885b2e.
Nothing here says how a weak laptop does; that has not been measured.

## Start (#205, #206, #208)

| Start, local server | Playable after | Load |
|---|---|---|
| everything on | 105 s | 7 |
| without `cleanGround` and `garageDrives` | 58 s | 6 |
| everything on, again | 104 s | 8 |

Power: battery. Pixels: 1.3.

- So these two parts cost about 47 s of the start. The other 58 s are something else.
- Before play 1,972 files with 291 MB are fetched (measured). About 1,270 of the files are the small `edit.json` of the bridges, 1.7 MB together; 810 of them change nothing (counted from the files).
- The game then holds 2.2 GB of script memory and asks for 1.4 GB of textures (measured, counted from the calls). With 16 GB of memory and other programs open, the machine swaps.

**#205, bake it.** Mending the pavements, planning the garage drives and tidying the ground take 5.7 s of processor time per tile
(mean of 13 tiles, 3.0 to 7.9 s, `tools/perf/tile-work.mjs`, load 12 to 15, on battery): 1.9 + 1.7 + 2.1 s.
Their inputs are files of the world pack, for the tile and its neighbours, and nothing of the player (read in the code). So they look bakeable; not tried.
Quick relief until then: `cleanGround` off stops mending and tidying, `garageDrives` off stops the drives. That costs look: untidy seams, no drives. Seen in pictures of two streets in Benrath: without them the paved drives across the verges are gone, the verge is grass all along, and bare earth lies in front of some gardens. The streets still look whole.

**#206, plan each tile once.** At the start each of the 9 middle tiles was planned three times (measured by its requests):
twice in `src/world/tiles/worker.ts`, which keeps only 6 plans (`KEPT`) while 9 tiles and their ring are asked for first, and once more in `src/world/dressing/worker.ts`.
Keeping more plans removes the second one. It cannot save more than the 47 s above; half of that is a guess, not a measurement.

**#208, bridge files.** (Since then main asks for them a few at a time; not measured with it.) One file instead of about 1,270 saves requests, hardly any bytes. What it saves in time over a real connection has not been measured.

## Driving (#205, #207)

Medium, real time, one ride each, load 7:

| Ride | Pictures per second | Median | 99th percentile | Worst | Time with a tile loading |
|---|---|---|---|---|---|
| town, 55 km/h (the car got stuck once) | 17 | 50 ms | 317 ms | 1,200 ms | 99 % |
| motorway, 130 km/h | 24 | 33 ms | 100 ms | 317 ms | 76 % |

Power: battery. Pixels: not written down, 1.3 a few minutes later.

**#207, automatic quality.** `Steady` (`src/core/steady.ts`) leaves out every picture while a tile is loading and every picture above 250 ms.
In the town ride that left 0.9 % of the time to judge, on the motorway 24 %. The game stayed on medium in both, at 17 and 24 pictures a second.

### The fixed ride, on mains power

The baseline for later fixes: `player.mjs path`, medium, the car set along a line, load 4 to 9, swap 5.3 to 5.9 GB. The JavaScript share includes the time of the drawing calls.

| Ride | Tiles still missing at the start | Pictures per second | Median | 99th percentile | Worst | JavaScript, median | Time with a tile loading | Time that automatic quality judges |
|---|---|---|---|---|---|---|---|---|
| Benrath, 50 km/h, run 1 | 0 | 23 | 33 ms | 133 ms | 567 ms | 31 ms | 68 % | 32 % |
| Benrath, run 2 | 2 | 18 | 50 ms | 167 ms | 467 ms | 32 ms | 99 % | 1 % |
| Benrath, run 3 | 1 | 21 | 33 ms | 133 ms | 550 ms | 32 ms | 99 % | 1 % |
| motorway, 130 km/h, run 1 | 0 | 17 | 50 ms | 167 ms | 233 ms | 29 ms | 53 % | 48 % |
| motorway, run 2 | 0 | 27 | 33 ms | 100 ms | 133 ms | 27 ms | 47 % | 53 % |
| motorway, run 3 (later) | 0 | 18 | 33 ms | 150 ms | 450 ms | 27 ms | 52 % | 48 % |

Power: mains. Pixels: 1 in motorway run 3 (after the first screenshots); not written down in the other runs, probably 1.3.

- In these six runs the car was never on a tile that was not drawn yet; at least 147 m of road were ready ahead. So the tiles keep up, but the pictures pay for it.
- A picture takes 27 to 32 ms of JavaScript by itself, so 60 pictures a second are out of reach however fast the graphics chip is.
- One more motorway run lost mains power on its way and is not counted.
- Starts on mains power, pixels 1.3: 99, 122 and 202 s until playable (load 5, 6 and 9 at the end). In the slowest one the same work of the main thread took nearly twice as long (106 s of long tasks against 60 s), so the machine was slower. Why is not known. A fix has to be judged main / fix / main.
- Stand-in for a slower machine (main thread 4 times slower, 50 Mbit/s, 30 ms): 295 s until playable, but the load was 33 at the end, so this is only a rough hint.

## Standing (#209)

Median of 5 rounds in turns, with the wait for the graphics chip, so slower than in play; load 5 to 7:

| Place | Low | Medium | High | Triangles at low / medium |
|---|---|---|---|---|
| old town, east | 38 ms | 47 ms | 60 ms | 3.3 / 4.5 million |
| Benrath, avenue | 49 ms | 53 ms | 81 ms | 2.3 / 2.5 million |
| Benrath, pond | 26 ms | 33 ms | 42 ms | 1.5 / 1.7 million |

Power: battery. Pixels: 1 at all three qualities in the pictures taken with it; 1.3 at medium when it began.

- Low saves little: it still draws most of the triangles, and about half of the time is script.
- The far view (`overview`), the ground, the streets and the windows of the houses are among the largest parts by triangles. What each costs in time has not been measured.

### Standing with nothing loading, on mains power

As a player gets it (at most 60 pictures a second), medium in three rounds, low and high in one:

| Place | Medium, pictures per second | Low | High | JavaScript at medium | Load |
|---|---|---|---|---|---|
| start place | 19 / 18 / 21 | 20 | 22 | 26 to 33 ms | 10 to 12 |
| Benrath, avenue | 22 / 20 / 18 | 17 | 20 | 22 to 23 ms | 5 to 6 |

Power: mains. Pixels: 1 at all three qualities in the pictures taken with it.

Low, medium and high cannot be told apart here. What low saves with fewer pixels on a Retina screen is not in it.

### What each part costs

Benrath avenue, medium, left out and drawn in turns, 5 rounds, load 2 to 5. One picture takes 42.4 ms with the wait for the graphics chip, 21.2 ms of it JavaScript. The control (nothing left out) gave 0.2 ms, from -0.8 to 0.8.

| Left out | Saves | Range | Triangles |
|---|---|---|---|
| everything drawn | 24.6 ms | 23.3 to 25.1 | 2,571,000 |
| all plants | 5.6 ms | 3.9 to 7.0 | 607,000 |
| of these, trees | 4.5 ms | 4.0 to 6.8 | 380,000 |
| cars, people, animals | 3.4 ms | 1.0 to 5.3 | 193,000 |
| smoothing, 2 samples | 3.2 ms | 1.6 to 4.0 | |
| half of the pixels (1 to 0.7) | 2.9 ms | 1.6 to 4.8 | |
| objects without a name | 2.8 ms | 1.3 to 4.4 | 169,000 |
| ambient shadow | 1.9 ms | 0.5 to 2.6 | |
| shadows | 1.8 ms | 0.9 to 4.3 | |
| ground | 1.4 ms | 0.5 to 1.9 | 308,000 |
| bridges | 1.2 ms | 0.3 to 2.2 | 78,000 |
| far view | 0.6 ms | 0.2 to 0.9 | 418,000 |

Power: mains. Pixels: 1.

Within the noise: house details, windows, streets, weeds, planters, glow. About 18 ms remain with nothing drawn, most of it JavaScript.

- **The scene has 23,797 objects, and 19,888 of them are switched off** (counted there). `adoptNew` in `src/world/look.ts` walks through all of them in every picture, and three.js does it again for their places; 12,040 have their matrix worked out each time. In the profile these walks take 13.5 % of the time, up to 6.7 ms per picture.
- The calendar works out its marks for the map in every picture (`say` in `src/game/calendar/calendar.ts`): about 3 % of the time, 1.5 ms per picture.
- Memory after two places: 2.9 GB of script memory, 2.1 GB of it raw data; 2.0 GB of textures; 0.7 GB of geometry.

### Five changes, most gain for the effort first

| Change | Gain | What it costs in look |
|---|---|---|
| Do not walk through hidden and unmoving objects | up to about 6 ms per picture, reckoned | nothing, if no moving part is forgotten |
| Work out the calendar's marks once a second | about 1.5 ms, reckoned | nothing |
| Simpler trees sooner, on low and medium | part of 4.5 ms | plainer trees in the middle distance |
| No smoothing on low | about 3 ms, measured at medium | jagged edges on low |
| Fewer full models of cars and people on low | part of 3.4 ms | simpler figures and cars closer by |

None of them has been tried.

## Lessons

- Write the device pixels per point beside every row. An attached browser loses its Retina setting, probably with the first screenshot; it showed only because two pictures had different sizes.
- A measuring ride must not move the camera more than 12 m in one picture: the grass takes that for a jump and lays everything at once (`grass.ts`, `update`). The first motorway rides along the line did so, and one slow picture caused the next (2 to 3 pictures a second). Those rides are not counted. In play this does not happen on the ground, because a picture moves the game by 0.1 s at most.
- Note power as well as load and swap beside every number. A closed lid puts the machine to sleep in the middle of a run.
- After a jump the tiles did not settle within 120 s, so a standing measurement has to wait for the workers too.
- A run at load 29 with 18 GB of swap gave 4 pictures in 52 s. Such rows are thrown away, not averaged.

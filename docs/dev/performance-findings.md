# Where the game loses its time (first findings, 28 December 2026)

Measured with `tools/perf/player.mjs` on world pack 2026.12.28, with everything a player gets (`?as=player`).
These are **first numbers, not a baseline**: the machine (M2 Pro) ran on battery during all of them except the fixed ride, most were taken once,
and swap was about 5 GB. Comparisons within the table hold better than the absolute values. A repeat on mains power is due.
Nothing here says how a weak laptop does; that has not been measured.

## Start (#205, #206, #208)

| Start, local server | Playable after | Load |
|---|---|---|
| everything on | 105 s | 7 |
| without `cleanGround` and `garageDrives` | 58 s | 6 |
| everything on, again | 104 s | 8 |

- So these two parts cost about 47 s of the start. The other 58 s are something else.
- Before play 1,972 files with 291 MB are fetched (measured). About 1,270 of the files are the small `edit.json` of the bridges, 1.7 MB together; 810 of them change nothing (counted from the files).
- The game then holds 2.2 GB of script memory and asks for 1.4 GB of textures (measured, counted from the calls). With 16 GB of memory and other programs open, the machine swaps.

**#205, bake it.** Mending the pavements, planning the garage drives and tidying the ground take 5.7 s of processor time per tile
(mean of 13 tiles, 3.0 to 7.9 s, `tools/perf/tile-work.mjs`, load 12 to 15, on battery): 1.9 + 1.7 + 2.1 s.
Their inputs are files of the world pack, for the tile and its neighbours, and nothing of the player (read in the code). So they look bakeable; not tried.
Quick relief until then: `cleanGround` off stops mending and tidying, `garageDrives` off stops the drives. That costs look: untidy seams, no drives. Pictures to compare are still to be made.

**#206, plan each tile once.** At the start each of the 9 middle tiles was planned three times (measured by its requests):
twice in `src/world/tiles/worker.ts`, which keeps only 6 plans (`KEPT`) while 9 tiles and their ring are asked for first, and once more in `src/world/dressing/worker.ts`.
Keeping more plans removes the second one. It cannot save more than the 47 s above; half of that is a guess, not a measurement.

**#208, bridge files.** One file instead of about 1,270 saves requests, hardly any bytes. What it saves in time over a real connection has not been measured.

## Driving (#205, #207)

Medium, real time, one ride each, load 7:

| Ride | Pictures per second | Median | 99th percentile | Worst | Time with a tile loading |
|---|---|---|---|---|---|
| town, 55 km/h (the car got stuck once) | 17 | 50 ms | 317 ms | 1,200 ms | 99 % |
| motorway, 130 km/h | 24 | 33 ms | 100 ms | 317 ms | 76 % |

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

- In these five runs the car was never on a tile that was not drawn yet; at least 147 m of road were ready ahead. So the tiles keep up, but the pictures pay for it.
- A picture takes 27 to 32 ms of JavaScript by itself, so 60 pictures a second are out of reach however fast the graphics chip is.
- A third motorway run lost mains power on its way and is not counted: 16 pictures a second, 47 ms of JavaScript.
- One start on mains power: 99 s until playable (load 5).

## Standing (#209)

Median of 5 rounds in turns, with the wait for the graphics chip, so slower than in play; load 5 to 7:

| Place | Low | Medium | High | Triangles at low / medium |
|---|---|---|---|---|
| old town, east | 38 ms | 47 ms | 60 ms | 3.3 / 4.5 million |
| Benrath, avenue | 49 ms | 53 ms | 81 ms | 2.3 / 2.5 million |
| Benrath, pond | 26 ms | 33 ms | 42 ms | 1.5 / 1.7 million |

- Low saves little: it still draws most of the triangles, and about half of the time is script.
- The far view (`overview`), the ground, the streets and the windows of the houses are among the largest parts by triangles. What each costs in time has not been measured.

## Still to measure, on mains power

The pass test for every fix: a ride along a fixed line (`path`, the car is set and cannot get stuck), standing with all tiles loaded (`still`),
three starts (`start`), and a stand-in for a slower machine (`--throttle=4 --mbit=50`). Then `cost`: parts left out one by one, processor profile, memory by kind.
`path` is done but for one motorway run; the others have not run yet. The script refuses to measure on battery.

## Lessons

- A measuring ride must not move the camera more than 12 m in one picture: the grass takes that for a jump and lays everything at once (`grass.ts`, `update`). The first motorway rides along the line did so, and one slow picture caused the next (2 to 3 pictures a second). Those rides are not counted. In play this does not happen on the ground, because a picture moves the game by 0.1 s at most.
- Note power as well as load and swap beside every number. A closed lid puts the machine to sleep in the middle of a run.
- After a jump the tiles did not settle within 120 s, so a standing measurement has to wait for the workers too.
- A run at load 29 with 18 GB of swap gave 4 pictures in 52 s. Such rows are thrown away, not averaged.

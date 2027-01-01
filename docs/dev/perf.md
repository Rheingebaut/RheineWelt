# Measuring what the switches cost

## Is it still smooth?

`pnpm smooth` answers one question: does this version run as smoothly as the last accepted one, and if not, where? Run it before every version, and before and after merging a batch of contributions.

```sh
pnpm smooth                                 # plays the scenes on the test rig, compares with the stored reference
pnpm smooth -- --against=playable-192       # builds and plays that git state first, then this one, and compares the two
pnpm smooth -- --rides=2 --accept           # stores the result as the new reference (commit the file)
pnpm smooth -- --against=<ref> --against-world=<its world> --world=<world>   # each side with its own world
pnpm smooth -- --of=<ref>                   # plays that git state instead of this one
pnpm smooth -- --scenes=shops --off=<switch>  # one scene without a part: is that the culprit?
pnpm smooth -- --scenes=main-100 --profile  # which functions the longest pictures were busy with
pnpm smooth -- … --resume                   # goes on after a cut: complete rides are kept, one under way on the rig is fetched
pnpm smooth -- --judge                      # plays nothing, judges the last result again
```

It ends with 0 (as smooth), 1 (worse) or 2 (no clear answer: the run failed or a scene did not play as planned). The last lines say it in words; `test-results/perf/smooth.html` has the same table in colour and two pictures of each scene, at its start and at its end.

One ride takes about 21 minutes on the rig: 9 for the ground plans, 11 for the thirteen scenes; two states with two rides each take an hour and a half, and longer if the queue is not empty. A ride is sent to the rig and goes on there without the machine that started it: if that one sleeps or loses its network, wait and give the same command with `--resume`. It fetches the ride (the rig keeps results for about a day) and sends the next one, for rides are queued one after another. Only the sending itself, about 20 seconds, needs the connection. Never run it twice at once, and nothing else with a browser beside it: the two would measure each other.

**What is played.** Thirteen short scenes with what players get, always from the same places, in fair weather at the same hour, with the same dice: the start of a new game, a walk and slow drives in the old town and past the shops, a main street and the motorway at 100 and 150 km/h, a helicopter, the first 130 seconds of a race with a simple test driver, the shops again on low and on high quality, and a jump of several kilometres. The places are in `regions/<id>/perf/smooth.json`.

**What is judged.** The table of numbers, with the noise each is allowed, is `tools/perf/smooth-budgets.json`. A number is `WORSE` when it is further from the reference than that noise.

- **Counters always count:** draw calls, triangles, megabytes to the graphics card in the worst picture, shader programs built while playing, files, memory, how much of the way the tile under and 300 m ahead of the player was whole, errors and failed requests (none are allowed).
- **Times count only from a quiet machine:** long pictures, seconds until the start, until a place is whole. Quiet means: an empty page gets 60 pictures a second, and other programs keep less than a fifth of the processors busy, before and during the scene. Otherwise the table says "not judged, machine busy". Times are never compared between two different machines either.
- The shares of whole tiles are treated as counters, though they are not quite: on a very busy machine tiles come later. If they alone are worse and the times were not judged, run again when it is quiet.
- Only reported, never judged: pictures over 33 ms, the longest picture of the first 30 seconds, the seconds of work in the workers, and the megabytes fetched, which also count what loads while a scene is prepared. They differ too much between two rides of the same version.

**One ride or two.** Draw calls, triangles, files, memory, shares and shader programs repeat within a few percent: one ride is enough. The counts of long pictures, the longest picture, and the worst upload do not: use `--rides=2`, which takes the better of the two for each number. A number is `WORSE` only when it is beyond its tolerance and also worse than every single ride of the reference: judged without that, one ride of playable-192 was "worse" than the reference made from it in 5 to 10 numbers. A single ride against a reference still raises false alarms. Even so, the slow drive past the shops has two moods (about 40 or about 240 pictures over 50 ms with the same code, for a reason nobody has looked for): play it again before you believe a `WORSE` there.

**The reference** is one small file per kind of machine in `tools/perf/smooth-reference/`, checked in. Without one for this machine the counters are compared with another machine's. After a change of the scenes, or of the world, accept a new one.

**Where it plays.** On the test rig, a second machine: the tree is sent there, played, and the judging happens here. `RIG_RUN` names the script that does the sending (called with `--tree --world --no-server --limit --out -- <command>`; default `tools/mini-run.sh` in the data folder). `--world` or `RIG_WORLD` is the world's name on the rig; without either it is the world of the stored reference. A world without `far/`, `plan/` and `bundle/` gets them there, worked out by the tools of the very state that is played (nine minutes more), so nothing large has to be sent and each version has the ground plans of its own code. `--here` plays on this machine instead, for contributors without a rig; `--world` is then a folder, by default `public/world-full`. On the maintainer's laptop nothing is played unless the owner asks for it.

**What the times mean.** They compare version with version on the same quiet machine. They are no promise of how smooth the game is on the owner's laptop or anybody else's.

**What it cannot see.** It is one drive on one kind of machine: a stutter in another place, with another vehicle, at night, in rain or after an hour of play stays unseen. Shaders are translated once per machine and then kept, so the wait a new player has at a shader's first use does not show; that a program was built does. Sound, the feel of the steering and the evenness of pictures below 33 ms are not judged.

## The single tools

- `?on=perf` in the game: read-out at the left (pictures a second, draw calls, triangles, milliseconds by system). Off, it costs nothing.
- `pnpm perf -- --all` or `--on=traffic,barriers`: each switch alone and all together at fixed places, a drive, the pictures a second at every quality. `--quality=`, `--rounds=`, `--spots=`, `--alone=no`, `--drive=no`.
- `pnpm perf:ride -- --all --speeds=100,180,250`: fast through the larger world: long pictures and their cause (`--profile`), metres of road that are ready ahead, memory after every ride. `--drop=signs,traffic` repeats it without each of them.
- `node tools/perf/passed.mjs`: a flight, a circle, jumps and a fast ride with what players get: how many tiles are begun, shown and given up, and how much of the workers' time, of the main thread and of the megabytes went to tiles that were never shown.
- `tools/team/browser-slot.sh env IN_SLOT=1 PORT=5211 node tools/perf/jump.mjs --slow=3`: a jump of 11 km on the dev server: when the tile under the player is begun, has its ground and is whole, second by second what the builder and the workers do, and what still goes to the old place. `--car`: he sits in his car; `--slow`: the main thread so many times slower.
- `pnpm perf:ride -- … --fresh`: every shader is made anew, as on a machine that has never run the game (it changes one constant in all of them).
- `node tools/perf/jumps.mjs --on=…`: jumps between far places, round after round: is everything drawn let go? `node tools/perf/steady.mjs`: the automatic quality in a browser.
- `node tools/perf/programs.mjs --steps=low,medium` or `--steps=dusk,night,day`: how many shader programs each step builds. A change of quality or time of day must build next to none; also finds lit materials without the shadow set-up.
- `pnpm perf:load`: what is fetched and held at the start for 12, 24, 48 tiles, by load distance, and after driving away and back.
- `pnpm perf:together`: starts everything, looks for vehicles in solids and in each other, one picture per place.
- Results: `test-results/perf/*.json`, `*.png`. Any new switch in `src/core/switches.ts` is known at once; a new system gets one line `perf.watch(...)` in `src/main.ts` to be timed.
- The server takes port 5181 (`PORT=`); `--no-build` uses the build that is there. `PERF_DIST=` names another folder for the build; it must lie below `dist/`, because it is deleted before each build. Never two at a time. On a shared machine `SLOTS="$PWD/tools/team" pnpm perf …` sends the build through `heavy-slot.sh` and the browser through `browser-slot.sh` ([tools/team](../../tools/team/README.md)).
- Counters do not depend on how busy the machine is; times do. `run.mjs` compares in turns and waits for the graphics chip after every picture, so its milliseconds are higher than in play: only the differences count. "live" and the rides are what a player gets (60 a second at most).
- The first use of a shader is slow only once per machine: macOS keeps translated shaders between runs. Use `--fresh` to see what a new player sees.

## What earlier measurements taught

Found with these tools on one Mac; the reasons hold elsewhere, the sizes may not.

- **Fewer different shaders beat preparing them**, and what is left is prepared at the end of loading ([warm-up.md](warm-up.md)). An earlier try to build all of them at the title only moved the wait there and made it longer; since then there are far fewer. Vehicle paint had split into eight shaders by accident (different sets of maps, coloured per car or not, a weather kind guessed from roughness); one common set brought it down to two.
- **A change of quality must only change values.** A different number of shadow bands per level renamed every lit shader, so each change built all of them anew, at the very moment the game was already slow.
- **Rapier's `World.step()` in the JavaScript wrapper walked all solids, twice.** It looks for torn soft bodies, which the game does not have; with 40,000 solids that cost 9 ms a step. `src/player/physics.ts` switches the search off (`mapNewSoftBodies`).
- **One measurement at the start cannot choose the quality:** the same machine gave twice the time under load. The choice is corrected while playing instead.

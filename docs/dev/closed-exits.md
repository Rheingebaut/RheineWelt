# Closed exits of the motorways

Switch `closedExits`. An exit that leads nowhere (edge of the world, something across the road, a stub) is shut where its lane has left the
carriageway; an entry that comes from nowhere at its end on the motorway, against who would turn in the wrong way.
A carriageway that leads nowhere is shut from edge to edge behind the last junction from which one gets back (kind `carriageway`): boards tell it 800, 400
and 200 m before the first beacon, with limits of 100, 80 and 60, and a row of beacons leads every lane into the exit.

## Run it again after a change of the world

From the repository, with the joined world the game gets (it is only read) and a scratch folder; it takes some seconds:

```sh
node tools/traffic/closed_exits.mjs <joined world> <scratch>
uv run tools/traffic/exits/boards.py <joined world> <scratch>
node tools/traffic/closed_exits.mjs <joined world> <scratch> --boards <scratch>/boards.json
```

The first run writes which boards stand before the closed exits, the second finds those with a slanted arrow, the third puts the crosses on them. Look at `<scratch>/faces/`
once: every picture in it must be the board of an exit. Without `--boards` the crosses of the last run are kept. `--check` writes nothing and ends with 1 when
the list does not fit the world.

The test for the same: `WORLD=<joined world> pnpm exec vitest run tests/unit/closed-exits.test.ts --maxWorkers=1`. It fails when an exit that leads nowhere is not closed, when one is closed that goes on,
and when a race or the way shown to the player leads into a closed one. Without `WORLD` it takes `public/world-full`, without that only the parts that need no world run.

## The rule (`tools/traffic/exits/`)

| File | What |
|---|---|
| `world.mjs` | roads, lanes and heights of the world as the game reads them. The road survey calls some slip roads walled that are not; where the surface runs on evenly they are open here |
| `dead_ends.mjs` | a check by itself: every carriageway from which nobody gets back, what stops one there, and how much of it closures shut |
| `rule.mjs` | pieces of the network where one gets from everywhere to everywhere. "Goes on" = reaches one with 5 km of motorway |
| `closures.mjs` | which are closed. Spared: the only way to 3 km or more of motorway, and what a race or a place of the region's content lies behind |
| `across.mjs` | the barrier, beacons and boards of a carriageway: 70 m of taper for each lane that ends, one lane of 3.4 m always free beside the row, no gap in it up to the barrier |
| `place.mjs` | where the barrier stands: where the slip lane is clear of the carriageway; beacons along the gore, and before the fork on the exit's own lane |

A spared exit is named with its reason in the region's `docs/closed-exits.md`. The data: `content/traffic/closed-exits.json`, fields in `src/world/closed-exits/rules.ts`.

## In the game

- **Announced:** an orange cross on each board with a slanted arrow that points into it; an exit without such a board has a sign "Ausfahrt gesperrt" on the hard
  shoulder, 100 m before the fork where there is room (`notice` in the data; the tool names an exit for which it finds no place).
- **Drawn** (`src/world/closed-exits/`): eight instanced meshes, one material, only closures within 900 m of the camera. The lamps shine by a picture in the material and need no light. All
  of it is in the scene while loading, so the warm-up builds its shader. Closures whose slip road the loaded world does not have are left out.
- **Solid:** the barrier is one fixed box from end to end. Beacons and the sign are light things that fall over.
- **Town traffic and the way shown to the player:** the map ways behind it and the ground across the barrier are closed (`docs/contracts/closed-streets.md`).
- **Traffic of the motorway** (`src/traffic/motorway/closed.ts`): the lanes file is changed when it is read: no way into the slip road, its own lane ends 40 m before the
  beacons, nobody behind it. A closed carriageway ends as a line where the exit leaves it, so everybody drives out there; its lanes end one after the other.
- `__game.closedExits()` tells how many are here and drawn.

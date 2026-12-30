# Quay ladders (switch `ladders`, needs `riverside`)

Galvanised ladders from below the lowest water to the deck of a river wall. The player climbs them out of the water, or
from the ground before a wall, and back down. Passers-by do not use them.

| File | What |
|---|---|
| `src/ladders/rules.ts` | the shape of a ladder, who can take hold, the climb as a state machine. Pure |
| `src/ladders/content.ts` | reads the region's `content/ladders/ladders.json` |
| `src/ladders/index.ts` | what E does near a ladder (`Game.moreActions`); while somebody climbs, the player's `Mover` |
| `src/ladders/model.ts` | two instanced meshes with one material: a metre of ladder, and the hand grips at the top |
| `src/ladders/pose.ts` | hand over hand. The figures have no climbing clip, the pose is made with `poseRider` |

## A ladder

`path` runs from the foot to the edge of the deck: two points on an upright wall, more on a bank of stones, where the
ladder lies on the steep part of the slope and goes on straight down under the stones. `out` points from the wall to the water, `stand` is where one stands on top. The climb is
measured along the path, so a new shape needs no code.

## The climb

- Offered below: within 1.5 m of the run, and at least 0.6 m under the deck. Offered on top: within 1.7 m, when at least
  0.6 m of ladder stand out of the water.
- `mount` (into the pose), `climb` (forward and back, stops without a key), `over` (the step over the edge) and `under`
  (the same from above). Jump or "back" lets go; so does R.
- Below, the climb ends when the feet hang 0.9 m under the water's surface, or reach the ground.
- Anything that puts the player elsewhere ends it (`teleport`, a loaded game, a car).

## Water levels

With `riverLevel` the water is the same surface the walker stands on, so nothing here knows the level. At high water the
lower quay is under a metre of water: the ladders at its edge are not offered, one wades to the stairs.

## In the river wall

`Bank.gates` (`src/world/riverside/bank.ts`) leaves a gap of 0.9 m in the railing at each ladder. The ladders that were
drawn there before, and could not be climbed, are not drawn with this switch on.

## Tests

`tests/unit/ladders.test.ts` (the climb), the region's `tests/unit/ladders.test.ts` (the content, also against the baked
world if `public/world-full` is linked), `tests/play/ladders.spec.ts`. Debug hook: `__game.ladders.state()`.

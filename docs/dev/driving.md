# Driving: how it works and how to measure it

`Car` (`src/player/car.ts`) is one rigid body on Rapier's ray-cast vehicle: four rays with a spring each. The numbers of a vehicle are in `src/player/profiles.ts`, `src/vehicles/car-profiles.ts`, `profiles.ts`, `street.ts` and `new-cars.ts`. The game always steps at 1/60 s, at most six steps a picture: from 15 to 120 pictures a second a car drives the same, below 10 the time runs slower. What one sees of roll and dive is mostly drawn (`lean`).

## The bench

It drives every vehicle on a level plate in node, with the steering help players have, and holds the compact cars against published figures (`tests/unit/driving/targets.ts`, sources there and in `CREDITS.md`).

```sh
BENCH=1 pnpm exec vitest run tests/unit/driving/bench.test.ts --maxWorkers=1 --disable-console-intercept
```

`BENCH_ALL=1` takes every vehicle, `BENCH_OUT=<file>` keeps the numbers, `BENCH_ON=tyres,kerbs` turns on parts that are off. Some targets are not met with all parts off; that is why it is not in the ordinary run.

## Road tyres (`roadTyres`)

The lists were set for an arcade racer. `roadTyres()` works out from a profile's grip, weight and brakes what a road car would have; the lists, prices and rivals stay as they are. Changed on the bench, before and after:

| | bend at 60 km/h | stop from 100 | stop from 50 on gravel |
|---|---|---|---|
| compact car | 1.08 → 0.83 g | 47 → 39 m | 12.4 → 14.7 m |
| first proper car (hatch_2000) | 1.21 → 0.88 g | 38 → 36 m | 11.6 → 14.8 m |
| sports car | 1.51 → 0.99 g | 32 → 32 m | 8.9 → 12.1 m |
| off-roader | 1.13 → 0.82 g | 44 → 39 m | 11.7 → 14.5 m |
| van | 0.97 → 0.73 g | 47 → 43 m | 13.5 → 16.6 m |
| lorry 7.5 t | 0.77 → 0.44 g | 68 → 65 m | 17.5 → 23.9 m |
| bus 12 m | 0.71 → 0.41 g | 79 → 67 m | 20.9 → 24.8 m |

- The brakes are worked out from the weight and the length of a step, so they no longer depend on the step.
- While the handbrake is pulled the profile's own grip counts: handbrake turns are for play.
- Rivals still take bends at 5.2 × grip m/s² (0.58 g for a small car, 0.45 g for a lorry): every car of the player holds at least 15 % more. Lorries and the bus only just match them.
- With the switch on 15 tests miss their numbers: 13 cars and lorries stop up to 1.6 m shorter than the range in `cars.test.ts` and `heavy.test.ts`, one handbrake turn ends at 59.6 instead of 60°, one slide 1.5 km/h slower.

## Kerbs that count (`roadKerbs`)

A wheel is a single ray: it stepped onto a pavement without the car noticing. `KerbBite` finds the step under a wheel as `src/player/kerbs.ts` does and takes some speed, and gives the corner above it a push upwards. The compact car over 12 cm, before and after:

| | least speed kept | push felt by the body |
|---|---|---|
| 15 km/h | 99 → 94 % | 0.6 → 1.5 g |
| 30 km/h | 99 → 94 % | 0.6 → 2.4 g |
| 50 km/h | 99 → 92 % | 0.6 → 3.5 g |

Humps are left to the springs: 8 cm on 3.6 m gave 0.5 g at 30, 0.7 g at 50 and 1.1 g at 80 km/h before, and still do.

# Finer car bodies

Switch `ruhrsideCars` (on for players; needs `carShade`). `src/vehicles/bodies/`, files in `public/vendor/ruhrside/cars/`.

A car of the vehicle pack that is in `src/vehicles/bodies/book.json` is drawn from three other files. Its id, name, price, driving values and saved games stay. The same goes for the 12 m bus, the lorry, the fire engine, the ambulance and four cars that were made in code.

| File | Triangles | Drawn |
| --- | --- | --- |
| `<id>.fine.glb` | 120,000 to 140,000 | the player's car and one more within 13 m of the eye (`FineBodies`) |
| `<id>.near.glb` | 8,000 to 12,000 | where the near file of the pack was: traffic, parked cars, rivals, cars that were pushed |
| `<id>.far.glb` | about 1,900 | where the far file was |

Lorries and vans have up to half as much again; the dump truck, which is never in traffic, has 28,000 in `near`.

- `Models.vehicle` puts the near shape in first and lets `FineBodies.update` change it, one car a picture. Paint, plate and lamps move over by the name of their material. Whoever keeps something about a car's shape goes by `body.children[0]`, which is new after a change (dents, view from the seat).
- The files carry the names of the pack: `body_*`, `wheel_fl` …, `steering_wheel`, `paint`, `glass`, `light_head` … So `dressVehicle` gives them the game's own paint and glass, and no shader is new.
- Parked cars are one shape each: `parked.ts` makes it from the near and the far file when the street kit loads. The crude shape beyond 110 m is still the one of the pack.
- `exhaust` in the book: where the nitro flame comes out.

- White glass at the rear is a reversing lamp. Blue lamps are `light_blue_l` and `light_blue_r` and flash in turn (`service.ts`).
- `bus.ts` and `service.ts` put the words on: line and destination, fleet number, "Rettungsdienst", "FEUERWEHR", all as plain letters.

## New cars

Vehicles without an older one of ours are in one list, `src/vehicles/new-cars.ts`: name, driving values, price, words of the dealer, share in the traffic, and in whose place they are parked. `kinds.ts`, the dealers, the traffic, its sounds and the parked cars read it.

- Sizes and the hulls for the physics are measured: `uv run tools/vendor/new_cars.py <work folder>` writes `bodies/new-cars.json`.
- A parked one takes the place of an older car that is no smaller, after the plan is made. So no other parked car moves, and the ids of saved games stay right.
- They have no code of the cheats; the menu has them all.
- The electric car has no engine sound, and the beer bike the sound of its pedals.

## A new body

1. One line in `CARS` of `tools/vendor/ruhrside_cars.py`: axles, half the track and wheel radius from the driving values, ends of the exhaust.
2. `uv run tools/vendor/ruhrside_cars.py <folder with their models/cars> <work folder> <id>`, then `node tools/vendor/pack_cars.mjs <work folder> public/vendor/ruhrside/cars`.
3. Look at front, rear, hubs and steering wheel from close by: no badge, no lettering. The tool drops them by the colours of their metal and enamel; a body with other colours needs its own rule.
4. `tests/unit/vehicles/bodies.test.ts` (parts, wheels, lamps), `tests/play/bodies.spec.ts` (pictures and counts).

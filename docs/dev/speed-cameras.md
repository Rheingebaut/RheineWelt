# Speed cameras

Fixed speed cameras at their real places (switch `speedCameras`, `src/game/speed-cameras/`): whoever comes towards one faster than the limit is flashed and gets a plate with the speed.

**Places.** `tools/traffic/speed_cameras.py` writes `content/speed-cameras.json` of the region from a map extract and the baked world; the fields are explained at the top of the tool. What to watch:

- The map's `direction` of a camera is where the lens looks. The cars it catches come the other way. Where a relation (`from` → `to`) exists, that decides; the two agreed at every camera that has both.
- Some cameras are mapped on the line of the road. They are moved to the edge of the carriageway (`moved`), or a car would hit them.
- The list is made with the tiles of world version 2026.12.28 (`world` in its head). With a smaller world it gets shorter: cameras in tiles that world does not have are left out.
- Node 1422776170 is left out by hand (`WRONG` in the tool): it is mapped on the bridge of the Niederrheinstraße, right above the two cameras of the A 44 that runs under it.
- The two cameras of the A 46 on the Fleher Brücke are mapped between its two decks, where there is nothing. They stand on the kerb of the deck whose cars they catch, behind its guard rail (on the rail's line the height came from the rail, and they stood on top of it) (`HAND` in the tool). A new bridge model needs a new look at them.
- Junctions are paved wider than the widths of their roads say. Two cameras stood on the carriageway there although the distance to the road was right; they have a place by hand on the island beside it (`HAND`). Look at each new camera at a junction once in the game.
- On motorways a column stands behind the guard rail, if one runs within 4 m beside it (`behind` in the tool, from the world's `roadside` files); between two rails back to back it stands in the middle. Without a rail it stands 2.7 m off the lane, past the hard strip.
- A relation can have the limit of a building site (Südring, 30). The one on the camera itself comes first.
- `watches: "red"` is a red-light camera. It has no limit and must not flash for speed.
- Two nodes for the same cars, one on the line of the road and one beside it, are taken as one camera; the one beside the road stays.
- The open map has only one camera in the town's road tunnels (Rheinufertunnel). More are said to hang there; the list does not have them.

**Models.** `tools/assets/props/speed_cameras.py` (Blender) writes `public/models/props/speed-cameras.glb`: `column`, `box` and `tunnel` (hangs from the ceiling, origin at its plate), each near, mid and far. They are laid out for the material of the parked cars, as the bins are, so they need no shader program of their own. The flash window takes its colour from the copy: dark as a rule, and it stays so: the flash is a mesh before it.

**In the game.** `rules.ts` is pure: whom a camera catches, and at what height it stands. `view.ts` draws, `note.ts` is the plate and the veil, `index.ts` ties them together. What to watch:

- The speed is taken 14 m before the camera, so that the driver has the flash in front. 3 km/h are let go. The line is tested on every step of the way, not by distance: at 200 km/h a picture is 1 m, in a slow one several.
- A car on another storey is not caught (3 m in height): the bridge over the motorway, the promenade over the Rheinufertunnel.
- `standAt` knows neither decks nor the floors of tunnels that lie one over the other; its highest thing is the street above, its lowest the lowest tunnel. On a bridge the height comes from `solidTop`. Beside a road too: some are laid up to half a metre above the terrain, and a post put on the terrain is sunk in them. In a tunnel the solids are gone through from the top down to the one whose road (`roadAt`) runs the way of the cars.
- All copies are in the layer from the start, hidden. They must be at their places already then: `InstanceLayer` sorts its copies into squares when they are added, and `move` does not sort them anew.
- The flash is one mesh that is there when loading ends, with a plain additive material: one shader more, built while loading (273 instead of 272). Keep it one-sided: a transparent material with `DoubleSide` is drawn in two passes with a shader each, and was two more. It is deep red, as real ones are.
- The light on road and car is `fireLight.flash`: every lit material reads that one light already, so it is only a change of values. A camp fire in the same picture goes dark for those 0.15 s.
- Whoever is flashed is blinded (`blinded` in `rules.ts`): the whole picture red, white where the camera is, full for 80 ms and gone after 250 ms, weaker when looking away. It is an element of the page, not of the 3D picture: no shader. Where the computer asks for reduced motion there is a faint red tint instead. It is one flash, never a series (6 s of rest for each camera): red light that flickers can bring on a seizure. `flash(id)` without a speed gives only the glow and its light, as for someone else's car.
- Glow, light and burst run in the time of the game.
- In tests `__game.speedCameras.flash(id)` fires one that stands, `debugState()` lists what stands at which height.

**Standing and police.** `record.ts` keeps the best speed of each camera in the save section `speedCameras`; the plate and the phone row add them all up. A camera within 45 m on the same storey counts as found and is on the map from then on (symbol `camera`; the symbol `speedtrap` is a race). Every flash sends the event `speed.flash` with place and way. While the police are after the player (`Session.flashed`, `Pursuit.lead`), it starts their search anew 50 m ahead of that place; in a chase it is the last place seen. A vehicle that no longer fits their note (other colour and plate) gives nothing away.

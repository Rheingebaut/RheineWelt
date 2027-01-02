# Houses with a model of their own

Switch `houseModels`, code in `src/world/house-models/`, places in the region's `content/house-models/houses.json`.

A single house can have a model in place of the baked one. The first is a detached house with a slate gable at
(901, 634) in Benrath: swept slate edge, two dormers, flat garage, front garden with path, grit strip and drive.

- **Baked house:** not drawn on the outline `instead` (`world.drawnElsewhere`), but still solid. Keep the outline half a metre
  inside a wall shared with a neighbour: the cut takes in up to 0.56 m more, away from the middle.
- **Front garden** (`front`): laid out by the model. The garden rules leave it alone, mapped trees and bushes and the runs
  in `runs` are left out, no path is laid to the baked door. The back garden
  stays with the rules. The rules still lay a drive to the garage, for the kerb; the model lays its own pavers over it.
  `paved` keeps grass off; `shrubs` are bushes drawn by the vegetation.
- **Two levels:** the detailed one within 95 m, the simple one beyond. Files are asked for on the way there (700 m and 160 m).
- **Materials:** those of the baked houses, the glass of the landmarks and the pane of the station lifts. Paving wears the plain `trim`: the houses' `concrete` draws the joints of wall slabs. Only the slate in
  scale pattern has a picture of its own, worn by the same kind of material, so there is no new shader program.
- **Parts named `lay…`** have heights above the ground and are laid on it when loaded.

## Churches with the city's body (`cityBodies`)

The baked houses come from the state's building model. It has a plain block for many churches, without the tower. The city's building model has the
whole body. `tools/assets/house-models/city_body.py` takes it from a read square (`--read`: triangles, house and kind in the frame of the game),
checks that it is closed, gives walls brick, slopes slate and level roofs felt, and adds windows, sound openings, bands and clocks by hand.
The city's pictures were only looked at to measure those; they are not in the files.

- `instead` in `bodies.json` is the outline of the baked building with a metre to spare. What stands there goes, drawn and solid, once the tile's files
  come and the model is there (`StandIns` in `stand-in.ts`). A tile waits for the model as for its own files; without it the baked building stays.
  A tile that somebody jumps to is read in a hurry, before the model: there it takes over later, and the solids are made anew (`standLate` in `stream.ts`).
- The simple level is also the solid one, so that what one sees is what one bumps into. It shows from 1.6 km (`seen`), where the tile is loaded.
- The far view puts the simple level among its own blocks: no draw call and no shader more. Its walls are tilted a little, because the far view lights
  windows on everything upright. The skyline beyond the far view (2.6 km at medium) still shows the baked height.
- A body need not be closed: at St. Suitbertus the ends of the flying buttresses are open. The tool finds the faces whose back one can see from
  outside and gives them a second side.
- Before a church is chosen, look at it in the game: some are drawn by a part of the game itself (St. Peter by `churchFire`), and the baked files do not show that.
- Windows sit on a wall by its lower corner and a distance along it. Check each against the body (is the wall behind it, and not before it?):
  a tower that steps out by 10 cm hides its windows without any error.
- Walls of stone wear the brick picture drawn larger (`blocks`): courses of 30 cm, and no material or shader more.
- A spire leans so little that it counts as wall: `spires` gives the height above which it is roof. The city's pictures leave roofs out, so slate is an assumption.
- In the city's data a piece can lie upside down far below the ground (Liebfrauen: part of a tower gable). `upturned` turns it back; leaving it out opens a crack.
- `instead` must cover the old house right up to its neighbours, and no more: the game drops a wall's triangle when its middle lies in the outline, grown by about half a metre away from the outline's centre. Too tight against a neighbour, and a wall of the old house stays standing behind the new one (St. Adolfus); too wide, and the neighbour loses a piece. Replay that rule on `buildings_col.bin` before the first picture.
- On a shared line two walls stand in the same place, one of each house, and the rule can only take both or none. Taking both is fine where the new body closes the gap, leaving both where the old wall is no higher than the neighbour.
- Small parts (gutters, downpipes, posts of a carport, windows) go by their own position, in the outline as written, without the half metre. Count in the game what is left within two metres of the outline: a post of an old carport stood 15 cm outside (Kreuzkirche). The count must also name parts of the neighbours, otherwise it has looked at nothing.
- A tower that stands apart from its church is a body of its own (`st-rochus-tower`): `instead` is one outline and takes one piece. Check that every house the body replaces lies in an outline; at first the old tower of St. Rochus stood on inside the new one.
- The city's model of a church may hold a copy of the wing next door, which is a house of its own in the game (Herz-Jesu in Derendorf). Leave the copy out (`without`: which triangles, and the joint) and keep the game's wing with its windows; drawn twice, it lost them and a slit opened at the joint. Where the game's wing stands higher, its gable over our roof goes with the outline and has to be drawn.
- A wing in smooth render takes `"plain"` in `other`; the brick picture in white reads as grey blocks. `"metal"` is smooth too and takes the roofs with the walls: the green lanterns of St. Andreas.
- The outline `instead` stops at the neighbour's corner, also where the new body has a pilaster before the neighbour's wall: every window whose place lies in the outline vanishes and leaves a hole one can see the sky through. Look along both neighbours.
- Ask first which colour is the wall and which the field in it: St. Margareta looked white with reddish strips from afar and is reddish with white fields. A field is drawn at the depth of the windows, so cut the openings out of it; two flat pieces at one depth flicker. A stone foot (`foot`) is chosen by the middles of the triangles: list the walls it takes, at first it caught half a wall of the convent house.
- A platform that lies nearly level with the game's ground shows in scraps. `sunk` lowers it together with the feet of the walls on it.
- The city's walls end on its own ground. Where the game's ground lies lower, one would see under them: `footing` draws them on into it, but not the ramps one walks on.
- Take the wall colour from the city's own mean colour, not by eye: under the low sun a brick that looks right in the tool turns orange in the game.

## Making one

`uv run tools/assets/house-models/slate_gable.py` writes both models, the slate picture and its values. Plan and place come from
the open building data. Heights and looks may come from own photographs; they do not belong in the repository.

A private house is somebody's home: no house number, no name on bell or letter box, nothing of the people who live there.

Test: `tests/unit/house-models.test.ts`. State in the game: `__game.houseModels.state()`.

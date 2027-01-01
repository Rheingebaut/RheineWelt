# Speed cameras

Fixed speed cameras at their real places. So far the list and the models; the game does not read them yet.

**Places.** `tools/traffic/speed_cameras.py` writes `content/speed-cameras.json` of the region from a map extract and the baked world; the fields are explained at the top of the tool. What to watch:

- The map's `direction` of a camera is where the lens looks. The cars it catches come the other way. Where a relation (`from` → `to`) exists, that decides; the two agreed at every camera that has both.
- Some cameras are mapped on the line of the road. They are moved to the edge of the carriageway (`moved`), or a car would hit them.
- A mapped limit can be that of a building site. The lasting one is in `NORMAL` in the tool.
- `watches: "red"` is a red-light camera. It has no limit and must not flash for speed.
- Two nodes for the same cars, one on the line of the road and one beside it, are taken as one camera; the one beside the road stays.
- The open map has only one camera in the town's road tunnels (Rheinufertunnel). More are said to hang there; the list does not have them.

**Models.** `tools/assets/props/speed_cameras.py` (Blender) writes `public/models/props/speed-cameras.glb`: `column`, `box` and `tunnel` (hangs from the ceiling, origin at its plate), each near, mid and far. They are laid out for the material of the parked cars, as the bins are, so they should need no shader program of their own. The flash window takes its colour from the copy: dark as a rule, white for the flash.

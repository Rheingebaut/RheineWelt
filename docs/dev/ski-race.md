# Ski races

Switch `skiRace` (needs `calendar`), code in `src/game/events/ski/`, one event part for each course: `ski` on the boulevard, `skiRiver` on the Rhine promenade. Only one of them stands at a time, on its own day.

- **Content of the region:** `content/events/boulevard-ski.json` and `promenade-ski.json` (day, hours, closed streets), `content/ski/boulevard.json` and `rhine.json` (event, title, track, hills, range, penalty loop, arches, stands, banners), `content/ski/race.json` (three lengths, rivals). What is real and what is invented: `docs/boulevard-ski.md` there.
- **`plan.ts`** the track as a line: `s` metres along it, `u` metres to the right. **`build.ts`** snow, barriers, stands, range, a step each picture. **`skier.ts`** all skiers in one mesh, posed anew in each picture. **`look.ts`** the shared picture; the material is that of the Christmas markets, so there is no shader program of its own.
- **`venues.ts`** the two courses, and `skiGround()`: the ground where the world grows no weeds and sets no small street kit, all year while the switch is on.
- **`gear.ts`** tents, speaker's tower, camera crane, ski racks. **`crowd.ts`** spectators and staff from the shared event crowd, with movements of their own in `moves.ts`.
- **Racers:** `body.ts` takes figures of the people pack, draws their clothes tight and sets joint by joint what `pose()` in `skier.ts` says; `suits.ts` paints the suits, `kit.ts` adds cap, glasses, poles, skis and rifle. Until the figures are loaded they are made of plain limbs.
- **Ground:** `floorAt` in `index.ts`. The promenade is the lid of a road tunnel; the map's ground goes down into the trench there, so the height comes from the physics.
- **People of the town** keep off the track, the penalty loop and the range from the beginning to the end of the event (`closedGround` in `plan.ts`, `closeToWalkers` in `src/world/clearings.ts`); the streets are closed by the event's file.
- **The river bank's furniture** (switch `riverside`) goes while the event lasts, also as solids: `ownGround` in `plan.ts` draws the outlines, `keepOff` of the event's context takes it away while the screen is dark. The race is built a few steps later, when there is room.
- **For a picture:** `dress(true)` of the part takes the finest bodies and heads and adds cables, crates, litter and flying snow; `pack` = how many metres past the start line the first racer of a group is. Both are off while playing.
- **`rules.ts`** without pictures: `Skiing` (rhythm, strength, pulse), `Shooting` (sway, breath, five discs), `Race` (laps, bouts, penalty loops, rivals). **`race.ts`** the player in it: keys, mover, camera, panel.
- **Start:** behind the barrier beside the start arch. E offers the day of the race on any other day, and on the day the three lengths.
- **Keys:** left and right in turn, in the rhythm; fire = both poles, at the range the shot; down = tuck; hold breath; decline = give up.
- **How hard it is** is measured, not felt: `tests/unit/ski/winnable.test.ts` skis every length on both tracks with three made-up players. The beginner must come in mid-field, the practised one near the podium, a good run must win. Change `SKI` or the rivals in `race.json` only together with it.
- **Tests:** `tests/unit/ski/`, `tests/play/ski-race.spec.ts`. In the debug hook: `__game.eventParts.ski.state()`, `.start()`.

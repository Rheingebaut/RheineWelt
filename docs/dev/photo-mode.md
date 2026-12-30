# Photo mode (src/photo/)

Draws the current view as a still, in seconds instead of milliseconds. The player takes such photos himself with a camera;
tools call `__game.photo()`. Both are behind the switch `photo`, off for players until the owner has seen it (`?on=photo`).

A photo shows only what the engine draws from the game's world: the same models, textures, light and colour grade.
Nothing is painted over, enlarged or made up.

## The camera in the player's hand

K, or "Foto" in the pause menu, takes it out (`handheld.ts`; the rules in `camera.ts`): the game stands still
(`game.paused`), the display goes away, a line at the bottom shows the keys.

| Keyboard and mouse | Controller | |
|---|---|---|
| W A S D or arrows | left stick | move along the view |
| Space / Shift | | up / down |
| mouse | right stick | look round |
| wheel | L2 R2 | zoom, 10° to 85° from top to bottom |
| click or Enter | cross | release |
| Esc or K | circle | put it away |

- It stays within 30 m of the player and above the ground, and does not go through a bridge. Walls of houses do not stop it.
- The photo is as large as the window times two (CSS pixels), at most 3840 × 2160; if that fails, as large as the window. It is
  saved as `rheinewelt-0211-<date>-<time>.png`, by the player's own clock.
- It stays in the pocket, without a word, over a list (also a race's card), a talk, a scene that has the player (the arrest),
  a mini-game, the map, the pause menu and a black picture: `watchMoments` in `camera.ts`. A new part is covered when it
  freezes the input (`input.freeze`), takes it (`setInputMode('arcade')`) or raises `screen.black` or `screen.dip`.
- While it is out it hears the keys before everybody else. The Interface learns of it through `photo.camera`.
- Who looks through his own eyes or from the driver's seat is drawn from outside meanwhile (`player.fromOutside`).

Test: `tests/play/photo-camera.spec.ts`.

## Use by tools

```js
const p = await __game.photo({ width: 3840, height: 2160, frames: 32 }); // page opened with ?on=photo
p.blob; await p.dataUrl();
```

| Option | Default | |
|---|---|---|
| `width`, `height` | 3840, 2160 | at most 12000 a side and 48 million pixels |
| `frames` | 32 | pictures added up per piece, at most 256 |
| `sharp` | 2 | 2 = drawn twice as fine and brought down; 1 is faster |
| `focus` | none | `{ distance, opening }` in metres: depth of field. Not tried in a picture yet |
| `patience` | 20 | seconds to wait for tiles and dressing |

The result also says how long it took, whether the view was `complete`, and the shader programs, geometries and textures
before and after.

`PORT=<port> node tools/shots/photo.mjs <folder> [names]` takes the places in `tools/shots/photo-views.json`, each beside
the picture a player gets, and writes the measurements to `report.json`.

## How it works

1. The game stands still. The view is laid out with more detail (`PHOTO_DETAIL`: full models and plants further out) until
   nothing new comes in. The far view takes what has come at once instead of a few tiles per second (`Overview.hurry`).
   Landmarks that a photo shows in detail and the game does not are fetched now (`markMissing` in `stream.ts`).
2. Everything that follows the camera is stopped (`world.hold`), so that all pieces show the same.
3. A few pictures of the whole view give the glow and the mirror image for wet ground. The glow is as wide as on a screen
   1920 pixels across.
4. Piece by piece, `frames` pictures are added up. Each is shifted by less than a pixel (clean edges), by whole pixels (the
   grain of screen-fixed patterns goes) and has the sun at another point of its disc (shadows soften with distance).
   Pieces overlap by 128 pixels and go over into each other.
5. The game's own last pass finishes the sum. Everything is put back, also after an error.

What guides the player (route arrows, columns, rings) is left out: objects with `userData.guide = true`.

## Showing more in a photo

```ts
events.on('photo.begin', ({ plan, wait }) => { fine.visible = true; wait(loadFine()); });
events.on('photo.end', () => { fine.visible = false; });
```

- `photo.begin` comes before the first picture. The first one that counts waits for every promise given to `wait`, up to
  `patience`; a refused promise does not stop the photo.
- Example: `Markets.onPhotos` (`src/world/market/index.ts`) puts the Christmas markets within 60 m up again with far more detail.
- `photo.end` always comes. When the handler returns, everything has to be as before.
- Make materials for photos once and keep them, or dispose of all of them. The counts in the result must not grow from one
  photo to the next. The first photo of a session may add some, because it shows things for the first time.
- Lights, fog and render targets stay with `src/world/look.ts`.

## Limits

- No motion blur, and no drops on the windscreen.
- It cannot add detail the world does not have: flat fronts, coarse ground pictures and simple models look the same.
- Leaves right in front of the camera fade as in the game.
- The visitors of a Christmas market begin their walk anew when it is put up for the photo, and tables knocked over stand again.
- Clouds run in real time until the view is laid out, so they differ a little from the last game picture.

# No shader is built while playing

The browser needs up to half a second for a new shader, and the picture stands still for so long. So at the end of loading, after `area.ready` and before the start screen opens (`game.ready`), the game builds all of them (switch `warmUp`; `warm` in `src/main.ts`, `look.warmUp` in `src/world/look.ts`).

## What a new part has to do

**Nothing, if its meshes hang in the scene when loading ends**, seen or hidden (`visible = false`, `count = 0`, out of sight, only at night). Everything in the scene is looked through.

**One line, if they are made later** (with a tile, a model, an event, a purchase):

```ts
import { warmLater } from '../core/warm';

warmLater('hot-air balloon', () => new THREE.Mesh(nowhere({ normal: 3, uv: 2 }), material));
```

Call it while the game is being set up. The function runs once when loading ends and gives one or more examples, or a promise of them. An example is not drawn, but it must be like the real thing in all that three.js picks a shader by:

- the real material, or one with the same settings: which pictures it has, `transparent`, `side`, `alphaTest`, `vertexColors`, the same `onBeforeCompile` and `customProgramCacheKey`
- the same class of mesh: `Mesh`, `InstancedMesh` (with `setColorAt` if the copies have colours), `SkinnedMesh`, `Sprite`, `Points`
- a shape with the same kinds of points: normals or none, `color` with 3 or 4 numbers. `nowhere({ … })` in `src/world/weather/warm.ts` makes one without size
- `userData.shadow` and `customDepthMaterial`, for the shader of its shadow

The finishing passes of the picture (ambient shadow, bloom) are handled in `look.ts` (`passExamples`): one set for each level. A photo builds its own: the world stands still for it anyway.

A part that draws with a camera and a scene of its own (as `src/world/weather/shelter.ts`) draws once in there and gives nothing.

Vehicles and people of the pack have their examples already: `src/vehicles/examples.ts`, `src/people/examples.ts`. `warmUp` and `warmTwin`, which draw a mesh once by itself, are from before; new parts do not need them.

## Traps

- `material.clone()` leaves `onBeforeCompile` behind: the copy looks different and is a shader of its own. For figures there is `copyCloth` in `src/people/cloth.ts`.
- Two kinds of mesh that share a material (walkers and seated passengers) give it the shader of the one seen first. Name both orders.
- A material whose settings change later (a picture added, `transparent` switched) is another shader. Give it a neutral picture from the start, as `src/vehicles/paint.ts` does.
- Fewer different shaders are still better than prepared ones: use an existing material where you can.

## Checking

`tests/play/programs.spec.ts` fails for every shader built after loading: the start, a drive through the old town, a race, jumps to places all over the city, all weather by day, dusk and night, a change of quality, a photo, a window of another size, and every kind of vehicle. It names the object and what is different in its key. In the console, `__game.warmUp()` tells what the warm-up did and took, and `await __game.warmMore([object])` how many shaders an object would still need (`built`).

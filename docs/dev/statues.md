# Statues and monuments built by script

Example: the monument to Jan Wellem on the Marktplatz (switch `janWellem`). Horse, rider and armour come from `tools/bake/landmarks/jan_wellem_form.py`, which runs
inside Blender; plinth, letters, gilding and railing from `tools/bake/landmarks/jan_wellem.py`, which also writes the two files in `public/models/landmarks/`:

    uv run tools/bake/landmarks/jan_wellem.py --blender PATH            # both steps
    uv run tools/bake/landmarks/jan_wellem.py --keep DIR                # bronze from DIR/bronze-near.npz and bronze-far.npz, without Blender

## From free photographs to a shape

- The photographs decide the shape and stay outside the repository; the model holds no picture. `CREDITS.md` names who took them.
- Start with the picture that comes nearest to a straight side view: metres per pixel from one known length, then read off the outline. Good to about 5 percent. Check the
  result from the front and from an angle, against other photographs.
- Look for the far side before mirroring the near one. The first draft had a mane on the left of the neck because horses have one; two photographs from the front left show it smooth.
- What no photograph shows is built like the seen side and listed in the script's head as not seen. A text that cannot be read stays unreadable (worn flecks of gold): never invent an inscription.
- A body is a row of cross-sections joined by a spline, then carved along its normals. For thin things (baton, hoof, strap) use the rows as they are: a spline swings over and makes them bulge.
- Armour, harness, hair and crown are bodies of their own with sharp edges. One smooth skin over everything is what looked like melted wax.

## Bronze, marble and gold without a picture

- Everything wears the landmarks' `glass` material with its codes for lit walls (`src/world/landmarks.ts`): one mesh, one draw call per pass, no texture, no further shader program.
  Keep the vertex format of the other landmark files (position, normal, uv, four-part colour), or three.js builds a further program.
- The patina is vertex colour: pale green on top, dark in hollows (measured with rays from every corner), narrow dark runs down belly and legs. Small rivets lie half inside the body, so the rays call them black: give them a fixed colour.
- Judge colours in the game beside a photograph, not in Blender: the noon light here is bluer. Bronze, marble and iron all came out too cold and too pale at first (`VERDIGRIS`, `MARBLE`, `IRON`).
- Polished gold (code 4.375) mirrors the sky: ochre at noon, bright towards evening. In the far version give it one clear tone; shades of dark gold turn brown.
- Floodlight is the second uv coordinate, strongest at the foot and fading upwards. With one strength all over, the plinth glows like a lampshade and swallows the letters. Judge it at 23:00, not at 21:30 in July.

## Into the game

- `content/landmarks/finish.json` of the region: `cut` takes the old shape out of the published landmark, `extra` is the far version, `extraNear` the detailed one. The mesh has the same name in both files, otherwise both are
  drawn at once. They change places at `farDistance` times the share of the quality (medium: 120 m).
- Measure before setting the box of `cut` that nothing else of the building lies in it. It works on near and far files; look at both.
- The collision remains that of the bake. A visible shape may be narrower than it, never wider.
- A mapped fence along the monument's own railing is the same railing surveyed again. `railing` in `finish.json` holds the ring; `src/world/barriers/own-railing.ts` leaves out every fence that lies wholly within it.
- The baked railing of this monument stands up to 1.6 m north of the survey (12.57 x 11.2 m instead of 9.45 x 11.36 m). The model follows the bake because the collision stands there; put both right at the next bake.

## Cost and checking

| | near | far |
|---|---|---|
| triangles | 109,752 | 5,602 |
| file | 3.4 MB | 0.13 MB |
| textures | none | none |

In a test that lists meshes, the far file's triangles turn up a second time: every landmark has a stand-in that throws its shadow. Before taking a picture wait until the detailed mesh is there; the far one shows first and
looks finished from a distance. Look at the left rear, the far version close up, and a night picture too. Tests: `tests/unit/landmark-finish.test.ts`.

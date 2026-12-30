# Floodlit landmarks

Switch `floodlightFromBelow`. Code: `src/world/floodlights.ts`, used by the glass material in `src/world/landmarks.ts`. Places of the lamps: `content/landmarks/floodlights.json` of the region.

A model stores one strength per lit wall. Shown as it is, a wall glows evenly, as if lit from inside. For a landmark named in `floodlights.json` the shader works out the strength per pixel from the lamps instead:

- **Direction.** Only a wall that faces a lamp gets its light. Undersides of ledges catch it, tops do not.
- **Fading.** One over the distance to the power of 1.5, times a beam that is aimed upward. A power of 1 looks nearly even in the game, because the picture's tone curve pulls bright values together; a power of 2 leaves the upper half almost black.
- **Shade above ledges.** `ledges` holds upper edge and overhang. The ray from the lamp is followed to that height; if it passes closer to the wall than the overhang, the spot is in shade. Other shadows (porch, trees) are not worked out.
- **Spill.** A small even share for what comes back from ground and houses.

Windows, clock faces and rooms with light keep their own strength: they have a negative strength or lie above `top`.

The lamps are numbers in the material, not lights of the scene. Every landmark uses the same shader program; without lamps the count is 0. Lamps with `paving` also put a warm patch and a bright point on the ground; on the castle square they join the meshes of the square's own globes (`src/world/riverside/index.ts`).

## Adding a landmark

1. Find photos taken at night. They show where the lamps are: the brightest spots of the wall lie just above them.
2. At most 16 lamps and 6 ledges. A round tower needs about one lamp per 45 degrees.
3. Check that the model's walls have true normals and that its lit walls carry code 4 or 7 (`tools/bake/landmarks/city.py`). Coloured light (5, 6) works too.
4. Wall colour times share times 1.5 must stay under 1, or joints vanish in white.
5. Look at it at night and at dusk, beside a street lamp and a lit window: the landmark may be the brightest wall, not brighter than the lamps.

## Castle tower and St. Lambertus

The tower has eight lamps in the paved ring, counted in an aerial photo, and small lamps on the ledge below the floor with nine sides, seen as bright spots in photos of 2009 and 2013. St. Lambertus is much darker and amber; only the storeys above the roofs are lit (photo of 2014). The strengths are set by eye.

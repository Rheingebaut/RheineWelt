# Smaller colours on medium (switch `smallColours`)

The scene is drawn with two samples a pixel, then the graphics chip mixes them into one picture. With 64 bits of colour a pixel most of that work is moving bytes. On medium, by day, the scene picture (`sceneTarget` in `src/world/look.ts`) therefore holds 32 bits: 11 for red, 11 for green, 10 for blue, still with values far above 1. Low, high, photos, the car's mirrors and the finishing steps after the ambient shadow keep 64 bits.

Measured 29 December 2026 on an Apple M2 Pro, mains power, medium, 1966 x 1164 pixels, standing at the Benrath avenue, main and change in turns in one page: a picture took 44.3 ms and then 41.8 ms, 2 ms or more less in 6 of 8 pairs, less in all 8. The chip itself worked 18.1 ms and then 15.8 ms. The milliseconds include waiting for the chip after every picture, which play does not do.

What the format cannot do:

- **Nothing below zero.** `src/world/night/unlit.ts` pushes a channel below zero in the dark, for a purer colour on the guide arrows, beacons and marks. The arrows' orange has no equal among the colours this format can hold (the nearest is 26 of 255 off at night), so from dusk on (`dark.open` above 0.15, back below 0.1) the picture is kept in 64 bits as before. The targets are made anew at that moment, twice a game day.
- **No alpha.** Nothing reads the scene picture's alpha today. A new effect that wants to needs another place for it.
- **Coarser steps:** about 1.5 % of a value in red and green, 3 % in blue. In the evening sky, amplified five times, no new bands were seen.

The number of shader programs stays the same (279). To compare in the page: `__game.trySpec({ smallColours: false })`.

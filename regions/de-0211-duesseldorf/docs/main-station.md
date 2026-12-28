# The main station

Code: `src/world/main-station/` (switch `mainStation`), with the rooms and stairs of `src/world/underground/` and the platforms of `src/world/stations/`.
Content: `content/main-station/hall.json` (roofs, pillars, lifts; made by `tools/traffic/main_station.py`) and `station.json` (shops, timetable, trains that stand there).

## What was wrong (looked at in the game on 2026-12-27)

- Entrance hall: a bare low box with six columns, no windows, no departure board, no shops. The real hall is high, with a tall row of windows, a blue board for the departures and a white band "Zu den Zügen".
- Passage: bright like an office, every shop window the same shelf, nobody there. The real one had a dark ceiling with long rows of lamps, coloured shop fronts and a dark stone floor.
- Platforms: none. The stairs came out on the ballast, below one flat slab from the building model.
- Signs to the trains gave no track numbers.
- Bertha-von-Suttner-Platz: the basins were shapeless puddles, the steel sculptures and the pattern of the paving were missing, the fronts were those of any house.

## How it is built

- Eight platforms (tracks 4 to 20) with their mapped outlines and lengths, 168 m to 508 m.
- Roofs: five flat bands on 40 pillars, four raised bands with a ridge between them, six lower canopies farther out: outlines from the map, heights from the map's `height` and from photographs.
- Where the map has a pillar in a stair or at its head, it stands 2.6 m behind that.
- Escalators: one beside each flight. The map does not say which stairs had them in 2005.
- The S 6 and the RE 1 run and can be boarded: tracks 11, 14, 16, 17. Three trains stand on tracks 4, 7 and 20 and take nobody.
- Every other line on the boards follows a timetable that is **invented** within what ran then (line, direction, main stops); no source for the minutes was used.

## The hall

- Floor of brown-beige stone with darker bands on the slant, walls the colour of cream, as in the photograph of 2005. Colours: `upper` in `content/underground/looks.json`.
- Kiosk, seats, luggage trolleys and ticket machines (`furniture` in `station.json`) stand where there is room; the photograph shows only the kiosk.
- Six people walk rounds of their own (`walkers`, corners in t and u) and wait when somebody is in their way.
- Nothing grows on the tracks between the platforms.

## Bertha-von-Suttner-Platz

Code: `src/world/suttner-platz/` (switch `suttnerPlatz`). Content: `content/suttner-platz/square.json` (basins, plinths, outlines and heights of the houses; made by `tools/traffic/suttner_platz.py`) and `look.json` (arcade, ways out, signs, tubs: read off photographs).

- Twenty-two parts of houses of the building model are taken away and built anew with their own outlines and heights: seven floors of stone round the square, two towers with a round gate through them, two low ways out, and the wall of mirrored glass at the back of the station.
- The arcade of steel and glass runs along all fronts, with higher vaults before the ways out.
- The low concrete tunnels that the bake of the bridges had put into the ways out are cut away (`Openings.clear`).
- The square has no tram: the light rail runs below it, and the way down to it is through the passage of the station.
- **The figures of steel are shapes of our own.** Works by Horst Antes stand there; ours stand on the same mapped plinths but copy none of them.
- Estimated from photographs: height of the arcade and of the round gates, the white steps on the fronts, the higher part beside the northern gate, places of the tubs and masts. Invented: which windows are lit, the names on the signs.
- The basins have no jets: the game's December is too cold for them.

## Left out, or not known

- The second tunnel at the southern end of the hall is not built. Its stairs are closed, and the eight lifts that come up from it stay shut and say so.
- All shops are invented; which shops were there in 2005 was not looked up.
- Track 8 and the through tracks without a platform carry no train.

## Photographs looked at

Only looked at: none is in the game, none is a texture. All from Wikimedia Commons, fetched on 2026-12-27.

| File on Commons | Author | Taken | Licence |
|---|---|---|---|
| Düsseldorf Hbf 002.jpg (the hall; a poster in it is dated March 2005) | not given | 2005 | CC BY-SA 3.0 |
| Düsseldorf Hauptbahnhof (14909868452).jpg | photobeppus | 2008 | CC BY-SA 2.0 |
| Düsseldorf Hbf 2009.jpg | Wgrm1981 | 2009 | CC BY-SA 3.0 |
| Düsseldorf Hauptbahnhof p1.jpg, p2.jpg | not given | 2011 | public domain |
| Düsseldorf Hbf 2012 - panoramio.jpg, Düsseldorf Hbf 2012. - panoramio (1).jpg | Michel Voss | 2012 | CC BY-SA 3.0 |
| NRW, Düsseldorf - Bertha-von-Suttner-Platz.jpg | Островский Александр, Киев | 2008 | CC BY-SA 3.0 |
| Düsseldorf-Oberbilk Bertha-von-Suttner-Platz.jpg | Marek Gehrmann | 2008 | CC BY-SA 3.0 |
| Bertha-von-Suttner-Platz mit Blick auf den HBF Eingang.jpg | Wgrm1981 | 2009 | CC BY-SA 3.0 |
| Bertha-von-Suttner-Platz (Duesseldorf)1.JPG to 5.JPG | Velopilger | 2015 | CC BY-SA 4.0 |
| Bertha-von-Suttner-Platz, Düsseldorf, Juni 2023.jpg | Kürschner | 2023 | CC0 |

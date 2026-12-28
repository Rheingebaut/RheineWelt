# The ring of Wuppertal

A closed circuit of 40 km: A 46 from the junction Sonnborn through the valley to the interchange Wuppertal-Nord, A 1 south to Ronsdorf,
L 58 and L 419 to Lichtscheid, L 418 back to Sonnborn. It goes on from the L 418 (`l418.md`). How it is baked: `docs/dev/motorway.md`,
"A further part, and roads that are no motorway".

| Part | What the open data says |
|---|---|
| clockwise | 40.3 km (A 46 east, A 1 south, L 419 and L 418 west) |
| the other way | 41.3 km; at Wuppertal-Nord over a short two-way slip road and 300 m of B 326 |
| ordinary road | 1.5 km L 58 (Linde, Jägerhaus) and 2.8 km L 419 (Parkstraße) between Ronsdorf and Lichtscheid, two ways, with junctions |
| large bridges | A 1: Öhde 421 m, Langerfeld 323 m, Schwelme 206 m; L 419: Blombach valley 295 m; A 46: 207, 180, 161, 136 and 88 m |

**2005 and today.** The L 419 was never widened to four lanes, so today's ordinary road stands. The Schwelme bridge got its two outer
structures in 2006; the game has the wide one. The A 46 between Wichlinghausen and Oberbarmen is a building site in today's map
and is baked as the finished motorway. Lane counts follow today's map; those of 2005 were not found.

**Not as it is.** Two galleries over the westbound A 46 (Hansastraße 577 m, Sternenberg 626 m), open to one side, are left out: the road lies
there in a cutting. Their roofs stand in the state's terrain model as ground, so the slopes beside the road are too high there.
Wuppertal itself is not built: terrain, streets as pictures, trees.

**The race** "Wuppertaler Ring" (`autobahn-circuit-wuppertaler-ring`, switch `motorwayRaces`) goes clockwise, one round, with a gate at each interchange.

Sources: © OpenStreetMap contributors (ODbL 1.0); Geobasis NRW, DGM1 (dl-de/zero-2-0).

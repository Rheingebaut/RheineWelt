# The Rhine bank before the old town: what is known, and what the game shows

Pictures were used for looking only; none is in the repository.

## Casemates, quay and promenade

| What | Seen in | In the game |
|---|---|---|
| Vaults in the river wall below the promenade, five bars side by side with terraces on the lower quay | page of the tourist office on the casemates; map | five bars, `content/riverside/casemates.json` |
| Wall of dark basalt stones of any outline, frames of dressed stone, corbels, a cornice, a parapet of light stone; groups of three recesses, single doors | pictures of 2012 and 2021 | `src/world/riverside/build.ts` |
| The bars have wide vaulted rooms open to the front | told in the page; the pictures show only dark openings behind awnings | arches of 2.7 m; their shape and what is inside is invented |
| Stairs along the wall with solid stone balustrades, to both sides of the gauge clock | map, pictures of 2004 and 2012 | three flights there, two at the northern promenade |
| Gauge clock: a leaning sandstone tower on a basalt base, a dial with the numbers 0 to 9, a small iron crown | pictures of 2004 and 2012 | own model; the plain house of the map data on its place is taken out |
| Long roof strips with lettering, awnings to both sides, striped parasols, high tables of dark wood with portholes and life rings, benches, palms in tubs, patio heaters, blackboards, flags | pictures of 2004, 2010 and 2012 | `src/world/riverside/terrace.ts`; colours and names invented |
| Brown-grey asphalt, a strip of setts along the wall, a steel railing at the river, rust-red piles | pictures of 2012 | yes |
| Six numbered lanes with white cartwheelers painted on the asphalt | pictures of 2012 | yes, south of the clock |
| Globe lamps on tall white posts, benches, a row of plane trees, grey slabs in waves | pictures of 2012; page of the city on the tunnel (promenade opened in 1995) | yes |
| Wide open steps from the castle square to the quay, the round wall south of them | map, aerial picture, surveyed ground | number of steps assumed |
| Excursion ships at pontoons | pictures of 2011 to 2016 | one ship with an invented name |

Pages: visitduesseldorf.de (casemates), duesseldorf.de (Rheinufertunnel), pps.org (promenade). Pictures: Wikimedia
Commons, category "Unteres Rheinwerft".

The heights come from the world's data: quay about 32.7 m, promenade about 35.9 m above sea level, the river 28.5 m. The
surveyed ground knows only a slope between the two; the wall stands where the roof of the road tunnel ends, less 3.7 m.

Not as in 2005: which bars were there then was not found out. Their names in the game are invented.

## Castle square

| What | Seen in | In the game |
|---|---|---|
| Small grey setts laid in fans; dark bands run out from the tower like rays, rings round it | aerial picture, pictures of several years | `src/world/riverside/court.ts`; directions of the bands in `castle-square.json` |
| Cafés before the houses in the north, tall shut parasols in red | pictures of several years | yes; names invented or none |
| The round wall has a low kerb and a steel railing of many rods, people lean on it | pictures | yes |
| Cheek walls at both sides of the wide steps; crowds sit there in fine weather | pictures | yes; the mosaic on the walls is of 2017 and left out |
| Two large planes at the tower's door, low pollarded planes in rows, flagpoles in the south | aerial picture, pictures | yes; flags in plain colours, no arms |
| Tall light masts, steel posts, advertising columns, bottle banks, bicycles, manhole covers | pictures | `src/world/riverside/details.ts`; the posters are invented |

| An anchor beside the tower | nothing found (searched in December 2026) | an anchor on a stone, invented |
| Fountain with cartwheelers, 1954 | pictures | not built |

Pictures: Wikimedia Commons, categories "Burgplatz (Düsseldorf)" and "Schlossturm (Düsseldorf)".

## The wide walk between the river wall and the houses

The promenade is about 30 m wide: rows of planes on pale asphalt, a red cycle path before the houses, benches, globe lamps, flower
tubs, bicycles, a café garden, all from aerial and other pictures. Rows and paths are measured on the aerial picture; the ice
carts, the places of tubs and bicycles, and all people are invented. `castle-square.json`, areas `walk` and `front`.

## Cartwheel contest

First held on 17 October 1937 on Carlsplatz; girls take part since 1971. Children of 8 to 12 years, 15 metres for the
younger and 20 metres for the older ones, for time or for style; judges, a cup, medals. Until 2005 in June on
Königsallee, on the lower quay since 2006: the 67th on 19 June 2016, the 72nd on 29 June 2025.
Pages: ddorf-aktuell.de (reports of several years), Wikipedia (cartwheelers of the town).
The day in June 2006 was not found out: the game takes a Sunday. All children and judges are invented.

**The picture of the contest** (`photo` in `contest.json`, code in `src/game/events/cartwheel/photo.ts`) is not what one plays:
it stands on the quay before the round wall, because from the painted lanes one does not see the castle tower. Taken from press pictures
of real contests: children in club shirts with numbers, white lanes, fences with cloths, people close behind the tape
and up at the railing, judges at a table under a parasol, stopwatches, cups. Invented: all people, the clubs, the arch, the
programme and the place itself. Everything in it is for pictures only; playing never loads it.

## Fish market

Since 2000 on the bank below the concert hall, eight Sundays a year from April to November, none in July, 11 to 18 h.
More than 90 traders, about 30,000 visitors; fish, oysters, fried fish in a roll, herring, cheese, sausage, flowers,
criers who fill bags, beer, bands.
Pages: visitduesseldorf.de, rheinlust.de, ddorf-aktuell.de.
The Sundays of 2005 and 2006 were not found out: those in the game are assumed.
Stalls, their order, signs and prices are invented.
So are the damp setts under them: the place is an asphalt car park, and is one again after the market.

## The white lady of the castle tower

Jakobe of Baden, duchess of Jülich-Kleve-Berg, was held in the castle and found dead on 3 September 1597, 39 years old;
strangled, it is told. She is said to walk in the tower as a white lady.
Pages: duesseldorf.de, Wikipedia; a local history paper of 1935.

## The rest of the wall: old harbour, Rathausufer, and north to the bridge at the concert hall

Three stretches go on where the casemates and the northern promenade end; `joins` in their content makes two neighbours turn alike at
the joint, and a test looks for gaps and lips there.

| What | Where from | In the game |
|---|---|---|
| Wall line, edge of the quay, heights | surveyed ground, solids over the tunnel, aerial picture, walls of the map | `old-harbour-bank.json`, `rathausufer-south.json`, `beuys-ufer.json` |
| Ramp from the quay up to the promenade at the old harbour, level end with rooms below, steps at its end | map (walls w1080010075 and w1080010076, steps w1080010071), surveyed ground | `rise`; what is in the rooms, their windows and doors are invented; the rounded end is square in the game |
| Pairs of stairs along the wall at z -7980, a single one at the south end and one in the north | map (steps w35827316, w1080010068, w146605214, w1280887778) | `flights` |
| Two rows of planes, pale paving | aerial picture | yes; the waves reach under the trees in the south, gravel in the north |
| Railing, masts with a lamp, life rings, ladders, bins, bicycles at bars | railing and masts: aerial picture | the rest and all distances are invented |

South of z -7905 the tunnel stands out of the wall by up to 1.5 m; the wall is moved out by as much. The low yard before the bars at
z -8215 is left out: the wall runs straight past it. Taken to belong to the promenade opened in
1995, and so to have been there in 2005; no source for the single parts was looked up.

The slabs and the pillar on the lawn east of the northern promenade, about (-6614, -8710), are no part of the bank: in the aerial picture they
are a long line with a half circle of stones and a mast, like a sundial. The world has them as grey houses of the state's building data.

## The old harbour behind the promenade

| What | Where from | In the game |
|---|---|---|
| Outline, level of water and quay | map, surveyed ground, aerial picture | `old-harbour.json`; the ground had soft slopes there, the walls are upright now |
| An old eel fishing boat | lay there from 1996 to 2024 (ddorf-aktuell.de), so in 2005 as well | yes, in the shape of its kind; its name "Trina", measures and colours are invented |
| Steps to the water, ladders, rings, railing, benches, lamps | invented | yes |

## Landing stages

Stages for the white ships are data of the ships (`ships/fleet.json`); the bank has the gap in the railing, mooring piles and a ticket hut for them.
"Rathausufer" (-6788, -8147) and "Tonhalle" (-6656, -8800) lie near gangways of the map; names, exact places, piles and huts are invented and
no tour calls there. The map's own gangways lay half in the water and are taken out along the whole quay, up to 34 m from its edge.

## From the lower quay to the knee bridge

The path at the water along the former steelworks offices, from the end of the lower quay to (-7073, -7627).

| What | Where from | In the game |
|---|---|---|
| Path, quay wall, stone bank before the bridge | aerial picture, surveyed ground | `mannesmann-bank.json`, `mannesmann-bank-south.json`, `bank-at-the-bridge.json` |
| Wall between promenade and lawn | map (w418146995), heights of the slab over the tunnel | `mannesmann-wall.json`, from the end of the river wall at z -7860 to z -7762: farther south lawn and promenade are level |
| Railing, benches, bins, lamps | invented | yes |

## Parliament, tower and harbour mouth

From the half round at the knee bridge (-7090, -7625) to (-7652, -7424).

| What | Where from | In the game |
|---|---|---|
| Upright river wall with loose stones at its foot | aerial picture, surveyed ground (the ground has a soft slope there) | `parliament-bank.json`, `tower-bank.json`, `tower-bank-west.json` |
| Reddish promenade on the wall, its width | aerial picture | yes; its pattern is invented |
| Half round end with steps down to the path under the bridge | map (steps w126010937), aerial picture | `head`; the map's steps run in a curve, ours are straight |
| Railing, benches, bins, lamps | invented | yes |

## Marina and old trade harbour

| What | Where from | In the game |
|---|---|---|
| Upright quay walls on both sides of the marina and along the Zollhof, to (-8104, -7040) | aerial picture, surveyed ground | `marina-*.json`, `trade-harbour*.json` |
| Low quay before the bank with the trees, east of (-7527, -7348) | surveyed ground | `marina-south.json` |
| Rails and cranes on the quay | the harbour opened in 1896 with an 850 m quay wall, double tracks and many cranes; cranes, tracks and quay walls are said to be listed (kuladig.de; a page of 1904 at the digital library of Paderborn university; geocaching.com) | one track and three cranes; number, shape and places are invented |
| Bollards, rings, ladders, railing, setts | invented | yes |
| Gap in the railing at the footbridge | map | `gates` |

| Point between river and harbour: loose stones on the slope, kerb and railing | stones: aerial picture, slope: surveyed ground | `harbour-point.json`; kerb and railing are invented |
| Six floating piers of the marina | aerial picture; the marina has been in this basin since 1987 (the-duesseldorfer.de) | `marina-pontoons.json`; they rise and fall with the river; fingers, boats, gangways and gates are invented |
| Gangway at the point | the map has one there (w108951137) that stands still | ours, which turns at the shore and rides with the pontoon |

At low water the stones of all quays go on below the lowest level of the river (3.6 m under the surveyed one), and the bed lies just under
them (`low-water.ts`): the survey of the bed has only a point every ten metres. How far down the real stones reach is not known. Under the gangway at the point they lie lower,
so that it rides over them; the ones that hide the shore there at the usual level sink with it.

Not ours: the peninsula with its stone slope and the houses.

## North of the bridge at the concert hall

| What | Where from | In the game |
|---|---|---|
| Path before the car park, stone bank | aerial picture, surveyed ground | `north-bank.json`, `north-bank-south.json`, from z -9150 to the bridge |
| Railing, benches, bins, lamps | invented | yes |

Our bank ends in the south at the end of the trade harbour (-8104, -7040) and in the north at (-6623, -9150).

## House fronts at the river

The houses stay as the world has them. `src/world/riverside/fronts/` lays a dressing before their walls, one mesh for each group of neighbours,
seen as far as the houses show their own windows. It reads where windows, doors and balconies are from the loaded houses, so that it fits every
version of the world.

| What | Where from | In the game |
|---|---|---|
| Which walls look at the bank, their length, foot, top, colour | state building data and heights, by `tools/riverside/fronts.py` | `fronts.json` |
| Style of each wall | guessed from the windows the world gives the house | `style`: `stucco` (about 1870 to 1910), `plain` (post-war), `office`, `cottage`, `brick` (the former hospital north of the church, about 1900) |
| Chapel north of the church | the world has only plaster and house windows there; a survey of the town's buildings of 1919 describes the church of the Carmelite nuns as plain brick with trim of light sandstone (digital library of Paderborn university); that this chapel is that church is our reading of the map's name | `chapel`: brick, pilasters, tall windows with round heads; their number and shape are invented |
| Plinths, cornices, little roofs over windows, dressed corners, frames, coloured fields at the staircases, roof slabs, doorways, lamps, flower rails | invented, usual for houses of that time on the Rhine | yes |
| Former office house of the pipe works | by Peter Behrens, 1911 to 1912, front of tufa, narrow axes in a row (structurae.net; Deutsche Digitale Bibliothek) | `tufa`: blocks, rough foot, piers; their number and the cornice are invented, the storeys are the world's |
| House of the provincial government and the villa beside it | by Hermann vom Endt, 1909 to 1911 (wikipedia.org), classical taste | `palace`: courses, pilasters, cornice on brackets, all invented |
| Theatre under the bridge | opened 1997, a cube of glass (visitduesseldorf.de) | `theatre`: panes, steel, posters invented; no name on it |
| Warehouses in the harbour | one listed warehouse of 1898/99 in Kaistraße (heinze.de); which others are of brick is guessed from the reddish colour of their walls in the aerial picture | `loft`: brick, iron plates, stone over the windows |
| Offices in the harbour, broadcasting house | that house is of 1991, others of the 1990s and up to 2000 (kuladig.de, structurae.net); the year of each single house was not found | `glass`: panels, fins, blades against the sun, all invented |
| Windows of ours | where the world has none on a long wall | in line with its storeys |
| Businesses on the ground floor | that there is one, and of what kind: map (of today, not of 2005) | names, boards, awnings invented, through `names.ts` |
| Great door of the office house beside the casemates | invented | `portal` |

All of this was read in the texts of a web search; the pages themselves were not opened. Not dressed: high-rise, parliament, tower, church and the
three leaning houses at the Zollhof (models of their own), houses on the peninsula, the restaurant on the bridge in the harbour, a building site of
2026 beside the tufa house, and one house whose year is not known.

## Over the road tunnel

Promenade, wide steps and round wall lie over the upper tube of the road tunnel or touch it. `src/world/riverside/tube.ts` reads its ceiling
from the solids of the tile, and every wall, floor and drawn piece of a stretch is cut off there; the ground beside a tube is never raised.
`tests/unit/bank-over-tunnel.test.ts` checks the whole length with the tube as measured in the world (`tunnel-under-bank.json`).

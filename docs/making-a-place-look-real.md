# Making a place look real: what we learned in Benrath

For whoever brings a new town or a new quarter into the game and wants it to look like the place, not only to stand where the map says. Everything here comes from a few days of work on four tiles around Schloss Benrath with coding agents on one Mac. Numbers are what we measured there; treat them as a starting point and correct this page with what you find.

How to get a region running at all is in [new-region.md](new-region.md). How to direct agents is in [working-with-agents.md](working-with-agents.md). This page is about the look.

## The short version

1. **Clean before exact.** Exact data gives an untidy town. Where the data frays, build what a planner would have built there.
2. **A town is made of types, not single cases.** Kerb, hedge on the plot line, parking bay, traffic island, plinth, down pipe: get the recurring parts right and most streets are right.
3. **Look at the real place, describe it in words, compare, write a rule.** Six such comparisons gave about sixty rules. Forty-two design papers before them gave none.
4. **Form in code or Blender, pictures only for fine grain.** Real form takes light and shade by itself.
5. **Polish the places you show.** A few places that hold up from every angle are worth more than a whole town at half quality.
6. **One fault, one issue, one builder, one small pull request.** Large collective jobs deliver nothing for hours.

## 1. Clean before exact

- The ground comes from a height grid with 2 m between points. Its small errors become wavy pavements and yards that look like hills. Flatten each plot or connected surface to a plane through its border; the street side leads. Keep real features (ramps, banks, walls).
- Water needs a level of its own. The palace moat was level at 0.4 % of 824 cross-sections before the fix and at 98.1 % after. One level per pond, set by hand or by rule.
- Ground kinds from raster data give patches with bays, tongues and rings. A side street looked about 9 m wide where the real one has about 5.5 m.
- Curves keep every corner of the map line unless you fit one smooth curve through the points; kerbs, lane lines and pavements must follow the same curve.
- Five questions at every spot: What is the place for? Level or sloped? Texture or calm surface? Does it fit its neighbour? If unsure, the simpler choice.

## 2. Types, not single cases

What was missing was seldom a building. It was the ordinary parts:

- kerb of long stones, lowered at drives; hedge on the plot line; hoops at a green strip; parking bays; plinth, window sill, parapet, down pipe; switch boxes at house walls; bottle banks
- a traffic island is a type: drop shape, kerb all round, a paved rim, ground cover. In the data it is "some paving and some grass"
- parked cars stand in one line with half a metre between them. Order is a feature no data source delivers
- every house door has a path to the street, every garage a drive
- trees in a town never stand in asphalt or slabs; they stand in a pit or a strip
- evergreen hedges and conifers carry the street in winter

**Details go where a reason puts them.** An agent in the role of an architect (or arborist, road engineer, landscape planner) first writes a short draft: what stands where and why (guide strips at the platform edge, a bin where people wait, a sign where a rule begins). Only then a builder builds it. Things placed by a reason look right; things placed by chance look scattered. For small disorder (bins never stand quite straight) use a random value per item within a narrow range, not random places.

## 3. A rule book for what may meet what

Faults that the eye finds first are combinations: lawn that bends into water, an asphalt rectangle across slabs, three greens in one picture. We wrote one rule book and made it binding for every builder. Its shape is worth copying:

- **Which ground may meet which, and with what edge** (kerb, edging stone, a row of setts, a cut lawn edge, a wall, never). As a table.
- **Smallest piece:** no piece of ground under about 4 m² or narrower than 0.5 m; it joins the neighbour with the longest shared border. One surface owns every patch.
- **At most three ground kinds** in any 10 m circle. One footway has one paving between two junctions; one plot has one drive paving.
- **Colour families** with ranges measured in the finished noon picture, not in the source: lawn, hedge, asphalt, slabs, kerb, gravel, stone, plaster, brick, roofs. Long and short grass in one picture have one colour. A house row takes one roof family and at most two plasters.
- **What may stand where, and how things end:** a railing runs through or ends at a post; a wall ends in a pier; a path ends at something.

Every rule can be answered with a number or with yes or no, so an agent can check it.

## 4. Look at the real place

The method that gave most rules:

1. Look at the real spot (go there, own photos, freely licensed photos).
2. Describe it in words, element by element, detailed enough that somebody could draw it.
3. Take the same spot in the game from the same angle.
4. Compare in three columns: real, game, rule. The rule is for all places of that kind, not a copy of one place.

Limits we kept: street pictures of map services are looked at only, never stored, never put into the repository, an issue or a pull request, and never used as a texture. Freely licensed photos are kept outside git with their source and licence. Shop types yes ("restaurant"), brands and logos no.

A description is good enough when an image generator can make the scene recognisable from it. Such generated pictures (a few cents each) are useful as a target look for a builder. They must never decide the design of a real building: the palace follows photos and map data.

## 5. Form first, pictures for grain

- Models written as scripts and run by Blender without a window were the largest step in quality: trees (seven species, several shapes each, three sizes), bins, signs with backs and clamps, traffic lights, trams, a statue. Nobody models by hand, nothing is downloaded, everything can be made again and lies in the repository as text.
- Generated pictures worked as leaves, bark and target look. As house fronts they turned houses violet, and generated faces came with worse hair.
- The ground uses all 16 texture slots of the graphics card. A new ground kind has to be computed, not painted.
- Trees in a town are often slim; the broad, leaning and twin-stemmed ones belong in parks and woods. Neighbours in a row should not have the same shape.
- The machine builds the right form faster than the right irregularity: bark without relief, leaves as flat cards, stone without wear are what the eye finds first.

## 6. The eye beats the measurement

- Two hours of a person playing found more than every test: white bus wheels, fence stubs without a connection, hair like a cap. Almost none of it had shown in a test or report.
- "Measured good, seen bad" happens: shadows drawn to 14 m with unchanged program count were still judged not good.
- Take pictures at fixed places and angles, before and after, same weather, same date and hour. Set the date in the game: with the game clock off you get winter light. Check that the scene has finished loading before you trust a frame; under load, half-loaded frames look like faults.
- For show pictures the view distance may be raised; say so in the caption, players do not get it.
- Beauty has a price, state it in every pull request: frame time at the same spot on and off, draw calls, load time, file size. All improvements together cost 2 to 4 ms a frame at three of four spots; trees alone about 2 ms and 54 MB.

## 7. The working loop that held

1. Find one fault (in a picture of a fixed place).
2. Look into the open issues and pull requests; open an issue that says who, which branch, which files.
3. One builder, one worktree, a pass test written before it builds.
4. The integrator looks at the diff and the before/after pictures itself. What is not better stays local with a note.
5. A small pull request from fresh main, behind a switch if it can change the look for players.
6. One integrator merges everything into a preview that a person plays.

What went wrong, so you can skip it:

- Twenty agents with browsers at once: load 30 to 80, a 90-minute job took four hours, tests timed out and reported faults that were none. Four to seven builders on one laptop, one browser each, own Vite cache each, never the full test suite by a builder.
- A clean merge is no proof (see working-with-agents.md). Run typecheck by exit code and the near tests on the merged tree.
- Agents estimate their own duration without looking at the machine's load. Report what exists, not what is planned.
- Every report says what was seen, what was measured, what was only read in code and what was not checked. Without that nobody trusts a report for long.
- The most effective rules were one-liners from a person: "clean before exact", "code before pictures", "less real but coherent", "what would fit best here?".

## 8. Lessons belong in the repository

A lesson that stays in an agent's notes is lost when its session ends. Each pull request that taught something adds it where the next person looks:

- how a part works and what to watch: its page in `docs/dev/`
- a rule for all places of a kind: this page, or the rule book once it is in the repository
- a fault of the data or the bake: an issue with the label `area: world`

## For a new region: the order we would take again

1. Get the region running ([new-region.md](new-region.md)).
2. Choose three to five places people know and will judge you by. Collect own or freely licensed photos of them.
3. Fix the ground first (levels, one owner per patch, kerbs, curves), then green (lawn, hedges, trees), then house fronts, then street furniture, then light and sky. Each later step looks wrong on a ground that is wrong.
4. Write the colour families of your town early (its brick, its plaster, its roof tiles, its paint on railings). Düsseldorf's ranges will be wrong elsewhere.
5. Build the local things as models: the stop sign of your operator, your bins, your lamps, your tram.
6. Let somebody who lives there walk through it. They will find in ten minutes what no map knows.

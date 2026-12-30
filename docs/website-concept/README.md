# Website concept (draft)

A rough concept for a new landing page: one static file, `index.html`, with its pictures in `img/` and the map in `karte/`. Open the file in a browser; nothing has to be built to look at it and nothing is sent anywhere. `preview.jpg` shows the whole page.

![The whole page](preview.jpg)

## What it is

- Core message: unlike other open worlds, this one is open source, built by the people who live there.
- `index.html`, in this order: stage with a typed headline that changes between two lines, graphics and gameplay, waiting list (links to the existing sign-in on rheinewelt.de), community, activities as tiles, what makes it different, seasons (slider), the map with the missing regions as a call to help, only in Düsseldorf, why we build it, "Bekannt aus" with press pictures to download, events and traditions, news from the workshop, sponsors. A "Entwicklung unterstützen" button stays in the corner.
- `sponsoren.html`: a sub-page on why to become a sponsor.
- Text is German and short on purpose. Numbers and several texts are placeholders.

## Pictures

Pictures of places are taken in the game on a local preview branch (state of 28 December 2026) and will be replaced one by one as places get cleaner. The `event-*.jpg` pictures are the ones of the current rheinewelt.de page.

## Pictures added on 28 December (second batch)

| New file | Replaces / is for |
|---|---|
| `img/gleise-sommer.jpg` | `gleise.jpg` (tile "Jede Straße"): the tracks in summer |
| `img/silberpfeil.jpg` | tile "Der Silberpfeil": the tram itself |
| `img/schloss-augenhoehe.jpg` | `schloss-treppe.jpg` (tile "Schloss Benrath"): the palace at eye level |
| `img/karte-benrath.jpg`, `img/karte-benrath-weit.jpg` | the map section: the real game map (key M), near and wide |
| `img/a59.jpg` | new: the A59 before junction Düsseldorf-Süd with its advance sign (work in progress, local branch) |
| `clips/clip-schloss.mp4`, `clips/clip-strasse.mp4` | 7 s each, 1280x720, no sound: palace across the pond, a street with traffic; meant as moving background behind the headline or a tile |

## Pictures changed on 30 December

Taken in the game's photo mode from 28 to 30 December, looked at in full size (3840 x 2160) before they went in.
Pictures that show the game carry its mini map at the lower left. The photo mode leaves the display out, so the map comes
from a picture of the running game with the same camera and is laid over the photo.

| File | Where |
|---|---|
| `img/schloss-weiher-abend.jpg` | stage, no map: the headline stands there |
| `img/schloss-abend-karte.jpg` | press |
| `img/schloss-weiher-mittag.jpg` | tile "Schloss Benrath", press; with map |
| `img/bahn-karte.jpg` | tile "Echter Verkehr", press; with map |
| `img/regen-nacht.jpg` | tile "Großartige Grafik", press; with map, 3:2 |
| `img/strasse-benrath.jpg` | tile "Jede Straße", press; with map |
| `img/marktplatz-nacht.jpg`, `img/regen-bus.jpg`, `img/jan-wellem-karte.jpg`, `img/altstadt-karte.jpg` | press; with map |
| `img/bahn-benrath.jpg`, `img/jan-wellem.jpg`, `img/altstadt-rhein.jpg` | upright tiles "Nur in Düsseldorf", no map: the crop would cut it |

A tile with a map has the class `mk`: the picture stands still, sits at the lower left, and the caption starts beside the map (on a phone every caption stands below its picture).

## The map

The map section shows the real map of the game: drag, zoom, symbols that say what they are. Bring it up to date with

```
pnpm world:get --full     # once per world version: the whole city, about 8 GB
pnpm website:map          # some seconds; writes karte/karte-daten.js and karte/karte.js
```

Then put `karte/` online with the page. Only colours or symbols of the game have changed: `pnpm website:map --page` writes the program alone and needs no world. The same input gives the same files, so `git status` shows whether anything changed.

The map has a street search (box at the top left): it knows every street name of the loaded world, not house numbers; a number typed after the name is ignored. Names and positions are written by the same command, nothing is asked from an outside service.

- **Nothing is copied by hand.** Ground, colours, symbols and names come from `src/ui/map/`, the kinds of streets and areas from its `fromTiles`, races, dealers, garage and jumps from the game's lists, district names from the region. `tests/unit/website-map.test.ts` fails when the symbols of the game are no longer those of `karte.js`.
- **Businesses** show what the game map shows: their kind, or a name the game invented (`src/core/names.ts`).
- **Explored** is every tile of the baked world; everything else is hatched. A new world version with more tiles opens up more of the map by itself.
- **Left out** to stay under 3 MB: footpaths, houses under 22 m, corners under 1.5 m, jobs (taxi, delivery, rescue), and what the game puts on the map only while playing. The numbers stand at the top of `tools/website-map/collect.ts`; the command fails above 3 MB.
- **In another page:** an element with `data-spielkarte`, a size of its own and a picture inside, and the two scripts with `defer`. The picture stays where the map cannot run.
- The plain mouse wheel and one finger up or down scroll the page; Ctrl or ⌘ with the wheel, a pinch, a double click and the buttons zoom.

## Open

- "Bekannt aus" is a list, one line per article: name of the paper as plain text, headline as the link, date. No logos, and a quote only from an article somebody has read. A new article is one more `<li>`. The line that the press pictures are free to use with the credit "RheineWelt" needs the owners' yes.
- "Sponsoren" shows ideas as tiles without pictures or brands: how a real company could appear in the city. The line about the number of players and the line on how the money is used are drafts for the owners to confirm.
- The trailer button has no film behind it yet.

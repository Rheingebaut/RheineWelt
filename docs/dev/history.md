# History boards (switch `historyBoards`)

`src/game/history/`. Slabs at places where something happened: on foot the action key opens a card, the phone keeps what was read. Texts and positions are the region's: `content/history/boards/<id>.json`, titles in `content/history/awards.json`.

| File | What |
|---|---|
| `rules.ts` | found, read, titles, faults in a content file; pure, tested in `tests/unit/history.test.ts` |
| `boards.ts` | reads the region's files |
| `stele.ts` | the slab; one picture with all faces, one material |
| `zone.ts` | quiet zones round the remembrance places (switch `quietPlaces`) |
| `card.ts` | the reading card: the game's list menu with one row, in its own style |
| `index.ts` | comes and goes with the player, action key, marks, the list in the phone |

## A board

| Field | Meaning |
|---|---|
| `id` | file name; stays for good, saved games hold it |
| `title`, `when` | heading, and the year or years |
| `x`, `z`, `to` | position, and the compass direction the face looks |
| `text` | paragraphs in German, 60 to 120 words together |
| `sources` | at least one, shown on the card |
| `review` | `draft` until a person has checked text and sources; an internal mark, neither card nor slab shows it |
| `quiet` | place of persecution or remembrance: darker board, counts for no title and no money |
| `zone` | quiet boards only: radius of the quiet zone in metres, 5 when not given |
| `waits` | why it does not stand yet; it is neither placed nor counted |
| `picture` | optional: `file` (JPEG in `content/history/pictures/`, long side at most 1200 px, no metadata), `caption` (German, with the year), `credit` (author or holder, and licence) |
| `more` | optional: `label` and `url` of the institution's own page on this place (https; the city, the Erinnerungsort Alter Schlachthof, the Landtag, KuLaDig or LVR); shown as a row on the card that opens a new tab |
| `links` | optional: sources the reader can open, each `label` and `url` (same sites as `more`, and the NS-Gedenkstätten NRW and the Gedenkbuch Düsseldorf); each is a small line at the foot of the card; three at most, the label is the name of the institution |

Pictures: only public domain, CC0 or CC BY, checked on the file's own page, never guessed from its age; one line each in `CREDITS.md`. They show buildings and places: no victim or private person one could recognise, no dead, no humiliation, no swastika or other Nazi symbol. A controller cannot open a tab in every browser, so the card shows the address as text too.

A new source gets a line in `CREDITS.md` first. Take facts only, never sentences.

## Rules

- A person is named only if a public memorial, the city or the memorial institution names them publicly, and nothing is said about them beyond what those public sources say. No lists of victims and no private persons from archives; a perpetrator is named soberly, with his record, never as a hero.
- Texts: plain German a 15-year-old reads, exact years, no pathos. Say who did it. Say what is unknown or where sources differ.
- A company that used forced labour or ran a camp is named by its real historical name, as plain text without a logo, where at least two sources back the link: an exception to the invented-names rule (`src/core/names.ts`) for these historical texts only.
- The slab in the street shows whole sentences only, in smaller letters where that makes the text fit, else with the line „Weiterlesen: E“; the card shows all.
- A board counts as read when its card is closed. There is no least time and no quiz.
- No card opens while the police chase the player or from a vehicle.
- A board is found, and on the map, from 35 m on.
- Titles are paid once each; the ids of those given are in the save section `history`, so boards added later pay nothing twice. A title with `at` above the number of boards cannot be reached yet.

`tests/unit/history.test.ts` also checks that every board stands clear of houses, roads and tracks, where a world with that place is linked. `tests/play/history.spec.ts` walks to a board, reads it and finds it in the phone.

## Quiet zones (switch `quietPlaces`)

Remembrance places are not to be misused. Within `zone` metres of a `quiet` board: no jump counts, nitro only fills by itself (no reward for drifting or close passes), no doorbell prank, no pick-up lies there, and the player's radio and horn are silent until he leaves. Traffic, damage, police and costs stay as they are. The slab is a fixed obstacle and cannot be knocked over. Race courses, jump places and job places must lie outside: `tests/unit/history-zones.test.ts` lists those that do not.


# Two feasts in Benrath: what is known and what is invented

Read on 26 December 2026. Pictures and descriptions were used for looking only; nothing was copied. No names of private
persons are in the game or in this file.

## St Martin's procession (`content/feasts/martin.json`, event `martinszug-paulsmuehle`)

| In the game | Known from |
|---|---|
| It starts at the memorial stone in Schimmelpfennigstraße, at (1382.5, −966.8) | OpenStreetMap (ODbL), node of type `memorial=stone`, "Schimmelpfennigstein"; the city's catalogue of art in public places (emuseum.duesseldorf.de/objects/1059990): a boulder of 1982, Schimmelpfennigstraße 7 |
| There is a procession in the Paulsmühle at all | The quarter has had one since 1896 (kg-einsiedelstrasse.de, "Sonstiges"); it starts at the primary school in Einsiedelstraße in the late afternoon, early to mid November |
| The cloak is shared before the palace, and children get a pastry figure | So it is at the procession of Benrath's centre, on the terrace of the palace (stadt-kultur-familie.de) |
| Streets | OpenStreetMap |

Invented: that the procession of the Paulsmühle walks all the way to the palace; its way; the day (always 10 November) and
the hour; the uniform of the band; the fire, the beggar and his place; everybody who takes part. No source gives the
inscription of the stone, so it carries none.

Details taken from looking at free photographs of such evenings (Openverse, search words "Martinszug", "Martinsfeuer"):
paper tubes with dabs of paint as the commonest lantern, knitted caps, scarves and mittens, helpers in safety vests, a
tall fire with a column of sparks. Torches, prams, the rope round the fire, the water buckets and the table with pastry
are likely at such an evening, but not taken from a source about this one.

Only in still pictures, never while playing (`src/game/events/feasts/photo.ts`, called by hand): the light of every lantern
on faces and ground, the tall fire with sparks and smoke, breath in the cold, fallen leaves, and what stands round the fire.

### Playing it

E at the stone (all year) offers the day through the calendar. On the evening E at the stone or beside the horse puts the player
in the saddle: W and S set the pace, the children fall behind when he hurries, E leaves the rest of the way out, R gets off.
Before the palace one stroke on the seam halves the cloak, the beggar comes and gets his half; then there are dough men on the table by
the fire. Whoever only watches sees the same: the procession then goes by the clock and the rider shares the cloak by himself.

### Tunes (`content/feasts/tunes.json`)

Only the tunes are used, no words. Second voice, chords, drums and the sound itself are our own, made in code (`src/game/events/feasts/band.ts`).

| Tune | Age and author | Notes read from |
|---|---|---|
| Ich geh mit meiner Laterne | traditional; its first lines are in a Viennese quodlibet of 1818 (de.wikipedia.org, citing liederlexikon.de) | the score in the same article |
| Laterne, Laterne, Sonne, Mond und Sterne | traditional; marked as public domain by the Choral Public Domain Library (cpdl.org) | the score in de.wikibooks.org, "Gitarre: Melodiepicking" |
| Sankt Martin ritt durch Schnee und Wind | author unknown, Rhineland, "around 1900" (song sheet of the archdiocese of Cologne); "traditional, Lower Rhine" (liederkiste.com) | the song sheet of liederkiste.com |

For the third no source states outright that it is in the public domain; that follows from its age and the unknown author. Left out
because it is protected: "Durch die Straßen auf und nieder".

## Marksmen's fair (`content/feasts/fair.json`, event `schuetzenfest-benrath`)

| In the game | Known from |
|---|---|
| First Sunday in July, parade to the palace in the afternoon | Booklet and dates of the marksmen's brotherhood of Benrath for 2025 |
| Pieces of the bird in this order: head, right wing, left wing, tail, then the body, which makes the king | the same booklet |
| Hats and gloves, trousers of one colour per company | the same booklet |
| The parade uses Cäcilienstraße, Börchemstraße and Benrather Schloßallee | the same booklet; there it begins in Bayreuther Straße and goes on through Görresstraße, Benrodestraße and Sophienstraße |
| Streets | OpenStreetMap (ODbL) |

Invented: the shortened way; the pole with the bird, the stalls and the carousel before the palace, and that all of it is on the day
of the parade (in truth the bird is shot a week earlier at a shooting stand); the king and his queen in a coach; the names of those who
shoot along; colours of the companies and their flags, which carry no emblem; both marches (`content/feasts/marches.json`), written
for the game. The sources are of 2025; none for 2005 was found.

Playing it: E at the sign beside the rifle (all year) offers the day through the calendar. On the day E at the rifle begins the bird shoot:
in turn with three others, holding one's breath steadies the sight, the flag beside the pole shows the wind. Whoever brings the body down is king.
As king one gets into the coach, waves with the space bar and rides to the palace; E leaves the rest of the way out.

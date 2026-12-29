# Who the player plays

A woman, a man or a non-binary person: three equal choices (switch `chooseFigure`). Same speed, movements, collision and rules for all.

| File | What |
|---|---|
| `src/avatar/choice.ts` | The three, their German words and their figures of the people pack; the choice of now; the order by chance |
| `src/avatar/words.ts` | Forms of words that depend on the choice |
| `src/avatar/page.ts` | The three cards, a page of the menus (`menu.md`) |
| `src/avatar/index.ts` | Saved game (section `avatar`), change of the figure |
| `tools/assets/people/compose.py` | Makes `player_alex` from two figures of the pack |
| `tools/assets/people/portraits.mjs` | Draws the pictures on the cards |

- **When it is asked:** new game: before it starts. Saved game without a choice: once, under "Weiterfahren"; the rest of the save stays. Later: Pause, Einstellungen, Figur.
- **No default:** the order of the cards is by chance at every start, and nobody is marked. `__game.start()` skips the screen; then the figure of old is used and texts take the neutral form.
- **The figure** changes in place (`Figure.become`): whoever holds the player's `root` keeps it, also on a bicycle or in the coach of the fair. A new body for the player is made with `models.person('player', …)`, never with the name of a figure.
- **Texts** say "du" and avoid words with a gender. Where one is wanted: `{Mädche|Jung|Kind}` in content, in the order woman, man, everybody else, sent through `worded()` where it is shown. The third form has to be a word people say. `tests/unit/avatar/texts.test.ts` finds nouns nobody has thought about; it knows a list of words, so it does not find everything.
- The story takes the player to be sixteen (the pubs say so), hence three young figures.

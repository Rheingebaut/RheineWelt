// The player's own figure (switch `chooseFigure`, docs/dev/avatar.md): takes the choice from the saved game, changes the figure
// wherever it stands when another is picked, and keeps the choice in the save.
import { dataUrl } from '../core/base';
import type { Events } from '../core/events';
import type { Models } from '../core/models';
import type { SaveService } from '../core/save';
import { AVATARS, avatar, avatarFigure, cleanAvatar, setAvatar } from './choice';

/** Before the player is made: he gets his figure from the choice. Registered after main.ts has cleared the save of a fresh start. */
export function createAvatar(c: { events: Events; save: SaveService; models: Models }): void {
  const keep = (): void => {
    const who = avatar();
    if (who) c.save.set('avatar', { who });
  };
  setAvatar(cleanAvatar(c.save.get('avatar')));
  let started = false;
  c.events.on('avatar.set', ({ who }) => {
    setAvatar(who);
    c.models.dressPlayer(avatarFigure());
    if (started) keep();
  });
  c.events.on('game.start', () => {
    started = true;
    keep();
  });
}

/** Has the files of all three on this computer before one is picked, so that nobody waits for a body. */
export function fetchFigures(models: Pick<Models, 'figures'>): void {
  for (const { figure } of Object.values(AVATARS)) {
    const info = models.figures.list().find((f) => f.id === figure);
    if (info) for (const file of [info.lod.near.file, info.lod.far.file, info.clips]) void fetch(dataUrl(`/models/people/${file}`)).then((r) => r.blob()).catch(() => {}); // asked for again when it is needed
  }
}

// A part that is switched off saves nothing, and the save is written as a whole: what the part had saved before would be gone
// with the first write (the career's level, the date, a car that only a switch brings). This keeps it and puts it back.
import type { StreetSave } from './index';

interface Known {
  /** A vehicle the game has today. */
  owns(kind: string): boolean;
  race(id: string): boolean;
}

const pick = <T>(all: Record<string, T> | undefined, want: (key: string) => boolean): Record<string, T> => Object.fromEntries(Object.entries(all ?? {}).filter(([key]) => want(key)));

export class Aside {
  private kept: Partial<StreetSave> = {};

  /** From the save that is being read. */
  take(s: Partial<StreetSave>, known: Known): void {
    const { calendar, shift, career, stevie, streich, camp } = s;
    const owned = (Array.isArray(s.owned) ? s.owned : []).filter((kind) => typeof kind === 'string' && !known.owns(kind));
    this.kept = {
      ...Object.fromEntries(Object.entries({ calendar, shift, career, stevie, streich, camp }).filter(([, v]) => v !== undefined)),
      owned,
      tune: pick(s.tune, (kind) => owned.includes(kind)),
      races: pick(s.races, (id) => !known.race(id.split('@')[0]!)),
    };
  }

  /** What the parts that are on save now, laid over it. */
  over(now: StreetSave): StreetSave {
    const { owned = [], tune, races, shift, ...parts } = this.kept;
    const water = (this.kept.camp as { water?: unknown } | undefined)?.water;
    return {
      ...parts,
      // the clock leaves its shift out when it is 0: the old one counts only while there is no clock
      ...(now.calendar === undefined && shift !== undefined && { shift }),
      ...now,
      owned: [...now.owned, ...owned],
      tune: { ...tune, ...now.tune },
      races: { ...races, ...now.races },
      ...(now.camp && { camp: { ...(water !== undefined && { water }), ...now.camp } as StreetSave['camp'] }),
    };
  }
}

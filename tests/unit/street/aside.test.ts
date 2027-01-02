// A saved game that is played with a part switched off keeps what that part had saved (src/game/street/aside.ts).
import { describe, expect, it } from 'vitest';
import { Aside } from '../../../src/game/street/aside';
import type { StreetSave } from '../../../src/game/street';

const known = { owns: (k: string) => k !== 'new_car', race: (id: string) => id !== 'a46' };
const full = {
  owned: ['estate', 'new_car'], health: {}, guided: true,
  races: { ring: { wins: 2, best: 60 }, a46: { wins: 1, best: 90 }, 'a46@2': { wins: 1, best: 80 } },
  tune: { estate: { engine: 1 }, new_car: { engine: 3 } },
  calendar: 5000, shift: 40, career: { level: 3, sms: ['x'] }, stevie: { last: 2 }, streich: { best: 4 }, camp: { site: 'see', nights: 2, water: { album: { hecht: 1 } } },
} as unknown as StreetSave;
/** What the game writes with career, clock, camping, new cars and motorway races off. */
const lean = { owned: ['estate'], health: {}, guided: true, races: { ring: { wins: 3, best: 55 } }, tune: { estate: { engine: 2 } } } as unknown as StreetSave;

describe('parts that are off', () => {
  it('their level, date, tent, cars and records survive the next write', () => {
    const a = new Aside();
    a.take(full, known);
    const saved = a.over(lean);
    expect(saved).toMatchObject({ calendar: 5000, shift: 40, career: { level: 3 }, stevie: { last: 2 }, streich: { best: 4 }, camp: { site: 'see' }, owned: ['estate', 'new_car'] });
    expect(saved.races).toEqual({ ...full.races, ring: { wins: 3, best: 55 } });
    expect(saved.tune).toEqual({ estate: { engine: 2 }, new_car: { engine: 3 } });
  });
  it('parts that are on write over it, and a tent that was packed up does not come back', () => {
    const a = new Aside();
    a.take(full, known);
    const saved = a.over({ ...lean, calendar: 6000, career: { level: 4 }, camp: { nights: 3 } } as unknown as StreetSave);
    expect(saved).toMatchObject({ calendar: 6000, career: { level: 4 }, camp: { nights: 3, water: { album: { hecht: 1 } } } });
    expect(saved.camp).not.toHaveProperty('site');
    expect(saved).not.toHaveProperty('shift');
  });
  it('a new game keeps nothing of the old one', () => {
    const a = new Aside();
    a.take(full, known);
    a.take({}, known);
    expect(a.over(lean)).toEqual(lean);
  });
});

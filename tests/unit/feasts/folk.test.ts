import { describe, expect, it } from 'vitest';
import { CLOTHES } from '../../../src/game/events/feasts/clothes';
import { onlookers, OWN, ranks } from '../../../src/game/events/feasts/folk';
import { wrongMoments } from '../../../src/game/events/shared/crowd/moves';
import { SHOULDER, swordHand } from '../../../src/game/events/feasts/saint';

describe('the people of the St Martin procession', () => {
  it('never raise a stiff arm in their own movements', () => {
    for (const [name, move] of Object.entries(OWN.moves!)) expect(wrongMoments(move), name).toEqual([]);
  });
  it('have clothes that can be sewn, and no costume asks for one that is not there', () => {
    for (const [name, make] of Object.entries(CLOTHES)) {
      const p = make().done().getAttribute('position');
      expect(p.count, name).toBeGreaterThan(0);
      expect(Array.from(p.array).every(Number.isFinite), name).toBe(true);
    }
    const known = new Set([...Object.keys(CLOTHES), 'trumpet', 'tuba', 'drumhip', 'sticks']);
    for (const [name, c] of Object.entries(OWN.costumes!)) for (const w of [...c.wear, ...(c.perhaps ?? [])]) expect(known.has(w), `${name}: ${w}`).toBe(true);
    for (const p of [...ranks(), ...onlookers(() => 0)]) expect(OWN.costumes).toHaveProperty(p.costume);
  });
  it('use only calm movements', () => {
    const calm = ['idle', 'walk', 'clap', 'drum', 'horn', 'lantern', 'lanternStand', 'pockets', 'film', 'push', 'pushStand'];
    for (const p of onlookers(() => 0)) expect(calm).toContain(p.move);
    for (const p of ranks()) expect(calm).toEqual(expect.arrayContaining([p.move, p.rest]));
  });
  it('keep the sword hand under the shoulder during the whole stroke', () => {
    for (let i = 0; i <= 100; i++) expect(swordHand(i / 100)[1]).toBeLessThan(SHOULDER - 0.2);
  });
});

import { describe, expect, it } from 'vitest';
import DEF from '../../../regions/de-0211-duesseldorf/content/feasts/martin.json';
import { march, type Marcher } from '../../../src/game/events/feasts/march';
import { Way } from '../../../src/game/events/feasts/way';
import type { Reveller } from '../../../src/game/events/shared/crowd';

const one = (more: Partial<Marcher> = {}): Marcher => ({ back: 0, side: 0, kind: 'a', costume: 'x', move: 'walk', rest: 'idle', chance: 0.25, ...more });
const north = new Way([0, 0, 0, -100]);
const go = (list: Marcher[], s: number, v: number, out: Reveller[] = []): Reveller[] => (march(north, list, s, v, () => 1.5, () => 0, out), out);

describe('the way of a procession', () => {
  it('has the head to the north when it goes north, and its right side in the east', () => {
    const at = north.spot(40, 2);
    expect([at.x, at.z]).toEqual([2, -40]);
    expect(at.heading).toBeCloseTo(0);
  });
  it('goes straight on before its start and after its end', () => {
    expect(north.point(-10).z).toBeCloseTo(10);
    expect(north.point(110).z).toBeCloseTo(-110);
  });
  it('runs from the street of the stone to the steps of the palace without a leap', () => {
    const way = new Way(DEF.way);
    expect(way.length).toBeGreaterThan(1500);
    expect(way.nearest(DEF.stone.x, DEF.stone.z).off).toBeLessThan(14);
    expect(way.nearest(DEF.stop[0]!, DEF.stop[1]!).off).toBeLessThan(0.5);
    for (let s = 0; s < way.length; s++) {
      const [a, b] = [way.spot(s), way.spot(s + 1)];
      expect(Math.hypot(b.x - a.x, b.z - a.z), `at ${s}`).toBeLessThan(1.6);
    }
  });
});

describe('marching', () => {
  it('moves the legs by the way walked, whatever the speed', () => {
    const [slow] = go([one()], 30.75, 0.5);
    const [fast] = go([one()], 30.75, 2);
    expect(slow!.chance).toBeCloseTo(fast!.chance);
    expect(slow!.pace).toBe(0);
    expect(slow!.chance).toBeCloseTo((30.75 / 1.5 + 0.25) % 1);
  });
  it('stands with its own chance when it stops', () => {
    const list = [one()];
    const out = go(list, 30, 1);
    go(list, 30, 0, out);
    expect(out[0]).toMatchObject({ move: 'idle', chance: 0.25 });
    expect(out[0]!.pace).toBeGreaterThan(0.5);
  });
  it('keeps a band in step, however its people differ', () => {
    const out = go([one({ step: 'band', chance: 0.1 }), one({ step: 'band', chance: 0.9, size: 1.1 })], 30, 1);
    expect(out[0]!.chance).toBe(out[1]!.chance);
  });
});

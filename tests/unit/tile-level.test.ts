// Which tiles come in light, and which light tile gets its details next.
import { describe, expect, it } from 'vitest';
import { FAST, NEAR, givesUp, isFast, levelOf, loadsFirst, nearest, nextToRaise, type Seen } from '../../src/world/tiles/level';
import type { Anchor, TileSpot } from '../../src/world/tiles/rules';

const tile = (i: number, j: number): TileSpot => ({ id: `${i}_${j}`, x0: i * 500, z0: j * 500 });
const at = (x: number, z: number, vx = 0, vz = 0): Anchor => ({ x, z, vx, vz });
const seen = (a: Anchor, fast = false): Seen => ({ who: [a], fast, near: NEAR.medium });
const none = new Set<string>();

describe('light and full tiles', () => {
  it('is fast from 85 km/h on and stays so down to 70', () => {
    const kmh = (v: number, was: boolean): boolean => isFast(v / 3.6, was);
    expect([kmh(84, false), kmh(86, false), kmh(75, true), kmh(69, true), kmh(75, false)]).toEqual([false, true, true, false, false]);
    expect(FAST.until).toBeLessThan(FAST.from);
  });

  it('takes every tile light at speed, also the one under the car', () => {
    expect(levelOf(tile(0, 0), seen(at(250, 250, 0, -39), true))).toBe('light');
  });

  it('takes near tiles full and far ones light at a walk', () => {
    const s = seen(at(250, 250));
    expect(levelOf(tile(0, 0), s)).toBe('full');
    expect(levelOf(tile(1, 0), s)).toBe('light'); // 250 m away
    expect(levelOf(tile(1, 0), seen(at(350, 250)))).toBe('full');
  });

  it('counts the way ahead as near', () => {
    expect(nearest(tile(0, -1), [at(250, 300, 0, -14)])).toBe(188);
    expect(levelOf(tile(0, -1), seen(at(250, 300, 0, -14)))).toBe('full');
    expect(levelOf(tile(0, 1), seen(at(250, 290, 0, -14)))).toBe('light');
  });

  it('first fills the gaps light while a nearer tile waits for its details', () => {
    const s = seen(at(400, 250));
    expect(levelOf(tile(1, 0), s, [tile(0, 0)])).toBe('light');
    expect(levelOf(tile(0, 0), s, [tile(1, 0)])).toBe('full');
  });

  it('raises the nearest first, nothing at speed, nothing far away but what a race holds', () => {
    const a = at(400, 250);
    const light = [tile(3, 0), tile(1, 0), tile(0, 0)];
    expect(nextToRaise(light, seen(a), none)!.id).toBe('0_0');
    expect(nextToRaise(light.slice(0, 2), seen(a), none)!.id).toBe('1_0');
    expect(nextToRaise(light.slice(0, 1), seen(a), none)).toBeNull();
    expect(nextToRaise(light.slice(0, 1), seen(a), new Set(['3_0']))!.id).toBe('3_0');
    expect(nextToRaise(light, seen(a, true), none)).toBeNull();
    expect(nextToRaise([], seen(a), none)).toBeNull();
  });

  it('loads what is near or held before it raises anything', () => {
    const s = seen(at(250, 250));
    expect(loadsFirst([tile(1, 0)], s, none)).toBe(false);
    expect(loadsFirst([tile(1, 0)], s, new Set(['1_0']))).toBe(true);
    expect(loadsFirst([tile(0, 0)], s, none)).toBe(true);
  });

  it('gives a raise up for speed, for distance and for missing ground, and otherwise ends it', () => {
    const t = tile(0, 0);
    expect(givesUp(t, [], seen(at(250, 250)), none)).toBe(false);
    expect(givesUp(t, [], seen(at(250, 250), true), none)).toBe(true);
    expect(givesUp(t, [], seen(at(750, 250)), none)).toBe(false); // out of `near`, not yet left
    expect(givesUp(t, [], seen(at(850, 250)), none)).toBe(true);
    expect(givesUp(t, [], seen(at(850, 250)), new Set(['0_0']))).toBe(false);
    expect(givesUp(t, [tile(1, 0)], seen(at(470, 250)), none)).toBe(true);
    expect(givesUp(t, [tile(1, 0)], seen(at(250, 250)), none)).toBe(false);
  });
});

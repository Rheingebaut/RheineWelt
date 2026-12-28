import { describe, expect, it } from 'vitest';
import { pointToSegment } from '../../src/world/dressing/geometry';
import { KeepIndex, type KeepFree } from '../../src/world/dressing/site';

/** The same row of numbers every time. */
function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe('ground that stays clear', () => {
  it('gives the same answer as looking at every strip', () => {
    const r = dice(7);
    const strips: KeepFree[] = Array.from({ length: 600 }, (_, n) => {
      const [ax, az] = [(r() - 0.5) * 300, (r() - 0.5) * 300];
      const long = n % 5 ? 40 * r() : 0; // some are only a spot
      return { ax, az, bx: ax + (r() - 0.5) * long, bz: az + (r() - 0.5) * long, r: 0.2 + 3.5 * r() };
    });
    const index = new KeepIndex(strips);
    let hits = 0;
    for (let n = 0; n < 20000; n++) {
      const [x, z, reach] = [(r() - 0.5) * 340, (r() - 0.5) * 340, n % 3 ? 0.1 : 12 * r()];
      const wanted = strips.some((k) => pointToSegment(x, z, k.ax, k.az, k.bx, k.bz) < k.r + reach);
      if (index.touches(x, z, reach) !== wanted) expect.fail(`at ${x}, ${z}, reach ${reach}: ${wanted} expected`);
      if (wanted) hits++;
    }
    expect(hits).toBeGreaterThan(2000);
    expect(hits).toBeLessThan(18000);
  });

  it('is free everywhere without strips', () => expect(new KeepIndex([]).touches(3, 4, 5)).toBe(false));
});

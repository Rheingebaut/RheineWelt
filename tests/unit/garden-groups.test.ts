import { expect, test } from 'vitest';
import { bedGroups } from '../../src/world/dressing/gardens/groups';
import { FLORA, Flora, SETS } from '../../src/world/dressing/gardens/species';

const dice = (seed: number) => (k: number): number => {
  const h = Math.sin((seed + 1) * 127.1 + k * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
const beds = SETS.flatMap((set, s) => Array.from({ length: 12 }, (_, i) => bedGroups(8, 1.3, set, dice(s * 100 + i))));

test('a bed has two kinds or more, stays inside and is the same every time', () => {
  for (const b of beds) {
    expect(new Set(b.map((o) => o.what)).size).toBeGreaterThan(1);
    expect(b.length).toBeGreaterThan(5);
    for (const o of b) expect(o.along > 0 && o.along < 8 && o.deep > 0 && o.deep < 1.3).toBe(true);
  }
  expect(bedGroups(8, 1.3, SETS[0]!, dice(3))).toEqual(bedGroups(8, 1.3, SETS[0]!, dice(3)));
});

test('nothing stands in a row at one distance', () => {
  for (const b of beds) {
    const covers = b.filter((o) => o.what === Flora.cover || o.what === Flora.heather).sort((p, q) => p.along - q.along);
    const gaps = covers.slice(1).map((o, i) => o.along - covers[i]!.along);
    if (gaps.length > 4) expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.2);
  }
});

test('low ones stand in front of tall ones', () => {
  const mean = (low: boolean): number => {
    const d = beds.flat().filter((o) => FLORA[o.what].high < 0.4 === low).map((o) => o.deep);
    return d.reduce((a, b) => a + b) / d.length;
  };
  expect(mean(true)).toBeGreaterThan(mean(false) + 0.3);
});

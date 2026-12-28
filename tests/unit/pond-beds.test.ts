import { beforeEach, expect, test } from 'vitest';
import type { WaterShape } from '../../src/core/types';
import { forgetLevels, seenSurface, waterLevels } from '../../src/water/flat-water';

const TILE = { x0: 0, z0: 0, size: 100, samples: 51 };
const pond: WaterShape = { id: 'p', kind: 'water', water: 'pond', rings: [[20, 20, 80, 20, 80, 80, 20, 80]] };
/** The survey saw the water up to z = 45; from there its model runs up to the bank. */
const ramp = (x: number, z: number): number => (x < 20 || x > 80 || z < 20 || z > 80 ? 41.5 : 40.7 + Math.max(0, z - 45) * 0.022);
const inPond = (w: { over: Float32Array }): number[] => [...w.over].filter((_, k) => (k % 51) * 2 > 21 && (k % 51) * 2 < 79 && Math.floor(k / 51) * 2 > 21 && Math.floor(k / 51) * 2 < 79);

beforeEach(forgetLevels);

test('a pond stands at the surface the survey saw, and is water everywhere', () => {
  const w = waterLevels([pond], TILE, ramp, [], true)!;
  expect(w.level[25 * 51 + 25]).toBeCloseTo(40.72);
  expect(Math.max(...inPond(w))).toBeLessThan(-0.1);
  expect(Math.min(...inPond(w))).toBeGreaterThan(-0.71);
});

test('without the switch it is as before: half of it lies dry', () => {
  const w = waterLevels([pond], TILE, ramp)!;
  expect(inPond(w).filter((o) => o > 0).length).toBeGreaterThan(100);
});

test('a hollow without a common height keeps the old rule', () => {
  expect(seenSurface(Array.from({ length: 100 }, (_, i) => 40 + i * 0.02))).toBeNull();
  expect(seenSurface([...Array(30).fill(40.68), ...Array.from({ length: 70 }, (_, i) => 40.75 + i * 0.01)])).toBeCloseTo(40.68);
});

test('a level that is known by its id goes before the survey', () => {
  const ring = [0, 0, 40, 0, 40, 40, 0, 40, 0, 0];
  const pond = { id: 'w1', kind: 'water', water: 'pond', rings: [ring] } as unknown as WaterShape;
  const tile = { x0: -10, z0: -10, size: 60, samples: 31 };
  const middle = 15 * 31 + 15;
  expect(waterLevels([pond], tile, () => 10, [], true, { w1: 10.4 })!.level[middle]).toBeCloseTo(10.4);
});

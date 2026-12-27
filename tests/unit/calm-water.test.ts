import { beforeEach, expect, test } from 'vitest';
import type { WaterShape } from '../../src/core/types';
import { causesOf, hasLevel, noteCauses } from '../../src/water/bank-causes';
import { forgetLevels, streamCuts, waterLevels, waterSheet } from '../../src/water/flat-water';

const TILE = { x0: 0, z0: 0, size: 100, samples: 51 };
/** A channel along z round x = 50 with a step of a metre at z = 50. */
const channel = (x: number, z: number): number => 40 - (z > 50 ? 1 : 0) + Math.max(0, Math.abs(x - 50) - 2) * 0.5;
const stream: WaterShape = { id: 's', kind: 'stream', width: 5, line: [50, 0, 50, 80] };
const pipe: WaterShape = { id: 'p', kind: 'stream', width: 5, line: [50, 80, 50, 100], tunnel: true };

beforeEach(forgetLevels);

test('a sill and the mouth of a pipe are causes, and nothing else is', () => {
  const causes = causesOf([stream, pipe], streamCuts([stream, pipe], channel));
  expect(causes.map((c) => c.kind).sort()).toEqual(['mouth', 'sill']);
  expect(causes.find((c) => c.kind === 'sill')!.z).toBeCloseTo(50, -1);
  expect(causes.find((c) => c.kind === 'mouth')!.z).toBe(80);
  expect(causesOf([{ ...stream, line: [50, 0, 50, 40] }], streamCuts([{ ...stream, line: [50, 0, 50, 40] }], channel))).toEqual([]);
});

test('water is stirred below the sill only, and stone lies at the sill and the wall', () => {
  const w = waterLevels([stream, pipe], TILE, channel)!;
  noteCauses(w, [stream, pipe], [[55, 10, 55, 20]], TILE);
  const at = (a: Float32Array, x: number, z: number): number => a[(z / 2) * 51 + x / 2]!;
  expect(at(w.rough!, 50, 52)).toBeGreaterThan(0.5);
  expect(at(w.rough!, 50, 30)).toBe(0);
  expect(at(w.rough!, 50, 66)).toBe(0);
  expect(at(w.stone!, 54, 14)).toBeGreaterThan(0.5);
  expect(at(w.stone!, 46, 14)).toBe(0);
  const s = waterSheet(w, TILE)!;
  const roughest = Math.max(...s.sheet.filter((_, i) => i % 4 === 0));
  expect(roughest).toBeGreaterThan(1.5);
  expect(roughest).toBeLessThanOrEqual(2);
});

test('only a water without a level keeps its strip of gravel', () => {
  const pond: WaterShape = { id: 'q', kind: 'water', water: 'pond', rings: [[10, 10, 30, 10, 30, 30, 10, 30]] };
  const w = waterLevels([pond], TILE, (x, z) => (x > 10 && x < 30 && z > 10 && z < 30 ? 39 : 40))!;
  expect(hasLevel(w, TILE, pond)).toBe(true);
  expect(hasLevel(w, TILE, { ...pond, id: 'r', rings: [[60, 60, 80, 60, 80, 80, 60, 80]] })).toBe(false);
  expect(hasLevel(undefined, TILE, pond)).toBe(false);
});

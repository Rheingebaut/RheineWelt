import { expect, it } from 'vitest';
import type { KerbLine, RoadLine } from '../../src/core/types';
import { Levels } from '../../src/world/levels';

const N = 101;
const noise = (i: number, j: number): number => ((Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1) * 0.12;
/** A street along x at z = 100 on a slope of 2 %, 6 m wide, pavements of 2.5 m. `behind`: the ground south of it, metres above the street. */
const town = (behind: (d: number, x: number) => number): Levels => {
  const heights = Float32Array.from({ length: N * N }, (_, o) => {
    const [i, j] = [o % N, Math.floor(o / N)];
    const d = j * 2 - 103;
    return 40 + i * 2 * 0.02 + noise(i, j) + (d > 0 ? behind(d, i * 2) : 0);
  });
  const kerb = (z: number, way: 1 | -1): KerbLine => ({ id: `k${z}`, part: 0, road: 'r', class: 'residential', name: null, behind: 'pavement', line: way > 0 ? [0, z, 200, z] : [200, z, 0, z], top: [0.12, 0.12], depth: [2.5, 2.5], drops: [] });
  const road = { id: 'r', class: 'residential', width: 6, line: [0, 100, 200, 100] } as unknown as RoadLine;
  return new Levels({ x0: 0, z0: 0, size: 200, heights, roads: [road], kerbs: [kerb(103, 1), kerb(97, -1)] });
};
/** Most by which the ground under the pavement leaves the line between the spots a metre before and after, metres. */
const hump = (l: Levels, z: number): number => {
  let most = 0;
  for (let x = 20; x < 180; x += 0.25) most = Math.max(most, Math.abs(l.gutter(x, z) - (l.gutter(x - 1, z) + l.gutter(x + 1, z)) / 2));
  return most;
};

it('a pavement has no humps: neither from the noise of the survey nor from the gardens behind it', () => {
  const l = town((_, x) => (Math.floor(x / 14) % 2 ? 0.4 : 0));
  for (const z of [103.4, 104, 105]) expect(hump(l, z)).toBeLessThan(0.03);
});

it('follows the long slope of the street', () => {
  const l = town(() => 0);
  expect(l.gutter(150, 104) - l.gutter(50, 104)).toBeCloseTo(2, 1);
});

it('a high bank stays a bank: level next to the kerb, untouched further back', () => {
  const l = town((d) => Math.min(4, d * 1.5));
  expect(Math.abs(l.gutter(100, 104) - 42)).toBeLessThan(0.25);
  expect(Math.abs(l.open(100, 114))).toBeLessThan(0.01);
});

it('streets baked on ground that has gone since come down to it', () => {
  const l = town(() => 0);
  const ground = l.gutter(100, 100) - l.paving(100, 100);
  expect(l.laid(100, ground + 0.6, 100)).toBeCloseTo(l.gutter(100, 100) + 0.14, 5);
  expect(l.laid(100, ground + 0.03, 100)).toBeCloseTo(l.gutter(100, 100) + 0.03, 5);
});

/** Level ground of 100 m with a bump of 12 cm on the road along its middle. */
const bump = (still: [number, number][][] = []): Levels => {
  const heights = new Float32Array(51 * 51).fill(40);
  heights[25 * 51 + 25] = 40.12;
  return new Levels({ x0: 0, z0: 0, size: 100, heights, roads: [{ class: 'residential', width: 6, line: [0, 50, 100, 50] } as unknown as RoadLine], kerbs: [], still });
};

it('a small bump on a street goes', () => {
  const l = bump();
  expect(l.heights[25 * 51 + 25]!).toBeLessThan(40.03);
  expect(l.heights.every(Number.isFinite)).toBe(true);
});

it('round a stair that goes down the ground stays as it was', () => {
  const l = bump([[[49, 49], [51, 49], [51, 51], [49, 51]]]);
  expect(l.heights[25 * 51 + 25]!).toBeCloseTo(40.12, 4);
  expect(l.paving(50, 50)).toBeCloseTo(0, 5);
});

it('ground that is drawn beside the street never comes up through it, while one drives on the ground as it is', () => {
  const l = town(() => 0);
  const open = l.sunk(new Uint8Array(5000));
  const at = (x: number, z: number): number => open[(z / 2) * N + x / 2]!;
  // on the carriageway, on the pavement, on the lawn behind it
  expect([at(100, 100), at(100, 104)].every((d) => d >= 0.0599)).toBe(true);
  expect(at(100, 112)).toBe(0);
  // what is left out is left alone, and so is the border of the tile
  expect(l.sunk(new Uint8Array(5000).fill(255)).every((d) => d === 0)).toBe(true);
  expect(at(0, 100)).toBe(0);
});

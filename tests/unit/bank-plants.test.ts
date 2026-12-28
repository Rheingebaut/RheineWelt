import { beforeEach, expect, test } from 'vitest';
import type { WaterShape } from '../../src/core/types';
import { bankPlants, banks, noteBank } from '../../src/water/bank-line';
import { noteCauses } from '../../src/water/bank-causes';
import { forgetLevels, waterLevels } from '../../src/water/flat-water';

const TILE = { x0: 0, z0: 0, size: 100, samples: 51 };
const channel = (slope: number) => (x: number, _z: number): number => 40 + Math.max(0, Math.abs(x - 50) - 1.5) * slope;
const stream: WaterShape = { id: 's', kind: 'stream', width: 5, line: [50, 0, 50, 100] };
const grown = (slope: number, walls: number[][] = []) => {
  const w = waterLevels([stream], TILE, channel(slope), walls)!;
  noteCauses(w, [stream], walls, TILE);
  return bankPlants(w, TILE);
};

beforeEach(forgetLevels);

test('plants stand along both banks at the water line, facing the land', () => {
  const all = grown(0.4);
  expect(all.length).toBeGreaterThan(80);
  expect(all.length).toBeLessThan(500);
  for (const side of [-1, 1]) expect(all.filter((p) => Math.sign(p.x - 50) === side).length).toBeGreaterThan(30);
  for (const p of all) {
    expect(Math.abs(p.nx)).toBeCloseTo(1, 1);
    expect(Math.sign(p.nx)).toBe(Math.sign(p.x - 50));
    expect(Math.abs(p.x - 50)).toBeGreaterThan(1);
    expect(Math.abs(p.x - 50)).toBeLessThan(5);
  }
});

test('the same place grows the same plants', () => expect(grown(0.4)).toEqual(grown(0.4)));

test('nothing tall grows on a steep bank or at a wall', () => {
  expect(grown(0.95)).toEqual([]);
  const walled = grown(0.4, [[53, 0, 53, 100]]);
  expect(walled.filter((p) => p.x > 50)).toEqual([]);
  expect(walled.length).toBeGreaterThan(30);
});

test('a tile that goes takes its plants with it', () => {
  const w = waterLevels([stream], TILE, channel(0.4))!;
  const forget = noteBank(w, TILE);
  expect(banks.tiles.size).toBe(1);
  forget();
  expect(banks.tiles.size).toBe(0);
});

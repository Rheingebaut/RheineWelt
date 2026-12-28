import { afterAll, beforeAll, expect, test } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { planBarriers } from '../../src/world/barriers/plan';
import { evenTop } from '../../src/world/barriers/wall-top';

beforeAll(() => setSwitch('evenWalls', true));
afterAll(() => setSwitch('evenWalls', false));

/** A bank that rises gently along x, with the jumps of a surveyed grid. */
const ground = (x: number, z: number): number => (z > 0 ? 42 : 41) + x * 0.01 + 0.3 * Math.sin(Math.round(x / 2) * 7.3);
const line = [0, 0, 40, 0, 80, 5];

test('the top is a calm line over the ground it holds', () => {
  const top = evenTop(line, ground);
  for (let s = 1; s <= 80; s++) expect(Math.abs(top(s)! - top(s - 1)!)).toBeLessThan(0.06);
  expect(top(40)!).toBeGreaterThan(42);
});

test('panels of a retaining wall meet at the top without a step, and reach under the lower ground', () => {
  const { panels } = planBarriers({ runs: [{ t: 'stone', from: 'map', why: 'map', h: 2, retain: 1, line }], pieces: [] }, ground);
  expect(panels.length).toBeGreaterThan(25);
  for (let i = 1; i < panels.length; i++) expect(panels[i]!.a[1] + panels[i]!.h).toBeCloseTo(panels[i - 1]!.b[1] + panels[i - 1]!.h, 5);
  for (const p of panels.slice(0, 16)) expect(p.a[1]).toBeLessThan(ground(p.a[0], -1));
});

test('other walls stay as they were', () => {
  const { panels } = planBarriers({ runs: [{ t: 'stone', from: 'map', why: 'map', h: 2, line }], pieces: [] }, ground);
  expect(panels[0]!.a[1]).toBeCloseTo(ground(0, 0) - 0.3);
  expect(panels[0]!.colour).toBeNull();
});

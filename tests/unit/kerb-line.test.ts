import { expect, it } from 'vitest';
import type { KerbLine, ParkingRow } from '../../src/core/types';
import { EvenKerbs } from '../../src/world/kerb-line';

const tile = { x0: 0, z0: 0, size: 500 };
/** A kerb along x with the pavement to its right (south, +z). */
const kerb = (line: number[], more: Partial<KerbLine> = {}): KerbLine => ({ id: 'k', part: 0, road: 'r', class: 'residential', name: null, behind: 'pavement', line, top: line.filter((_, i) => i % 2 === 0).map(() => 0.12), depth: line.filter((_, i) => i % 2 === 0).map(() => 3), drops: [], ...more });
const furthest = (k: KerbLine, z: number): number => Math.max(...k.line.filter((_, i) => i % 2 === 1).map((v) => Math.abs(v - z)));
const sharpest = (k: KerbLine): number => {
  let most = 0;
  for (let i = 2; i + 3 < k.line.length; i += 2) {
    const [a, b] = [[k.line[i]! - k.line[i - 2]!, k.line[i + 1]! - k.line[i - 1]!], [k.line[i + 2]! - k.line[i]!, k.line[i + 3]! - k.line[i + 1]!]];
    most = Math.max(most, Math.abs(Math.atan2(a[0]! * b[1]! - a[1]! * b[0]!, a[0]! * b[0]! + a[1]! * b[1]!)) * (180 / Math.PI));
  }
  return most;
};
const bulge = [100, 100, 120, 100, 121, 99.4, 123, 99.4, 124, 100, 150, 100];
const step = [100, 100, 120, 100, 120.6, 101, 150, 101];

it('a bulge without a reason becomes a straight line', () => {
  const e = new EvenKerbs([kerb(bulge)], [], [], tile);
  expect(e.judged.map((j) => j.what)).toEqual(['bulge straightened']);
  expect(furthest(e.kerbs[0]!, 100)).toBeLessThan(0.03);
});

it('two widths meet in an easy taper, and what lies on the kerb goes with it while the back edge stays', () => {
  const e = new EvenKerbs([kerb(step)], [], [], tile);
  expect(e.judged.map((j) => j.what)).toEqual(['widths eased']);
  expect(sharpest(e.kerbs[0]!)).toBeLessThan(12);
  const k = e.kerbs[0]!;
  expect(k.line.slice(0, 2)).toEqual([100, 100]);
  expect(k.line.slice(-2)).toEqual([150, 101]);
  const [, dz] = e.shift(119.5, 100);
  expect(Math.abs(dz)).toBeGreaterThan(0.05);
  expect(Math.hypot(...e.shift(119.5, 103))).toBeLessThan(0.05);
  // kerb + depth = back edge
  for (let i = 0; i < k.depth.length; i++) expect(k.line[i * 2 + 1]! + k.depth[i]!).toBeCloseTo(100 + 3 + (k.line[i * 2]! > 120.6 ? 1 : k.line[i * 2]! > 120 ? (k.line[i * 2]! - 120) / 0.6 : 0), 0);
});

it('a parking bay, a house at the kerb and the border of the tile keep the line as it is', () => {
  const bay = [100, 100, 120, 100, 120.6, 101.8, 126, 101.8, 126.6, 100, 150, 100];
  const row = { kind: 'bay', line: [121, 101, 126, 101] } as unknown as ParkingRow;
  expect(new EvenKerbs([kerb(bay)], [row], [], tile).kerbs[0]!.line).toEqual(bay);
  const house = { ring: [118, 100.05, 120.4, 100.05, 120.4, 108, 118, 108] };
  expect(new EvenKerbs([kerb(step.map((v, i) => (i % 2 ? 201 - v : v)))], [], [{ ring: [119, 100.6, 150, 100.6, 150, 108, 119, 108] }, house], tile).judged[0]!.what).toBe('house at the kerb');
  const near = bulge.map((v, i) => (i % 2 ? v - 98 : v));
  expect(new EvenKerbs([kerb(near)], [], [], tile).kerbs[0]!.line).toEqual(near);
});

it('corners stay, and lowered stretches keep their place on the ground', () => {
  const arc = Array.from({ length: 13 }, (_, i) => [120 + 6 * Math.sin((i * Math.PI) / 24), 106 - 6 * Math.cos((i * Math.PI) / 24)]).flat();
  const corner = [100, 100, ...arc, 126, 130];
  expect(new EvenKerbs([kerb(corner)], [], [], tile).kerbs[0]!.line).toEqual(corner);
  const e = new EvenKerbs([kerb(bulge, { drops: [[40, 43, 'garage']] })], [], [], tile).kerbs[0]!;
  const old = 20 + Math.hypot(1, 0.6) * 2 + 2;
  expect(e.drops[0]![0]).toBeCloseTo(40 - (old - 24), 1);
});

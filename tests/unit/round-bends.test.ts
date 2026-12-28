import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { KerbLine } from '../../src/core/types';
import { EvenKerbs, fixedBy } from '../../src/world/kerb-line';
import { refine } from '../../src/world/street-refine';

const tile = { x0: 0, z0: 0, size: 500 };
const kerb = (line: number[], drops: KerbLine['drops'] = []): KerbLine => ({ id: 'k', part: 0, road: 'r', class: 'residential', name: null, behind: 'pavement', line, top: line.filter((_, i) => i % 2 === 0).map(() => 0.12), depth: line.filter((_, i) => i % 2 === 0).map(() => 3), drops });
/** A curve as the map draws it: pieces of 8 m, 9 degrees each. */
const curve = (off = 0): number[] => {
  const out: number[] = [];
  let [x, z, a] = [100, 100, 0];
  for (let i = 0; i < 12; i++) {
    const m = a - (i ? Math.PI / 40 : 0);
    out.push(x - Math.sin(m) * off, z + Math.cos(m) * off);
    [x, z] = [x + 8 * Math.cos(a), z + 8 * Math.sin(a)];
    if (i > 1 && i < 9) a += Math.PI / 20;
  }
  return out;
};
/** Sharpest turn within a metre, away from the ends. */
const kink = (l: readonly number[]): number => {
  let worst = 0;
  for (let i = 2; i + 3 < l.length; i += 2) {
    const [a, b] = [[l[i]! - l[i - 2]!, l[i + 1]! - l[i - 1]!], [l[i + 2]! - l[i]!, l[i + 3]! - l[i + 1]!]];
    worst = Math.max(worst, Math.abs(Math.atan2(a[0]! * b[1]! - a[1]! * b[0]!, a[0]! * b[0]! + a[1]! * b[1]!)) * (180 / Math.PI));
  }
  return worst;
};
const away = (l: readonly number[], [x, z]: [number, number]): number => {
  let best = 99;
  for (let i = 0; i + 3 < l.length; i += 2) {
    const [ax, az, dx, dz] = [l[i]!, l[i + 1]!, l[i + 2]! - l[i]!, l[i + 3]! - l[i + 1]!];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
};

it('a curve in straight pieces becomes round and stays near its line', () => {
  const line = curve();
  const [now] = new EvenKerbs([kerb(line)], [], [], tile).kerbs;
  expect(kink(line)).toBeGreaterThan(8.9);
  expect(kink(now!.line)).toBeLessThan(3);
  for (let i = 0; i < now!.line.length; i += 2) expect(away(line, [now!.line[i]!, now!.line[i + 1]!])).toBeLessThan(0.36);
});

it('both kerbs of a street keep its width', () => {
  const [a, b] = new EvenKerbs([kerb(curve()), kerb(curve(7))], [], [], tile).kerbs;
  for (let i = 30; i < a!.line.length - 30; i += 2) expect(Math.abs(away(b!.line, [a!.line[i]!, a!.line[i + 1]!]) - 7)).toBeLessThan(0.1);
});

it('beside a track and at a bridge the line stays', () => {
  const line = curve();
  expect(new EvenKerbs([kerb(line)], [], [], { ...tile, fixed: fixedBy({ rails: [{ line: curve(1.5) }] }) }).kerbs[0]!.line).toEqual(line);
  expect(fixedBy({ roads: [{ line, bridge: true }, { line }] })).toHaveLength(1);
});

it('the asphalt gets corners where its edge has to follow, and no crack opens', async () => {
  const line = curve();
  const e = new EvenKerbs([kerb(line)], [], [], tile);
  // the carriageway beside the kerb: a corner at each corner of the line, as the bake makes it
  const inner = curve(-3);
  const at: number[] = [];
  for (let i = 0; i < line.length; i += 2) at.push(line[i]!, 0, line[i + 1]!, inner[i]!, 0, inner[i + 1]!);
  const tris: number[] = [];
  for (let i = 0; i + 3 < at.length / 3; i += 2) tris.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setIndex(tris);
  await refine(g, e);
  const [P, I] = [g.getAttribute('position'), g.index!];
  const used = new Map<string, number>();
  for (let k = 0; k < I.count; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
    const [p, q] = [I.getX(k + a), I.getX(k + b)];
    used.set(`${Math.min(p, q)} ${Math.max(p, q)}`, (used.get(`${Math.min(p, q)} ${Math.max(p, q)}`) ?? 0) + 1);
  }
  let rim = 0;
  for (const [key, times] of used) {
    if (times === 2) continue;
    const [p, q] = key.split(' ').map(Number) as [number, number];
    rim += Math.hypot(P.getX(p) - P.getX(q), P.getZ(p) - P.getZ(q));
    const mid: [number, number] = [(P.getX(p) + P.getX(q)) / 2, (P.getZ(p) + P.getZ(q)) / 2];
    if (away(line, mid) > 0.01) continue;
    // the middle of the moved edge lies on the new kerb
    const ends = [p, q].map((k) => { const [dx, dz] = e.shift(P.getX(k), P.getZ(k)); return [P.getX(k) + dx, P.getZ(k) + dz]; });
    expect(away(e.kerbs[0]!.line, [(ends[0]![0]! + ends[1]![0]!) / 2, (ends[0]![1]! + ends[1]![1]!) / 2])).toBeLessThan(0.04);
  }
  const round = (l: number[]): number => l.reduce((s, _, i) => (i % 2 || i < 2 ? s : s + Math.hypot(l[i]! - l[i - 2]!, l[i + 1]! - l[i - 1]!)), 0);
  expect(rim).toBeCloseTo(round(line) + round(inner) + 6, 1);
});

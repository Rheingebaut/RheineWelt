// Which look a house bin gets: the same at every visit, in the right mix, and every look is in the file.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { binLook, binPaint } from '../../src/world/dressing/bin-look';

const glb = readFileSync('public/models/props/bins.glb');
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as { meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[] };
const KINDS = ['wheelie-rest', 'wheelie-paper', 'wheelie-bio', 'wheelie-yellow'];
const places = Array.from({ length: 2000 }, (_, i) => [(i * 7.31) % 900, (i * 3.77) % 700] as const);

test('every look that can be drawn is in the file, near and far', () => {
  const names = new Set(json.meshes.map((m) => m.name));
  for (const k of KINDS) for (const [x, z] of places) for (const level of ['near', 'far']) expect(names).toContain(`${binLook(k, x, z).look}.${level}`);
});

test('the place decides, and most bins are shut', () => {
  for (const k of KINDS) {
    const looks = places.map(([x, z]) => binLook(k, x, z).look);
    expect(places.map(([x, z]) => binLook(k, x, z).look)).toEqual(looks);
    const full = looks.filter((l) => /sack|card/.test(l)).length / looks.length;
    expect(full).toBeLessThan(0.22);
    expect(full > 0).toBe(k !== 'wheelie-bio');
    expect(new Set(looks).size).toBeGreaterThan(3);
  }
  expect(binPaint({ model: 'wheelie-yellow', x: 1, z: 2 })[1][3]).toBe(0);
});

test('the handle keeps its distance from the wall, and the shapes stay light', () => {
  for (const m of json.meshes) {
    const { attributes, indices } = m.primitives[0]!;
    const p = json.accessors[attributes.POSITION!]!;
    expect(p.max![2]).toBeLessThan(0.3);
    expect(Math.max(-p.min![0]!, p.max![0]!)).toBeLessThan(0.33);
    expect(p.min![1]).toBeGreaterThanOrEqual(-0.001);
    expect(json.accessors[indices]!.count / 3).toBeLessThanOrEqual(m.name.endsWith('near') ? 3000 : 320);
  }
});

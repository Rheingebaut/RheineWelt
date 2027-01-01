// The Blender-made speed cameras: every look in three levels, cheap far away, the front along -z, the foot on the ground.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const b = readFileSync('public/models/props/speed-cameras.glb');
interface Gltf { meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[] }
const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf;
const look = (name: string) => {
  const p = g.meshes.find((m) => m.name === name)!.primitives[0]!;
  const { min, max } = g.accessors[p.attributes['POSITION']!]!;
  return { triangles: g.accessors[p.indices]!.count / 3, min: min!, max: max! };
};

it('has every look near, mid and far', () => {
  expect(g.meshes.map((m) => m.name).sort()).toEqual(['box', 'column', 'tunnel'].flatMap((l) => ['far', 'mid', 'near'].map((q) => `${l}.${q}`)));
  for (const l of ['box', 'column', 'tunnel']) {
    expect(look(`${l}.near`).triangles, l).toBeLessThan(7500);
    expect(look(`${l}.mid`).triangles, l).toBeLessThan(1300);
    expect(look(`${l}.far`).triangles, l).toBeLessThan(300);
  }
  expect(b.length).toBeLessThan(900_000);
});

it('stands on the ground, or hangs from its plate in a tunnel, and looks along -z', () => {
  for (const l of ['box', 'column']) {
    expect(look(`${l}.near`).min[1], l).toBeLessThan(0);
    expect(look(`${l}.near`).max[1], l).toBeGreaterThan(2.7);
    expect(look(`${l}.near`).max[1], l).toBeLessThan(3.3);
  }
  expect(look('tunnel.near').max[1]).toBeCloseTo(0, 2);
  for (const l of ['box', 'tunnel']) expect(-look(`${l}.near`).min[2], l).toBeGreaterThan(look(`${l}.near`).max[2]); // roof and collars stand out in front
});

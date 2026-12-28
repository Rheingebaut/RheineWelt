// The modelled shelters: length by the record, posters in the case, every level there and lighter than the one before.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CASE_OUT, FIELDS, shelterFit } from '../../src/world/dressing/shelter-fit';

const glb = readFileSync('public/models/props/shelters.glb');
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as { meshes: { name: string; primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[] };
const mesh = (name: string) => json.meshes.find((m) => m.name === name)!.primitives[0]!;
const triangles = (name: string): number => json.accessors[mesh(name).indices]!.count / 3;
const box = (name: string) => json.accessors[mesh(name).attributes.POSITION!]!;

test('longer shelters get more fields, and seats are never stretched much', () => {
  expect([0.7, 1, 1.35, 1.7].map((s) => shelterFit(s).model)).toEqual(['two', 'three', 'four', 'four']);
  for (let s = 0.7; s <= 1.7; s += 0.05) {
    const { scale, model, end } = shelterFit(s);
    expect(scale).toBeGreaterThanOrEqual(0.88);
    expect(scale).toBeLessThanOrEqual(1.15);
    // no longer than the place that was kept free for it
    expect(box(`${model}.near.opaque`).max![0]! * scale).toBeLessThan(2 * s + 0.12);
    expect(end).toBeLessThan(2 * s);
  }
});

test('stands on the ground, reaches over people and leaves the paper of the case in front', () => {
  for (const f of FIELDS) {
    const { min, max } = box(`${f}.near.opaque`);
    expect(min![1]!).toBeLessThan(0);
    expect(max![1]!).toBeLessThan(2.5);
    expect(box(`${f}.near.lamp`).min![1]!).toBeGreaterThan(2.25);
  }
  // board at 0.065, paper, glass at 0.079 (shelters.py)
  expect(CASE_OUT).toBeGreaterThan(0.065);
  expect(CASE_OUT).toBeLessThan(0.079);
});

test('three levels, each lighter', () => {
  const all = (look: string, level: string): number => ['opaque', 'glass', 'pane', 'lamp'].reduce((n, s) => n + (json.meshes.some((m) => m.name === `${look}.${level}.${s}`) ? triangles(`${look}.${level}.${s}`) : 0), 0);
  for (const f of [...FIELDS, 'bin']) {
    const [near, mid, far] = ['near', 'mid', 'far'].map((l) => all(f, l)) as [number, number, number];
    expect(near).toBeLessThan(6000);
    expect(mid).toBeLessThan(near / 4);
    expect(far).toBeLessThan(200);
    expect(far).toBeLessThan(mid);
  }
});

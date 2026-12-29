import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clearFronts, HOUSES, trodden } from '../../src/world/house-models/plan';
import { insideRing } from '../../src/world/lines';

interface Gltf { accessors: { count: number }[]; meshes: { name: string; primitives: { indices: number }[] }[]; materials: { name: string }[] }
const read = (file: string): Gltf => {
  const b = readFileSync(`public/models/house-models/${file}`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf;
};
const triangles = (g: Gltf): number => g.meshes.reduce((n, m) => n + g.accessors[m.primitives[0]!.indices]!.count / 3, 0);

describe('houses with a model of their own', () => {
  it('have a detailed and a simple level within their size', () => {
    for (const h of HOUSES) {
      expect(triangles(read(h.near)), h.near).toBeLessThan(15000);
      expect(triangles(read(h.far)), h.far).toBeLessThan(1500);
    }
  });

  it('wear only materials that are there', () => {
    const houses = JSON.parse(readFileSync('public/textures/buildings/materials.json', 'utf8')) as object;
    const own = JSON.parse(readFileSync('public/textures/house-models/materials.json', 'utf8')) as object;
    const known = new Set([...Object.keys(houses), ...Object.keys(own), 'trim', 'paving', 'glass', 'pane']);
    for (const h of HOUSES) for (const f of [h.near, h.far]) for (const m of read(f).materials) expect(known.has(m.name), `${f}: ${m.name}`).toBe(true);
    for (const name of Object.keys(own)) for (const f of ['albedo', 'normal']) expect(existsSync(`public/textures/house-models/${name}/${f}.webp`)).toBe(true);
  });

  it('take away what the map has in their front garden, and nothing beside it', () => {
    const h = HOUSES[0]!;
    const [x, z] = [(h.front[0]! + h.front[4]!) / 2, (h.front[1]! + h.front[5]!) / 2];
    const at = [{ x, z }, { x: x + 40, z }];
    const f = { trees: [...at], shrubs: [...at], fences: { runs: [{ id: h.runs[0] }, { id: 'another' }] } } as unknown as Parameters<typeof clearFronts>[0];
    clearFronts(f);
    expect(f.trees).toEqual([at[1]]);
    expect(f.shrubs).toEqual([at[1]]);
    expect(f.fences!.runs.map((r) => r.id)).toEqual(['another']);
  });

  it('keep bushes and trodden ground in the front garden', () => {
    for (const h of HOUSES) {
      for (const s of h.shrubs) expect(insideRing(s.x, s.z, h.front)).toBe(true);
      const bare = trodden(h);
      expect(bare.length).toBeLessThan(400);
      for (const s of h.shrubs) expect(bare.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < c.r)).toBe(false);
    }
  });
});

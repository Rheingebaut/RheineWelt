import { describe, expect, it } from 'vitest';
import { reasonGround, type Reasons } from '../../src/world/ground-reason';

const [N, M] = [200, 0.5];
const [ASPHALT, PAVED, LAWN, HOUSE] = [1, 2, 4, 11];
const box = (x0: number, z0: number, x1: number, z1: number): number[] => [x0, z0, x1, z0, x1, z1, x0, z1];
const put = (p: Uint8Array, x0: number, z0: number, x1: number, z1: number, c: number): void => {
  for (let j = z0 / M; j < z1 / M; j++) for (let i = x0 / M; i < x1 / M; i++) p[j * N + i] = c;
};
const at = (p: Uint8Array, x: number, z: number): number => p[Math.floor(z / M) * N + Math.floor(x / M)]!;
const none: Reasons = { streets: null, areas: [], buildings: [], roads: [], x0: 0, z0: 0 };

function plan(fn: string, w: number, more: Partial<Reasons> = {}, slabs: Parameters<typeof reasonGround>[3] = []): Uint8Array {
  const p = new Uint8Array(N * N).fill(LAWN);
  put(p, 20, 20, 32, 30, HOUSE);
  put(p, 20, 30, 20 + w, 30 + w, PAVED);
  return reasonGround(p, N, M, slabs, { ...none, buildings: [{ ring: box(20, 20, 32, 30), fn }], ...more }).picture;
}

describe('the reason for laid ground', () => {
  it('makes a lawn of the paved garden of a home', () => {
    expect(at(plan('31001_1000', 8), 24, 34)).toBe(LAWN);
  });
  it('leaves the yard of a workshop, and a wide court', () => {
    expect(at(plan('31001_2000', 8), 24, 34)).toBe(PAVED);
    expect(at(plan('31001_1000', 14), 27, 37)).toBe(PAVED);
  });
  it('lays a very wide yard in asphalt', () => {
    expect(at(plan('31001_2000', 30), 35, 45)).toBe(ASPHALT);
  });
  it('leaves what the map names and the drive to a garage', () => {
    expect(at(plan('31001_1000', 8, { areas: [{ kind: 'square', rings: [box(20, 30, 28, 38)] }] }), 24, 34)).toBe(PAVED);
    const kept = plan('31001_1000', 8, {}, [{ x: 24, z: 30, nx: 0, nz: 1, half: 1.5, long: 8 } as never]);
    expect([at(kept, 24, 34), at(kept, 27, 34)]).toEqual([PAVED, LAWN]);
  });
  it('makes a lawn of paving that belongs to nobody', () => {
    const p = new Uint8Array(N * N).fill(LAWN);
    put(p, 60, 60, 80, 80, PAVED);
    expect(at(reasonGround(p, N, M, [], none).picture, 70, 70)).toBe(LAWN);
  });
});

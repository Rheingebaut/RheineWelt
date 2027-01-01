import { describe, expect, it } from 'vitest';
import { planGround } from '../../src/world/ground-plan';
import { reasonGround, type Reasons } from '../../src/world/ground-reason';

const [N, M] = [200, 0.5];
const [ASPHALT, PAVED, LAWN, MEADOW, WATER, HOUSE] = [1, 2, 4, 5, 8, 11];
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

/** The smallest street file: one square of a kind, 40 … 60 m both ways. */
function street(kind: string, y = 0): ArrayBuffer {
  const at = new Float32Array([40, y, 40, 60, y, 40, 60, y, 60, 40, y, 60]);
  const index = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const json = new TextEncoder().encode(JSON.stringify({
    nodes: [{ mesh: 0, extras: { kind } }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 4 }, { bufferView: 1, componentType: 5125, count: 6 }],
    bufferViews: [{ byteOffset: 0, byteLength: 48 }, { byteOffset: 48, byteLength: 24 }],
  }));
  const long = Math.ceil(json.length / 4) * 4;
  const file = new Uint8Array(20 + long + 8 + 72).fill(32);
  const v = new DataView(file.buffer);
  v.setUint32(12, long, true);
  file.set(json, 20);
  file.set(new Uint8Array(at.buffer), 28 + long);
  file.set(new Uint8Array(index.buffer), 76 + long);
  return file.buffer;
}

it('below a street the lawn beside it is drawn, and whoever asks gets the street: asphalt, gravel or earth', () => {
  for (const [kind, cls] of [['road_asphalt', ASPHALT], ['path_gravel', 3], ['path_earth', 7], ['verge_grass', LAWN]] as const) {
    const p = new Uint8Array(N * N).fill(LAWN);
    put(p, 38, 38, 62, 62, PAVED); // the photo's own, wider copy of the street
    const r = reasonGround(p, N, M, [], { ...none, streets: street(kind) });
    expect([at(r.picture, 50, 50), at(r.picture, 39, 50), at(r.street, 50, 50), at(r.street, 39, 50)], kind).toEqual([LAWN, LAWN, cls, 0]);
  }
});

it('the ragged hem of gravel beside a drawn path goes, a square of gravel stays', () => {
  const p = new Uint8Array(N * N).fill(LAWN);
  put(p, 38, 38, 62, 62, 3);
  put(p, 62, 40, 80, 60, 3);
  const { picture } = reasonGround(p, N, M, [], { ...none, streets: street('path_gravel') });
  expect([at(picture, 39, 50), at(picture, 50, 39), at(picture, 70, 50)]).toEqual([LAWN, LAWN, 3]);
});

describe('a carriageway that only the structures file draws', () => {
  it('keeps the ground under it laid, far from every house', () => {
    const p = new Uint8Array(N * N).fill(LAWN);
    put(p, 40, 40, 60, 60, ASPHALT);
    expect(at(reasonGround(p, N, M, [], none).picture, 50, 50)).toBe(LAWN);
    const driven = reasonGround(p, N, M, [], { ...none, decks: street('road_motorway') });
    expect([at(driven.picture, 50, 50), at(driven.street, 50, 50)]).toEqual([ASPHALT, ASPHALT]);
    expect(at(reasonGround(p, N, M, [], { ...none, decks: street('concrete') }).picture, 50, 50)).toBe(LAWN);
  });
});

describe('the ground under a bridge', () => {
  // flat ground at 30 m, a deck 40 … 60 m both ways and the roadway the photo shows there
  const heights = new Float32Array(51 * 51).fill(30);
  const roads = [{ line: [39, 50, 61, 50], width: 21, bridge: true }];
  const seen = (beside: number): Uint8Array => {
    const p = new Uint8Array(N * N).fill(beside);
    put(p, 39.5, 39.5, 60.5, 60.5, ASPHALT);
    return p;
  };
  const made = (y: number, p: Uint8Array, more: Partial<Reasons> = {}) => planGround(p, N, M, [], { ...none, decks: street('road_asphalt', y), heights, roads, ...more });
  const both = (r: ReturnType<typeof made>, x: number, z: number): number[] => [at(r.classes, x, z), at(r.drawn!, x, z)];
  it('stays laid below a low deck, and where the heights are not asked for', () => {
    for (const r of [made(32.5, seen(MEADOW)), made(30, seen(MEADOW)), made(38, seen(MEADOW), { heights: null })]) expect(both(r, 50, 50)).toEqual([ASPHALT, ASPHALT]);
  });
  it('is what lies beside a high one, without a border where the deck ends', () => {
    for (const c of [MEADOW, LAWN]) {
      const r = made(38, seen(c));
      for (const x of [40, 50, 59.5]) expect([...both(r, x, 50), at(r.distance!, x, 50)]).toEqual([c, c, 1]);
    }
  });
  it('is taken from the nearer side, and left alone beside water', () => {
    const p = seen(MEADOW);
    put(p, 60.5, 0, 100, 100, WATER);
    const r = made(38, p);
    expect([both(r, 44, 50), both(r, 57, 50)]).toEqual([[MEADOW, MEADOW], [ASPHALT, ASPHALT]]);
  });
  it('stays laid where the map has a car park, and where a street of the ground runs', () => {
    expect(both(made(38, seen(MEADOW), { areas: [{ kind: 'parking', rings: [box(40, 40, 60, 60)] }] }), 50, 50)).toEqual([ASPHALT, ASPHALT]);
    expect(at(made(38, seen(MEADOW), { streets: street('road_asphalt', 30) }).classes, 50, 50)).toBe(ASPHALT);
  });
  it('changes nothing beside the bridge', () => {
    // a roadway that goes on far beyond the deck keeps its outline there
    const p = new Uint8Array(N * N).fill(MEADOW);
    put(p, 5, 45, 95, 55, ASPHALT);
    const long = [{ line: [5, 50, 95, 50], width: 10, bridge: true }];
    const [a, b] = [made(38, p, { roads: long, heights: null }), made(38, p, { roads: long })];
    for (let z = 0.25; z < 100; z += M) for (let x = 0.25; x < 100; x += M) if (Math.max(Math.abs(x - 50), Math.abs(z - 50)) > 15) expect(both(b, x, z)).toEqual(both(a, x, z));
    expect(both(b, 50, 50)).toEqual([MEADOW, MEADOW]);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { chooseCarports, fits, KINDS, NEIGHBOURS, type Carport, type CarportKind } from '../../src/world/carports/choose';
import { fitCarport } from '../../src/world/carports/fit';
import { carportBodies, carsUnder } from '../../src/world/carports/place';

const carport = (kind: CarportKind, width: number, depth: number, more: Partial<Carport> = {}): Carport => ({
  id: 'c', tile: 't', ring: [], x: 0, z: 0, rotation: 0, width, depth, kind, left: false, right: false, back: false, terrace: false, seed: 0.37, wear: 0.4, ...more,
});
const flat = (): number => 0;
const SIZES = [[2.6, 5], [3.4, 6.2], [5.6, 5.8], [3.2, 9.5], [6.8, 7.4]] as const;
const catalogue = JSON.parse(readFileSync('public/models/vehicles/parked.json', 'utf8')) as Parameters<typeof carsUnder>[1];
const cars = Object.values(catalogue.models);

/** A street with a row of roofs on posts beside a road. */
const street = (ids: number[]) => ({
  id: 't', roads: [{ kind: 'residential', width: 6, points: [-100, 0, 0, 0, 100, 0], line: [-100, 0, 0, 0, 100, 0] }],
  buildings: ids.map((i) => ({ id: `b${i}`, fn: '51009_1610', h: 2.6, ring: [i * 9, 8, i * 9 + 3.4, 8, i * 9 + 3.4, 14, i * 9, 14] })),
});

describe('fitting', () => {
  for (const kind of KINDS)
    for (const [w, d] of SIZES) {
      const c = carport(kind, w, d);
      if (!fits(kind, c)) continue;
      test(`${kind} ${w} × ${d}: no timber is stretched, nothing hangs beyond the plot, a small car fits`, () => {
        const { parts, bodies, opening } = fitCarport(c, flat);
        for (const p of parts) if (p.scale && ['timber', 'post', 'board', 'upright', 'brace', 'steel', 'rail', 'rib', 'pier', 'slab', 'door'].includes(p.part)) throw new Error(`${p.part} is scaled`);
        for (const p of parts) if (p.part === 'pantile') for (const k of p.scale!) expect(Math.abs(k - 1)).toBeLessThan(0.12);
        for (const b of bodies) {
          expect(Math.abs(b.at[0]) + b.half[0]).toBeLessThanOrEqual(w / 2 + 0.05);
          expect(Math.abs(b.at[2]) + b.half[2]).toBeLessThanOrEqual(d / 2 + 0.05);
        }
        const bays = kind === 'concrete' && w > 5 ? 2 : 1;
        expect(cars.some((m) => m.size[0]! + 0.3 <= opening.width && m.size[1]! + 0.2 <= opening.height), `opening ${opening.width}`).toBe(true);
        // the way in is free: no post or wall in the front half of the opening
        for (const b of bodies) if (b.at[2] < 0) expect(Math.abs(b.at[0]) - b.half[0] > opening.width / 2 - 0.2 || (bays === 2 && Math.abs(b.at[0]) < 0.2)).toBe(true);
      });
    }

  test('a longer carport gets more boards and posts, each of the same thickness', () => {
    const count = (d: number, part: string): number => fitCarport(carport('timber', 3.4, d), flat).parts.filter((p) => p.part === part).length;
    expect(count(9.5, 'post')).toBeGreaterThan(count(5, 'post'));
    expect(count(9.5, 'timber')).toBeGreaterThan(count(5, 'timber'));
  });

  test('every post goes down to its own ground', () => {
    const slope = (x: number): number => Math.min(0, -0.1 * (x + 2));
    for (const p of fitCarport(carport('timber', 3.4, 6), (x) => slope(x)).parts.filter((q) => q.part === 'post')) expect(p.at[1] - p.size![1] / 2).toBeCloseTo(slope(p.at[0]) + 0.05, 5);
  });

  test('a car under it stands clear of posts, walls and shed', () => {
    const stood = new Map<string, number>();
    for (const kind of KINDS) for (const [w, d] of [...SIZES, [4.6, 6.8], [4.6, 7.2], [5.4, 5.6]] as const) for (let i = 0; i < 60; i++) for (const left of [false, true]) {
      const c = carport(kind, w, d, { seed: (i + 0.5) / 60, left });
      if (!fits(kind, c)) continue;
      for (const car of carsUnder([c], catalogue, flat)) {
        stood.set(kind, (stood.get(kind) ?? 0) + 1);
        const [cw, , cl] = catalogue.models[car.model]!.size;
        for (const b of fitCarport(c, flat).bodies) {
          const apart = Math.max(Math.abs(b.at[0] - car.x) - b.half[0] - cw! / 2, Math.abs(b.at[2] - car.z) - b.half[2] - cl! / 2);
          expect(apart, `${kind} ${w} × ${d} ${car.model}`).toBeGreaterThan(0.05);
        }
      }
    }
    for (const kind of KINDS) expect(stood.get(kind) ?? 0, kind).toBeGreaterThan(5);
  });

  test('solid parts stand where the carport stands', () => {
    const list = carportBodies([carport('steel', 4.6, 5.6, { x: 100, z: 50, rotation: Math.PI / 2 })], () => 40);
    expect(list.length).toBeGreaterThan(3);
    for (const b of list) expect(Math.hypot(b.x - 100, b.z - 50)).toBeLessThan(4);
    expect(list.every((b) => Math.abs(b.y - 40) < 0.2)).toBe(true);
  });
});

describe('choice', () => {
  type Tiles = Parameters<typeof chooseCarports>[0];
  const choose = (ids: number[], not = new Set<string>()): Carport[] => chooseCarports([street(ids)] as unknown as Tiles, not as unknown as Parameters<typeof chooseCarports>[1]);

  test('neighbours differ, and the order of the list changes nothing', () => {
    const list = choose([0, 1, 2, 3, 4, 5]);
    expect(list).toHaveLength(6);
    const kinds = (l: Carport[]): string => l.map((c) => `${c.id}:${c.kind}`).sort().join();
    expect(kinds(choose([5, 3, 1, 0, 2, 4]))).toBe(kinds(list));
    for (const a of list) for (const b of list) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 12) expect(a.kind).not.toBe(b.kind);
    expect(NEIGHBOURS).toBeGreaterThan(12);
  });

  test('behind a house, out of reach of a car, it is a light roof over a terrace', () => {
    const t = street([0, 6]);
    const house = { id: 'h', fn: '31001_1010', h: 8, ring: [-6, 1, 12, 1, 12, 8, -6, 8] };
    (t.buildings as unknown[]).push(house);
    const list = chooseCarports([t] as unknown as Tiles, new Set<never>() as unknown as Parameters<typeof chooseCarports>[1]);
    const [behind, free] = [list.find((c) => c.x < 10)!, list.find((c) => c.x > 40)!];
    expect(behind.terrace).toBe(true);
    expect(['timber', 'steel']).toContain(behind.kind);
    expect(free.terrace).toBe(false);
  });

  test('porches and large roofs stay what they were', () => {
    const t = street([0, 5]);
    t.buildings[0]!.ring = [0, 8, 1.2, 8, 1.2, 9, 0, 9];
    t.buildings[1]!.ring = [45, 8, 65, 8, 65, 30, 45, 30];
    expect(chooseCarports([t] as unknown as Tiles, new Set<never>() as unknown as Parameters<typeof chooseCarports>[1])).toHaveLength(0);
  });
});

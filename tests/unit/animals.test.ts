import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import sites from '@region/content/animals/sites.json';
import type { TileData } from '../../src/core/types';
import { AnimalGround } from '../../src/world/animals/ground';
import { flockIn } from '../../src/world/animals/flocks';
import { MOST, birdWater, clearOf, outdoors, pensOf, skyAt, wishFor, type Site } from '../../src/world/animals/places';
import { Herds } from '../../src/vendor/ruhrside/animals/herds';
import { WaterBirds } from '../../src/vendor/ruhrside/animals/water-birds';
import { KINDS, SPECIES, readBodies, beastShape } from '../../src/vendor/ruhrside/animals/beasts';
import { breedFor, DOGS } from '../../src/vendor/ruhrside/animals/dogs';
import type { HerdsOf, WaterBirdsOf } from '../../src/vendor/ruhrside/animals/types';

const box = (x: number, z: number, w: number, d: number): number[] => [x, z, x + w, z, x + w, z + d, x, z + d];
const area = (id: string, kind: string, ring: number[], more: object = {}): object => ({ id, kind, rings: [ring], ...more });
/** A tile full of areas, with a road, a path and a railway through it. */
const tile = (): TileData => ({
  buildings: [], trees: 0, barriers: [], square: { x0: 0, x1: 500, z0: 0, z1: 500 }, water: [],
  roads: [{ id: 'r', class: 'residential', width: 6, line: [0, 250, 500, 250] }, { id: 'p', class: 'footway', width: 2, line: [250, 0, 250, 500] }],
  rails: [{ id: 't', class: 'rail', width: 3, line: [0, 100, 500, 100] }],
  areas: Array.from({ length: 60 }, (_, i) => area(`a${i}`, ['meadow', 'forest', 'park', 'farmyard', 'cemetery'][i % 5]!, box((i % 3) * 160, (Math.floor(i / 3) % 3) * 160, 180, 180))),
}) as unknown as TileData;

describe('who lives where', () => {
  it('keeps every place off roads, paths and rails, and gives the same ones again', () => {
    const t = tile();
    const pens = pensOf(t, 6, [], breedFor);
    expect(pens.length).toBeGreaterThan(8);
    for (const p of pens) {
      for (let i = 0; i < 400; i++) {
        const [x, z] = [p.x - 45 + (i % 20) * 4.5, p.z - 45 + Math.floor(i / 20) * 4.5];
        if (!p.free(x, z)) continue;
        expect(Math.abs(z - 250), p.key).toBeGreaterThan(3 + 4.9);
        expect(Math.abs(z - 100), p.key).toBeGreaterThanOrEqual(6);
        if (!p.herd.some((s) => s in DOGS)) expect(Math.abs(x - 250), p.key).toBeGreaterThan(1 + 1.5);
      }
    }
    expect(pensOf(t, 6, [], breedFor).map((p) => [p.key, p.x, p.z, p.herd])).toEqual(pens.map((p) => [p.key, p.x, p.z, p.herd]));
  });
  it('a point on a road is not clear, one on a path only for dogs', () => {
    const clear = clearOf(tile());
    expect(clear(100, 250, false)).toBe(false);
    expect(clear(250, 180, true)).toBe(false);
    expect(clear(250, 180, false)).toBe(true);
    expect(clear(60, 101, false)).toBe(false);
  });
  it('cows and sheep are indoors in winter', () => {
    const inside = (month: number): string[] => pensOf(tile(), month, [], breedFor).flatMap((p) => p.herd);
    expect(inside(6)).toEqual(expect.arrayContaining(['cow', 'sheep']));
    expect(inside(1)).not.toContain('cow');
    expect(inside(1)).not.toContain('sheep');
    expect(outdoors('horse', 1)).toBe(true);
  });
  it('has the middle of a place neither in a pond nor in a house', () => {
    const square = (x: number, z: number, r: number): number[] => [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r];
    const [pond, house] = [square(230, 250, 28), square(285, 250, 18)];
    for (let i = 0; i < 40; i++) {
      const t = { roads: [], rails: [], areas: [{ id: `w${i}`, kind: 'meadow', name: 'Reitweide', area: 14400, rings: [square(250, 250, 60)] }], water: [{ rings: [pond] }], buildings: [{ ring: house }] } as unknown as TileData;
      const [p] = pensOf(t, 6, [], breedFor);
      expect(Math.abs(p!.x - 230) < 28 && Math.abs(p!.z - 250) < 28).toBe(false);
      expect(Math.abs(p!.x - 285) < 18 && Math.abs(p!.z - 250) < 18).toBe(false);
    }
  });

  it('ends inside its tile where the area is cut at the edge: the next tile may not exist', () => {
    const t = { roads: [], rails: [], areas: [{ id: 'w1', kind: 'meadow', name: 'Reitweide', area: 2500, rings: [[450, 450, 500, 450, 500, 500, 450, 500]] }] } as unknown as TileData;
    const [p] = pensOf(t, 6, [], breedFor);
    expect(p!.box.x1).toBeLessThan(500);
    expect(p!.box.z1).toBeLessThan(500);
  });

  it('puts horses on riding grounds and nobody on a playground', () => {
    const ring = box(0, 0, 40, 30);
    expect(wishFor(area('x', 'pitch', ring, { sport: 'equestrian' }) as never, () => 0.5, 1)?.herd).toEqual(['horse', 'horse']);
    expect(wishFor(area('x', 'pitch', ring, { sport: 'soccer' }) as never, () => 0.5, 1)).toBeNull();
    expect(wishFor(area('x', 'playground', ring) as never, () => 0.1, 6)).toBeNull();
  });
  it('every animal has a place, and copies enough of it', () => {
    const met = new Set<string>((sites as unknown as Site[]).flatMap((s) => Object.keys(s.herd)));
    for (let i = 0; i < 400; i++) {
      let n = i / 400;
      const luck = (): number => (n = (n * 7.31 + 0.137) % 1);
      for (const kind of ['meadow', 'forest', 'park', 'farmyard']) wishFor(area('x', kind, box(0, 0, 200, 200)) as never, luck, 6)?.herd.forEach((s) => met.add(s === 'dog' ? breedFor(luck()) : s));
    }
    met.add('horse');
    expect([...SPECIES, 'horse'].filter((s: string) => !met.has(s))).toEqual([]);
    for (const s of met) expect(MOST[s], s).toBeGreaterThan(0);
  });
  it('leaves swimming pools and sewage works to people', () => {
    const rings = [box(0, 0, 25, 10)];
    expect(birdWater({ rings })).toBeNull();
    expect(birdWater({ rings, water: 'wastewater' })).toBeNull();
    expect(birdWater({ rings, water: 'pond' })).toBe('pond');
    expect(birdWater({ rings: [box(0, 0, 300, 90)], water: 'river' })).toBe('river');
  });
  it('knows day and dusk', () => {
    expect(skyAt(13, 12).day).toBe(1);
    expect(skyAt(23, 6).day).toBe(0);
    expect(skyAt(16.5, 12).dusk).toBe(true);
    expect(skyAt(12, 12).dusk).toBe(false);
  });
});

/** Grass with a pond at (300, 300) and a fence at x = 30; nothing else in the way. */
const inPond = (x: number, z: number, at = { x: 300, z: 300, r: 40 }): boolean => Math.hypot(x - at.x, z - at.z) < at.r;
const ground = (t: TileData, month: number, pond?: { x: number; z: number; r: number }): AnimalGround => {
  const g = new AnimalGround(
    { surfaceAt: (x, z) => (inPond(x, z, pond) ? 8 : 5), standAt: () => 40, streetAt: () => 40, isLoaded: () => true, isSolid: () => true },
    { standsFree: (x: number, _y: number, _z: number, half: { x: number }) => Math.abs(x - 30) > half.x, castRay: () => null } as never,
  );
  g.square('0_0', t, pensOf(t, month, [], breedFor));
  return g;
};

describe('how they live', () => {
  it('stay in their place, run from a car and never stand on water', () => {
    KINDS.rabbit.dusk = true;
    const g = ground(tile(), 6);
    const herds = new Herds(g, { seed: 1, ready: g.ready }) as unknown as HerdsOf;
    const eye = { x: 250, z: 180 };
    const car = { x: 0, y: 40, z: 250, v: 14, car: true, there: true };
    let most = 0;
    for (let i = 0; i < 6000; i++) {
      car.x = (i * 0.25) % 500;
      herds.update(1 / 30, car, 1, eye, []);
      if (i % 200) continue;
      for (const p of herds.pens) for (const a of p.animals ?? []) {
        most++;
        expect(Number.isFinite(a.x + a.y + a.z + a.h), `${a.species} ${a.x} ${a.y} ${a.z} ${a.h} ${a.mode} ${a.size} ${a.v}`).toBe(true);
        expect(inPond(a.x, a.z), p.key).toBe(false);
        expect(Math.abs(a.z - 250), `${a.species} on the road`).toBeGreaterThan(6);
      }
    }
    expect(most).toBeGreaterThan(100);
  });
  it('an animal that was taken away does not come back', () => {
    const g = ground(tile(), 6);
    const herds = new Herds(g, { seed: 1, ready: g.ready }) as unknown as HerdsOf;
    const far = { x: 250, y: 40, z: 180, v: 0, car: false, there: false };
    for (let i = 0; i < 2000; i++) herds.update(1 / 30, far, 1, far, []);
    const pen = herds.pens.find((p) => p.animals?.length)!;
    const one = pen.animals![0]!;
    herds.take(one);
    for (let i = 0; i < 600; i++) herds.update(1 / 30, far, 1, far, []);
    expect(pen.animals!.some((a) => a.home === one.home)).toBe(false);
  });
  it('water birds are on natural water, and young swans only in season', () => {
    const t = tile();
    t.water = [{ id: 'w', kind: 'water', water: 'lake', rings: [Array.from({ length: 48 }, (_, i) => 300 + 40 * (i % 2 ? Math.sin(Math.floor(i / 2) * 0.2618) : Math.cos(Math.floor(i / 2) * 0.2618)))] }];
    let seen = 0;
    const g = ground(t, 6);
    const birds = new WaterBirds(g, { seed: 1, ready: g.ready }) as unknown as WaterBirdsOf;
    for (let i = 0; i < 1500; i++) {
      birds.update(1 / 30, { x: 300, z: 300 }, { day: 1 });
      for (const b of birds.groups.flatMap((k) => k.birds)) {
        seen++;
        expect(Number.isFinite(b.x + b.y + b.z)).toBe(true);
        if (b.state === 'swim') expect(Math.hypot(b.x - 300, b.z - 300)).toBeLessThan(43);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('water birds of a small pond fly off over the houses from whoever comes, also when he jumps away or the tile goes', () => {
    const t = tile();
    const kinds = new Set<string>();
    let [flown, high] = [0, 0];
    for (let n = 0; n < 100; n++) {
      const pond = { x: 60 + 40 * (n % 10), z: 60 + 40 * Math.floor(n / 10), r: 13 };
      const [x, z] = [pond.x, pond.z];
      t.water = [{ id: 'w', kind: 'water', water: 'pond', rings: [Array.from({ length: 48 }, (_, i) => (i % 2 ? z + 13 * Math.sin(Math.floor(i / 2) * 0.2618) : x + 13 * Math.cos(Math.floor(i / 2) * 0.2618)))] }];
      t.buildings = [{ id: 'b', fn: '', h: 30, ring: [x + 25, z - 10, x + 45, z - 10, x + 45, z + 10, x + 25, z + 10] }];
      const g = ground(t, 6, pond);
      const birds = new WaterBirds(g, { seed: n + 1, ready: g.ready }) as unknown as WaterBirdsOf;
      const eye = { x, z };
      const run = (steps: number, comes: 'nobody' | 'runner' | 'car' | 'boat' | 'swimmer'): void => {
        for (let i = 0; i < steps; i++) {
          const b = birds.groups.flatMap((k) => k.birds)[0];
          const at = { x: (b?.x ?? x) + 0.6, z: (b?.z ?? z) + 0.3, y: 40 };
          birds.update(1 / 30, eye, {
            day: 1,
            who: comes === 'nobody' || comes === 'boat' ? [] : [{ ...at, v: comes === 'car' ? 14 : 4, car: comes === 'car', swims: comes === 'swimmer' }],
            boats: comes === 'boat' ? [{ ...at, vx: 5, vz: 0, heading: Math.PI / 2, L: 5, B: 2 }] : [],
          } as never);
          for (const k of birds.groups.flatMap((q) => q.birds)) {
            expect(Number.isFinite(k.x + k.y + k.z)).toBe(true);
            if (k.state === 'fly') [flown, high] = [flown + 1, Math.max(high, k.y)];
          }
        }
      };
      run(200, 'nobody');
      for (const k of birds.groups) kinds.add(k.species);
      run(150, (['runner', 'car', 'boat', 'swimmer'] as const)[n % 4]!);
      if (n % 2) Object.assign(eye, { x: 5000, z: 5000 });
      g.keep(() => false);
      run(200, 'nobody');
    }
    expect([...kinds].sort()).toEqual(['coot', 'goose', 'heron', 'mallard', 'swan']);
    expect(flown).toBeGreaterThan(100);
    expect(high).toBeGreaterThan(70); // the house is 30 m high and stands on 40
  });
  it('crows are on fields, gulls on the river', () => {
    const of = (kind: 'field' | 'river'): Set<string> => new Set(Array.from({ length: 200 }, (_, i) => flockIn(i, 3, { kind: () => kind, height: () => 1, free: () => true })?.sort).filter((s) => !!s) as string[]);
    expect([...of('field')]).toEqual(['crow']);
    expect([...of('river')]).toEqual(['gull']);
  });
});

describe('bodies', () => {
  it('every kind unpacks to a sound shape, near and far', () => {
    const raw = gunzipSync(readFileSync('public/vendor/ruhrside/animals/bodies.bin'));
    readBodies(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    for (const s of Object.keys(MOST)) for (const far of [false, true]) {
      const shape = beastShape(s, far);
      expect(shape.index!.count, s).toBeGreaterThan(300);
      for (const name of Object.keys(shape.attributes)) expect(shape.attributes[name]!.array.every(Number.isFinite), `${s} ${name}`).toBe(true);
    }
  });
});

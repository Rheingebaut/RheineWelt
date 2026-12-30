// Puddles that a car knows of: the same rule for the picture and the wheels, what is thrown, and who gets wet at a stop.
import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Waiting, spotsAt, stopsOf } from '../../src/people/waiting';
import { FIXED_DT } from '../../src/player/physics';
import { LINES, THROW, soaks, throwOf, type Burst } from '../../src/vehicles/puddles/rules';
import { PuddleSpray, THROWS_MOST } from '../../src/vehicles/puddles';
import { CELL_GLSL, POOL, cell, gutter, poolDepth, toKerb } from '../../src/world/weather/pools';
import { rng } from './helpers';
import { makeTown, noTown, populate, type Town } from './people-helper';

const note = (what: string, value: unknown): void => {
  if (process.env.PUDDLES_LOG) appendFileSync(process.env.PUDDLES_LOG, `${what}: ${JSON.stringify(value, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}\n`);
};
const spot = { full: 1, hollow: 0, gutter: 0, street: true, flat: true };

describe('where water stands', () => {
  it('hashes whole numbers as unsigned 32-bit sums do on a graphics card', () => {
    const [a, b, c] = [...CELL_GLSL.matchAll(/(\d{6,})u/g)].map((m) => BigInt(m[1]!));
    const U = (n: bigint): bigint => BigInt.asUintN(32, n);
    for (const [x, y] of [[0, 0], [1, 0], [-1, -7], [812, -5311], [-40000, 39999]] as const) {
      let h = U(BigInt(x) * a! + BigInt(y) * b!);
      h = U((h ^ (h >> 13n)) * c!);
      expect(cell(x, y)).toBe(Number((h ^ (h >> 16n)) & 65535n) / 65535);
    }
  });

  it('covers some of a level road in rain, none when dry, more in a hollow and at the kerb', () => {
    const share = (o: Partial<typeof spot>): number => {
      let wet = 0;
      for (let i = 0; i < 10000; i++) if (poolDepth({ ...spot, ...o, x: (i % 100) * 0.7, z: Math.floor(i / 100) * 0.7 }) > THROW.least) wet++;
      return wet / 10000;
    };
    const level = share({});
    note('share of a level road under water', { level, half: share({ full: 0.5 }), hollow: share({ hollow: 0.6 }), kerb: share({ gutter: 0.8, flat: false }) });
    expect(share({ full: 0 })).toBe(0);
    expect(level).toBeGreaterThan(0.05);
    expect(level).toBeLessThan(0.35);
    expect(share({ hollow: 0.6 })).toBeGreaterThan(level);
    expect(share({ gutter: 0.8, flat: false })).toBeGreaterThan(share({ flat: false }));
  });

  it('knows the kerb by its step', () => {
    const road = (x: number): number => (x > 2 ? 0.12 : 0);
    expect(toKerb(1.7, 0, road)).toBeLessThan(0.5);
    expect(toKerb(0, 0, road)).toBe(1);
    expect(gutter(1)).toBe(0);
    expect(gutter(0.31)).toBeCloseTo(0.8, 1);
    expect(POOL.gutter).toBeGreaterThan(0);
  });
});

describe('what a wheel throws', () => {
  const at = (kmh: number, depth = 0.03): number => throwOf(depth, kmh / 3.6)?.reach ?? 0;
  it('goes further the faster and the deeper', () => {
    note('metres to the side at 20, 50, 80 km/h', [at(20), at(50), at(80)]);
    expect(at(5)).toBe(0);
    expect(at(20)).toBeGreaterThan(0.3);
    expect(at(20)).toBeLessThan(at(50));
    expect(at(50)).toBeLessThan(at(80));
    expect(at(80)).toBeLessThan(8);
    expect(at(50, 0.006)).toBeLessThan(at(50));
    expect(throwOf(0.001, 20)).toBeNull();
  });
  it('soaks who stands beside, not behind the car, on the other side or on a bridge', () => {
    const b: Burst = { ...throwOf(0.03, 14)!, x: 0, y: 0, z: 0, ox: 1, oz: 0, fx: 0, fz: -1, speed: 14 };
    expect(soaks(b, 1.2, 0)).not.toBeNull();
    expect(soaks(b, -1.2, 0)).toBeNull();
    expect(soaks(b, 1.2, 4)).toBeNull();
    expect(soaks(b, 12, 0)).toBeNull();
    expect(soaks(b, 1.2, 0, 4)).toBeNull();
    expect(soaks(b, 0.5, 0)!.much).toBeGreaterThan(soaks(b, 2, 0)!.much);
  });
  it('has short lines', () => {
    for (const l of LINES) expect(l.length).toBeLessThan(60);
  });
});

describe.skipIf(!!noTown)('past the stop at the Orangerie', () => {
  let town: Town;
  beforeAll(async () => {
    vi.spyOn(Math, 'random').mockImplementation(rng(5));
    town = await makeTown();
  }, 60_000);

  it('finds the real kerb there by its step', () => {
    // from the middle of the road to the pavement: the first step up, and what is known just before it
    const found: number[] = [];
    for (let z = -560; z < -535; z += 0.5) {
      for (let x = 249; x > 240; x -= 0.05) {
        const step = town.standAt(x - 0.1, z)! - town.standAt(x, z)!;
        if (step < 0.04) continue;
        found.push(toKerb(x + 0.3, z, town.standAt));
        break;
      }
    }
    note('kerb at the stop: found of 50, known 0.3 m before it', [found.length, found.filter((d) => d < 0.6).length]);
    expect(found.length).toBeGreaterThan(30);
    expect(found.filter((d) => d < 0.6).length / found.length).toBeGreaterThan(0.9);
  });

  it('somebody waits there when one drives up to it', async () => {
    const t = populate(town, { x: 252, z: -790 });
    t.me.heading = Math.PI;
    const waiting = new Waiting({ standAt: town.standAt, nearestRoad: town.net.nearestRoad.bind(town.net), mapTiles: town.data, isSolid: () => true } as never);
    const ms: number[] = [];
    for (let i = 0; i < 60 * 15.7; i++) {
      t.me.z += 50 / 3.6 / 60;
      const from = performance.now();
      waiting.update(1 / 60, t.me, t.walkers);
      ms.push(performance.now() - from);
      t.tick();
    }
    const there = t.walkers.list.filter((w) => w.post && Math.hypot(w.x - 243.5, w.z + 548.5) < 15).length;
    note('waiting when 25 m away', { there, z: t.me.z, worstMs: Math.max(...ms) });
    expect(there).toBeGreaterThan(1);
    t.end();
  });

  it.each([20, 50, 80])('at %i km/h', async (kmh) => {
    const stop = stopsOf(town.data).sort((a, b) => Math.hypot(a.x - 243, a.z + 546) - Math.hypot(b.x - 243, b.z + 546))[0]!;
    expect(Math.hypot(stop.x - 243, stop.z + 546)).toBeLessThan(20);
    const road = town.net.nearestRoad(stop.x, stop.z, { for: 'car', maxDistance: 16 })!;
    const ground = { standAt: town.standAt, nearestRoad: town.net.nearestRoad.bind(town.net) };
    const spots = spotsAt(ground as never, (x, z, y) => town.free(x, z, y), stop);
    expect(spots.length).toBeGreaterThan(1);
    const t = populate(town, { x: road.x, z: road.z });
    t.walkers.stand('stop', spots);
    for (let i = 0; i < 60; i++) t.tick();
    await t.load();
    for (let i = 0; i < 60; i++) t.tick();
    // along the kerb of the stop, as a driver goes who means it
    const right = { x: Math.cos(road.heading), z: -Math.sin(road.heading) };
    const side = Math.sign((stop.x - road.x) * right.x + (stop.z - road.z) * right.z);
    const [one, two] = [spots[0]!, spots.at(-1)!];
    const along = Math.atan2(-(two.x - one.x), -(two.z - one.z));
    const travel = side > 0 ? road.heading : road.heading + Math.PI;
    const heading = Math.cos(along - travel) > 0 ? along : along + Math.PI;
    // parallel to those who wait, its side 35 cm from the kerb for the nearest of them
    const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)];
    const line = spots.map((p) => ({ along: (p.x - stop.x) * fx + (p.z - stop.z) * fz, right: -(p.x - stop.x) * fz + (p.z - stop.z) * fx }));
    const off = Math.min(...line.map((p) => p.right)) - 1.1 - 0.35 - 0.9;
    const start = { x: stop.x - fz * off - fx * 14, z: stop.z + fx * off - fz * 14 };
    const car = t.drive(start.x, start.z, heading);
    const sounds: number[] = [];
    let asked = 0;
    let now = 0;
    let alive = 0;
    const flights: [number, number][] = [];
    let ms = 0;
    const spray = new PuddleSpray({
      scene: t.scene, camera: t.camera, renderer: { getDrawingBufferSize: (v: THREE.Vector2) => v.set(1600, 900) } as never,
      events: { emit: (_: string, e: { gain: number }) => sounds.push(e.gain) } as never,
      player: { mode: 'car', car },
      poolAt: (x, z) => {
        const from = performance.now();
        const street = town.kindAt(x, z) === 'asphalt';
        const d = poolDepth({ ...spot, x, z, street, gutter: street ? gutter(toKerb(x, z, town.standAt)) : 0 });
        ms += performance.now() - from;
        asked++;
        return d;
      },
      roadLiftAt: () => 0, low: () => false, hit: (b) => { flights.push([now, b.seconds]); t.walkers.splash(b); },
    });
    for (let i = 0; i < 40; i++) { car.fixedUpdate(null, FIXED_DT); town.physics.step(); car.afterStep(FIXED_DT); }
    let wetWheels = 0;
    const steps = Math.round((26 / (kmh / 3.6)) * 60);
    for (let i = 0; i < steps + 240; i++) {
      if (i < steps) {
        car.body.setLinvel({ x: (fx * kmh) / 3.6, y: car.body.linvel().y, z: (fz * kmh) / 3.6 }, true);
        car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        car.body.setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, true); // on rails: the road bends here
      }
      for (let k = 0; k < Math.round(1 / 60 / FIXED_DT); k++) { car.fixedUpdate(null, FIXED_DT); town.physics.step(); car.afterStep(FIXED_DT); }
      now += 1 / 60;
      spray.update(1 / 60);
      alive = Math.max(alive, spray.state().alive);
      wetWheels += spray.depth.filter((d) => d > THROW.least).length;
      t.tick();
    }
    const c = t.walkers.counts;
    note(`${kmh} km/h`, { waiting: spots.length, wetWheels, throws: spray.counts.throws, splashed: c.splashed, soaked: c.soaked, falls: c.falls, jumps: c.jumps, sounds: sounds.length, alive, msPerWheel: ms / asked });
    expect(spray.counts.throws).toBeGreaterThan(0);
    expect(c.falls).toBe(0);
    // no throw is taken away before it has come down
    for (let i = THROWS_MOST; i < flights.length; i++) expect(flights[i]![0] - flights[i - THROWS_MOST]![0]).toBeGreaterThan(flights[i - THROWS_MOST]![1]);
    if (kmh >= 50) expect(c.splashed).toBeGreaterThan(0);
    // then all go back to where they waited, and are still wet
    for (let i = 0; i < 60 * 12; i++) t.tick();
    for (const p of spots) {
      const w = t.walkers.list.find((q) => q.post && Math.hypot(q.x - p.x, q.z - p.z) < 0.5);
      expect(w?.mode).toBe('pause');
      expect(w?.scolds).toBe(false);
    }
    if (c.soaked) expect(t.walkers.list.filter((w) => w.figure.isWet).length).toBe(c.soaked);
    t.end();
  }, 60_000);
});

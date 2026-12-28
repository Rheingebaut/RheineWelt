// The map says "water" under a bridge too. Whoever drives on the deck is not in it: no current, no bobbing, no slippery
// ground, no splashing. On a made river first, then on the Rhine bridges where the city's tiles are on this disk.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/events';
import { setSwitch } from '../../src/core/switches';
import type { GroundAt, Manifest, RoadLine, WaterShape } from '../../src/core/types';
import { nobodyStands } from '../../src/people/street';
import type { Car } from '../../src/player/car';
import { FIXED_DT, G_BUILDING, Physics, initPhysics } from '../../src/player/physics';
import { kindOf } from '../../src/vehicles/kinds';
import { Water } from '../../src/vehicles/water';
import { InTheWater } from '../../src/water';
import { level, type RiverLevel } from '../../src/water/level';
import { HeightField, parseBuildingCollision } from '../../src/world/heightgrid';
import { RaisedGround } from '../../src/world/raised';
import { SURFACE_CLASSES, type SurfaceClass } from '../../src/world/surfaces';
import { World } from '../../src/world/world';
import { readGrey } from './people-helper';
import { Ground, push } from './vehicles/ground';

beforeAll(initPhysics);
beforeAll(() => (setSwitch('current', true), setSwitch('swimming', true)));
afterAll(() => (setSwitch('current', false), setSwitch('swimming', false)));
afterEach(() => void (level.now = null));

/** The game's own World, with only what its questions about the ground need. */
function worldOf(field: HeightField, classAt: (x: number, z: number) => SurfaceClass, more: { raised?: RaisedGround; tunnel?: number } = {}): World {
  const w = new World(new THREE.Scene(), new EventBus());
  const { tunnel } = more;
  Object.assign(w, {
    field,
    ground: { surfaceAt: (x: number, z: number) => SURFACE_CLASSES.indexOf(classAt(x, z)) },
    ...(more.raised && { raised: more.raised }),
    ...(tunnel !== undefined && { openings: { has: () => false, floors: { topAt: (_x: number, _z: number, below: number) => (tunnel <= below ? tunnel : null) } } }),
  });
  return w;
}
const nameAt = (w: World, x: number, z: number, y?: number): string => SURFACE_CLASSES[w.surfaceAt(x, z, y)]!;

/** As the Player wires them (src/main.ts). */
const wetFor = (w: World, water: Water, bounds: { x0: number; x1: number; z0: number; z1: number }): InTheWater =>
  new InTheWater({ water: () => water, groundAt: w.standAt, floorAt: w.builtAt, bounds: () => bounds, firmAt: (x, z) => !['water', 'unknown'].includes(nameAt(w, x, z)), clearOfWater: w.clearOfWater, events: new EventBus(), harbour: {} as never });

/** Drives for some seconds as the player does, water included. */
function drive(physics: Physics, wet: InTheWater, car: Car, seconds: number, steer = 0, throttle = 0): void {
  for (let i = 0; i < seconds / FIXED_DT; i++) {
    wet.before(car);
    car.fixedUpdate({ throttle, steer, handbrake: false }, FIXED_DT);
    wet.after(car, FIXED_DT, true);
    physics.step();
    car.afterStep(FIXED_DT);
  }
}

/** Level ground at height 0 round the origin. */
function flat(): HeightField {
  const f = new HeightField();
  for (const x0 of [-500, 0]) for (const z0 of [-500, 0]) f.add({ x0, z0, size: 500, samples: 2, heights: new Float32Array(4) });
  return f;
}
const plate = (y: number): { vertices: Float32Array; indices: Uint32Array } => ({ vertices: new Float32Array([-50, y, -50, 50, y, -50, 50, y, 50, -50, y, 50]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });

describe('on a made river', () => {
  it('a deck, a quay and a tunnel are not water; the water itself and a wet floor just above it are', () => {
    const w = worldOf(flat(), () => 'water', { tunnel: -9 });
    expect([17, 3, 0.6, -9].map((y) => nameAt(w, 5, 5, y))).toEqual(['asphalt', 'asphalt', 'asphalt', 'asphalt']);
    expect([0, 0.2, undefined].map((y) => nameAt(w, 5, 5, y))).toEqual(['water', 'water', 'water']);
    expect(w.gripAt(5, 5, 17)).toBe(1);
    expect(w.gripAt(5, 5, 0)).toBe(0.3);
    // below the surface without a tunnel there: he is in it
    expect(nameAt(worldOf(flat(), () => 'water'), 5, 5, -9)).toBe('water');
    expect([nobodyStands(w)(5, 5, 17), nobodyStands(w)(5, 5, 0)]).toEqual([false, true]);
  });

  it('a bridge over a meadow is a road, a kerb is not, and a course laid over the grass stays what it is', () => {
    const w = worldOf(flat(), () => 'meadow');
    expect([6, 0.15, 0, undefined].map((y) => nameAt(w, 5, 5, y))).toEqual(['asphalt', 'meadow', 'meadow', 'meadow']);
    w.raise('course', plate(2));
    expect(nameAt(w, 5, 5, 2)).toBe('meadow');
    expect(nameAt(w, 5, 5, 8)).toBe('asphalt');
  });

  it('at high water a floor just above the river is dry, one just below it is not', () => {
    const w = worldOf(flat(), () => 'paved');
    // surveyed ground 4 m under the river's surface, which is the terrain now
    level.now = { water: () => 4, groundAt: () => -4, over: (_x: number, _z: number, floor: number) => 0 - floor } as unknown as RiverLevel;
    w.raise('floor', plate(0.1));
    expect([nameAt(w, 5, 5), nameAt(w, 5, 5, 0.1)]).toEqual(['water', 'asphalt']);
    w.raise('floor', plate(-0.4));
    expect(nameAt(w, 5, 5, 0)).toBe('water');
  });

  it('a car in a tunnel under the river does not swim, one on the water does', () => {
    const shapes = [{ id: 'r', kind: 'water', water: 'river', rings: [[-150, -3000, 150, -3000, 150, 3000, -150, 3000]] }, { id: 'l', kind: 'river', name: 'Rhein', width: 10, line: [0, 3000, 0, -3000] }] as unknown as WaterShape[];
    const g = new Ground(shapes);
    const w = worldOf(flat(), () => 'water', { tunnel: -9 });
    const wet = wetFor(w, g.water, g.bounds);
    const car = g.make('estate');
    expect(wet.cars!.depth(car)).toBeGreaterThan(2);
    const p = car.position();
    car.body.setTranslation({ x: p.x, y: -9 + car.rideHeight, z: p.z }, true);
    expect(wet.cars!.depth(car)).toBe(0);
  });
});

// ------------------------------------------------------------------ the real tiles
/** A place on the carriageway in mid-river, and one of the same bridge over the meadows. */
const BRIDGES = {
  'Oberkassel bridge': { tiles: ['-15_-18', '-14_-18', '-14_-17', '-14_-19'], road: 'secondary', near: { x: -6800, z: -8950 } },
  'knee bridge': { tiles: ['-15_-17', '-15_-16', '-14_-16'], road: 'trunk', near: { x: -7180, z: -7790 } },
};
const DIR = [process.env.WORLD ?? '', join(import.meta.dirname, '../../public/world-full')].find((d) => Object.values(BRIDGES).every((b) => b.tiles.every((t) => existsSync(join(d || '/none', 'tiles', t, 'surface.png'))))) ?? '';

describe.skipIf(!DIR).each(Object.entries(BRIDGES))('%s (needs public/world-full: pnpm world:get --full, or WORLD=/folder)', (name, b) => {
  const physics = (): Physics => made.physics;
  let made: { physics: Physics; world: World; water: Water; bounds: HeightField['bounds'] };
  /** Points of the carriageway over the river, 5 m apart, with the height of the deck. */
  const deck: { x: number; z: number; y: number; heading: number }[] = [];

  beforeAll(() => {
    const m = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8')) as Manifest;
    const buffer = (...path: string[]): ArrayBuffer => {
      const f = readFileSync(join(DIR, ...path));
      return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer;
    };
    const [field, raised, p] = [new HeightField(), new RaisedGround(), new Physics()];
    const shapes: WaterShape[] = [];
    const roads: RoadLine[] = [];
    const classes = new Map<string, ReturnType<typeof readGrey>>();
    for (const t of m.tiles.filter((q) => b.tiles.includes(q.id))) {
      const heights = new Float32Array(buffer('tiles', t.id, 'height.bin'));
      field.add({ x0: t.x0, z0: t.z0, size: m.tileSize, samples: m.samples, heights });
      const solid = parseBuildingCollision(buffer('tiles', t.id, 'buildings_col.bin'));
      const street = m.roads!.tiles.includes(t.id) ? parseBuildingCollision(buffer(m.roads!.path, t.id, 'collision.bin')) : null;
      if (street) raised.add(street, t.id);
      p.addTile({ id: t.id, x0: t.x0, z0: t.z0, size: m.tileSize, samples: m.samples, heights, buildingVertices: solid.vertices, buildingIndices: solid.indices, ...(street && { streetVertices: street.vertices, streetIndices: street.indices }) });
      const d = JSON.parse(readFileSync(join(DIR, 'tiles', t.id, 'data.json'), 'utf8')) as { water: WaterShape[]; roads: RoadLine[] };
      shapes.push(...d.water);
      roads.push(...d.roads);
      classes.set(t.id, readGrey(join(DIR, 'tiles', t.id, 'surface.png')));
    }
    p.step();
    const classAt = (x: number, z: number): SurfaceClass => {
      const [i, j] = [Math.floor(x / m.tileSize), Math.floor(z / m.tileSize)];
      const c = classes.get(`${i}_${j}`);
      return c ? SURFACE_CLASSES[c.data[Math.floor((z / m.tileSize - j) * c.n) * c.n + Math.floor((x / m.tileSize - i) * c.n)]!]! : 'unknown';
    };
    made = { physics: p, world: worldOf(field, classAt, { raised }), water: new Water(shapes), bounds: field.bounds };
    for (const r of roads) {
      if (!r.bridge || r.class !== b.road) continue;
      for (let i = 0; i + 3 < r.line.length; i += 2) {
        const [ax, az, bx, bz] = r.line.slice(i, i + 4) as [number, number, number, number];
        const length = Math.hypot(bx - ax, bz - az);
        for (let s = 0; s < length; s += 5) {
          const [x, z] = [ax + ((bx - ax) * s) / length, az + ((bz - az) * s) / length];
          if (made.water.typeAt(x, z) !== 'river') continue;
          const g = field.groundAt(x, z)!;
          const up = p.castRay(x, g + 1, z, 0, 1, 0, 40, G_BUILDING); // the underside; the deck's top from above it
          const down = up === null ? null : p.castRay(x, g + 1 + up + 4, z, 0, -1, 0, 6, G_BUILDING);
          if (down !== null) deck.push({ x, z, y: g + 1 + up! + 4 - down, heading: Math.atan2(-(bx - ax), -(bz - az)) });
        }
      }
    }
  });

  it('the map has water under the carriageway; at the height of the deck it is a road, at the height of the river it is water', () => {
    expect(deck.length).toBeGreaterThan(50);
    let wet = 0;
    for (const { x, z, y } of deck) {
      const at = `${name} ${x.toFixed(0)},${z.toFixed(0)}`;
      const river = made.world.groundAt(x, z)!;
      expect(y - river, at).toBeGreaterThan(8);
      if (nameAt(made.world, x, z) !== 'water') continue;
      wet++;
      expect(nameAt(made.world, x, z, y), at).toBe('asphalt');
      expect(made.world.gripAt(x, z, y), at).toBe(1);
      expect(nameAt(made.world, x, z, river), at).toBe('water');
    }
    expect(wet / deck.length).toBeGreaterThan(0.9);
  });

  const middle = () => deck.reduce((a, q) => (Math.hypot(q.x - b.near.x, q.z - b.near.z) < Math.hypot(a.x - b.near.x, a.z - b.near.z) ? q : a));
  const carOn = (y: number, grip: Car['gripAt']): { car: Car; wet: InTheWater } => {
    const { world, water, bounds } = made;
    const { x, z, heading } = middle();
    const car = kindOf('estate').make({ physics: physics(), groundAt: world.standAt as GroundAt, water: () => water, bounds: () => bounds }, x, z, heading);
    car.placeUpright(x, z, heading, y);
    car.gripAt = grip;
    const wet = wetFor(world, water, bounds);
    drive(physics(), wet, car, 1);
    return { car, wet };
  };

  it('a car standing on the deck stays where it is and is not lowered; at the height of the river it floats off downstream', () => {
    const { x, z, y } = middle();
    expect(Math.hypot(made.water.current(x, z).x, made.water.current(x, z).z)).toBeGreaterThan(1);
    const on = carOn(y, made.world.gripAt);
    const from = { ...on.car.position() };
    drive(physics(), on.wet, on.car, 4);
    const to = on.car.position();
    expect(to.y - on.car.rideHeight - y).toBeGreaterThan(-0.4);
    expect([on.wet.cars!.depth(on.car), on.wet.drowned(on.car), on.car.sunk]).toEqual([0, false, 0]);
    const stood = Math.hypot(to.x - from.x, to.z - from.z);
    on.car.dispose();

    const river = made.world.groundAt(x, z)!;
    const under = carOn(river, made.world.gripAt);
    const start = { ...under.car.position() };
    drive(physics(), under.wet, under.car, 4);
    const end = under.car.position();
    const floated = Math.hypot(end.x - start.x, end.z - start.z);
    expect(under.wet.drowned(under.car)).toBe(true);
    expect(under.car.sunk).toBeGreaterThan(0.3);
    console.info(`${name}: in 4 s the car on the deck moved ${stood.toFixed(2)} m, the one in the river ${floated.toFixed(2)} m`);
    expect(stood).toBeLessThan(0.3);
    expect(floated).toBeGreaterThan(1.5);
    under.car.dispose();
  });

  it('a car that steers on the deck holds the road; by the map alone it slid as on wet grass or worse', () => {
    const way = (grip: Car['gripAt']): { turned: number; slip: number } => {
      const { car, wet } = carOn(middle().y, grip);
      push(car, 70);
      const from = car.heading();
      let slip = 0;
      for (let i = 0; i < 60; i++) {
        drive(physics(), wet, car, FIXED_DT, i < 30 ? 0.6 : -0.6);
        const [v, f] = [car.body.linvel(), car.forward()];
        slip = Math.max(slip, Math.abs(Math.atan2(v.x * f.z - v.z * f.x, v.x * f.x + v.z * f.z)));
      }
      const turned = Math.abs(car.heading() - from);
      car.dispose();
      return { turned, slip: (slip * 180) / Math.PI };
    };
    const [now, before] = [way(made.world.gripAt), way((x, z) => made.world.gripAt(x, z))];
    const dry = way(() => 1);
    console.info(`${name}: largest slide angle at 70 km/h, left and right: ${now.slip.toFixed(1)} degrees now, ${before.slip.toFixed(1)} by the map alone, ${dry.slip.toFixed(1)} on dry asphalt`);
    expect(now.slip).toBeCloseTo(dry.slip, 1);
    expect(Math.abs(before.slip - dry.slip)).toBeGreaterThan(0.5);
  });
});

// Who swims, drives or floats is on the water that is drawn (switch `waterLevel`), not on the terrain under it: a pond whose
// sheet lies half a metre over the ground, with one bank that rises out of the water inside the mapped line.
import * as THREE from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { GroundAt, WaterShape } from '../../src/core/types';
import { setSwitch } from '../../src/core/switches';
import type { Car } from '../../src/player/car';
import { FIXED_DT, G_GROUND, Physics, initPhysics } from '../../src/player/physics';
import { Walker } from '../../src/player/walker';
import type { Amphibian } from '../../src/vehicles/amphibian';
import { AFLOAT as SWIMS, AMPHIBIAN } from '../../src/vehicles/amphibian/numbers';
import { kindOf } from '../../src/vehicles/kinds';
import { Water } from '../../src/vehicles/water';
import { Afloat } from '../../src/water/afloat';
import { drawnWater, forgetLevels } from '../../src/water/flat-water';
import { InTheWater } from '../../src/water';
import { SWIM, Swimmer } from '../../src/water/swimmer';
import { buildGroundGeometry, buildWater } from '../../src/world/ground';
import { sampleTile, type HeightTile } from '../../src/world/heightgrid';

beforeAll(initPhysics);

const SIZE = 200;
const N = 101;
/** Land at 31, a bed at 30 with a trough 0.6 m deep across it; from x = 130 on it rises gently, still inside the mapped water. */
const shape = (x: number, z: number): number => {
  const out = Math.max(50 - x, x - 150, 50 - z, z - 150);
  if (out >= 0) return 30.6 + Math.min(0.4, out * 0.2);
  return 30 - (Math.abs(x - 80) < 12 ? 0.6 : 0) + Math.max(0, x - 130) * 0.03 + Math.max(0, 1 + out / 4) * 0.5;
};
const tile: HeightTile = { x0: 0, z0: 0, size: SIZE, samples: N, heights: Float32Array.from({ length: N * N }, (_, k) => shape((k % N) * 2, Math.floor(k / N) * 2)) };
const pond = [{ id: 'p', kind: 'water', water: 'pond', rings: [[50, 50, 150, 50, 150, 150, 50, 150]] }] as unknown as WaterShape[];
const ground: GroundAt = (x, z) => sampleTile(tile, x, z);
const top: GroundAt = (x, z) => {
  const g = ground(x, z);
  return g === null ? null : Math.max(g, drawnWater(x, z)?.level ?? g);
};
const bounds = () => ({ x0: 0, x1: SIZE, z0: 0, z1: SIZE });

let physics: Physics;
let sheet: THREE.Mesh;
let water: Water;
let level: number;
beforeEach(() => {
  for (const s of ['waterLevel', 'waterBanks', 'swimming'] as const) setSwitch(s, true);
  forgetLevels();
  physics = new Physics();
  physics.addTile({ id: 't ground', x0: 0, z0: 0, size: SIZE, samples: N, heights: tile.heights, buildingVertices: null, buildingIndices: null });
  sheet = buildWater(new THREE.Mesh(buildGroundGeometry(tile, ground, pond)), tile, { id: 't', sink: physics })!;
  physics.step();
  water = new Water(pond);
  level = drawnWater(80, 100)!.level;
});
afterEach(() => {
  sheet.geometry.dispose();
  for (const s of ['waterLevel', 'waterBanks', 'swimming'] as const) setSwitch(s, false);
});

/** The parts of the game as src/water/index.ts puts them together. */
const wet = () => new InTheWater({ water: () => water, groundAt: top, bounds, firmAt: () => true, clearOfWater: (x: number, z: number, y: number) => y > (drawnWater(x, z)?.level ?? -Infinity) + 0.2, events: { emit: () => undefined }, harbour: {} } as never);
const wheels = (c: Car): number => c.position().y - c.rideHeight;
function drive(id: string, x: number, z: number, seconds: number, controls: object | null = null, before?: (c: Car) => void) {
  const c = kindOf(id).make({ physics, groundAt: top, water: () => water, bounds }, x, z, 0) as Car;
  before?.(c);
  const w = wet().cars!;
  for (let t = 0; t < seconds; t += FIXED_DT) {
    w.before(c);
    c.fixedUpdate(controls as never, FIXED_DT);
    w.after(c, FIXED_DT);
    physics.step();
    c.afterStep(FIXED_DT);
  }
  return { c, w };
}

describe('where the water is', () => {
  it('is known exactly, and forgotten with the tile', () => {
    expect(level).toBeGreaterThan(30.05);
    expect(drawnWater(80, 100)!.over).toBeCloseTo(29.4 - level, 2);
    expect(drawnWater(20, 100)).toBeNull();
    sheet.geometry.dispose();
    expect(drawnWater(80, 100)).toBeNull();
    expect(physics.castRay(80, 35, 100, 0, -1, 0, 10, G_GROUND)).toBeCloseTo(35 - 29.4, 1);
  });

  it('ends where the ground comes out of it, not at the line of the map', () => {
    const shore = 130 + (level - 30) / 0.03;
    expect(shore).toBeLessThan(149);
    expect(water.at(shore - 1, 100)).toBe(true);
    expect(water.at(shore + 1, 100)).toBe(false);
    expect(water.painted.at(shore + 1, 100)).toBe(true);
    const bank = water.bank(shore - 2, 100, 10)!;
    expect(Math.abs(bank.distance - 2)).toBeLessThan(0.4);
  });

  it('is as deep as one sees at least', () => {
    for (const x of [70, 80, 100, 128]) expect(water.depth(x, 100)).toBeGreaterThanOrEqual(level - ground(x, 100)! - 1e-6);
    expect(water.depth(145, 100)).toBe(0);
  });
});

describe('who is in it', () => {
  it('a swimmer lies at the level and crosses the trough without going down', () => {
    const walker = new Walker(physics, top, bounds, 100, 100, 0);
    const s = new Swimmer({ water: () => water, groundAt: top, bounds, firm: () => false });
    let [low, high] = [Infinity, -Infinity];
    for (let t = 0; t < 25; t += FIXED_DT) {
      s.step(walker, { x: -1, z: 0, run: true, jump: false }, FIXED_DT);
      physics.step();
      if (t < 1) continue;
      [low, high] = [Math.min(low, walker.curr.y), Math.max(high, walker.curr.y)];
      if (walker.curr.x < 66) break;
    }
    expect(walker.curr.x).toBeLessThan(70);
    expect(s.state).toBe('swim');
    expect(high - low).toBeLessThan(0.03);
    expect(low).toBeCloseTo(level, 1);
  });

  it('a wader stands on the ground he sees: never above it, and firmly', () => {
    const walker = new Walker(physics, top, bounds, 146, 100, 0);
    const part = wet();
    let waded = 0;
    for (let t = 0; t < 12 && !part.swims; t += FIXED_DT) {
      part.walk(walker, { x: -1, z: 0, run: false, jump: false }, FIXED_DT);
      physics.step();
      if (t > 0.5) expect(walker.grounded).toBe(true);
      const { depth } = part.swimmer!;
      if (depth > 0.05) waded++;
      const { x, y, z } = walker.curr;
      expect(y - Math.min(depth, SWIM.from)).toBeLessThan(ground(x, z)! + 0.06);
    }
    expect(waded).toBeGreaterThan(30);
  });

  it('a boat and the swimming amphibious car lie at the level, also over the trough', () => {
    for (const x of [80, 110]) {
      for (const id of ['motorboat', AMPHIBIAN]) {
        const { c } = drive(id, x, 100, 5);
        expect(wheels(c), `${id} at ${x}`).toBeGreaterThan(level - 0.12);
        expect(wheels(c), `${id} at ${x}`).toBeLessThan(level + 0.12);
        c.dispose?.();
      }
    }
  });

  it('the amphibious car drives in from the bank and out again', () => {
    const c = kindOf(AMPHIBIAN).make({ physics, groundAt: top, water: () => water, bounds }, 158, 100, 0) as Amphibian;
    c.placeUpright(158, 100, Math.PI / 2);
    const w = wet().cars!;
    let [swam, deepest] = [0, 0];
    for (let t = 0; t < 60 && c.position().x > 44; t += FIXED_DT) {
      w.before(c);
      c.fixedUpdate({ throttle: 0.6, steer: 0, handbrake: false } as never, FIXED_DT);
      w.after(c, FIXED_DT);
      physics.step();
      c.afterStep(FIXED_DT);
      if (c.swim < 1) continue;
      swam += FIXED_DT;
      deepest = Math.max(deepest, c.sunk);
      expect(wheels(c)).toBeGreaterThan(level - 0.25);
    }
    expect(c.position().x).toBeLessThan(45);
    expect(swam).toBeGreaterThan(3);
    expect(deepest).toBeGreaterThan(SWIMS.draught * 0.5);
    expect(c.swim).toBe(0);
  });

  it('what lies on the bed when the sheet comes in is lifted onto the water', () => {
    const { c } = drive('motorboat', 80, 100, 3, null, (car) => {
      const p = car.position();
      car.body.setTranslation({ x: p.x, y: 29.4 + car.rideHeight, z: p.z }, true);
    });
    expect(wheels(c)).toBeGreaterThan(level - 0.12);
  });

  it('a car that rolls in loses the ground, on a low footbridge it does not', () => {
    const { c, w } = drive('hatch_turbo', 80, 100, 1);
    expect(w.swims(c)).toBe(true);
    const flat = new Afloat({ water: () => water, groundAt: (x: number, z: number) => top(x, z)! + 0.3, firm: (_x: number, _z: number, y?: number) => y !== undefined && y > level + 0.2, dry: () => null } as never);
    c.body.setTranslation({ x: 80, y: level + 0.3 + c.rideHeight, z: 100 }, true);
    expect(flat.depth(c)).toBe(0);
  });
});

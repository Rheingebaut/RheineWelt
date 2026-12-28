// The cheat that repairs: on real cars in the physics.
import { beforeAll, expect, it, vi } from 'vitest';
import { Extras } from '../../src/cheats/extras';
import { Car } from '../../src/player/car';
import { FIXED_DT, Physics, initPhysics } from '../../src/player/physics';
import { PROFILES } from '../../src/player/profiles';

let physics: Physics;
beforeAll(async () => {
  await initPhysics();
  physics = new Physics();
  physics.addTile({ id: 'flat', x0: -500, z0: -500, size: 1000, samples: 3, heights: new Float32Array(9), buildingVertices: null, buildingIndices: null });
});

const WRECK = { front: 100, rear: 40, left: 20, right: 0, flat: [0, 3] };
const make = (x: number) => ({ kind: 'hatch', car: new Car(physics, () => 0, x, 0, 0, PROFILES.hatch) });
const run = (car: Car, seconds: number, throttle = 0) => {
  for (let i = 0; i < seconds / FIXED_DT; i++) {
    car.fixedUpdate({ throttle, steer: 0, handbrake: false }, FIXED_DT);
    physics.step();
    car.afterStep(FIXED_DT);
  }
};
function setUp(mode: string, cars: ReturnType<typeof make>[]) {
  const [say, saved] = [vi.fn(), vi.fn()];
  const extras = Object.create(Extras.prototype);
  Object.assign(extras, { cheats: { say, ctx: { player: { mode, cars: () => cars, getPosition: () => ({ x: 0, y: 0, z: 0 }), vehicleDamage: () => cars[0]?.car.damage ?? null, mendVehicle: saved } } } });
  return { say, saved, mend: () => (extras as { mend(): string | null }).mend() };
}

it('the one he sits in: no dents, no flat tyre, no dead engine, and it goes on driving', () => {
  const [mine, near] = [make(60), make(5)];
  run(mine.car, 3, 1);
  const speed = mine.car.speed();
  expect(speed).toBeGreaterThan(5);
  mine.car.damage = { ...WRECK };
  near.car.damage = { ...WRECK };
  const t = setUp('car', [mine, near]);
  expect(t.mend()).toMatch(/: wie neu$/);
  expect(mine.car.damage).toBeNull();
  expect(near.car.damage).not.toBeNull();
  expect(mine.car.speed()).toBeCloseTo(speed, 3);
  expect(t.saved).toHaveBeenCalledOnce();
  for (const { car } of [mine, near]) car.dispose();
});

it('on foot the nearest one, from its roof back on its wheels', () => {
  const [far, near] = [make(40), make(-5)];
  near.car.body.setTranslation({ x: -5, y: 1, z: 0 }, true);
  near.car.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
  near.car.damage = { ...WRECK };
  far.car.damage = { ...WRECK };
  expect(near.car.upY()).toBeLessThan(-0.9);
  setUp('foot', [far, near]).mend();
  run(near.car, 1);
  expect(near.car.upY()).toBeGreaterThan(0.95);
  expect(near.car.wheelsOnGround()).toBe(4);
  expect([near.car.damage, far.car.damage]).toEqual([null, WRECK]);
  for (const { car } of [far, near]) car.dispose();
});

it('says so when he has none', () => {
  const t = setUp('foot', []);
  expect(t.mend()).toBeNull();
  expect(t.say).toHaveBeenCalledOnce();
});

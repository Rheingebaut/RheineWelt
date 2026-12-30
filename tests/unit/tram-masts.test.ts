// The masts of the overhead line give way to a car as the tall street lamp does, and stand for everybody else.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ObjectCollision, TileCollision } from '../../src/core/types';
import { slow, yields } from '../../src/crash/gives';
import { CRASH, whatIs } from '../../src/crash/rules';
import { Car } from '../../src/player/car';
import { Knocks } from '../../src/player/knock';
import { FIXED_DT, G_WALKER, Physics, RAPIER, groups, initPhysics } from '../../src/player/physics';
import type { CarCatalogue, StreetCatalogue } from '../../src/world/dressing/catalogue';
import { collisionOf } from '../../src/world/dressing/plan';
import type { Helicopter } from '../../src/vehicles/helicopter';
import { LAMP_MAST, MAST, withTramMasts } from '../../src/world/tram-wires/mast-model';
import { Ground } from './vehicles/ground';

beforeAll(initPhysics);

const kit = withTramMasts(JSON.parse(readFileSync('public/models/street/street.json', 'utf8')) as StreetCatalogue, true);
/** A thing of the kit at 0,`z` as the game makes it solid. */
const solid = (model: string, z = 88): ObjectCollision =>
  collisionOf({ objects: [{ id: model, model, x: 0, y: 0, z, rotation: 0 }], cars: [] }, kit, { models: {} } as unknown as CarCatalogue)[0]!;

/** Flat ground, one thing in the way of a vehicle at 0,100 that looks north; crashes as in src/crash/index.ts. */
function field(o: ObjectCollision) {
  const tile: TileCollision = { id: 't', x0: -250, z0: -250, size: 500, samples: 251, heights: new Float32Array(251 * 251), buildingVertices: null, buildingIndices: null, objects: [o] };
  const physics = new Physics();
  physics.addTile(tile);
  const knocks = new Knocks(physics, () => {});
  knocks.heavy = (thing, c, speed) => yields(thing, c.mass(), speed);
  knocks.fell = (thing, body) => {
    if (!thing.light && thing.knock === 'breaks') slow(body, thing.mass * CRASH.root);
  };
  physics.onStep = knocks;
  const car = new Car(physics, () => 0, 0, 100, 0);
  const run = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / FIXED_DT); i++) {
      car.fixedUpdate({ throttle: 0, steer: 0, handbrake: false }, FIXED_DT);
      physics.step();
      car.afterStep(FIXED_DT);
    }
  };
  run(1);
  const speed = (): number => Math.hypot(car.body.linvel().x, car.body.linvel().z);
  /** Against it at so many km/h; the speed 0.3 s after it, km/h. */
  const drive = (kmh: number): number => {
    const v = kmh / 3.6;
    car.body.setLinvel({ x: 0, y: 0, z: -v }, true);
    run((car.body.translation().z - 90.5) / v + 0.3);
    return speed() * 3.6;
  };
  return { physics, knocks, car, run, drive, z: () => car.body.translation().z };
}

describe('a mast of the overhead line', () => {
  it('has the numbers of the tall street lamp, and stands for nothing lighter', () => {
    const lamp = kit.models['lamp-led-street']!;
    for (const id of [MAST, LAMP_MAST]) expect(kit.models[id]).toMatchObject({ knock: lamp.knock, breakSpeed: lamp.breakSpeed, mass: lamp.mass });
    expect(solid(MAST).knock).toBe('breaks');
    expect(solid(MAST).light, 'never by a touch').toBeUndefined();
  });

  it('falls at 60 and at 120 km/h, and the car drives on, slower', () => {
    for (const model of [MAST, LAMP_MAST]) {
      for (const kmh of [60, 120]) {
        const f = field(solid(model));
        const left = f.drive(kmh);
        expect(f.knocks.state().fallen).toEqual([model]);
        expect(left).toBeGreaterThan(kmh * 0.4);
        expect(left).toBeLessThan(kmh * 0.9);
        f.run(1.5);
        expect(f.z(), 'past where it stood').toBeLessThan(87);
      }
    }
  });

  it('costs what the lamp costs', () => {
    expect(field(solid(MAST)).drive(80)).toBeCloseTo(field(solid('lamp-led-street')).drive(80), -1);
  });

  it('stands at 40 km/h, and the car can back out', () => {
    const f = field(solid(MAST, 95));
    f.drive(40);
    f.run(1);
    expect(f.knocks.state().fallen).toEqual([]);
    expect(f.z()).toBeGreaterThan(95);
    const from = f.z();
    f.car.body.setLinvel({ x: 0, y: 0, z: 3 }, true);
    f.run(0.5);
    expect(f.z()).toBeGreaterThan(from + 0.8);
  });

  it('stops somebody on foot while it stands', () => {
    const { physics } = field(solid(MAST));
    physics.step();
    const hit = physics.world.castShape({ x: 0, y: 0.9, z: 90 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: -1 }, new RAPIER.Capsule(0.5, 0.3), 0, 4, true, undefined, groups(G_WALKER, 0xffff));
    expect(hit?.time_of_impact).toBeGreaterThan(1);
    expect(hit?.time_of_impact).toBeLessThan(2);
  });

  it('stands against the rotor of a helicopter, as it did when it was solid', () => {
    for (const v of [8, 18, 30, 45]) {
      const g = new Ground();
      const heli = g.make<Helicopter>('helicopter', 0, 0);
      g.physics.openTile('t');
      g.physics.addObject(solid(MAST, -60), 't');
      const knocks = new Knocks(g.physics, () => {});
      knocks.heavy = (thing, c, speed) => yields(thing, c.mass(), speed);
      g.physics.onStep = knocks;
      g.run(heli, 20, { rise: 1 }, () => heli.position().y > 3);
      const y = heli.position().y;
      expect(y, 'in the air').toBeGreaterThan(2.9);
      heli.body.setTranslation({ x: 0, y, z: -30 }, true);
      heli.body.setLinvel({ x: 0, y: 0, z: -v }, true);
      let nearest = Infinity;
      g.run(heli, 4, { throttle: 1 }, () => void (nearest = Math.min(nearest, Math.hypot(heli.position().x, heli.position().z + 60))));
      expect(nearest, 'it got there').toBeLessThan(6);
      expect(knocks.state().fallen).toEqual([]);
    }
  });

  it('that carries a street lamp goes dark when it falls, and counts as one', () => {
    expect(whatIs(LAMP_MAST)).toBe('lamp');
    expect(whatIs(MAST)).toBe('thing');
  });
});

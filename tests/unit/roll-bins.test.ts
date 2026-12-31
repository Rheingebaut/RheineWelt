// Rolling a wheelie bin by hand: it follows the hand, keeps clear of walls, and is solid again where it is set down.
import { beforeAll, describe, expect, it } from 'vitest';
import type { ObjectCollision, TileCollision } from '../../src/core/types';
import { Car } from '../../src/player/car';
import { Knocks, type Pose, turned } from '../../src/player/knock';
import { FIXED_DT, Physics, initPhysics } from '../../src/player/physics';
import { BinRoller, ROLL, leanFor } from '../../src/player/roll';
import { Walker } from '../../src/player/walker';
import { Swimmer } from '../../src/water/swimmer';

beforeAll(initPhysics);

const ID = 'doorbin:0_0';
/** At the wall z < −0.41, its front to the street (+z). */
const bin = (id = ID, x = 0): ObjectCollision => ({ id, x, y: 0, z: 0, rotation: Math.PI, shape: { kind: 'box', half: [0.25, 0.53, 0.29], centre: [0, 0.53, 0] }, mass: 14, light: true, knock: 'loose' }) as ObjectCollision;

function world(boxes: TileCollision['boxes'] = [], objects = [bin()], rise = 0) {
  const physics = new Physics();
  const wall = { x: 0, y0: 0, y1: 3, z: -0.91, hx: 20, hz: 0.5, rotation: 0 };
  physics.addTile({ id: 't', x0: -250, z0: -250, size: 500, samples: 251, heights: Float32Array.from({ length: 251 * 251 }, (_, i) => rise * ((i % 251) * 2 - 250)), buildingVertices: null, buildingIndices: null, objects });
  physics.addObstacles('walls', [wall, ...(boxes ?? [])] as never);
  const poses = new Map<string, Pose>();
  const knocks = new Knocks(physics, (id, p) => poses.set(id, { position: { ...p.position }, rotation: { ...p.rotation } }));
  physics.onStep = knocks;
  const walker = new Walker(physics, (x) => rise * x, () => ({ x0: -250, x1: 250, z0: -250, z1: 250 }), 0, 0.95, 0);
  const roller = new BinRoller({ physics, knocks: () => knocks, walker: () => ({ at: walker.curr, heading: walker.heading }), moved: (id, p) => void poses.set(id, p) });
  const go = (x: number, z: number, seconds: number, each?: () => void): void => {
    for (let i = 0; i < seconds / FIXED_DT; i++) {
      each?.();
      const led = roller.lead(x, z);
      walker.fixedUpdate({ ...led, run: false, jump: false }, FIXED_DT);
      roller.step(FIXED_DT);
      physics.step();
    }
  };
  const lean = (): number => turned({ x: 0, y: 1, z: 0 }, poses.get(ID)!.rotation).y;
  const apart = (): number => Math.hypot(poses.get(ID)!.position.x - walker.curr.x, poses.get(ID)!.position.z - walker.curr.z);
  go(0, 0, 0.3);
  return { physics, knocks, walker, roller, poses, go, lean, apart };
}

describe('rolling a bin', () => {
  it('is taken by who stands before it and looks at it, and by nobody else', () => {
    const w = world();
    expect(w.roller.inReach()).toEqual({ id: ID, lies: false });
    w.walker.heading = Math.PI; // his back to it
    w.walker.place(0, 1.2, Math.PI);
    expect(w.roller.inReach()).toBeNull();
    w.walker.place(0, 3, 0);
    expect(w.roller.inReach()).toBeNull();
    const other = world([], [{ ...bin(), id: 'litter:0_0' }]);
    expect(other.roller.inReach()).toBeNull();
  });

  it('leans back, comes along at an arm’s length, and stands solid where he lets go', () => {
    const w = world();
    expect(w.roller.take(ID)).toBe(true);
    expect(w.physics.object(ID)).toBeNull();
    w.go(0, 0, 1);
    expect(w.lean()).toBeCloseTo(Math.cos(leanFor(0)), 2);
    w.go(0, 1, 2);
    w.go(1, 0, 3);
    expect(w.walker.curr.x).toBeGreaterThan(4);
    expect(w.apart()).toBeLessThan(1.3);
    expect(w.poses.get(ID)!.position.x).toBeLessThan(w.walker.curr.x); // it is drawn behind him
    w.go(0, 0, 0.3);
    w.roller.letGo();
    expect(w.roller.holding).toBeNull();
    w.go(0, 0, 0.5);
    expect(w.lean()).toBeCloseTo(1, 4);
    expect(w.roller.busy).toBe(false);
    const o = w.physics.object(ID)!;
    const { position } = w.poses.get(ID)!;
    expect([o.x, o.y, o.z]).toEqual([position.x, position.y, position.z]);
    expect(Math.abs(o.y)).toBeLessThan(0.05);
    expect(w.physics.tileOf(ID)).toBe('t');
  });

  it.each([0.35, 0.15, -0.15, -0.35])('keeps the handle in his hand on a slope of %f', (rise) => {
    const w = world([], [bin()], rise);
    w.roller.take(ID);
    w.go(0, 1, 2);
    w.go(1, 0, 3);
    const [a, b] = w.roller.grips()!;
    const { curr } = w.walker;
    const high = (a.y + b.y) / 2 - curr.y;
    expect(high).toBeGreaterThan(0.65);
    expect(high).toBeLessThan(1);
    expect(Math.hypot((a.x + b.x) / 2 - curr.x, (a.z + b.z) / 2 - curr.z)).toBeLessThan(0.5);
    // its wheels on the ground
    const { position, rotation } = w.poses.get(ID)!;
    const axle = turned({ x: 0, y: 0.1, z: 0.25 }, rotation);
    expect(Math.abs(position.y + axle.y - 0.1 - rise * (position.x + axle.x))).toBeLessThan(0.12);
  });

  it('costs him his pace, also through the step that looks for water', () => {
    const far = (hold: boolean): number => {
      const w = world();
      const s = new Swimmer({ water: () => ({ current: () => ({ x: 0, z: 0 }) }) as never, groundAt: () => 0, bounds: () => ({ x0: -250, x1: 250, z0: -250, z1: 250 }), firm: () => true });
      if (hold) w.roller.take(ID);
      const z = w.walker.curr.z;
      for (let i = 0; i < 3 / FIXED_DT; i++) {
        s.step(w.walker, { ...w.roller.lead(0, 1), run: false, jump: false }, FIXED_DT);
        w.roller.step(FIXED_DT);
        w.physics.step();
      }
      return w.walker.curr.z - z;
    };
    expect(far(true) / far(false)).toBeCloseTo(ROLL.pace, 1);
  });

  it('stops him at a wall, slips out of his hand behind one, and never goes through', () => {
    const w = world([{ x: 0, y0: 0, y1: 3, z: 6, hx: 20, hz: 0.2, rotation: 0 }] as never);
    w.roller.take(ID);
    w.go(0, 0, 0.8);
    w.walker.place(0, -0.0 + 2.2, 0); // on the other side of it: from here he pushes it
    w.go(0, 0, 0.1);
    const before = w.poses.get(ID)!.position.z;
    w.go(0, -1, 4);
    expect(w.poses.get(ID)!.position.z).toBeGreaterThan(-0.42);
    expect(w.walker.curr.z).toBeGreaterThan(w.poses.get(ID)!.position.z);
    expect(before).toBeGreaterThan(-0.42);
    // carried off to the other side of the wall at z = 6
    w.walker.place(0, 8, 0);
    w.go(0, 0, 0.5);
    expect(w.roller.busy).toBe(false);
    expect(w.physics.object(ID)!.z).toBeLessThan(6);
  });

  it('is picked up when it lies, and falls again when a car comes', () => {
    const w = world();
    const car = new Car(w.physics, () => 0, 0.4, 12, Math.PI);
    const drive = (v: number, seconds: number, z: number): void => {
      car.placeUpright(0.6, z, 0);
      w.go(0, 0, seconds, () => {
        if (v) car.body.setLinvel({ x: 0, y: car.body.linvel().y, z: -v }, true);
        car.fixedUpdate({ throttle: 0, steer: 0, handbrake: !v }, FIXED_DT);
      });
    };
    w.walker.place(-8, 8, 0);
    drive(0, 0.5, 12);
    w.knocks.release(w.physics.object(ID)!);
    w.knocks.bodyOf(ID)!.setLinvel({ x: 0, y: 0, z: 3 }, true);
    w.knocks.bodyOf(ID)!.setAngvel({ x: 5, y: 0, z: 0 }, true);
    w.go(0, 0, 4);
    const lying = w.poses.get(ID)!;
    expect(w.lean()).toBeLessThan(0.4);
    const c = turned({ x: 0, y: 0.5, z: 0 }, lying.rotation);
    w.walker.place(lying.position.x + c.x, lying.position.z + c.z + 1, 0);
    expect(w.roller.inReach()).toEqual({ id: ID, lies: true });
    expect(w.roller.take(ID)).toBe(true);
    expect(w.knocks.has(ID)).toBe(false);
    w.go(0, 0, 1);
    expect(w.lean()).toBeCloseTo(Math.cos(leanFor(0)), 2);
    // held, and a car comes at it
    const at = w.poses.get(ID)!.position;
    car.placeUpright(at.x, at.z + 14, 0);
    w.walker.place(at.x - 0.75, at.z, -Math.PI / 2);
    for (let i = 0; i < 150; i++) w.go(0, 0, FIXED_DT, () => {
      car.body.setLinvel({ x: 0, y: car.body.linvel().y, z: -8 }, true);
      car.fixedUpdate({ throttle: 0, steer: 0, handbrake: false }, FIXED_DT);
    });
    expect(w.roller.holding).toBeNull();
    expect(w.knocks.has(ID)).toBe(true);
  });
});

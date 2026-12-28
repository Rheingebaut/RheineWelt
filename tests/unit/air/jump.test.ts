// The jump out of the plane: speeds in the air, the canopy that opens by itself, steering, landing on ground, roof and
// water, and the plane that flies home alone.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { FIXED_DT, initPhysics } from '../../../src/player/physics';
import { Walker } from '../../../src/player/walker';
import { Jump, type Down } from '../../../src/vehicles/air/jump/jump';
import { Fall, JUMP } from '../../../src/vehicles/air/jump/rules';
import { JumpView } from '../../../src/vehicles/air/jump/view';
import { bendLeg } from '../../../src/vendor/ruhrside/parachute/pose';
import { Cloth, POINTS, shapeWing, wingFaces } from '../../../src/vendor/ruhrside/parachute/wing';
import type { Plane } from '../../../src/vehicles/air/plane';
import { makeLibrary } from '../people-helper';
import { Ground, kmh } from '../vehicles/ground';

beforeAll(initPhysics);

interface Keys { ahead?: number; right?: number; pull?: boolean; dive?: boolean }

function jumper(g: Ground, from: { x: number; y: number; z: number }, floats = (_x: number, _z: number): boolean => false) {
  const walker = new Walker(g.physics, g.groundAt, () => g.bounds, 0, 0, 0);
  const seen = { opened: null as null | { byHand: boolean; height: number }, down: null as Down | null, fastest: 0 };
  let keys: Keys = {};
  const land = { physics: g.physics, groundAt: g.groundAt, bounds: () => g.bounds, isWater: () => false };
  const jump: Jump = new Jump(land, walker, from, { x: 0, y: 0, z: -40 }, 0, {
    wish: () => ({ ahead: keys.ahead ?? 0, right: keys.right ?? 0, dive: keys.dive ?? false, view: 0, pull: keys.pull ?? false }),
    floats,
    opened: (byHand) => (seen.opened = { byHand, height: jump.height }),
    touched: () => {},
    ended: (how) => (seen.down = how),
  });
  const run = (seconds: number, k: Keys | ((t: number) => Keys)): number => {
    let t = 0;
    for (; t < seconds && !jump.over; t += FIXED_DT) {
      keys = typeof k === 'function' ? k(t) : k;
      jump.fixedUpdate(false, FIXED_DT);
      seen.fastest = Math.max(seen.fastest, -jump.fall.v.y);
      g.physics.step();
    }
    return t;
  };
  return { walker, jump, seen, run };
}

const KEYS = { ahead: 0, right: 0, dive: false, view: 0 };
const flown = (seconds: number, keys: Partial<typeof KEYS>, f = new Fall({ x: 0, y: 0, z: 0 }, 0)): Fall => {
  for (let i = 0; i < 60 * seconds; i++) f.go({ ...KEYS, ...keys }, 1 / 60);
  return f;
};

describe('the sums', () => {
  it('falls at 48 m/s on his front and at 76 head down', () => {
    expect(-flown(25, {}).v.y).toBeCloseTo(48, 0);
    expect(-flown(30, { dive: true }).v.y).toBeCloseTo(76, 0);
  });

  it('falling he goes where the keys send him: ahead is north, right is east', () => {
    expect(flown(3, { ahead: 1 }).v.z).toBeLessThan(-5);
    expect(flown(3, { right: 1 }).v.x).toBeGreaterThan(5);
  });

  it('under the canopy: 8 m ahead for 4.2 m down, faster on the front risers, slower braked, and turns to the side that is pulled', () => {
    const open = (keys: Partial<typeof KEYS>): Fall => {
      const f = new Fall({ x: 0, y: -40, z: 0 }, 0);
      f.pull();
      return flown(12, keys, f);
    };
    const [hands, dive, brake] = [open({}), open({ ahead: 1 }), open({ ahead: -1 })];
    console.log([hands, dive, brake].map((f) => `${Math.hypot(f.v.x, f.v.z).toFixed(1)} ahead, ${(-f.v.y).toFixed(1)} down`).join(' | '));
    expect(-hands.v.y).toBeCloseTo(4.2, 0);
    expect(-hands.v.z).toBeCloseTo(8, 0);
    expect(dive.speed()).toBeGreaterThan(JUMP.hard);
    expect(brake.speed()).toBeLessThan(hands.speed() - 2);
    expect(open({ right: 1 }).turn).toBeLessThan(-0.5); // right = negative
    const f = flown(0.1, { ahead: NaN, right: NaN }, hands);
    expect(Number.isFinite(f.v.x + f.v.y + f.v.z + f.heading)).toBe(true);
  });

  it('opened head down the lines are twisted, and left and right in turns gets them free sooner', () => {
    const twisted = (keys: (t: number) => number): number => {
      const f = flown(4, { dive: true });
      f.pull();
      let t = 0;
      for (; t < 40 && (t < 0.1 || f.twist); t += 1 / 60) f.go({ ...KEYS, right: keys(t) }, 1 / 60);
      return t;
    };
    const [alone, kicked] = [twisted(() => 0), twisted((t) => (t % 1 < 0.5 ? 1 : -1))];
    console.log(`twisted for ${alone.toFixed(1)} s alone, ${kicked.toFixed(1)} s kicking`);
    expect(alone).toBeGreaterThan(5);
    expect(kicked).toBeLessThan(alone * 0.6);
  });
});

describe('in the world', () => {
  it('forgotten: the canopy opens by itself and brakes him in time, also nose down', () => {
    for (const dive of [false, true]) {
      const g = new Ground();
      const j = jumper(g, { x: 0, y: 400, z: 0 });
      const t = j.run(90, () => ({ dive }));
      console.log(`from 400 m: ${t.toFixed(0)} s, ${j.seen.fastest.toFixed(0)} m/s at most, opened at ${j.seen.opened!.height.toFixed(0)} m, touched at ${j.seen.down!.sink.toFixed(1)} m/s`);
      expect(j.seen.opened!.byHand).toBe(false);
      expect(j.seen.down!.sink).toBeLessThan(JUMP.hard);
      expect(j.seen.down!.on).toBe('ground');
      expect(j.walker.curr.y).toBeLessThan(0.1);
    }
  });

  it('by hand: only a fresh press counts, the plane\'s nose goes up with the same key', () => {
    const g = new Ground();
    const j = jumper(g, { x: 0, y: 350, z: 0 });
    j.run(1.5, { pull: true });
    expect(j.jump.open).toBe(false);
    j.run(0.5, {});
    j.run(0.1, { pull: true });
    expect(j.seen.opened!.byHand).toBe(true);
    const start = { ...j.walker.curr };
    const t = j.run(200, {});
    console.log(`under the canopy for ${t.toFixed(0)} s, ${Math.hypot(j.walker.curr.x - start.x, j.walker.curr.z - start.z).toFixed(0)} m far`);
    expect(t).toBeGreaterThan(40);
  });

  it('out at the least height: the canopy still carries before the ground', () => {
    const g = new Ground();
    const j = jumper(g, { x: 0, y: JUMP.least, z: 0 });
    j.run(60, {});
    console.log(`from ${JUMP.least} m: ${j.seen.fastest.toFixed(1)} m/s at most, touched at ${j.seen.down!.sink.toFixed(1)} m/s`);
    expect(j.seen.fastest).toBeGreaterThan(3);
    expect(j.seen.down!.sink).toBeLessThan(JUMP.hard);
  });

  it('let run to the ground he sits down hard, braked he touches softly', () => {
    const touch = (ahead: number): Down => {
      const j = jumper(new Ground(), { x: 0, y: 120, z: 0 });
      j.run(90, { ahead });
      return j.seen.down!;
    };
    const [hard, slow] = [touch(1), touch(-1)];
    expect(Math.hypot(hard.sink, hard.vx, hard.vz)).toBeGreaterThan(JUMP.hard);
    expect(slow.sink).toBeLessThan(3.6);
  });

  it('a roof carries, a wall stops, water is swum in', () => {
    const g = new Ground();
    g.block(0, 10, 0, 60, 10, 60);
    const roof = jumper(g, { x: -70, y: 150, z: 110 }); // it carries him 80 m east and 130 m north meanwhile
    roof.run(60, { right: 1 }); // in circles
    expect(roof.seen.down!.on).toBe('roof');
    expect(roof.walker.curr.y).toBeGreaterThan(19.9);
    expect(roof.walker.curr.y).toBeLessThan(20.3);
    const wall = jumper(g, { x: 0, y: 60, z: 190 });
    wall.run(90, {});
    expect(wall.seen.down!.on).toBe('ground');
    expect(wall.walker.curr.z).toBeGreaterThan(60);
    const wet = jumper(new Ground(), { x: 0, y: 100, z: 0 }, () => true);
    wet.run(60, {});
    expect(wet.seen.down!.on).toBe('water');
    expect(wet.walker.curr.y).toBeGreaterThan(0.5); // the rest he falls
    expect(wet.walker.grounded).toBe(false);
  });
});

describe('the picture', () => {
  const wing = (fill: number): Float32Array => {
    const p = new Float32Array(POINTS * 3);
    shapeWing(p, { fill, left: 0, right: 0, t: 1, gust: 0.2 });
    return p;
  };

  it('the wing is a sound shape of the right size and its faces look outwards', () => {
    const g = new THREE.BufferGeometry();
    g.setIndex(wingFaces().index);
    g.setAttribute('position', new THREE.BufferAttribute(wing(1), 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(5);
    expect(size.x).toBeLessThan(7.2);
    expect(Math.max(...g.index!.array)).toBeLessThan(POINTS);
    const [at, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    let [top, best] = [-Infinity, 0];
    for (let i = 0; i < at.count; i++) if (at.getY(i) > top) [top, best] = [at.getY(i), i];
    expect(n.getY(best)).toBeGreaterThan(0.5);
  });

  it('the cloth comes to rest on the ground', () => {
    const p = wing(1);
    const cloth = new Cloth(p, [2, -1, 0], () => 0);
    for (let i = 0; i < 60 * 10; i++) cloth.update(1 / 60, null, null);
    cloth.lay(p, 0, 0, 0);
    expect(cloth.still).toBe(true);
    const heights = Array.from({ length: POINTS }, (_, i) => p[i * 3 + 1]!);
    expect(Math.min(...heights)).toBeGreaterThan(-0.2);
    expect(Math.max(...heights)).toBeLessThan(1.2);
  });

  it('a leg is bent to where the foot shall be, the knee ahead', () => {
    const out: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
    const foot = new THREE.Vector3(0.05, -0.7, 0.2);
    bendLeg(foot, new THREE.Vector3(0, 0, 1), 0.44, 0.42, out);
    const at = out[0].clone().multiplyScalar(0.44).addScaledVector(out[1], 0.42);
    expect(at.distanceTo(foot.multiplyScalar(0.86))).toBeLessThan(1e-6);
    expect(out[0].z).toBeGreaterThan(out[1].z);
  });

  it('on the game\'s own figure: on his front with the arms out, then hanging with the hands up at the lines; then the cloth lies', async () => {
    const { scene } = (await makeLibrary().file('man_denim.near.glb'))!;
    const figure = new THREE.Group().add(scene);
    const view = new JumpView(new THREE.Scene());
    const g = new Ground();
    const j = jumper(g, { x: 0, y: 300, z: 0 });
    view.begin();
    const at = (name: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(figure.getObjectByName(name)!.matrixWorld);
    const go = (seconds: number, keys: Keys): void => {
      for (let t = 0; t < seconds && !j.jump.over; t += FIXED_DT) {
        j.run(FIXED_DT / 2, keys);
        const { x, y, z } = j.walker.curr;
        figure.position.set(x, y, z);
        view.draw(figure, FIXED_DT, j.jump, 0);
        view.lay(figure);
        figure.updateMatrixWorld(true);
      }
    };
    go(3, {});
    const flat = at('Head').sub(at('Pelvis')).normalize();
    expect(Math.abs(flat.y)).toBeLessThan(0.75);
    expect(at('L_Hand').x).toBeLessThan(at('L_UpperArm').x - 0.2);
    expect(at('R_Hand').x).toBeGreaterThan(at('R_UpperArm').x + 0.2);
    expect(view.parachute.shown).toBe(false);
    go(0.1, { pull: true });
    go(5, {});
    expect(at('Head').y).toBeGreaterThan(at('Pelvis').y + 0.4);
    expect(at('L_Hand').y).toBeGreaterThan(at('Neck').y);
    expect(at('L_Foot').y).toBeLessThan(at('Pelvis').y - 0.5);
    expect(view.parachute.shown).toBe(true);
    // the pack is on his back: behind him, not in front (he looks north)
    const pack = new THREE.Vector3(0, 1.2, -0.2).applyMatrix4(view.parachute.back);
    expect(pack.distanceTo(at('Spine2'))).toBeLessThan(0.35);
    const ahead = new THREE.Vector3(-Math.sin(j.jump.fall.heading), 0, -Math.cos(j.jump.fall.heading));
    expect(pack.sub(at('Spine2')).dot(ahead)).toBeLessThan(0);
    expect([...(view.parachute.wing.geometry.getAttribute('position').array as Float32Array)].every(Number.isFinite)).toBe(true);
    go(90, {});
    const down = j.walker.curr;
    view.landed(j.jump, down, () => 0);
    for (let t = 0; t < 12; t += FIXED_DT) view.update(FIXED_DT, down, false);
    expect(view.parachute.state).toBe('lies');
    for (let t = 0; t < 40; t += 0.1) view.update(0.1, down, false);
    expect(view.parachute.shown).toBe(false);
  });
});

it('the plane flies on alone, neither falls nor climbs away, and goes home', () => {
  const g = new Ground();
  const c = g.make<Plane>('plane');
  const home = { ...c.position() };
  g.run(c, 60, () => ({ throttle: 1, rise: kmh(c) > 90 ? 0.6 : 0 }), () => c.height > 60);
  c.alone = true;
  g.run(c, 45, null);
  console.log(`alone for 45 s: ${c.height.toFixed(0)} m high at ${kmh(c).toFixed(0)} km/h`);
  expect(c.height).toBeGreaterThan(50);
  expect(c.height).toBeLessThan(400);
  c.goHome();
  g.run(c, 3, null);
  expect(Math.hypot(c.position().x - home.x, c.position().z - home.z)).toBeLessThan(60);
  expect(c.landed()).toBe(true);
  expect(c.prop).toBe(0);
});

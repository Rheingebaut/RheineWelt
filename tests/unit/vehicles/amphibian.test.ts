// The amphibious car: on the road, over a bank into the water, swimming, steering, the current, and out again; never sinking.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { WaterShape } from '../../../src/core/types';
import { FIXED_DT, G_ALL, G_GROUND, Physics, RAPIER, groups, initPhysics } from '../../../src/player/physics';
import { Amphibian } from '../../../src/vehicles/amphibian';
import { AFLOAT, AMPHIBIAN } from '../../../src/vehicles/amphibian/numbers';
import { readAmphibian } from '../../../src/vehicles/amphibian/shape';
import type { CarControls } from '../../../src/player/car';
import { KINDS, doorDistance, kindOf, waysOut } from '../../../src/vehicles/kinds';
import { setSwitch } from '../../../src/core/switches';
import { Walker } from '../../../src/player/walker';
import { SWIM, Swimmer } from '../../../src/water/swimmer';
import { soundOf } from '../../../src/vehicles/sounds';
import { Water } from '../../../src/vehicles/water';
import { Afloat } from '../../../src/water/afloat';
import places from '@region/content/water/amphibians.json';
import { Ground, circle, kmh, stopsIn } from './ground';

beforeAll(initPhysics);

/** Land where z > 0, sloping down to the water's level at z = 0, as at a slipway. */
const heightAt = (_x: number, z: number): number => Math.max(0, Math.min(2, z * 0.16));
const lake: WaterShape = { id: 'l', kind: 'water', type: 'lake', rings: [[-300, -400, 300, -400, 300, 0, -300, 0]] } as unknown as WaterShape;

function bank() {
  const physics = new Physics();
  const flat = groups(G_GROUND, G_ALL);
  physics.world.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 200).setTranslation(0, -1, -200).setCollisionGroups(flat));
  const a = Math.atan(0.16);
  const half = 12.5 / 2 / Math.cos(a);
  physics.world.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, half).setTranslation(0, 1 - Math.cos(a), 6.25 + Math.sin(a)).setRotation({ x: Math.sin(-a / 2), y: 0, z: 0, w: Math.cos(a / 2) }).setCollisionGroups(flat));
  physics.world.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 100).setTranslation(0, 1, 112.5).setCollisionGroups(flat));
  physics.step();
  const water = new Water([lake]);
  const c = kindOf(AMPHIBIAN).make({ physics, groundAt: heightAt, water: () => water, bounds: () => ({ x0: -400, x1: 400, z0: -400, z1: 200 }) }, 0, 30, 0) as Amphibian;
  const wet = new Afloat({ water: () => water, groundAt: heightAt, firm: () => false, dry: () => null } as never);
  const run = (seconds: number, k: Partial<CarControls> | null, until?: () => boolean): number => {
    let t = 0;
    for (; t < seconds; t += FIXED_DT) {
      wet.before(c);
      c.fixedUpdate(k && { throttle: 0, steer: 0, handbrake: false, ...k }, FIXED_DT);
      wet.after(c, FIXED_DT);
      physics.step();
      c.afterStep(FIXED_DT);
      if (until?.()) break;
    }
    return t;
  };
  return { c, wet, water, run };
}

describe('on the road', () => {
  it('drives, brakes and turns like a slow little car', () => {
    const g = new Ground();
    const c = g.make(AMPHIBIAN, 0, 3000);
    expect(c).toBeInstanceOf(Amphibian);
    expect(c.wheelsOnGround()).toBe(4);
    g.run(c, 70, { throttle: 1 });
    const top = kmh(c);
    c.placeUpright(0, 0, 0);
    const stop = stopsIn(g, c, 80);
    c.placeUpright(0, 0, 0);
    g.run(c, 1.5, null);
    const round = circle(g, c);
    console.log(`top ${top.toFixed(0)} km/h, stops from 80 in ${stop.toFixed(0)} m, circle ${round.toFixed(1)} m`);
    expect(top).toBeGreaterThan(112);
    expect(top).toBeLessThan(130);
    expect(stop).toBeLessThan(45);
    expect(round).toBeLessThan(13);
  });

  it('has a name of its own, and no shop lists it', () => {
    expect(kindOf(AMPHIBIAN).id).toBe(AMPHIBIAN);
    expect(kindOf(AMPHIBIAN).name).toBe('Karo Otter');
    expect(KINDS.has(AMPHIBIAN)).toBe(false);
  });
});

describe('into the water and out again', () => {
  it('drives in, swims, turns round and climbs out by itself', () => {
    const { c, wet, run } = bank();
    run(12, { throttle: 0.5 }, () => c.afloat);
    expect(c.afloat).toBe(true);
    expect(c.takePlunge()).toBeGreaterThan(1.5);
    expect(c.takePlunge()).toBe(0);
    expect(c.takeEntry(), 'the picture asks for itself').toBeGreaterThan(1.5);
    run(14, { throttle: 1 });
    const pace = c.wash;
    expect(wet.swims(c), 'it does not count as going down').toBe(false);
    // fast, it comes up onto the water a little and lifts its nose
    expect(c.sunk).toBeGreaterThan(AFLOAT.draught - 0.12);
    expect(c.sunk).toBeLessThan(AFLOAT.draught);
    expect(c.lean.pitch).toBeGreaterThan(0.02);
    expect(pace).toBeGreaterThan(AFLOAT.drive.top * 0.85);
    expect(pace).toBeLessThan(AFLOAT.drive.top * 1.05);
    expect(soundOf(kindOf(AMPHIBIAN), c).loops[0]!.gain).toBeGreaterThan(0.5);
    // left, as with the wheels on the road
    const was = c.heading();
    run(1.5, { throttle: 1, steer: 1 });
    expect(c.heading() - was).toBeGreaterThan(0.5);
    let turned = c.heading();
    run(20, { throttle: 1, steer: 1 }, () => Math.cos((turned = c.heading()) - Math.PI) > 0.999);
    const t = run(120, { throttle: 1 }, () => c.position().z > 16);
    console.log(`${(pace * 3.6).toFixed(0)} km/h in the water, back on land after ${t.toFixed(0)} s, heading ${((turned * 180) / Math.PI).toFixed(0)}°`);
    expect(c.position().z).toBeGreaterThan(16);
    run(1, { throttle: 0 });
    expect(c.swim).toBe(0);
    expect(c.sunk).toBeLessThan(0.02);
    expect(c.recoveries).toBe(0);
  });

  it('the propellers alone push it: no way without gas, slower backwards, and it steers only with way on', () => {
    const { c, run } = bank();
    run(12, { throttle: 0.5 }, () => c.afloat);
    run(25, {});
    expect(Math.abs(c.wash)).toBeLessThan(0.7);
    const still = c.heading();
    run(3, { steer: 1 });
    expect(Math.abs(c.heading() - still)).toBeLessThan(0.45);
    run(12, { throttle: -1 }, () => c.wash < -3.5);
    expect(c.wash).toBeLessThan(-2);
    expect(c.wash).toBeGreaterThan(-AFLOAT.drive.top * 0.8);
  });

  it('left alone for a long time it still swims where it was left', () => {
    const { c, run } = bank();
    run(20, { throttle: 1 }, () => c.position().z < -40);
    run(6, null);
    const at = { ...c.position() };
    run(60, null);
    expect(Math.hypot(c.position().x - at.x, c.position().z - at.z)).toBeLessThan(0.5);
    expect(c.sunk).toBeLessThan(AFLOAT.draught + 0.06);
    expect(c.upY()).toBeGreaterThan(0.98);
    expect(c.onSafeGround()).toBe(false);
  });

  it('comes in at full speed: slowed at once, never turned over', () => {
    const { c, run } = bank();
    c.body.setLinvel({ x: 0, y: 0, z: -29 }, true);
    let up = 1;
    run(8, { throttle: 1 }, () => ((up = Math.min(up, c.upY())), false));
    expect(up).toBeGreaterThan(0.8);
    expect(c.wash).toBeLessThan(AFLOAT.drive.top * 1.3);
    expect(c.position().z).toBeGreaterThan(-140);
    expect(c.recoveries).toBe(0);
  });
});

describe('getting out in the middle of the river', () => {
  beforeAll(() => setSwitch('current', true));
  afterAll(() => setSwitch('current', false));

  it('he swims, the current takes him and not the car, which floats there until he is back', () => {
    const rect = (x0: number, z0: number, x1: number, z1: number): number[] => [x0, z0, x1, z0, x1, z1, x0, z1];
    const g = new Ground([
      { id: 'r', kind: 'water', water: 'river', rings: [rect(-150, -3000, 150, 3000)] },
      { id: 'rl', kind: 'river', name: 'Rhein', width: 10, line: [0, 3000, 0, -3000] },
    ] as unknown as WaterShape[]);
    const bounds = { x0: -3000, x1: 3000, z0: -3000, z1: 3000 };
    const kind = kindOf(AMPHIBIAN);
    const c = g.make<Amphibian>(AMPHIBIAN, 0, 0);
    const wet = new Afloat({ water: () => g.water, groundAt: g.groundAt, firm: () => false, dry: () => null } as never);
    const swimmer = new Swimmer({ water: () => g.water, groundAt: g.groundAt, bounds: () => bounds, firm: () => false });
    const walker = new Walker(g.physics, g.groundAt, () => bounds, 0, 60, 0);
    const step = (k: CarControls | null, walks: boolean): void => {
      if (walks) swimmer.step(walker, { x: 0, z: 0, run: false, jump: false }, FIXED_DT);
      wet.before(c);
      c.fixedUpdate(k, FIXED_DT);
      wet.after(c, FIXED_DT);
      g.physics.step();
      c.afterStep(FIXED_DT);
    };
    walker.setEnabled(false);
    for (let i = 0; i < 8 / FIXED_DT; i++) step({ throttle: 1, steer: 0, handbrake: false }, false);
    expect(c.swim).toBe(1);
    expect(c.speed()).toBeGreaterThan(5);
    // over the side while it is still running, as Player.exitVehicle does it
    walker.setEnabled(true);
    const out = waysOut(kind, c).find((s) => Swimmer.floats({ water: () => g.water, groundAt: g.groundAt }, s.x, s.z) && walker.fits(s.x, s.z));
    expect(out, 'a way over the side').toBeDefined();
    walker.place(out!.x, out!.z, 0);
    for (let i = 0; i < 6 / FIXED_DT; i++) step(null, true);
    expect(swimmer.state).toBe('swim');
    expect(swimmer.depth).toBeGreaterThan(SWIM.from);
    const lies = { ...c.position() };
    const he = { x: walker.curr.x, z: walker.curr.z };
    for (let i = 0; i < 40 / FIXED_DT; i++) step(null, true);
    expect(Math.hypot(c.position().x - lies.x, c.position().z - lies.z), 'it stays').toBeLessThan(0.5);
    expect(Math.hypot(walker.curr.x - he.x, walker.curr.z - he.z), 'he drifts').toBeGreaterThan(5);
    expect(c.swim).toBe(1);
    expect(c.sunk).toBeGreaterThan(AFLOAT.draught - 0.06);
    expect(c.sunk).toBeLessThan(AFLOAT.draught + 0.06);
    expect(c.upY()).toBeGreaterThan(0.98);
    expect(wet.swims(c), 'not going down').toBe(false);
    expect(c.recoveries).toBe(0);
    // beside it again he can climb in out of the water
    const door = waysOut(kind, c)[0]!;
    walker.place(door.x, door.z, 0);
    step(null, true);
    expect(doorDistance(kind, c, walker.curr)).toBeLessThan(0);
  });
});

describe('the picture', () => {
  beforeAll(async () => {
    const file = readFileSync('public/vendor/ruhrside/amphibie/amphibie.glb');
    await readAmphibian(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  });
  const view = () => {
    const v = kindOf(AMPHIBIAN).view(null as never);
    v.root.updateMatrixWorld(true);
    return v;
  };

  it('its amber glasses blink in front and behind, each side for itself', () => {
    const v = view();
    for (const [lamp, sign] of [['ind_l', -1], ['ind_r', 1]] as const) {
      v.setLamp(lamp, 1);
      const ends = new Set<string>();
      v.root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m?.emissive?.getHex() !== 0xff8a10 || !m.emissiveIntensity) return;
        const { geometry: g } = o as THREE.Mesh;
        for (const i of g.index!.array) {
          const p = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), i).applyMatrix4(o.matrixWorld);
          expect(Math.sign(p.x)).toBe(sign);
          if (Math.abs(p.z) > 1.8) ends.add(p.z < 0 ? 'front' : 'rear');
        }
      });
      v.setLamp(lamp, 0);
      expect([...ends].sort()).toEqual(['front', 'rear']);
    }
  });

  it('all numbers are sound, it is as big as its numbers say, and the outside faces outwards', () => {
    const v = view();
    v.root.traverse((o) => {
      const p = (o as THREE.Mesh).geometry?.getAttribute('position');
      if (p) expect(p.array.every(Number.isFinite)).toBe(true);
    });
    const size = new THREE.Box3().setFromObject(v.body).getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(4.2);
    expect(size.z).toBeLessThan(4.6);
    expect(size.x).toBeLessThan(1.85);
    const ray = (x: number, z: number, from: THREE.Vector3, to: THREE.Vector3) => new THREE.Raycaster(from.clone().add(new THREE.Vector3(x, 0, z)), to).intersectObject(v.body, true)[0];
    for (const side of [-1, 1]) {
      const hit = ray(0, 0.4, new THREE.Vector3(side * 3, 0.75, 0), new THREE.Vector3(-side, 0, 0))!;
      expect(Math.abs(hit.point.x)).toBeCloseTo(0.82, 1);
      expect(hit.face!.normal.x * side).toBeGreaterThan(0.5);
    }
    // looked at from above, between the seats: a floor above the water line
    expect(ray(0, -0.35, new THREE.Vector3(0, 0.85, 0), new THREE.Vector3(0, -1, 0))!.point.y).toBeGreaterThan(AFLOAT.draught);
  });

  it('two cars share all but their paint, lamps and plates; each has points of its own to be bent', () => {
    const paints = (v: ReturnType<typeof view>): THREE.Mesh[] => {
      const out: THREE.Mesh[] = [];
      v.body.traverse((o) => void ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).userData['paint'] && out.push(o as THREE.Mesh)));
      return out;
    };
    const [a, b] = [paints(view()), paints(view())];
    expect(a.length).toBe(2);
    a.forEach((m, i) => expect(m.geometry).not.toBe(b[i]!.geometry));
    for (const m of a) expect(m.geometry.getAttribute('color').count).toBe(m.geometry.getAttribute('position').count);
  });

  it('its lamps, turn lamps, wheels and propellers are there', () => {
    const v = view();
    expect(v.wheels.length).toBe(4);
    const looks = new Set<string>();
    v.body.traverse((o) => void ((o as THREE.Mesh).isMesh && looks.add(((o as THREE.Mesh).material as THREE.Material).uuid)));
    expect(looks.size).toBeGreaterThan(10);
    for (const name of ['head', 'tail', 'brake', 'ind_l', 'ind_r']) expect(() => v.setLamp(name, 1)).not.toThrow();
  });
});

it('the places: plain ids, each once, a nose each', () => {
  expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
  for (const p of places) {
    expect(p.id).toMatch(/^[a-z-]+$/);
    expect(p.nose).toBeGreaterThanOrEqual(0);
    expect(p.nose).toBeLessThan(360);
  }
});

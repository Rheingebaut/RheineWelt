// The jet: its airframe file, a long take-off run, fast and wide in the air, gear in and out, landing.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { initPhysics } from '../../../src/player/physics';
import type { Jet } from '../../../src/vehicles/air/jet';
import { plainCluster } from '../../../src/vehicles/instruments/plain';
import { kindOf } from '../../../src/vehicles/kinds';
import { jetView, readJet, setFlame } from '../../../src/vehicles/models/jet';
import { Ground, kmh } from '../vehicles/ground';

beforeAll(initPhysics);

// the test ground is 13 km square: every run starts where it has room ahead
const takeOff = (g: Ground, c: Jet, to: number): void => void g.run(c, 90, () => ({ throttle: 1, rise: kmh(c) > 220 ? 0.6 : 0 }), () => c.height > to);

describe('jet', () => {
  it('reads its airframe: paint, glass, and parts that move', async () => {
    const file = readFileSync('public/vendor/ruhrside/jet/jet.glb');
    await readJet(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const view = jetView();
    const box = new THREE.Box3().setFromObject(view.body);
    const size = box.getSize(new THREE.Vector3());
    console.log(`airframe ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)} m`);
    expect(size.x).toBeGreaterThan(9);
    expect(size.z).toBeGreaterThan(14);
    let painted = 0;
    view.body.traverse((o) => void (painted += o instanceof THREE.Mesh && /paint/.test((o.material as THREE.Material).name) ? 1 : 0));
    expect(painted).toBeGreaterThan(5);
    // the three grey plates on the windscreen bow and their surrounds are gone
    let plates = 0;
    view.body.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.geometry.index) return;
      const p = o.geometry.getAttribute('position');
      const i = o.geometry.index;
      const v = new THREE.Vector3();
      for (let t = 0; t < i.count; t += 3) {
        plates += [0, 1, 2].every((k) => {
          v.fromBufferAttribute(p, i.getX(t + k)).add(o.position);
          return v.z > -3.593 && v.z < -3.575 && Math.abs(Math.abs(v.x) - 0.202) < 0.06 && Math.abs(v.y - 2.861) < 0.025;
        }) ? 1 : 0;
      }
    });
    expect(plates).toBe(0);
  });

  it('has a flame that is off without gas and grows with it', () => {
    const flame = jetView().body.getObjectByName('afterburner') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    setFlame(flame, 0, 0);
    expect(flame.visible).toBe(false);
    setFlame(flame, 0.3, 0);
    const short = flame.scale.z;
    setFlame(flame, 1, 0);
    expect(flame.visible).toBe(true);
    expect(flame.scale.z).toBeGreaterThan(short * 1.5);
    expect(new THREE.Box3().setFromObject(flame).getSize(new THREE.Vector3()).z).toBeCloseTo(4.2, 1);
  });

  it('has few figures on its speed dial, far enough apart', () => {
    const speed = plainCluster(kindOf('jet'), kindOf('jet').profile.scaleKmh).dials.find((d) => d.shows === 'speed')!;
    expect([speed.most, speed.step]).toEqual([600, 100]);
  });

  it('needs a long run, flies fast and level hands off, pulls its gear in', () => {
    const g = new Ground();
    const c = g.make<Jet>('jet', 0, 5500);
    expect(c.landed()).toBe(true);
    g.run(c, 90, () => ({ throttle: 1, rise: kmh(c) > 220 ? 0.6 : 0 }), () => c.height > 2);
    const run = 5500 - c.position().z;
    takeOff(g, c, 80);
    g.run(c, 6, {});
    const y = c.position().y;
    g.run(c, 15, {});
    console.log(`off the ground after ${run.toFixed(0)} m at full gas, level at ${kmh(c).toFixed(0)} km/h, height change ${(c.position().y - y).toFixed(1)} m in 15 s`);
    expect(run).toBeGreaterThan(230);
    expect(run).toBeLessThan(700);
    expect(Math.abs(c.position().y - y)).toBeLessThan(25);
    expect(kmh(c)).toBeGreaterThan(250);
    expect(c.folded).toBe(1);
    expect(c.recoveries).toBe(0);
  });

  it('turns wide; top speed', () => {
    const g = new Ground();
    const c = g.make<Jet>('jet', 0, 5500);
    takeOff(g, c, 100);
    let [turned, last] = [0, c.heading()];
    g.run(c, 10, { steer: 1, throttle: 0.3 }, () => {
      const d = c.heading() - last;
      turned += Math.atan2(Math.sin(d), Math.cos(d));
      last = c.heading();
    });
    const radius = (c.forwardSpeed() * 10) / turned;
    console.log(`turns ${((turned * 180) / Math.PI).toFixed(0)}° in 10 s, about ${radius.toFixed(0)} m radius at ${kmh(c).toFixed(0)} km/h`);
    expect(radius).toBeGreaterThan(150);
    expect(radius).toBeLessThan(600);
    g.run(c, 5, {});
    expect(c.upY()).toBeGreaterThan(0.95);
    let top = 0;
    g.run(c, 25, { throttle: 1 }, () => void (top = Math.max(top, kmh(c))));
    console.log(`top ${top.toFixed(0)} km/h`);
    expect(top).toBeGreaterThan(400);
    expect(top).toBeLessThan(560);
    expect(c.recoveries).toBe(0);
  });

  it('comes down, gear out, and stops on its wheels', () => {
    const g = new Ground();
    const c = g.make<Jet>('jet', 0, 5500);
    takeOff(g, c, 50);
    g.run(c, 4, {});
    g.run(c, 90, () => ({ throttle: -0.6, rise: c.height > 8 ? -0.2 : 0.15 }), () => c.wheelsOnGround() >= 3);
    expect(c.folded).toBe(0);
    g.run(c, 60, { throttle: -1 }, () => c.landed());
    console.log(`hard landings ${c.hardLandings}, up ${c.upY().toFixed(2)}`);
    expect(c.landed()).toBe(true);
    expect(c.hardLandings).toBe(0);
    expect(c.upY()).toBeGreaterThan(0.9);
  });

  it('turns back before the edge of the world', () => {
    const g = new Ground();
    const c = g.make<Jet>('jet', 0, 5500);
    c.builtAt = (_x, z) => z > 1000;
    takeOff(g, c, 80);
    let north = c.position().z;
    g.run(c, 60, { throttle: 0.4 }, () => void (north = Math.min(north, c.position().z)));
    console.log(`jet gets to ${(north - 1000).toFixed(0)} m before the edge`);
    expect(north).toBeGreaterThan(1000);
  });
});

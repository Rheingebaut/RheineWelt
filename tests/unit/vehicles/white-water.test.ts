// The white water taken over from ruhrside.com: no number may be broken, whatever the hull does, and the wake must follow it.
import { describe, expect, it } from 'vitest';
import { AFLOAT, HULL_AFLOAT } from '../../../src/vehicles/amphibian/numbers';
import { halfAt, splashOf, waves } from '../../../src/vendor/ruhrside/water/hulls';
import { wavePixels } from '../../../src/vendor/ruhrside/water/look';
import { SPLASH_HEAD, SPLASH_PLACE, SPRAY_HEAD, SPRAY_PLACE, WAKE_LOOK } from '../../../src/vendor/ruhrside/water/shaders';
import { Splashes, Spray, Wake, type UnderWay } from '../../../src/vendor/ruhrside/water/white-water';

const STILL = { x: 0, z: 0 };
const boat = (v: number, more: Partial<UnderWay> = {}): UnderWay => ({ hull: HULL_AFLOAT, drive: AFLOAT.drive, x: 0, y: 28, z: 0, heading: 0, v, omega: 0, power: 1, ...more });
const sound = (mesh: Spray['mesh']): boolean => {
  const a = (mesh.geometry.getAttribute([...Object.keys(mesh.geometry.attributes)].find((k) => /^a[AB]/.test(k))!) as unknown as { data: { array: Float32Array } }).data.array;
  return a.every(Number.isFinite);
};

describe('numbers of the water', () => {
  it('are sound at any speed; the bow wave grows, spray only comes when it is fast', () => {
    for (let v = -5; v <= 40; v += 0.5) {
      const w = waves(HULL_AFLOAT, AFLOAT.drive, v, 1);
      expect(Object.values(w).every(Number.isFinite), `${v} m/s`).toBe(true);
    }
    expect(waves(HULL_AFLOAT, AFLOAT.drive, 1).spray).toBe(0);
    expect(waves(HULL_AFLOAT, AFLOAT.drive, 11).spray).toBeGreaterThan(0.8);
    expect(waves(HULL_AFLOAT, AFLOAT.drive, 5).high).toBeGreaterThan(waves(HULL_AFLOAT, AFLOAT.drive, 2).high);
    for (let u = -3; u <= 3; u += 0.1) expect(halfAt(HULL_AFLOAT, u)).toBeLessThanOrEqual(HULL_AFLOAT.B / 2);
    for (const v of [0, 3, 9, 50]) expect(Object.values(splashOf(v, 'boat', 'flat')).every(Number.isFinite)).toBe(true);
  });

  it('the picture of small waves holds slopes in both directions and a web of foam', () => {
    const p = wavePixels();
    for (let c = 0; c < 4; c++) {
      let [lo, hi] = [255, 0];
      for (let i = c; i < p.length; i += 4) [lo, hi] = [Math.min(lo, p[i]!), Math.max(hi, p[i]!)];
      expect(hi - lo, `channel ${c}`).toBeGreaterThan(120);
    }
  });

  it('every value a shader asks for is there', () => {
    const [spray, splash] = [new Spray(), new Splashes()];
    for (const [mesh, code] of [[spray.mesh, SPRAY_HEAD + SPRAY_PLACE], [splash.mesh, SPLASH_HEAD + SPLASH_PLACE]] as const) {
      for (const name of new Set(code.match(/\ba[A-Z][A-Za-z]+\b/g))) expect(Object.keys(mesh.geometry.attributes), name).toContain(name);
    }
  });
});

describe('the wake', () => {
  it('is laid along the way it came, stays for ten seconds and goes', () => {
    const w = new Wake();
    let z = 0;
    for (let t = 0; t < 6; t += 1 / 60) w.update(1 / 60, boat(8, { z: (z += 8 / 60) }), STILL);
    expect(w.state().seen).toBe(true);
    expect(w.state().marks).toBeGreaterThan(25);
    expect(sound(w.mesh)).toBe(true);
    for (let t = 0; t < 11; t += 1 / 60) w.update(1 / 60, null, STILL);
    expect(w.state()).toEqual({ marks: 0, seen: false });
  });

  it('has no hard end where the hull left the water', () => {
    const w = new Wake();
    for (let i = 0; i < 240; i++) w.update(1 / 60, boat(8, { z: i * 0.13 }), STILL);
    w.update(1 / 60, null, STILL);
    const rows = (w.mesh.geometry.getAttribute('aAFoam') as unknown as { data: { array: Float32Array } }).data.array;
    const high = (n: number): number => rows[n * 32 + 8]!;
    expect(high(0)).toBe(0);
    expect(high(6)).toBeLessThan(high(13));
  });

  it('the changes for the water of this game are really made', () => {
    expect(WAKE_LOOK).toContain('vec3(0.17, 0.25, 0.21)');
    expect(WAKE_LOOK).toContain('smoothstep(0.003, 0.05, length(wSwell) + rough1 * 0.1)');
  });

  it('does not draw a line across the river when the car is put somewhere else, and none at rest', () => {
    const w = new Wake();
    w.update(1 / 60, boat(0.1), STILL);
    expect(w.state().marks).toBe(0);
    for (let i = 0; i < 120; i++) w.update(1 / 60, boat(8, { z: i * 0.13 }), STILL);
    w.update(1 / 60, boat(8, { x: 500 }), STILL);
    expect(w.state().marks).toBe(2);
  });
});

it('spray and splash are drawn only while there are some', () => {
  const s = new Spray();
  s.add(boat(8), STILL);
  s.done(1 / 60, 0.001);
  expect(s.mesh.visible).toBe(true);
  s.start();
  s.add(boat(0.5), STILL);
  s.add(boat(8, { x: 900 }), STILL);
  s.done(1 / 60, 0.001);
  expect(s.mesh.visible).toBe(false);
  const p = new Splashes();
  p.add({ x: 1, y: 28, z: 2 }, 7, 'boat', 'flat', { x: 3, z: 0 }, STILL);
  p.update(1 / 60, 0.001);
  expect(p.mesh.visible).toBe(true);
  for (let t = 0; t < 14; t += 1 / 30) p.update(1 / 30, 0.001);
  expect(p.mesh.visible).toBe(false);
});

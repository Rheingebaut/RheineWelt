// Speed cameras: whom one catches, and on which storey it stands.
import { expect, it } from 'vitest';
import type { RoadLine } from '../../src/core/types';
import { headingToDir } from '../../src/core/coords';
import { blinded, BURST, caught, footOf, hangAt, TRAP, type Drive, type SpeedCamera } from '../../src/game/speed-cameras/rules';

const camera = (o: Partial<SpeedCamera> = {}): SpeedCamera => ({ id: 'n1', x: 100, z: 200, road: 'Test', kind: 'box', watches: 'speed', catches: [0.6], turn: 0.6 + Math.PI, limit: 50, ...o });
/** Drives past along `heading`, `aside` metres beside the camera, in steps of a picture; what it was caught with. */
const pass = (c: SpeedCamera, kmh: number, o: { heading?: number; aside?: number; y?: number; dt?: number } = {}) => {
  const { heading = 0.6, aside = 5, y = 10, dt = 1 / 60 } = o;
  const d = headingToDir(heading);
  const v = kmh / 3.6;
  const at = (s: number): Drive => ({ x: c.x + d.x * s - d.z * aside, z: c.z + d.z * s + d.x * aside, y, vx: d.x * v, vz: d.z * v });
  const shots = [];
  for (let s = -60; s < 60; s += v * dt) {
    const shot = caught(c, 10, at(s), at(s + v * dt));
    if (shot) shots.push({ ...shot, s });
  }
  return shots;
};

it('catches who comes too fast, once, before the camera', () => {
  const [shot, ...more] = pass(camera(), 87);
  expect(more).toHaveLength(0);
  expect(shot).toMatchObject({ kmh: 87, limit: 50 });
  expect(shot!.s).toBeLessThan(-TRAP.before + 1);
  expect(pass(camera(), 290, { dt: 0.1 })).toHaveLength(1);
  expect(pass(camera(), 87, { aside: -12 })).toHaveLength(1);
});

it('lets go who keeps to the limit, goes the other way, or is on another road', () => {
  expect(pass(camera(), 53)).toHaveLength(0);
  expect(pass(camera(), 87, { heading: 0.6 + Math.PI })).toHaveLength(0);
  expect(pass(camera(), 87, { aside: 40 })).toHaveLength(0);
  expect(pass(camera(), 87, { y: 16 })).toHaveLength(0);
  expect(pass(camera(), 87, { heading: 0.6 + Math.PI / 2 })).toHaveLength(0);
});

it('never flashes for speed where only the red light is watched', () => {
  expect(pass(camera({ watches: 'red', limit: undefined }), 180)).toHaveLength(0);
  expect(pass(camera({ watches: 'red' }), 180)).toHaveLength(0);
});

it('catches both ways where both are measured', () => {
  const c = camera({ catches: [0.6, 0.6 + Math.PI] });
  expect(pass(c, 87)).toHaveLength(1);
  expect(pass(c, 87, { heading: 0.6 + Math.PI })).toHaveLength(1);
});

it('stands on the storey of its road', () => {
  // ground at 10, a deck at 17 over it; the street over a tunnel at 30 whose floor is 22
  const under = (ground: number, deck: number) => ({ groundAt: () => ground, standAt: (_x: number, _z: number, from = Infinity) => (deck <= from + 2 ? deck : ground), solidTop: (_x: number, _z: number, below = Infinity) => (deck < below ? deck : null), roadAt: () => null });
  expect(footOf(camera(), under(10, 17))).toBe(10);
  expect(footOf(camera(), { ...under(10, 10.5), standAt: () => 10 })).toBe(10.5); // a road laid above the terrain
  expect(footOf(camera({ bridge: true }), under(10, 17))).toBe(17);
  expect(footOf(camera({ bridge: true }), under(10, 10))).toBeNull();
  expect(footOf(camera(), { groundAt: () => null, standAt: () => 3, solidTop: () => 3, roadAt: () => null })).toBeNull();
});

it('hangs in the tunnel that runs its way, where two lie one over the other', () => {
  // as in the Rheinufertunnel: northbound at 26, southbound at 31, the street at 36
  const tube = (to: number): RoadLine => ({ class: 'trunk', tunnel: true, width: 7.5, line: [100, 200 - to, 100, 200 + to] }) as unknown as RoadLine;
  const floors = [26, 31, 36];
  const h = {
    groundAt: () => 26,
    standAt: () => 26,
    solidTop: (_x: number, _z: number, below = Infinity) => floors.filter((f) => f < below).at(-1) ?? null,
    roadAt: (_x: number, y: number) => (y === 26 ? tube(-50) : y === 31 ? tube(50) : null),
  };
  expect(footOf(camera({ kind: 'tunnel', catches: [Math.PI] }), h)).toBe(31);
  expect(footOf(camera({ kind: 'tunnel', catches: [0] }), h)).toBe(26);
  expect(footOf(camera({ kind: 'tunnel', catches: [Math.PI / 2] }), h)).toBeNull();
});

it('hangs at the ceiling, and leaves room for a lorry', () => {
  expect(hangAt(22, 28)).toBe(28);
  expect(hangAt(22, 26) - 1.21).toBeGreaterThan(22 + 3.35);
});

it('blinds at once, for less than a tenth of a second, and is gone after a quarter', () => {
  expect(blinded(0, 1, false)).toBeGreaterThan(0.9);
  expect(blinded(BURST.full, 1, false)).toBeGreaterThan(0.9);
  expect(blinded(0.15, 1, false)).toBeLessThan(0.4);
  expect(blinded(BURST.over, 1, false)).toBe(0);
  expect(blinded(0.3, 1, false)).toBe(0);
});

it('blinds less from behind, and hardly where less motion is asked for', () => {
  expect(blinded(0, -1, false)).toBeLessThan(blinded(0, 1, false) / 2);
  expect(blinded(0, -1, false)).toBeGreaterThan(0.2);
  for (const age of [0, 0.1, 0.3]) expect(blinded(age, 1, true)).toBeLessThan(0.2);
});

it('does not stand on a guard rail', () => {
  const h = { groundAt: () => 10, standAt: () => 10, solidTop: (_x: number, _z: number, below = Infinity) => below, roadAt: () => null };
  expect(footOf(camera(), h)).toBe(10);
});

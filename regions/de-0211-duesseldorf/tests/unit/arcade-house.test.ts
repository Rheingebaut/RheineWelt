import { describe, expect, it } from 'vitest';
import { buildArcade } from '../../../../src/world/arcade-house/build';
import { buildPassage } from '../../../../src/world/arcade-house/passage';
import { FRONTS, hiddenByArcade, HOUSE } from '../../../../src/world/arcade-house/plan';
import { Form } from '../../../../src/world/boulevard/form';
import { Frame } from '../../../../src/world/boulevard/plan';
import { inside } from '../../../../src/world/openings';

const finite = (f: Form): boolean => [...f.geometry().getAttribute('position').array].every(Number.isFinite);

describe('the arcades', () => {
  it('have their streets outside', () => {
    for (const { frame } of FRONTS) {
      const p = frame.at(frame.long / 2, 5);
      const [cx, cz] = [-5960, -8235];
      const q = frame.at(frame.long / 2, 0);
      expect(Math.hypot(p.x - cx, p.z - cz)).toBeGreaterThan(Math.hypot(q.x - cx, q.z - cz));
    }
  });
  it('hide the old windows on the wall and nothing across the street', () => {
    const p = FRONTS[0]!.frame.at(20, 0);
    expect(hiddenByArcade(p.x, p.z, 45)).toBe(true);
    const q = FRONTS[0]!.frame.at(20, 12);
    expect(hiddenByArcade(q.x, q.z, 45)).toBe(false);
    // a window hanging in the way through goes, one above it stays
    expect([38, 45].map((y) => hiddenByArcade(-5955, -8229.8, y))).toEqual([true, false]);
  });
  it('keep the windows over the mouths of the way, and close what the shops beside it leave open', () => {
    // a window over the way to the north and one to the east; the shops below them go
    for (const [x, z, sill] of [[-5923.3, -8284.6, 40.46], [-5856.7, -8198.2, 40.77]] as const) expect([36.3, sill].map((y) => hiddenByArcade(x, z, y))).toEqual([true, false]);
    const solids = buildPassage(new Form([-5930, 36, -8220]), () => 36.5);
    for (const [x, z] of [[-5919.9, -8285.9], [-5927.2, -8283.1], [-5856, -8200.8]] as const) expect(solids.some((s) => Math.hypot(s.x - x, s.z - z) < 0.9 && s.y0 < 37 && s.y1 > 39)).toBe(true);
    // each mouth has its street in front of it
    for (const { wall } of HOUSE.passage.ends) {
      const f = new Frame(...wall);
      const [p, q] = [f.at(f.long / 2, 3), f.at(f.long / 2, 0)];
      expect(Math.hypot(p.x + 5905, p.z + 8215)).toBeGreaterThan(Math.hypot(q.x + 5905, q.z + 8215));
    }
  });
  it('are built', () => {
    const f = new Form([HOUSE.tower[0], 36, HOUSE.tower[1]]);
    const solids = buildArcade(f);
    const stands = (x: number, z: number): boolean => solids.some((s) => {
      const [dx, dz, c, q] = [x - s.x, z - s.z, Math.cos(s.rotation ?? 0), Math.sin(s.rotation ?? 0)];
      return Math.abs(dx * c - dz * q) <= s.hx && Math.abs(dx * q + dz * c) <= s.hz;
    });
    // nobody walks through a shop front, everybody through the way in
    for (const { frame } of FRONTS) for (let t = 0.5; t < frame.long; t += 0.5) {
      const p = frame.at(t, 0.1);
      expect(stands(p.x, p.z)).toBe(true);
    }
    for (let t = 0; t < 40; t += 0.2) expect(stands(-5999 + 0.929 * t, -8246.5 + 0.369 * t)).toBe(false);
    expect(finite(f)).toBe(true);
    expect(f.triangles).toBeLessThan(40000);
  });
  it('have a way through from the square to all three streets behind, between shops nobody walks into', () => {
    const f = new Form([-5930, 36, -8220]);
    const solids = buildPassage(f, () => 36.5);
    expect(finite(f)).toBe(true);
    expect(f.triangles).toBeLessThan(16000);
    const stands = (x: number, z: number, wide = 0.4): boolean => solids.some((s) => {
      if (s.y0 > 36.5 + 2.2) return false; // a beam overhead
      const [dx, dz, c, q] = [x - s.x, z - s.z, Math.cos(s.rotation ?? 0), Math.sin(s.rotation ?? 0)];
      return Math.abs(dx * c - dz * q) <= s.hx + wide && Math.abs(dx * q + dz * c) <= s.hz + wide;
    });
    const { strips, rooms } = HOUSE.passage;
    const half = (a: readonly [number, number], b: readonly [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const free = (a: [number, number], b: [number, number]): void => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3);
      for (let i = 0; i <= n; i++) expect(stands(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n), `${a} to ${b}`).toBe(false);
    };
    for (const s of strips) free(half(s[0]!, s[1]!), half(s[2]!, s[3]!));
    // through the doors of the rooms, round the tub
    for (const { ring, doors, tub } of rooms) for (const d of doors) {
      const [a, b] = [ring[d]!, ring[(d + 1) % ring.length]!];
      const door = half(a, b);
      const to = tub ?? half(ring[0]!, ring[4]!);
      const l = Math.hypot(to[0] - door[0], to[1] - door[1]);
      const by = (m: number): [number, number] => [door[0] + ((to[0] - door[0]) * m) / l, door[1] + ((to[1] - door[1]) * m) / l];
      free(door, by(tub ? l - 2.5 : 3));
    }
    for (const s of strips) for (const [a, b] of [[s[0]!, s[3]!], [s[1]!, s[2]!]] as const) expect(stands(...half(a, b), 0)).toBe(true);
  });
  it('leave nothing of the plain lining standing, before the entrance neither', () => {
    const cut = (x: number, z: number): boolean => HOUSE.clear.some((o) => inside(o, x, z));
    // both ends of the lining in the world stand out before the entrance
    for (const [x, z] of [[-5995.8, -8241.8], [-5993.9, -8246.9]] as const) expect(cut(x, z)).toBe(true);
    for (const o of [...HOUSE.passage.strips, ...HOUSE.passage.rooms.map((r) => r.ring)]) for (const [x, z] of o) expect(cut(x, z)).toBe(true);
  });
});

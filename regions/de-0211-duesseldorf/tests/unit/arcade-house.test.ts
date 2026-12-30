import { describe, expect, it } from 'vitest';
import { buildArcade } from '../../../../src/world/arcade-house/build';
import { FRONTS, hiddenByArcade, HOUSE } from '../../../../src/world/arcade-house/plan';
import { Form } from '../../../../src/world/boulevard/form';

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
});

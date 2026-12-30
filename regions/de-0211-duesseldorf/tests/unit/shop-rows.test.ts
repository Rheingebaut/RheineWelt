// The shops of the Immermannstraße (switch `shopRows`): what the table says fits on the walls, and all of it can be built.
import { describe, expect, it } from 'vitest';
import { make } from '../../../../src/world/shop-rows/make';
import { covered, doorOf, isShopHouse, ROWS, solidsOf, thingsOf, THING_SIZE } from '../../../../src/world/shop-rows/plan';
import { OWN, place } from '../../../../src/world/shop-rows/words';

import { paveShops } from '../../../../src/world/shop-rows/ground';
import { beforeShops, townOf } from '../../../../src/world/town';

const units = ROWS.flatMap((r) => r.units);

describe('rows of shops', () => {
  it('has a shop for each place of the map once, each with an invented name', () => {
    const ids = units.flatMap((u) => (u.id ? [u.id] : []));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(55);
    for (const u of units) if (u.id && u.look !== 'glass' && u.type !== 'bank') expect(u.invented, u.id).toBeTruthy();
    // what a player reads is never the name in the map
    for (const u of units) if (u.real && u.name) expect(u.name).not.toBe(u.real);
  });

  it('fills every wall from end to end', () => {
    for (const r of ROWS) {
      expect(r.units[0]!.x0).toBe(0);
      expect(r.units.at(-1)!.x1).toBeCloseTo(r.frame.long, 3);
      // a wall that runs slantwise is a little longer than measured along the street
      expect(Math.abs(r.units.reduce((n, u) => n + u.w, 0) / r.frame.long - 1), r.id).toBeLessThan(0.1);
      for (const u of r.units) if (u.name) expect(u.x1 - u.x0, `${r.id} ${u.name}`).toBeGreaterThan(3.9);
    }
  });

  it('has every word in the picture of letters', () => {
    for (const w of [...units.flatMap((u) => [...(u.name ? [u.name] : []), ...(u.sign ?? '')]), ...OWN]) {
      const { rect, wide } = place(w);
      expect(rect[0]).toBeLessThan(rect[2]);
      expect(rect[1]).toBeGreaterThanOrEqual(0);
      expect(wide).toBeGreaterThan(0.5);
    }
  });

  it('keeps the doors free of what stands on the pavement', () => {
    for (const r of ROWS) for (const t of thingsOf(r)) expect(Math.abs(t.x - doorOf(t.unit)), `${r.id} ${t.kind}`).toBeGreaterThan(THING_SIZE[t.kind][0] + 0.5);
  });

  it('hides the ground floor of the baked house, not the storeys above', () => {
    const r = ROWS.find((o) => o.units.some((u) => u.look === 'ramen'))!;
    const p = r.frame.at(r.frame.long / 2, 0);
    expect(covered(p.x, p.z, r.ground + 1.5)).toBe(true);
    expect(covered(p.x, p.z, r.ground + r.high + 0.5)).toBe(false);
    const far = r.frame.at(r.frame.long / 2, 4);
    expect(covered(far.x, far.z, r.ground + 1.5)).toBe(false);
    expect(isShopHouse(r.house)).toBe(true);
  });

  it('builds every row without a broken number, near its wall', () => {
    ROWS.forEach((r, k) => {
      const mid = r.frame.at(r.frame.long / 2);
      const things = thingsOf(r);
      const made = make({ at: [mid.x, r.ground, mid.z], rows: [{ row: k, base: r.ground, feet: things.map(() => r.ground) }] });
      expect(made.some((m) => m.part === 'front')).toBe(true);
      for (const m of made) {
        for (const a of [m.position, m.aAt, m.color, m.aGlow]) expect(a.every(Number.isFinite)).toBe(true);
        for (let i = 0; i < m.position.length; i += 3) {
          const out = m.position[i]! * r.frame.n[0] + m.position[i + 2]! * r.frame.n[1];
          if (out < -0.02 || out > 3.2) throw new Error(`${r.id} ${m.part}: ${out} m out of the wall`);
        }
        expect(m.position.length / 9, `${r.id} ${m.part}`).toBeLessThan(60000);
      }
      expect(solidsOf(r, things, () => r.ground)).toHaveLength(1 + things.length);
    });
  });

  it('paves the ground from the shops to the street, also in a plan that is older', () => {
    const r = ROWS.find((o) => o.id === 's371')!;
    const wall = (d: number): number[] => [r.frame.at(-1, d), r.frame.at(r.frame.long + 1, d)].flatMap((p) => [p.x, p.z]);
    const behind = [r.frame.at(r.frame.long + 1, -10), r.frame.at(-1, -10)].flatMap((p) => [p.x, p.z]);
    const map = { roads: [{ class: 'tertiary', width: 4, line: wall(9) }], areas: [], buildings: [{ ring: [...wall(0), ...behind] }] };
    const at = (d: number): [number, number] => [r.frame.at(r.frame.long / 2, d).x, r.frame.at(r.frame.long / 2, d).z];
    for (const laid of [beforeShops(map), townOf(map)!]) {
      expect([1, 4, 6.5].map((d) => laid(...at(d)))).toEqual([true, true, true]);
      expect([-1, 9, 11.5].map((d) => laid(...at(d)))).toEqual([false, false, false]);
    }
    const n = 128;
    const metres = 0.5;
    const [x0, z0] = [at(0)[0] - 32, at(0)[1] - 32];
    const g = { classes: new Uint8Array(n * n).fill(4), drawn: new Uint8Array(n * n).fill(4), angle: new Uint8Array(n * n), distance: new Uint8Array(n * n) };
    const px = (d: number): number => Math.floor((at(d)[1] - z0) / metres) * n + Math.floor((at(d)[0] - x0) / metres);
    expect(paveShops(g, map, x0, z0, metres)).toBeGreaterThan(200);
    expect([g.classes[px(3)], g.drawn[px(3)], g.classes[px(11)]]).toEqual([2, 2, 4]);
    expect(g.distance[px(3.5)]).toBeGreaterThan(200);
    expect(paveShops(g, map, x0, z0, metres)).toBe(0);
  });
});

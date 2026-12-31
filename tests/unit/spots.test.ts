import { describe, expect, it } from 'vitest';
import { Spots } from '../../src/core/spots';
import { covered as behindFront, FRONTS as STREET, SKYBRIDGES } from '../../src/world/street-fronts/plan';
import { covered as behindShop, ROWS } from '../../src/world/shop-rows/plan';
import { FRONTS as ARCADE, hiddenByArcade, HOUSE } from '../../src/world/arcade-house/plan';

describe('spots', () => {
  it('knows every point of a rectangle and its edge, also across zero', () => {
    const s = new Spots().add([{ x: -20, z: 5 }, { x: 14, z: -30 }], 2);
    for (let x = -22; x <= 16; x += 0.5) for (let z = -32; z <= 7; z += 0.5) expect(s.near(x, z)).toBe(true);
  });
  it('says no far away', () => {
    const s = new Spots().add([{ x: 0, z: 0 }], 1);
    expect(s.near(40, 0)).toBe(false);
    expect(s.near(0, -40)).toBe(false);
  });
});

describe('fittings behind a front', () => {
  it('are found up to the ends and edges of each one', () => {
    for (const { frame: f } of STREET) for (const t of [-0.1, f.long / 2, f.long + 0.1]) for (const out of [-0.7, 1.1]) { const p = f.at(t, out); expect(behindFront(p.x, p.z)).toBe(true); }
    for (const { frame: f, half } of SKYBRIDGES) for (const t of [0.4, f.long - 0.4]) for (const out of [-half - 0.4, half + 0.4]) { const p = f.at(t, out); expect(behindFront(p.x, p.z)).toBe(true); }
    for (const { frame: f, ground } of ROWS) for (const t of [0, f.long]) for (const out of [-0.5, 1.3]) { const p = f.at(t, out); expect(behindShop(p.x, p.z, ground + 1)).toBe(true); }
    for (const { frame: f } of ARCADE) for (const t of [-0.2, f.long + 0.2]) for (const out of [-0.7, 2.3]) { const p = f.at(t, out); expect(hiddenByArcade(p.x, p.z)).toBe(true); }
    for (let a = 0; a < 6.28; a += 0.1) expect(hiddenByArcade(HOUSE.tower[0] + Math.cos(a) * (HOUSE.entrance.r + 1.1), HOUSE.tower[1] + Math.sin(a) * (HOUSE.entrance.r + 1.1))).toBe(true);
  });
});

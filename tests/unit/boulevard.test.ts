import { describe, expect, it } from 'vitest';
import { wrongMoments } from '../../src/game/events/shared/crowd/moves';
import { FRONTS, STORE_FRONTS, carves, covered, left, paneGone, ROOF_NAME, roofLetter, solid, storeName, things, worldHas } from '../../src/world/boulevard/plan';
import { setSwitch } from '../../src/core/switches';
import { useRealNames } from '../../src/core/names';
import { insideRing } from '../../src/world/lines';
import { clearWalls, roofsGone } from '../../src/world/boulevard/tile';
import { capitals } from '../../src/world/boulevard/roof-name';
import { atWindows, looking, MOVES } from '../../src/world/boulevard/people';

describe('the avenue', () => {
  it('no two neighbours have the same style, shop or name', () => {
    for (const side of ['east', 'west'] as const) {
      const row = FRONTS.filter((f) => f.side === side);
      row.slice(1).forEach((f, i) => expect(f.style, f.id).not.toBe(row[i]!.style));
      const shops = row.flatMap((f) => f.units);
      shops.slice(1).forEach((u, i) => expect(u.shop, u.name).not.toBe(shops[i]!.shop));
    }
    const names = FRONTS.flatMap((f) => f.units.flatMap((u) => u.name ?? []));
    expect(new Set(names).size).toBe(names.length);
    expect(names.join()).not.toMatch(/fachgesch/i);
    // the picture of letters holds 128
    expect(names.length + 3).toBeLessThanOrEqual(128);
  });
  it('fronts look out over the street: away from the houses, towards the moat', () => {
    for (const f of FRONTS) if (f.side !== 'square') expect(Math.sign(f.frame.n[0]), f.id).toBe(f.side === 'east' ? -1 : 1);
  });
  it('covers fittings of the old front and the panes of the store, and nothing behind or across the street', () => {
    const f = FRONTS[0]!;
    const p = f.frame.at(5, 0.1), q = f.frame.at(5, -4), r = f.frame.at(5, 9);
    expect(covered(p.x, 45, p.z)).toBe(true);
    expect(covered(q.x, 45, q.z)).toBe(false);
    expect(covered(r.x, 45, r.z)).toBe(false);
    const s = STORE_FRONTS[1]!, b = s.bays[0]!, g = s.frame.at((b.from + b.to) / 2, -0.35);
    expect(paneGone(g.x, 38, g.z)).toBe(true);
    expect(paneGone(g.x, 45, g.z)).toBe(false);
    expect(carves().every((c) => c.half.every((h) => h > 0) && c.y[1] > c.y[0])).toBe(true);
  });
});

describe('keepOff', () => {
  const all = things();
  const mid = all[Math.floor(all.length / 2)]!;
  const ring = [mid.x - 6, mid.z - 6, mid.x + 6, mid.z - 6, mid.x + 6, mid.z + 6, mid.x - 6, mid.z + 6];
  it('clears the things of a place and leaves the others', () => {
    const rest = left(all, (x, z) => insideRing(x, z, ring));
    expect(rest.length).toBeLessThan(all.length);
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.some((o) => insideRing(o.x, o.z, ring))).toBe(false);
    expect(left(all, null)).toHaveLength(all.length);
    expect(rest.map(solid).every((b) => b.y1 > b.y0)).toBe(true);
  });
  it('leaves the snow track of the ski race free', () => {
    // the track's middle line runs 14 to 20 m before the east fronts
    for (const o of all) {
      const f = FRONTS.find((g) => g.id === o.of)!;
      const out = (o.x - f.a[0]) * f.frame.n[0] + (o.z - f.a[1]) * f.frame.n[1];
      expect(out).toBeLessThan(4);
    }
  });
  it('nobody looks into a window that somebody else has', () => {
    expect(atWindows(1, () => 36, null).length).toBeGreaterThan(60);
    expect(atWindows(1, () => 36, () => true)).toEqual([]);
    expect(looking({ hour: 3, rain: false })).toBe(0);
  });
});

it.each(Object.entries(MOVES))('%s: no raised arm is straight', (_name, move) => expect(wrongMoments(move)).toEqual([]));

describe('the name on the roof', () => {
  it('is an invented one in an ordinary build, the real one only with real names', () => {
    expect(storeName('store')).not.toMatch(/kaufhof/i);
    expect(storeName('square')).not.toMatch(/carsch/i);
    useRealNames(true);
    expect(storeName('store')).toMatch(/kaufhof/i);
    useRealNames(false);
  });
  it('can be written in both, and stays within the place of the old one', () => {
    for (const real of [false, true]) {
      useRealNames(real);
      const { known, wide, at } = capitals(storeName('store').toUpperCase(), ROOF_NAME.h, ROOF_NAME.w);
      expect(known).toBe(true);
      expect(wide).toBeLessThanOrEqual(ROOF_NAME.w + 0.01);
      expect(at.every(Number.isFinite)).toBe(true);
    }
    useRealNames(false);
  });
  it('the baked letters are found, the dormers and windows below them are not', () => {
    const f = STORE_FRONTS.find((s) => s.id === 's-east')!.frame;
    // measured in near.glb and far.glb: 15.4 to 39.6 m along the front, 73.86 to 76.53 m high, 10.7 m behind it
    for (const t of [15.42, 27, 39.58]) for (const y of [73.86, 76.5]) expect(roofLetter(f.at(t, -10.7).x, y, f.at(t, -10.7).z)).toBe(true);
    expect(roofLetter(f.at(27, -1.6).x, 62, f.at(27, -1.6).z)).toBe(false);
    expect(roofLetter(f.at(27, -0.35).x, 38, f.at(27, -0.35).z)).toBe(false);
  });
});

describe('the house on the square', () => {
  it('has our fronts only in a world without a model of its own for it', () => {
    const f = FRONTS.find((q) => q.side === 'square')!;
    const p = f.frame.at(5, 0.1);
    const ours = (): boolean => carves().some((c) => c.structure === `boulevard ${f.id}`);
    expect([ours(), covered(p.x, 45, p.z)]).toEqual([true, true]);
    worldHas([{ name: 'kaufhof' }, { name: 'carsch_haus' }]);
    expect([ours(), covered(p.x, 45, p.z)]).toEqual([false, false]);
    expect(carves().some((c) => c.structure === `boulevard ${FRONTS[0]!.id}`)).toBe(true);
    worldHas([]);
    expect(ours()).toBe(true);
  });
});

describe('what is left out of the baked tile', () => {
  it('is the wall before the south windows and the porch on the square, nothing else', () => {
    const run = (id: string) => ({ t: 'brick', id, h: 1.8, from: 'map', why: 'map', line: [0, 0, 1, 0] });
    const files = { fences: { version: 1, runs: [run('w915419852'), run('w1')], pieces: [], hedges: [] } } as unknown as Parameters<typeof clearWalls>[1];
    setSwitch('boulevard', true);
    clearWalls('-12_-17', files);
    expect(files.fences!.runs).toHaveLength(2);
    clearWalls('-13_-17', files);
    expect(files.fences!.runs.map((r) => r.id)).toEqual(['w1']);
    expect(roofsGone('-12_-17')).toEqual([]);
    const [porch] = roofsGone('-13_-17');
    // the roof itself lies inside, the hotel's wall behind it does not
    expect(insideRing(-6158.4, -8246.6, porch!) && insideRing(-6170.8, -8241.4, porch!)).toBe(true);
    expect(insideRing(-6153.1, -8240.5, porch!)).toBe(false);
  });
});

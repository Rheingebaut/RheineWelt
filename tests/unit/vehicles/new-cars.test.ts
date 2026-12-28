// The cars that came with the finer bodies: each drives, fits its body, can be bought, and takes no more room in the street than
// the one whose place it has.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { setSwitch } from '../../../src/core/switches';
import { initPhysics } from '../../../src/player/physics';
import type { CarCatalogue } from '../../../src/world/dressing/catalogue';

setSwitch('ruhrsideCars', true); // before the lists are made
const { KINDS, kindOf } = await import('../../../src/vehicles/kinds');
const { measured, newCars, withNewCars } = await import('../../../src/vehicles/new-cars');
const { hasBody } = await import('../../../src/vehicles/bodies');
const { DEALERS, labelOf, ownable, priceOf, stockOf, wordsOf } = await import('../../../src/game/street/catalogue');
const traffic = await import('../../../src/traffic/kinds');
const { voicingOf } = await import('../../../src/audio/world/passing');
const { Ground } = await import('./ground');

const ids = newCars().map((c) => c.id);

describe('new cars', () => {
  beforeAll(initPhysics);

  it('are all in the list, each once, with a body', () => {
    expect(ids).toHaveLength(18);
    expect(new Set(ids).size).toBe(18);
    expect(Object.keys(measured).sort()).toEqual([...ids].sort());
    for (const id of ids) expect([id, KINDS.has(id), hasBody(id)]).toEqual([id, true, true]);
  });

  it.each(ids)('%s stands level, drives, steers and stops', (id) => {
    const g = new Ground();
    const c = g.make(id);
    const k = kindOf(id);
    g.run(c, 2, {});
    const up = c.body.translation().y;
    expect(Math.abs(up - k.profile.frame!.rideHeight)).toBeLessThan(0.1);
    g.run(c, 45, { throttle: 1 });
    const top = c.speed() * 3.6;
    expect(top).toBeGreaterThan(k.profile.maxSpeed * 3.6 * 0.8);
    expect(top).toBeLessThan(k.profile.maxSpeed * 3.6 * 1.06);
    g.run(c, 12, { throttle: -1 }, () => c.forwardSpeed() < 0.5);
    expect(c.forwardSpeed()).toBeLessThan(0.5);
    g.run(c, 6, { throttle: 0.5, steer: 1 });
    const q = c.body.rotation();
    expect(1 - 2 * (q.x * q.x + q.z * q.z)).toBeGreaterThan(0.95); // still on its wheels
    expect(c.body.mass()).toBeCloseTo(k.profile.mass, -1);
  });

  it.each(ids)('%s has a price, a line and a name of ours, and a dealer who sells it', (id) => {
    const k = kindOf(id);
    expect(priceOf(k)).toBeGreaterThan(5000);
    expect(ownable(id)).toBe(true);
    expect(wordsOf(k)).not.toMatch(/km\/h Spitze/);
    expect(labelOf(k)).toMatch(/^\S+ \S/);
    expect(stockOf(DEALERS.find((d) => d.sign === 'car')!).map((s) => s.kind.id)).toContain(id);
    expect(stockOf(DEALERS.find((d) => d.sign === 'bike')!).map((s) => s.kind.id)).not.toContain(id);
  });

  it('drive about at their own size, and the lorry stays the commonest one', () => {
    const all = [...traffic.KINDS, ...traffic.LORRIES];
    expect(new Set(all.map((k) => k.id)).size).toBe(all.length);
    for (const c of newCars().filter((n) => n.share)) {
      const k = all.find((q) => q.id === c.id)!;
      expect([k.length, k.width, k.height]).toEqual([measured[c.id]!.size[2], measured[c.id]!.size[0], measured[c.id]!.size[1]]);
      expect(Math.min(k.front, k.rear, k.length / 2 - k.front, k.length / 2 - k.rear)).toBeGreaterThan(0.2);
      expect(voicingOf(c.id) === null).toBe(c.engine === null);
    }
    // what is long keeps to the main roads like a lorry
    expect(traffic.KINDS.filter((k) => k.length > 5.5)).toEqual([]);
    expect(traffic.LORRIES.filter((k) => !k.heavy)).toEqual([]);
    expect(Math.max(...traffic.LORRIES.map((k) => k.share))).toBe(traffic.LORRIES.find((k) => k.id === 'lorry')!.share);
  });

  it('are parked in the place of one that is no smaller', () => {
    const book = JSON.parse(readFileSync('public/models/vehicles/parked.json', 'utf8')) as CarCatalogue;
    const all = withNewCars(book).models;
    const of = Object.entries(all).filter(([, m]) => m.instead);
    expect(of.length).toBeGreaterThan(5);
    for (const [id, m] of of) {
      const old = all[m.instead!.of]!;
      expect(m.box.halfExtents[0], id).toBeLessThan(old.box.halfExtents[0] + 0.02);
      expect(m.box.halfExtents[2], id).toBeLessThan(old.box.halfExtents[2] + 0.02);
      expect(m.share).toBe(0); // the plan picks as before
    }
    for (const [id, m] of Object.entries(book.models)) expect(all[id]).toEqual(m);
  });
});

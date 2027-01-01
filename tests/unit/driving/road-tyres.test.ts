// Road tyres (switch `roadTyres`, src/vehicles/road-feel/tyres.ts), measured on the bench: the compact cars reach the
// figures of real ones, the other kinds differ in the right direction, the brakes ask the ground, a handbrake turn stays.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FIXED_DT, initPhysics } from '../../../src/player/physics';
import { kindOf } from '../../../src/vehicles/kinds';
import { roadTyres, ROAD } from '../../../src/vehicles/road-feel/tyres';
import { UNDER_TEST, bends, handbrakeTurn, numbers, stops, type Numbers } from './bench';
import { CLASSES, COMPACT, COMPACTS } from './targets';

const ID = COMPACTS[0]!;
beforeAll(initPhysics);

describe('road tyres', () => {
  beforeAll(() => void UNDER_TEST.add('tyres'));
  afterAll(() => void UNDER_TEST.delete('tyres'));
  const known = new Map<string, Numbers>();
  const of = (id: string): Numbers => known.get(id) ?? known.set(id, numbers(id)).get(id)!;

  describe.each(COMPACTS)('%s', (id) => {
    it.each(COMPACT.map((t) => [t.what, t] as const))('%s', (_what, t) => {
      const v = t.of(of(id));
      expect(v).toBeGreaterThanOrEqual(t.range[0]);
      expect(v).toBeLessThanOrEqual(t.range[1]);
    });
  });
  it.each(CLASSES.map((c) => [`${c.id}: ${c.what}`, c] as const))('%s', (_name, c) => expect(c.holds(of(c.id), of(ID))).toBe(true));

  it('gravel and grass make the way to stop longer', () => {
    for (const id of [ID, 'bus_12m']) {
      const [road, gravel, grass] = [1, 0.7, 0.6].map((grip) => stops(id, 50, { grip }).metres);
      expect(gravel).toBeGreaterThan(road! * 1.25);
      expect(grass).toBeGreaterThan(gravel! * 1.1);
    }
  });
  it('the size of a step hardly changes the way to stop', () => {
    const at = [1 / 30, FIXED_DT, 1 / 120].map((dt) => stops(ID, 100, { dt }).metres);
    expect(Math.max(...at) / Math.min(...at)).toBeLessThan(1.03);
  });
  it('a handbrake turn goes round as before', () => {
    const now = handbrakeTurn(ID, 50);
    UNDER_TEST.delete('tyres');
    const before = handbrakeTurn(ID, 50);
    UNDER_TEST.add('tyres');
    expect(Math.abs(now)).toBeGreaterThan(Math.abs(before) * 0.85);
  });
});

it('nothing changes for what floats, flies or is ridden, and nothing at all with the switch off', () => {
  expect(bends(ID, 60).g).toBeGreaterThan(1);
  expect(roadTyres(kindOf(ID).profile)).toBeNull();
  ROAD.on = true;
  for (const id of ['bicycle', 'motorbike', 'motorboat', 'helicopter', 'plane']) expect(roadTyres(kindOf(id).profile), id).toBeNull();
  ROAD.on = false;
});

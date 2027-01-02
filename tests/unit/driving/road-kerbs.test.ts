// Kerbs that count (switch `roadKerbs`, src/vehicles/road-feel/kerbs.ts), measured on the bench.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../../../src/player/physics';
import { BITE, biteOf } from '../../../src/vehicles/road-feel/kerbs';
import { UNDER_TEST, bollard, hump, kerb } from './bench';

const ID = 'car_hatch_b';
beforeAll(initPhysics);

it('the bite of a step: none for a joint, a wall, a step down or walking pace; less for a big wheel', () => {
  for (const [step, speed] of [[0.02, 10], [0.5, 10], [-0.12, 10], [0.12, 1]] as const) expect(biteOf(step, 0.32, speed)).toBeNull();
  expect(biteOf(0.12, 0.48, 10)!.slows).toBeLessThan(biteOf(0.12, 0.32, 10)!.slows);
  expect(biteOf(0.12, 0.32, 60)!.lifts).toBe(BITE.most);
});

describe('over a kerb of 12 cm', () => {
  beforeAll(() => void UNDER_TEST.add('kerbs'));
  afterAll(() => void UNDER_TEST.delete('kerbs'));

  it('costs speed and is felt more the faster one goes, and a low one less than a high one', () => {
    const [slow, middle, fast, low] = [kerb(ID, 15), kerb(ID, 30), kerb(ID, 50), kerb(ID, 30, 0.05)];
    for (const o of [slow, middle, fast]) expect(o.kept).toBeLessThan(0.96);
    expect(fast.kept).toBeGreaterThan(0.85);
    expect(middle.jolt).toBeGreaterThan(slow.jolt * 1.3);
    expect(fast.jolt).toBeGreaterThan(middle.jolt * 1.2);
    expect(low.jolt).toBeLessThan(middle.jolt * 0.7);
  });
  it('running along it at a flat angle does not add up', () => {
    for (const slant of [70, 80, 85]) for (const v of [20, 32, 50]) expect(kerb(ID, v, 0.12, slant).kept, `${v} ${slant}°`).toBeGreaterThan(0.93);
  });
  it('nothing tips over or turns round: square, slanting, fast, and with a bollard behind it', () => {
    for (const id of [ID, 'sport', 'small_oldtimer', 'van', 'bus_12m', 'bus']) {
      for (const slant of [0, 45, 75]) for (const v of [20, 50, 90]) {
        const o = kerb(id, v, 0.14, slant);
        expect(o.up, `${id} ${v} ${slant}°`).toBeGreaterThan(0.98);
        expect(o.turned, `${id} ${v} ${slant}°`).toBeLessThan(4);
        expect(o.recoveries).toBe(0);
      }
    }
    for (const v of [20, 45, 90]) for (const off of [0, 0.6, 0.85]) expect(bollard(ID, v, off, { step: 0.12 }).up).toBeGreaterThan(0.95);
  });
  it('a hump is left to the springs', () => {
    const now = hump(ID, 50);
    UNDER_TEST.delete('kerbs');
    expect(now.jolt).toBeCloseTo(hump(ID, 50).jolt, 5);
    UNDER_TEST.add('kerbs');
  });
});

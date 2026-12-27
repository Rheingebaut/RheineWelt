// The way below Benrath station as it is today (switch `stationBenrath`): the switch chooses it, and every way of the plan can be
// walked, by the green stair, by the ramp and through the hall.
import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { initPhysics } from '../../src/player/physics';

const BENRATH = 'Düsseldorf-Benrath';
// the ways are chosen when their module is read
const read = async () => {
  setSwitch('stationBenrath', true);
  return { ...(await import('./walk-ways')), ...(await import('../../src/world/stations/ways')), ...(await import('../../src/world/stations/benrath/way')) };
};
let it_: Awaited<ReturnType<typeof read>>;
beforeAll(async () => {
  await initPhysics();
  it_ = await read();
});

describe('the way below Benrath', () => {
  it('takes the place of the older one', () => {
    const here = it_.WAYS.filter((w) => w.station === BENRATH);
    expect(here).toEqual(it_.TODAY);
    expect(it_.ownWay(here[0]!)).toBe(true);
  });

  it('has steps one can walk and a ramp for wheelchairs to both lifts', () => {
    const [w] = it_.TODAY;
    for (const [, , , , , a, b, n] of w!.stairs) expect(Math.abs(b! - a!) / n!).toBeLessThan(0.175);
    expect(w!.lifts).toHaveLength(2);
  });

  it('level floors look up', () => {
    for (const { geometry } of it_.wayFloor(it_.TODAY[0]!)) {
      const [P, I] = [geometry.getAttribute('position'), geometry.index!];
      for (let k = 0; k < I.count; k += 3) {
        const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
        expect((P.getZ(b) - P.getZ(a)) * (P.getX(c) - P.getX(a)) - (P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a))).toBeGreaterThan(-1e-6);
      }
    }
  });

  it.runIf(existsSync('public/world-full/manifest.json'))('leads from the street to both platforms', () => {
    expect(it_.walkWays(it_.TODAY)).toEqual([]);
  }, 300_000);
});

// The call to the church fire played from the station to the end, with the real water and the real fire, without a picture.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FireJob, pressureAt, type FireSite } from '../../../src/game/events/fire/job';
import { Monitor } from '../../../src/game/events/fire/monitor';
import { firePlace, frameOf, into, out, SECTORS, strikes } from '../../../src/game/events/fire/place';
import { FULL, RoofFire } from '../../../src/game/events/fire/spread';
import type { Me } from '../../../src/game/street/jobs/work';

const DT = 1 / 30;
const WIND = { x: 0.6, z: 0.3 };
const frame = frameOf(firePlace.church);
/** The mouth of the nozzle, as measured in the game. */
const mouth = new THREE.Vector3(-6355.6, 60.6, -6864.7);
const [mx, , mz] = out(frame, 0, 0, 2);
const middle = Math.atan2(-(mx - mouth.x), -(mz - mouth.z));

const TOWER = SECTORS;
/** Where the nozzle has to point for each sector and for the tower: tried out, drop by drop. */
function table(): Map<number, { side: number; pitch: number }> {
  const good = new Map<number, { side: number; pitch: number }[]>();
  for (let side = -1.2; side <= 1.2; side += 0.06) for (let pitch = -0.3; pitch <= 1.04; pitch += 0.07) {
    const m = new Monitor(middle);
    Object.assign(m, { heading: middle + side, pitch, open: true });
    const seen: number[] = [];
    for (let i = 0; i < 150; i++) m.step(DT, { x: 0, y: 0 }, mouth, WIND, (d) => {
      const [x, y, z] = into(frame, d.x, d.y, d.z);
      const on = y < 0 ? null : strikes(x, y, z);
      if (on && !('wall' in on)) seen.push('sector' in on ? on.sector : TOWER);
      return on !== null || y < 0;
    });
    for (const n of new Set(seen)) if (seen.filter((s) => s === n).length > seen.length * 0.8) good.set(n, [...(good.get(n) ?? []), { side, pitch }]);
  }
  // of all that hit it the one in the middle, as somebody aims who sees where his water lands
  return new Map([...good].map(([n, all]) => {
    const far = (a: { side: number; pitch: number }): number => all.reduce((sum, b) => sum + Math.hypot(a.side - b.side, a.pitch - b.pitch), 0);
    return [n, all.reduce((best, a) => (far(a) < far(best) ? a : best))];
  }));
}

const said: string[] = [];
function stage() {
  const fire = new RoofFire();
  const m = new Monitor(middle);
  const site = {
    fire, stands: true, spots: { pump: firePlace.pump, hydrant: firePlace.hydrants[0]!, ladder: firePlace.foot }, inside: () => true, hoses: () => {},
    manned: false, nozzle(on: boolean) { this.manned = m.open = on; }, pressure: (p: number) => void (m.pressure = p), note: () => '', over: () => {},
  };
  let paid = 0;
  const job = new FireJob('test', site as FireSite, { pay: (c) => void (paid += c), say: (t) => void said.push(t) });
  const me = (at: { x: number; z: number }, riding: boolean): Me => ({ x: at.x, z: at.z, riding, speed: 0, heading: 0, air: false, hit: 0 });
  return { fire, m, site, job, me, paid: () => paid };
}
type Stage = ReturnType<typeof stage>;

/** Drives for so many seconds, puts the hose on, climbs up. */
function arrive({ job, site, me }: Stage, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) job.update(DT, me({ x: -6000, z: -7000 }, true));
  job.update(DT, me(site.spots.pump, true));
  job.update(DT, me(site.spots.hydrant, false));
  job.action()!.run();
  for (let t = 0; t < 3.2; t += DT) job.update(DT, me(site.spots.hydrant, false));
  job.update(DT, me(site.spots.ladder, false));
  job.action()!.run();
}

/** `aims`: goes to the hottest place he can reach, and to the next when it is out; otherwise he holds still. */
function fight(s: Stage, aims: ReturnType<typeof table> | null): void {
  let on = -1;
  for (let t = 0; t < 700 && !s.job.end; t += DT) {
    const keys = { x: 0, y: 0 };
    if (aims) {
      // the tower first when it is dry and the bays beside it burn
      const dry = (n: number): boolean => s.fire.tower.wet < n && s.fire.heat[0]! + s.fire.heat[1]! > 0.3;
      if (on === TOWER ? !dry(0.95) : on < 0 || s.fire.heat[on]! < 0.05 || dry(0.25))
        on = dry(0.25) ? TOWER : [...aims.keys()].filter((n) => n !== TOWER).sort((a, b) => s.fire.heat[b]! - s.fire.heat[a]!)[0]!;
      const to = aims.get(on)!;
      const [dx, dy] = [to.side - (s.m.heading - middle), to.pitch + (1 - s.m.pressure) * 0.5 - s.m.pitch];
      keys.x = Math.abs(dx) > 0.03 ? -Math.sign(dx) : 0;
      keys.y = Math.abs(dy) > 0.03 ? Math.sign(dy) : 0;
    }
    s.m.step(DT, keys, mouth, WIND, (d) => {
      const [x, y, z] = into(frame, d.x, d.y, d.z);
      if (y < 0) return true;
      const hit = strikes(x, y, z);
      if (hit && !('wall' in hit)) s.fire.water(hit, FULL * s.m.pressure);
      return hit !== null;
    });
    s.job.update(DT, s.me(s.site.spots.ladder, false));
  }
}

describe('the call to the church', () => {
  const aims = table();

  it('reaches nearly the whole roof from the basket; the rest is the work of the other crews', () => {
    expect(aims.has(TOWER)).toBe(true);
    expect(aims.size - 1).toBeGreaterThanOrEqual(SECTORS - 2);
  });

  it('can be won by who comes quickly and aims well, for good money; coming late costs', () => {
    const [quick, late] = [stage(), stage()];
    arrive(quick, 75);
    fight(quick, aims);
    arrive(late, 260);
    fight(late, aims);
    expect(quick.job.end?.won).toBe(true);
    expect(quick.job.end!.points).toBeGreaterThan(65);
    expect(quick.paid()).toBeGreaterThan(0);
    expect(quick.job.end!.points).toBeGreaterThan(late.job.end?.points ?? 0);
  });

  it('is lost, or nearly, by who holds the nozzle still', () => {
    const s = stage();
    arrive(s, 75);
    fight(s, null);
    expect(s.job.end?.points ?? 0).toBeLessThan(60);
  });

  it('goes on at the hydrant only for who stands beside it, and lets go when he walks away', () => {
    const { job, site, me } = stage();
    job.update(DT, me(site.spots.pump, true));
    expect(job.phase).toBe('hydrant');
    job.update(DT, me({ x: site.spots.hydrant.x + 9, z: site.spots.hydrant.z }, false));
    expect(job.action()).toBeNull();
    job.update(DT, me(site.spots.hydrant, false));
    job.action()!.run();
    for (let t = 0; t < 2; t += DT) job.update(DT, me(site.spots.hydrant, false));
    job.update(DT, me({ x: site.spots.hydrant.x + 9, z: site.spots.hydrant.z }, false));
    for (let t = 0; t < 4; t += DT) job.update(DT, me(site.spots.hydrant, false));
    expect(job.phase).toBe('hydrant');
  });

  it('has a pressure that goes down now and then, never to nothing, and comes back', () => {
    const list = Array.from({ length: 3000 }, (_, i) => pressureAt(i / 10));
    expect(Math.min(...list)).toBeGreaterThan(0.55);
    expect(list.filter((p) => p < 0.9).length / list.length).toBeLessThan(0.25);
    for (let i = 1; i < list.length; i++) expect(Math.abs(list[i]! - list[i - 1]!)).toBeLessThan(0.05);
  });

  it('ends when the evening is over', () => {
    const { job, site, me } = stage();
    site.stands = false;
    job.update(DT, me({ x: 0, z: 0 }, true));
    expect(job.end?.won).toBe(false);
  });
});

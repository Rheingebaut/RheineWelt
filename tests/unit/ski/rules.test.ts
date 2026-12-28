// The rules of the ski race: rhythm pays, haste does not, a hard pulse spoils the aim, and a whole race comes out right.
import { describe, expect, it } from 'vitest';
import SKI_PLACE from '@region/content/ski/boulevard.json';
import { SkiPlan, type SkiPlace } from '../../../src/game/events/ski/plan';
import { Race, Shooting, Skiing, clockOf, type Bout, type RivalDef } from '../../../src/game/events/ski/rules';
import { rng } from '../helpers';

const plan = new SkiPlan(SKI_PLACE as unknown as SkiPlace);
const DT = 1 / 60;

/** Skis on the flat; `late` = seconds off the beat, `same` = always the same leg. */
function ski(seconds: number, how: { late?: number; same?: boolean; both?: boolean; pause?: number; climb?: number; tuck?: boolean; from?: number } = {}): Skiing {
  const s = new Skiing();
  s.v = how.from ?? 0;
  s.tuck = how.tuck ?? false;
  let left = true;
  for (let t = 0; t < seconds; t += DT) {
    const which = how.both ? 'both' : left || how.same ? 'left' : 'right';
    if (!how.tuck && s.since >= s.beat(which) + (how.late ?? 0)) {
      s.push(which);
      left = !left;
    }
    s.step(DT, how.climb ?? 0);
  }
  return s;
}

describe('skiing', () => {
  it('in the rhythm he comes to 25 to 30 km/h', () => {
    const { v } = ski(40);
    expect(v * 3.6).toBeGreaterThan(23);
    expect(v * 3.6).toBeLessThan(31);
  });
  it('too early, too late or always on one leg is slower', () => {
    const good = ski(40).v;
    expect(ski(40, { late: -0.2 }).v).toBeLessThan(good * 0.8);
    expect(ski(40, { late: -0.1 }).v).toBeLessThan(good);
    expect(ski(40, { late: 0.2 }).v).toBeLessThan(good * 0.9);
    expect(ski(40, { same: true }).v).toBeLessThan(good * 0.6);
  });
  it('hammering the keys empties him', () => {
    expect(ski(30, { late: -0.35 }).strength).toBeLessThan(0.15);
    expect(ski(30).strength).toBeGreaterThan(0.3);
  });
  it('in the rhythm his strength lasts a whole sprint over both hills, and he never stands still', () => {
    const s = new Skiing();
    let [d, t, slowest, left] = [0, 0, 99, true];
    const lap = plan.loop.length;
    for (; d < 3 * lap && t < 1200; t += DT) {
      const at = d % (lap / 2);
      if (s.since >= s.beat()) {
        s.push(left ? 'left' : 'right');
        left = !left;
      }
      s.step(DT, at > 100 && at < 124 ? 0.08 : at > 128 && at < 158 ? -0.062 : 0);
      d += s.v * DT;
      if (t > 5) slowest = Math.min(slowest, s.v);
    }
    expect(d / t).toBeGreaterThan(5);
    expect(slowest).toBeGreaterThan(1);
  });
  it('double poling is a little slower on the flat and spares him; uphill it is no use', () => {
    const [skate, pole] = [ski(40), ski(40, { both: true })];
    expect(pole.v).toBeLessThan(skate.v);
    expect(pole.v).toBeGreaterThan(skate.v * 0.75);
    expect(pole.strength).toBeGreaterThan(skate.strength);
    expect(ski(15, { both: true, climb: 0.07, from: 6 }).v).toBeLessThan(ski(15, { climb: 0.07, from: 6 }).v * 0.75);
  });
  it('downhill the tuck is faster than standing there, and gives strength back', () => {
    const [low, up] = [ski(8, { tuck: true, climb: -0.07, from: 6 }), ski(8, { late: 99, climb: -0.07, from: 6 })];
    expect(low.v).toBeGreaterThan(up.v);
    const s = ski(40);
    const before = s.strength;
    s.tuck = true;
    for (let t = 0; t < 4; t += DT) s.step(DT, -0.07);
    expect(s.strength).toBeGreaterThan(before + 0.1);
  });
  it('the pulse goes up with work and comes down in the glide', () => {
    const s = ski(45);
    expect(s.pulse).toBeGreaterThan(0.6);
    const high = s.pulse;
    for (let t = 0; t < 15; t += DT) s.step(DT, 0);
    expect(s.pulse).toBeLessThan(high - 0.08);
  });
});

/** Shoots five times, each as soon as the sight is within `share` of the disc, by one who follows it a quarter of a second late. */
function shoot(bout: Bout, pulse: number, hold = true, seed = 1): Shooting {
  const s = new Shooting(bout, pulse, seed);
  for (let t = 0, n = 0; t < 60 && !s.done; t += DT) {
    const x = (n - 2) * 0.26;
    const d = { x: x - s.aim.x, y: -s.aim.y };
    s.step(DT, d.x * 0.1, d.y * 0.1, hold && s.ready && s.breath > 0.4);
    if (s.ready && Math.hypot(d.x, d.y) < 0.01 && s.time % 2.3 < DT * 1.5) {
      s.fire();
      n++;
    }
  }
  return s;
}
const hits = (bout: Bout, pulse: number, hold = true): number => Array.from({ length: 60 }, (_, i) => 5 - shoot(bout, pulse, hold, i * 0.7).missed).reduce((a, b) => a + b) / 60;

describe('shooting', () => {
  it('a hard pulse spoils the aim, a held breath helps', () => {
    expect(hits('prone', 0.35)).toBeGreaterThan(hits('prone', 0.95) + 0.4);
    expect(hits('standing', 0.95, false)).toBeLessThan(hits('standing', 0.95));
    expect(hits('prone', 0.35)).toBeGreaterThan(4);
  });
  it('five shots, no more, and not faster than the bolt', () => {
    const s = new Shooting('prone', 0.5, 1);
    expect(s.fire()).toBeNull();
    let n = 0;
    for (let t = 0; t < 12; t += DT) {
      s.step(DT, 0, 0, false);
      if (s.fire() !== null) n++;
    }
    expect([n, s.done]).toEqual([5, true]);
    expect(s.missed).toBeGreaterThan(0);
  });
});

const RIVALS: RivalDef[] = Array.from({ length: 6 }, (_, i) => ({ name: `R${i}`, team: 'T', pace: 6 + i * 0.25, prone: 0.85, standing: 0.7, colours: [0, 0, 0] }));

describe('a race', () => {
  const drive = (bouts: Bout[], laps: number, misses: number, pace: number, gaps?: number[]) => {
    const race = new Race(plan, { id: 'x', name: 'x', laps, bouts, ...(gaps && { gaps }) }, RIVALS, rng(5));
    const seen = new Set<string>();
    let rounds = 0;
    let before = 0;
    for (let i = 0; i < 60 * 1500 && race.runners.some((r) => r.time === null); i++) {
      race.step(DT, () => 0);
      seen.add(race.me.stage);
      if (race.me.stage === 'range' && race.me.t > 25) race.leaveRange(misses);
      if (race.me.loops < before) rounds++;
      before = race.me.loops;
      race.move(pace * DT);
    }
    return { race, seen, rounds };
  };
  it('everybody comes in, with all bouts shot and one loop for every miss', () => {
    const { race, seen, rounds } = drive(['prone', 'standing'], 3, 2, 6.5);
    expect([...seen].sort()).toEqual(['done', 'penalty', 'range', 'ski']);
    expect(rounds).toBe(4);
    for (const r of race.runners) {
      expect(r.time).not.toBeNull();
      expect(r.misses).toHaveLength(2);
      expect(r.loops).toBe(0);
    }
    const t = race.table();
    expect(t.findIndex((r) => r.me) + 1).toBe(race.place());
    for (let i = 1; i < t.length; i++) expect(t[i]!.time).toBeGreaterThanOrEqual(t[i - 1]!.time);
  });
  it('misses cost places: without one he is before where he is with five', () => {
    expect(drive(['prone'], 2, 0, 6.6).race.place()).toBeLessThan(drive(['prone'], 2, 5, 6.6).race.place());
  });
  it('the way is as long for all: laps times the loop', () => {
    const { race } = drive([], 2, 0, 7);
    expect(race.me.time!).toBeCloseTo((2 * plan.loop.length) / 7, 0);
  });
  it('in a pursuit the others start before or after him', () => {
    const { race } = drive(['prone'], 2, 1, 6.5, [-20, -10, -5, 5, 10, 20]);
    expect(race.me.from).toBe(20);
    expect(Math.min(...race.runners.map((r) => r.from))).toBe(0);
  });
  it('writes times as on a board', () => expect([clockOf(125.34), clockOf(59.96)]).toEqual(['2:05,3', '1:00,0']));
});

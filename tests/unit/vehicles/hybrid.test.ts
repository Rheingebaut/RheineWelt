// The hybrid drive by its numbers: the store, the recovery, the push, the allowance of a minute; then in the cars themselves.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setSwitch } from '../../../src/core/switches';
import { initPhysics } from '../../../src/player/physics';
import { HybridRacer } from '../../../src/vehicles/hybrid';
import { HYBRIDS, HybridDrive, MINUTE, type Moment } from '../../../src/vehicles/hybrid/drive';
import { CLUSTERS } from '../../../src/vehicles/instruments';
import { Live } from '../../../src/vehicles/instruments/live';
import { kindOf } from '../../../src/vehicles/kinds';
import { soundOf } from '../../../src/vehicles/sounds';
import { Ground, kmh, push } from './ground';

const DT = 1 / 60;
const ids = Object.keys(HYBRIDS) as (keyof typeof HYBRIDS)[];
const at = (throttle: number, speed: number, more: Partial<Moment> = {}): Moment => ({ throttle, speed, maxSpeed: 93, brakes: 20_000, ...more });

describe.each(ids)('the hybrid drive of %s', (id) => {
  const t = HYBRIDS[id];
  const run = (d: HybridDrive, m: Moment, seconds: number): number => {
    let force = 0;
    for (let i = 0; i < seconds / DT; i++) force = d.step(m, DT);
    return force;
  };

  it('never holds less than nothing or more than it can, whatever one does, broken numbers too', () => {
    const d = new HybridDrive(t);
    let seed = 7;
    const dice = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40_000; i++) {
      const odd = dice() < 0.02 ? [NaN, Infinity, -Infinity][Math.floor(dice() * 3)]! : null;
      const f = d.step(at(odd ?? dice() * 4 - 2, odd ?? dice() * 120 - 15, { free: dice() > 0.1, health: dice() * 1.5 }), dice() < 0.01 ? NaN : dice() * 0.1);
      expect(Number.isFinite(f) && Number.isFinite(d.power)).toBe(true);
      expect(d.charge).toBeGreaterThanOrEqual(0);
      expect(d.charge).toBeLessThanOrEqual(t.capacity);
      expect(d.left).toBeGreaterThanOrEqual(0);
      expect(d.left).toBeLessThanOrEqual(t.perMinute);
    }
  });

  it('recovers only while slowing down, with speed, on its wheels', () => {
    const gained = (m: Moment): number => {
      const d = new HybridDrive(t);
      d.charge = t.capacity * 0.2;
      run(d, m, 1);
      return d.charge - t.capacity * 0.2;
    };
    const braking = gained(at(-1, 60));
    expect(braking).toBeGreaterThan(0);
    expect(braking).toBeLessThanOrEqual(t.recover);
    expect(gained(at(0, 60))).toBeGreaterThan(0);
    expect(gained(at(0, 60))).toBeLessThan(braking / 3);
    for (const m of [at(-1, 0), at(0, 2), at(-1, -6), at(0.3, 60), at(-1, 60, { free: false })]) expect(gained(m)).toBe(0);
    expect(gained(at(1, 60))).toBeLessThan(0);
  });

  it('takes no more than the brakes give, and slows by itself only with the foot off', () => {
    const d = new HybridDrive(t);
    d.charge = 0;
    expect(run(d, at(-0.1, 20), 1)).toBe(0);
    expect(-d.power).toBeLessThan(0.1 * 20_000 * 20);
    expect(run(new HybridDrive(t), at(0, 60), 1)).toBeLessThan(0);
  });

  it('pushes until the store is empty, and then not in stutters', () => {
    const d = new HybridDrive(t);
    let seconds = 0;
    while (d.step(at(1, 60), DT) > 0 && seconds < 60) seconds += DT;
    expect(seconds).toBeGreaterThan(3);
    expect(seconds).toBeLessThan(15);
    expect(d.charge).toBeCloseTo(0, 3);
    expect(run(d, at(1, 60), 5)).toBe(0);
    d.step(at(-1, 60), DT);
    expect(d.step(at(1, 60), DT), 'a spoonful is not enough').toBe(0);
    run(d, at(-1, 60), 1.5);
    expect(run(d, at(1, 60), 0.1)).toBeGreaterThan(0);
  });

  it('gives out no more in a minute than allowed, and the next minute again', () => {
    const d = new HybridDrive(t);
    let out = 0;
    for (let i = 0; i < (MINUTE - 1) / DT; i++) {
      d.charge = t.capacity;
      d.step(at(1, 60), DT);
      out += d.power * DT;
    }
    expect(out).toBeCloseTo(t.perMinute, -2);
    expect(d.power).toBe(0);
    d.charge = t.capacity;
    run(d, at(1, 60), 1.5);
    expect(d.power).toBeGreaterThan(0);
  });

  it('leaves the top speed to the engine, and a dead car gets no push', () => {
    expect(run(new HybridDrive(t), at(1, 93), 1)).toBe(0);
    expect(run(new HybridDrive(t), at(1, 40, { health: 0 }), 1)).toBe(0);
  });
});

describe('in the car', () => {
  beforeAll(async () => {
    await initPhysics();
    setSwitch('hybridDrive', true);
  });
  afterAll(() => setSwitch('hybridDrive', false));
  /** Seconds from one speed to another at full gas. */
  const pulls = (c: HybridRacer, g: Ground, from: number, to: number): number => {
    push(c, from);
    return g.run(c, 40, { throttle: 1 }, () => kmh(c) >= to);
  };

  it.each(ids)('%s: the push is felt, is gone with an empty store, and braking brings it back', (id) => {
    const g = new Ground();
    const c = g.make<HybridRacer>(id, 0, 5500);
    expect(c).toBeInstanceOf(HybridRacer);
    const full = pulls(c, g, 100, 220);
    c.placeUpright(0, 3000, 0);
    g.run(c, 1, null);
    c.hybrid!.charge = 0;
    c.hybrid!.step(at(1, 30), DT);
    const empty = pulls(c, g, 100, 220);
    expect(c.hybrid!.charge).toBeLessThan(1);
    push(c, 280);
    g.run(c, 6, { throttle: -1 }, () => kmh(c) < 60);
    const back = c.hybrid!.gauge().charge;
    console.log(`${id}: 100-220 in ${full.toFixed(1)} s with a full store, ${empty.toFixed(1)} s with an empty one; braking from 280 to 60 fills ${back.toFixed(0)} %`);
    expect(full).toBeLessThan(empty * 0.93);
    expect(back).toBeGreaterThan(8);
  });

  it.each(ids)('%s: with the push out of a bend the tail never comes round, and the top speed stays', (id) => {
    const g = new Ground();
    const c = g.make<HybridRacer>(id, 0, 5900);
    push(c, 55);
    let [most, up] = [0, 1];
    g.run(c, 3, { throttle: 1, steer: 0.7 }, () => {
      most = Math.max(most, Math.abs(c.slipAngle()));
      up = Math.min(up, c.upY());
    });
    g.run(c, 2.5, { throttle: 0.4, steer: 0 });
    expect(most).toBeLessThan(0.9);
    expect(Math.abs(c.slipAngle())).toBeLessThan(0.1);
    expect(up).toBeGreaterThan(0.95);
    c.placeUpright(0, 5900, 0);
    push(c, 300);
    g.run(c, 60, { throttle: 1 }, () => c.position().z < -5500);
    expect(kmh(c)).toBeLessThan(c.profile.maxSpeed * 3.6 * 1.02);
  });

  it('rests with the handbrake pulled, parked and on a flat tyre', () => {
    const g = new Ground();
    const c = g.make<HybridRacer>('proto_hybrid_v4', 0, 3000);
    push(c, 150);
    g.run(c, 0.5, { throttle: 1 });
    expect(c.hybrid!.power).toBeGreaterThan(0);
    g.run(c, 0.1, { throttle: 1, handbrake: true });
    expect(c.hybrid!.power).toBe(0);
    g.run(c, 0.1, null);
    expect(c.hybrid!.power).toBe(0);
  });

  it('shows itself: needles, the figure of the minute, the tone and the lamp behind', () => {
    const g = new Ground();
    for (const id of ids) {
      const c = g.make<HybridRacer>(id, 0, 4000);
      push(c, 200);
      g.run(c, 1, { throttle: -0.6 });
      const live = new Live();
      const cluster = CLUSTERS[id]!;
      const step = (): void => live.step(id, cluster, { id, kmh: kmh(c), reversing: false, handbrake: false, scaleKmh: 360, hybrid: c.hybrid!.gauge() }, { gear: 3, rev: 0.5 }, DT);
      step();
      expect(live.values.electric).toBeLessThan(0);
      expect(live.values.charge).toBeGreaterThan(60);
      expect(live.text(cluster.fields.find((f) => f.shows === 'allowance')!)).toMatch(/^\d,\d$/);
      expect(soundOf(kindOf(id), c).motor).toBeGreaterThan(0.1);
      const view = kindOf(id).view(null as never);
      const lit = (): number => {
        let most = 0;
        view.body.traverse((o) => {
          const m = (o as unknown as { material?: { emissiveIntensity?: number; emissive?: { getHex(): number } } }).material;
          if (m?.emissive?.getHex() === 0xff1a10) most = Math.max(most, m.emissiveIntensity ?? 0);
        });
        return most;
      };
      view.animate!(c, 0.01, 1);
      expect(lit()).toBeGreaterThan(1);
      c.hybrid!.power = 0;
      view.animate!(c, 0.01, 1);
      expect(lit()).toBeLessThan(1);
      const electric = cluster.dials.find((d) => d.shows === 'electric')!;
      expect(electric.most, 'the scale is long enough').toBeGreaterThanOrEqual(Math.max(HYBRIDS[id].boost, HYBRIDS[id].recover) / 1000);
      c.dispose();
    }
  });

  it('off: the engine alone, nothing to show', () => {
    setSwitch('hybridDrive', false);
    const g = new Ground();
    const c = g.make<HybridRacer>('proto_hybrid_v6', 0, 3000);
    setSwitch('hybridDrive', true);
    expect(c.hybrid).toBeNull();
    g.run(c, 1, { throttle: 1 });
    expect(soundOf(kindOf('proto_hybrid_v6'), c).motor).toBeUndefined();
  });
});

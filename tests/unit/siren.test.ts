// The player's siren: the key, and what the traffic and people on foot do about it.
import { describe, expect, it, vi } from 'vitest';
import { Siren } from '../../src/siren';
import { comesThrough, makesRoom } from '../../src/siren/rules';
import type { RoadLine } from '../../src/core/types';
import { KINDS } from '../../src/traffic/kinds';
import { Lanes, Path } from '../../src/traffic/lanes';
import { TrafficSim, Vehicle, type Surroundings } from '../../src/traffic/sim';
import { RoadNetwork } from '../../src/world/roads';

const EAST = -Math.PI / 2;
const road = (id: string, cls: string, line: number[], more: Partial<RoadLine> = {}): RoadLine => ({ id, class: cls, width: 7, line, ...more });
const env = (more: Partial<Surroundings> = {}): Surroundings => ({ x: 0, z: 0, budget: 0, people: [], bodies: [], sees: () => false, ...more });
const lanesOf = (...roads: RoadLine[]): Lanes => new Lanes(new RoadNetwork(roads), { x0: -500, x1: 500, z0: -500, z1: 500 });
/** A car at the beginning of the road at (x, z), towards (ux, uz). */
const start = (lanes: Lanes, x: number, z: number, [ux, uz]: [number, number], v = 0, left = false): Vehicle => {
  const e = lanes.edges.find((k) => Math.hypot(k.ax - x, k.az - z) < 0.5 && k.ux * ux + k.uz * uz > 0.5)!;
  const path = new Path(e, 0, left, 6.5, lanes.junction);
  if (e.exit) path.finish();
  return Object.assign(new Vehicle(KINDS[0]!, path, 3, null), { v });
};

describe('the key', () => {
  const setUp = (id: string) => {
    const heard: Record<string, (() => void)[]> = {};
    const emit = vi.fn();
    const player = { mode: 'car' as 'car' | 'foot', car: { beacon: false, profile: { id } }, hornKey: null as (() => boolean) | null, getPosition: () => ({ x: 5, y: 0, z: 6 }), getHeading: () => 1 };
    const siren = new Siren(player, { emit, on: (name: string, f: () => void) => (heard[name] ??= []).push(f) } as never);
    return { siren, player, emit, enter: () => heard['player.entered_vehicle']!.forEach((f) => f()) };
  };
  it('turns horn and blue light on and off in the ambulance, and says which key it is', () => {
    const t = setUp('rettungswagen');
    t.enter();
    expect(t.emit).toHaveBeenCalledWith('toast', expect.objectContaining({ text: '{horn} – Blaulicht und Martinshorn' }));
    expect(t.player.hornKey!()).toBe(true);
    expect([t.siren.on, t.player.car.beacon]).toEqual([true, true]);
    expect(t.siren.call()).toEqual({ x: 5, z: 6, heading: 1, horn: true });
    t.player.hornKey!();
    expect([t.siren.on, t.player.car.beacon, t.siren.call()]).toEqual([false, false, null]);
  });
  it('is an ordinary horn in every other car', () => {
    const t = setUp('hatch');
    t.enter();
    expect(t.player.hornKey!()).toBe(false);
    expect([t.siren.on, t.emit.mock.calls.length]).toEqual([false, 0]);
  });
  it('falls silent when he gets out; the light stays', () => {
    const t = setUp('loeschfahrzeug');
    t.siren.toggle();
    t.player.mode = 'foot';
    expect(t.siren.call()).toBeNull();
    t.siren.update(0.1);
    expect([t.siren.on, t.player.car.beacon]).toEqual([false, true]);
  });
});

it('who is meant: ahead in its lane, towards it only with the horn, across only before it', () => {
  const a = { x: 0, z: 0, heading: EAST, horn: true };
  expect(makesRoom(a, 50, 0, EAST)).toBe(true);
  expect(makesRoom(a, -10, 0, EAST), 'it is past').toBe(false);
  expect(makesRoom(a, 50, -4, -EAST)).toBe(true);
  expect(makesRoom({ ...a, horn: false }, 50, -4, -EAST)).toBe(false);
  expect(comesThrough(a, 40, 5)).toBe(true);
  expect([comesThrough(a, -10, 5), comesThrough(a, 40, 30), comesThrough({ ...a, horn: false }, 40, 5)]).toEqual([false, false, false]);
});

describe('the traffic', () => {
  /** The siren drives along z = 0 to the east at 14 m/s from `from`. */
  const run = (sim: TrafficSim, from: number, seconds: number, each: (x: number) => void, speed = 14) => {
    let x = from;
    sim.giveWay = () => ({ x, z: 0, heading: EAST, horn: true });
    for (let t = 0; t < seconds; t += 1 / 30) {
      x += speed / 30;
      sim.step(1 / 30, env({ x, sees: () => true }));
      each(x);
    }
  };
  const put = (sim: TrafficSim, v: Vehicle, s: number): Vehicle => {
    v.s = s;
    v.place(0, () => 0);
    sim.enter(v);
    return v;
  };

  it('forms a lane: both directions go to their right and stand until it is past, then drive on', () => {
    const lanes = lanesOf(road('r', 'secondary', [-500, 0, 500, 0], { width: 9 }));
    const sim = new TrafficSim(lanes, KINDS, () => 0);
    const [same, towards] = [put(sim, start(lanes, -500, 0, [1, 0], 10), 250), put(sim, start(lanes, 500, 0, [-1, 0], 10), 60)];
    let [gap, stood] = [99, 0];
    run(sim, -320, 45, (x) => {
      for (const v of [same, towards]) {
        if (Math.abs(v.x - x) > 4) continue;
        gap = Math.min(gap, Math.abs(v.z) - v.kind.width / 2);
        if (v.v < 0.5) stood++;
      }
    });
    expect(stood, 'they stand while it goes past').toBeGreaterThan(5);
    expect(gap, 'half of the lane left free in the middle').toBeGreaterThan(1.5);
    for (const v of [same, towards]) {
      expect(v.v, 'and drive on').toBeGreaterThan(5);
      expect(Math.abs(v.side)).toBeLessThan(0.05);
    }
  });

  it('on two lanes of one direction the left one goes to the left', () => {
    const lanes = lanesOf(road('r', 'primary', [-500, 0, 500, 0], { width: 9, oneway: true }));
    const sim = new TrafficSim(lanes, KINDS, () => 0);
    const pair = [true, false].map((left) => put(sim, start(lanes, -500, 0, [1, 0], 10, left), left ? 250 : 262));
    const far = (): number => Math.abs(pair[0]!.z - pair[1]!.z);
    const before = far();
    expect(before).toBeGreaterThan(3);
    let most = 0;
    run(sim, -330, 7, () => (most = Math.max(most, far())));
    expect(most).toBeGreaterThan(before + 0.8);
  });

  it('nobody comes out of the side street before it, and he comes when it is through', () => {
    const lanes = lanesOf(road('a', 'secondary', [-500, 0, 0, 0, 500, 0], { width: 9 }), road('b', 'residential', [0, -300, 0, 0], { width: 7 }));
    const sim = new TrafficSim(lanes, [], () => 0);
    const v = put(sim, start(lanes, 0, -300, [0, 1], 8), 272);
    let crossed: number | null = null;
    run(sim, -60, 20, (x) => {
      if (v.z > -3) crossed ??= x;
    }, 8);
    expect(crossed).not.toBeNull();
    expect(crossed!, 'it was past the junction').toBeGreaterThan(0);
  });

  it('a siren that goes nowhere does not hold them for ever', () => {
    const lanes = lanesOf(road('r', 'secondary', [-500, 0, 500, 0], { width: 9 }));
    const sim = new TrafficSim(lanes, KINDS, () => 0);
    const v = put(sim, start(lanes, -500, 0, [1, 0], 10), 250);
    run(sim, -275, 40, () => {}, 0);
    expect(v.x).toBeGreaterThan(-180);
  });
});

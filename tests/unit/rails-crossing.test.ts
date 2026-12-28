// Nobody keeps a tram standing for long: riders who meet on a narrow way across the tracks, and whoever is stuck there.
import { describe, expect, it } from 'vitest';
import type { RoadLine } from '../../src/core/types';
import { RIDERS } from '../../src/cyclists/kinds';
import { CycleWays } from '../../src/cyclists/ways';
import { gapBetween } from '../../src/traffic/bodies';
import { KINDS } from '../../src/traffic/kinds';
import { Lanes, Path, type RoadGraph } from '../../src/traffic/lanes';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';
import { PAIR, Train } from '../../src/traffic/rails/train';
import { TrafficSim, Vehicle, type Body, type Surroundings } from '../../src/traffic/sim';
import { RoadNetwork } from '../../src/world/roads';
import { rng } from './helpers';

const B = { x0: -300, x1: 300, z0: -300, z1: 300 };
const DT = 0.05;
const env = (bodies: Body[] = []): Surroundings => ({ x: 0, z: 0, budget: 0, people: [], bodies, sees: () => true });

/** A road from west to east over two tracks, x = 1.6 towards the north and x = −1.6 towards the south. */
function crossing(cls: string, width: number) {
  const graph = new RoadNetwork([{ id: 'c', class: cls, width, line: [-300, 0, 300, 0] } as RoadLine]) as unknown as RoadGraph;
  const lanes = new Lanes(graph, B);
  const ways = new CycleWays(graph, B);
  const sim = new TrafficSim(lanes, [], () => 0, new Set(), rng(1));
  const rider = (east: 1 | -1, x: number, v = 0): Vehicle => {
    const r = new Vehicle(RIDERS[0]!, ways.path(ways.edges.find((e) => e.ux * east > 0.9)!, 260 + x * east), 40, '#fff');
    r.path.finish();
    r.cruise = 5;
    r.v = v;
    r.place(0, () => 0);
    sim.enter(r);
    return r;
  };
  const train = (north: boolean, metres: number, hand = false): Train => {
    const x = north ? 1.6 : -1.6;
    const line: RailLine = { ref: 't', kind: 'tram', to: 'x', stops: [], line: north ? [x, 0, 300, x, 0, -300] : [x, 0, -300, x, 0, 300], speed: [40, 40] };
    const t = new Train(line, PAIR, new RailPath(line), 300 - metres, { line: 't', to: 'x', stops: [] });
    if (hand) t.hand = { lever: 0.6, shut: false };
    sim.enter(t);
    return t;
  };
  return { lanes, sim, rider, train };
}

describe('riders who meet', () => {
  it('get past each other on a way of any width, without touching', () => {
    for (const width of [1, 1.2, 1.5, 1.8, 2.5]) {
      const { sim, rider } = crossing('cycleway', width);
      const [a, b] = [rider(1, -30, 5), rider(-1, 30, 5)];
      let nearest = Infinity;
      for (let i = 0; i < 40 / DT; i++) {
        sim.step(DT, env());
        nearest = Math.min(nearest, gapBetween(a.body(), b.body()));
      }
      expect(a.x, `${width} m`).toBeGreaterThan(60);
      expect(b.x, `${width} m`).toBeLessThan(-60);
      expect(nearest, `${width} m`).toBeGreaterThan(0);
    }
  });
});

describe('on the rails', () => {
  it('riders nose to nose, with walls beside them, get off: both trams go on after seconds, the one of the player too', () => {
    for (const walls of [false, true]) for (const hand of [false, true]) for (let x = -4; x <= 4; x += 0.5) {
      const { sim, rider, train } = crossing('cycleway', 1.2);
      if (walls) sim.freeForBicycle = () => false;
      const riders = [rider(1, x - 1.6), rider(-1, x + 1.6)];
      const trams = [train(true, 12, hand), train(false, 12)];
      const still = [0, 0];
      let [longest, nearest] = [0, Infinity];
      for (let i = 0; i < 90 / DT; i++) {
        sim.step(DT, env());
        trams.forEach((t, k) => {
          still[k] = t.v < 0.1 && t.path.length - t.end > 5 ? still[k]! + DT : 0;
          longest = Math.max(longest, still[k]!);
          for (const r of riders) for (const b of t.boxes()) nearest = Math.min(nearest, gapBetween(r.body(), { ...b, speed: 0 }));
        });
      }
      const at = `x ${x}, walls ${walls}, by hand ${hand}`;
      expect(longest, at).toBeLessThan(walls ? 25 : 8);
      expect(nearest, at).toBeGreaterThan(0);
      for (const t of trams) expect(t.end, at).toBeGreaterThan(400);
    }
  });

  it('a car that does not get on behind the track goes back off it', () => {
    const { lanes, sim, train } = crossing('residential', 7);
    const path = new Path(lanes.edges.find((e) => e.ux > 0.9)!, 260, false, 6.5, lanes.junction);
    path.finish();
    const car = new Vehicle(KINDS[0]!, path, 42, null);
    car.place(0, () => 0);
    sim.enter(car);
    const parked: Body = { x: car.x + 6, z: car.z, heading: car.heading, halfWidth: 3.4, halfLength: 2.2, speed: 0 };
    const tram = train(true, 12);
    for (let i = 0; i < 60 / DT; i++) sim.step(DT, env([parked]));
    expect(tram.end).toBeGreaterThan(400);
  });

  it('who queues before it in its own direction is not pushed', () => {
    const { sim, train } = crossing('cycleway', 2);
    const [front, behind] = [train(true, 30), train(true, 75)];
    front.hand = { lever: -1, shut: false };
    for (let i = 0; i < 30 / DT; i++) sim.step(DT, env());
    expect(behind.blocked).toBe(0);
    expect(front.v).toBe(0);
  });
});

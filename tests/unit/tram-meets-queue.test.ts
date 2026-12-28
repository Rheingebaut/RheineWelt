// Two carriageways become one road with a tram track on each side. Where they join, the left lane lies in the track of the trams
// that come the other way for some metres (the shape of Benrather Schloßallee at 285, −1016 in region 0211: there the left lane comes within a metre of the other track).
import { describe, expect, it } from 'vitest';
import type { RoadLine } from '../../src/core/types';
import { gapBetween } from '../../src/traffic/bodies';
import { KINDS } from '../../src/traffic/kinds';
import { Lanes, Path } from '../../src/traffic/lanes';
import { Oncoming } from '../../src/traffic/rails/against';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';
import { LOW, Train } from '../../src/traffic/rails/train';
import { TrafficSim, Vehicle, type Surroundings } from '../../src/traffic/sim';
import { RoadNetwork } from '../../src/world/roads';
import { rng } from './helpers';

const road = (id: string, line: number[], more: Partial<RoadLine>): RoadLine => ({ id, class: 'secondary', width: 7, line, ...more });
const track = (to: string, from: number, end: number, z: number): RailPath => {
  const n = 401;
  const line = Array.from({ length: n }, (_, i) => [from + ((end - from) * i) / (n - 1), 0, z]).flat();
  return new RailPath({ ref: '1', kind: 'tram', to, stops: [], line, speed: Array.from({ length: n }, () => 50) } as RailLine);
};
const CAR = KINDS[0]!;

/** Five cars going east into a queue whose head stands at x = 9 for `closed` seconds, and a tram going west. */
function meeting(rule: boolean, closed: number, street = false) {
  const lanes = new Lanes(new RoadNetwork([
    road('both', [0, 0, 500, 0], { width: 13.5 }),
    // close together before they join, as on the map: there the left lane is a metre from the other track
    road('east', [-500, 3.5, -24, 3.5, -10, 1.2, 0, 0], { oneway: true }),
    road('west', [0, 0, -10, -1.2, -24, -3.5, -500, -3.5], { oneway: true }),
  ]), { x0: -500, x1: 500, z0: -500, z1: 500 });
  const sim = new TrafficSim(lanes, KINDS, () => 0, new Set(), rng(1));
  // long enough that the tram does not reach its end while the test runs
  const [east, west] = [track('East', -2000, 2000, 1.7), track('West', 2000, -2000, -1.7)];
  if (rule) sim.oncoming = new Oncoming([east, west]);
  if (street) sim.closed = (x) => x > 8 && x < 60;
  const first = lanes.edges.find((e) => e.ux > 0.99 && e.ax < -400)!;
  const cars = Array.from({ length: 5 }, (_, i) => {
    const path = new Path(first, 380, true, 6.5, lanes.junction); // the left one of its two lanes
    while (!path.last.exit && path.last.next.length) path.extend(path.last.next[0]!);
    path.finish();
    const v = new Vehicle(CAR, path, 70 - i * 12, null);
    v.v = 8;
    v.place(0, () => 0);
    sim.enter(v);
    return v;
  });
  const tram = new Train(west.line, LOW, west, LOW.kind.length + 1760, { line: '1', to: 'West', stops: [] });
  tram.v = 8;
  sim.enter(tram);
  const env: Surroundings = { x: 0, z: 0, budget: 0, people: [], bodies: [], sees: () => true };
  // lengthwise in the lanes, clear of the other track
  const wall = { x: 14, z: 3.4, heading: Math.PI / 2, halfLength: 4, halfWidth: 1.6, speed: 0 };
  let [tramWaited, nearest, held] = [0, Infinity, false];
  for (let t = 0; t < closed + 60; t += 1 / 30) {
    sim.step(1 / 30, { ...env, bodies: t < closed ? [wall] : [] });
    tramWaited = Math.max(tramWaited, tram.waited);
    held ||= cars.some((c) => c.reason === 'rail' && c.v < 0.1);
    if (sim.vehicles.includes(tram)) nearest = Math.min(nearest, ...tram.boxes().flatMap((a) => cars.map((c) => gapBetween(a, c.body()))));
  }
  return { tramWaited, nearest, held, tram: tram.x, cars: cars.map((c) => c.x) };
}

describe('a tram and a queue where two carriageways join', () => {
  it('without the rule a car of the queue stands in the way of the tram', () => {
    expect(meeting(false, 60).tramWaited).toBeGreaterThan(20);
  });

  it('nobody drives into the oncoming track before there is room behind it: the tram gets through, then everybody else', () => {
    const m = meeting(true, 60);
    expect(m.held, 'one waits before that place').toBe(true);
    expect(m.tramWaited).toBeLessThan(1);
    expect(m.nearest).toBeGreaterThan(0);
    expect(m.tram).toBeLessThan(-150);
    for (const x of m.cars) expect(x).toBeGreaterThan(60);
  });

  it('a street closed for an event just behind that place: they stop before the track, not on it', () => {
    const m = meeting(true, 0, true);
    expect(m.tramWaited).toBeLessThan(1);
    expect(m.nearest).toBeGreaterThan(0);
    expect(m.tram).toBeLessThan(-150);
  });

  it('on a free road nobody waits there', () => {
    const m = meeting(true, 0);
    expect(m.nearest).toBeGreaterThan(0);
    expect(m.tramWaited).toBeLessThan(1);
    for (const x of m.cars) expect(x).toBeGreaterThan(60);
  });
});

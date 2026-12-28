// Where a slip road meets the town: a motorway car at the end of an exit drives on in the town's traffic, a town car drives up an entry.
import { describe, expect, it } from 'vitest';
import type { RoadLine } from '../../src/core/types';
import { KINDS } from '../../src/traffic/kinds';
import { Lanes } from '../../src/traffic/lanes';
import { createMotorway } from '../../src/traffic/motorway';
import type { NetFile } from '../../src/traffic/motorway/net';
import { TrafficSim, type Surroundings } from '../../src/traffic/sim';
import { RoadNetwork } from '../../src/world/roads';
import { rng } from './helpers';

/** A slip road of one lane along z = 0, from x to x + length, as the lanes file has it. */
function slip(x: number, length: number): NetFile['lines'][number] {
  const n = length / 5 + 1;
  const flat = (first: number, then = 0): number[] => Array.from({ length: n }, (_, k) => (k ? then : first) * 100);
  return { kind: 'link', ref: null, length, step: 5, x: flat(x, 5), z: flat(0), y: flat(0), zero: flat(0), width: flat(3.5), lanes: [[0, 0, 1, -1]], open: [false, false] };
}

const road = (id: string, line: number[]): RoadLine => ({ id, class: 'secondary', width: 7, line, oneway: true }) as RoadLine;
/** An exit comes from the west and ends at (0, 0), a street goes on to (600, 0), where an entry begins. */
const FILE: NetFile = { lines: [slip(-400, 400), slip(600, 400)], ways: [] };
const ROADS = [road('street', [0, 0, 300, 0]), road('more', [300, 0, 600, 0]), road('beyond', [600, 0, 900, 0])];
const env: Surroundings = { x: 0, z: 0, budget: 0, people: [], bodies: [], sees: () => true };

function setUp(seed: number): { town: TrafficSim; motorway: ReturnType<typeof createMotorway> } {
  const lanes = new Lanes(new RoadNetwork(ROADS), { x0: -2000, x1: 900, z0: -2000, z1: 2000 });
  const town = new TrafficSim(lanes, KINDS, () => 0, new Set(), rng(seed));
  const motorway = createMotorway(FILE, town, () => true, lanes);
  motorway.sim.leaving = 0;
  motorway.sim.amount = 0;
  return { town, motorway };
}

describe('the ends of the slip roads', () => {
  it('who reaches the end of an exit drives on in the town', () => {
    const { town, motorway } = setUp(1);
    const { sim, ramps } = motorway;
    const line = sim.net.lines[0]!;
    expect(sim.put(line, 250, 0, false, { kind: 0, v: 20, colour: '#336699' })).toBe(true);
    let t = 0;
    for (; t < 600 && !ramps!.count.left; t++) {
      motorway.update(0.05, env, null, [], false, 0);
      town.step(0.05, env);
    }
    expect(ramps!.count.left).toBe(1);
    const v = town.vehicles.find((k) => !k.guided)!;
    expect([v.kind.id, v.colour]).toEqual([sim.kinds[0]!.puller.id, '#336699']);
    expect(Math.hypot(v.x + 25, v.z)).toBeLessThan(12); // where it was, not somewhere else
    expect(v.v).toBeLessThanOrEqual(12.5);
    expect(sim.alive.slice(0, 300).some(Boolean)).toBe(false);
    let jump = 0;
    for (let k = 0; k < 200; k++) {
      const was = v.x;
      town.step(0.05, env);
      jump = Math.max(jump, Math.abs(v.x - was));
    }
    expect(v.x).toBeGreaterThan(60);
    expect(jump).toBeLessThan(1.5);
  });

  it('a town car that passes an entry may drive up it and goes on as motorway traffic', () => {
    let entered = 0;
    for (let seed = 1; seed <= 12 && !entered; seed++) {
      const { town, motorway } = setUp(seed);
      motorway.sim.amount = 1; // how likely one takes the entry
      expect(motorway.sim.put(motorway.sim.net.lines[0]!, 390, 0, false, { kind: 0, v: 12, colour: null })).toBe(true);
      for (let t = 0; t < 2000 && !entered; t++) {
        motorway.update(0.05, { x: 300, z: 0 }, null, [], false, 1);
        town.step(0.05, { ...env, x: 300 });
        entered = motorway.ramps!.count.entered;
      }
      if (entered) {
        const i = motorway.sim.alive.findIndex((a, k) => !!a && motorway.sim.line[k] === 1);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(motorway.sim.s[i]!).toBeLessThan(120);
        expect(town.vehicles.filter((v) => !v.guided)).toHaveLength(0);
      }
    }
    expect(entered).toBe(1);
  });

  it('one who stands at the end of the exit holds those behind', () => {
    const { town, motorway } = setUp(3);
    const { sim } = motorway;
    motorway.update(0.05, env, null, [], false, 0);
    sim.stops.set(0, 340);
    sim.put(sim.net.lines[0]!, 200, 0, false, { kind: 0, v: 20, colour: null });
    for (let t = 0; t < 600; t++) sim.step(0.05, { x: 0, z: 0, vx: 0, vz: 0 });
    const i = sim.alive.findIndex(Boolean);
    expect(sim.s[i]!).toBeGreaterThan(300);
    expect(sim.s[i]!).toBeLessThan(340);
    expect(town.vehicles.length).toBeLessThanOrEqual(1);
  });
});

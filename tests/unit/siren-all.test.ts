// The siren and those who drive by other rules: buses, trams and the traffic on the motorway.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import own from '@region/content/traffic/rails/lines.json';
import { Siren } from '../../src/siren';
import type { RoadLine } from '../../src/core/types';
import { BUS, Bus, LONG_BUS } from '../../src/traffic/bus';
import { Lanes, Path } from '../../src/traffic/lanes';
import { MOTOR_KINDS } from '../../src/traffic/motorway/kinds';
import { MotorwayNet, type NetFile } from '../../src/traffic/motorway/net';
import { MOST, MotorwaySim } from '../../src/traffic/motorway/sim';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';
import { Train, formationsOf } from '../../src/traffic/rails/train';
import { TrafficSim, type Surroundings } from '../../src/traffic/sim';
import { RoadNetwork } from '../../src/world/roads';
import { rng } from './helpers';

const EAST = -Math.PI / 2;
const env = (more: Partial<Surroundings> = {}): Surroundings => ({ x: 0, z: 0, budget: 0, people: [], bodies: [], sees: () => true, ...more });
const box = { x0: -9000, x1: 9000, z0: -9000, z1: 9000 };

describe('buses', () => {
  const drive = (width: number, kind = BUS) => {
    const line: RoadLine = { id: 'r', class: 'secondary', width, line: [-500, 0, 500, 0] };
    const lanes = new Lanes(new RoadNetwork([line]), { x0: -500, x1: 500, z0: -500, z1: 500 });
    const sim = new TrafficSim(lanes, [], () => 0);
    const e = lanes.edges.find((k) => k.ux > 0.5)!;
    const path = new Path(e, 0, false, 6.5, lanes.junction);
    path.finish();
    const bus = Object.assign(new Bus(kind, path, { line: '1', to: 'Ende', stops: [] }, 200), { v: 10 });
    bus.place(0, () => 0);
    sim.enter(bus);
    let x = -400;
    let [side, stood] = [0, 0];
    sim.giveWay = () => ({ x, z: 0, heading: EAST, horn: true });
    for (let t = 0; t < 40; t += 1 / 30) {
      x += 22 / 30; // a bus that finds no room drives on until it is near
      sim.step(1 / 30, env({ x }));
      if (Math.abs(bus.x - x) < 6) [side, stood] = [Math.max(side, bus.side), stood + (bus.v < 0.3 ? 1 : 0)];
    }
    return { side, stood, bus };
  };
  it.each([[BUS], [LONG_BUS]])('%o pulls to the side, stands while it goes past, and drives on', (kind) => {
    const { side, stood, bus } = drive(12, kind);
    expect(side).toBeGreaterThan(0.5);
    expect(stood).toBeGreaterThan(5);
    expect(bus.v).toBeGreaterThan(5);
    expect(bus.side).toBeLessThan(0.05);
  });
  it('without room at the side it stands where it is', () => {
    const { side, stood, bus } = drive(6);
    expect(side).toBeLessThan(0.2);
    expect(stood).toBeGreaterThan(5);
    expect(bus.v).toBeGreaterThan(5);
  });
});

describe('trams', () => {
  const line = (own.lines as RailLine[]).find((l) => l.kind === 'tram')!;
  const tramAt = (front: number) => {
    const sim = new TrafficSim(new Lanes({ segments: [], nodes: [] } as unknown as ConstructorParameters<typeof Lanes>[0], box), [], () => 0, new Set(), rng(1));
    const t = Object.assign(new Train(line, formationsOf(line)[0]!, new RailPath(line), front, { line: line.ref, to: line.to, stops: [] }), { v: 8 });
    sim.enter(t);
    return { sim, t };
  };
  const spot = (t: Train, s: number) => {
    const p = { x: 0, z: 0, y: 0 as number | null };
    t.path.at(s, p);
    return p;
  };
  it('stands while a siren comes up behind it, and goes on when it has fallen silent', () => {
    const { sim, t } = tramAt(700);
    const step = (seconds: number): void => { for (let i = 0; i < seconds * 30; i++) sim.step(1 / 30, env({ x: t.x, z: t.z })); };
    sim.giveWay = () => ({ x: t.x + 40 * Math.sin(t.heading), z: t.z + 40 * Math.cos(t.heading), heading: t.heading, horn: true });
    step(9);
    expect(t.v).toBeLessThan(0.1);
    sim.giveWay = null;
    step(8);
    expect(t.v).toBeGreaterThan(3);
  });
  it('does not drive across before one, and does not wait for ever', () => {
    const { sim, t } = tramAt(700);
    const [a, b] = [spot(t, 780), spot(t, 782)];
    const along = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    const heading = along + Math.PI / 2;
    // it stands 30 m beside the track and is about to come across
    sim.giveWay = () => ({ x: a.x + 30 * Math.sin(heading), z: a.z + 30 * Math.cos(heading), heading, horn: true });
    for (let i = 0; i < 15 * 30; i++) sim.step(1 / 30, env({ x: t.x, z: t.z }));
    expect(t.v).toBeLessThan(0.1);
    expect(t.end).toBeGreaterThan(745);
    expect(t.end, 'before the way of the siren').toBeLessThan(768);
    for (let i = 0; i < 25 * 30; i++) sim.step(1 / 30, env({ x: t.x, z: t.z }));
    expect(t.end).toBeGreaterThan(790);
  });
});

describe('the motorway', () => {
  const file = JSON.parse(readFileSync('tests/fixtures/motorway-pilot.json', 'utf8')) as NetFile;
  it('the left lane goes left, the others right, only before the siren and on its carriageway; and back again', () => {
    const net = new MotorwayNet(file);
    const sim = new MotorwaySim(net, MOTOR_KINDS, rng(3));
    sim.leaving = 0;
    const l = net.lines.filter((q) => !q.link).sort((a, b) => b.length - a.length)[0]!;
    const pose = (s: number) => {
      const [p, q] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
      net.at(l, s, net.sideOf(l, s, l.lo[net.cut(l, s)]!) , p);
      net.at(l, s + 2, net.sideOf(l, s + 2, l.lo[net.cut(l, s)]!), q);
      return { ...p, heading: Math.atan2(-(q.x - p.x), -(q.z - p.z)) };
    };
    const seen = { left: 0, right: 0, wrong: 0 };
    const aside = (sim as unknown as { aside: Float32Array }).aside;
    let s = l.length * 0.3;
    for (let t = 0; t < 40; t += 1 / 20, s += 30 / 20) {
      const p = pose(s);
      if (t > 5) sim.siren = { ...p, horn: true };
      sim.step(1 / 20, { x: p.x, z: p.z, vx: 0, vz: 0 });
      for (let i = 0; i < MOST; i++) {
        if (!sim.alive[i] || Math.abs(aside[i]!) < 0.5) continue;
        if (sim.line[i] !== l.id) { seen.wrong += net.lines[sim.line[i]!]!.link ? 0 : 1; continue; }
        if (sim.s[i]! < s + 10 || sim.s[i]! > s + 100) continue;
        const left = sim.lane[i] === l.lo[net.cut(l, sim.s[i]!)];
        if (left && aside[i]! < 0) seen.left++;
        if (!left && aside[i]! > 0) seen.right++;
      }
    }
    expect(seen.left).toBeGreaterThan(20);
    expect(seen.right).toBeGreaterThan(20);
    expect(seen.wrong).toBe(0);
    sim.siren = null;
    const p = pose(s);
    for (let t = 0; t < 8; t += 1 / 20) sim.step(1 / 20, { x: p.x, z: p.z, vx: 0, vz: 0 });
    for (let i = 0; i < MOST; i++) if (sim.alive[i] && sim.v[i]! > 5) expect(Math.abs(aside[i]!)).toBeLessThan(0.1);
  });
});

it('the key is named again after a while without the horn, not while it sounds or he walks', () => {
  const emit = vi.fn();
  const player = { mode: 'car' as 'car' | 'foot', car: { beacon: false, profile: { id: 'rettungswagen' } }, hornKey: null, getPosition: () => ({ x: 0, y: 0, z: 0 }), getHeading: () => 0 };
  const siren = new Siren(player, { emit, on: () => {} } as never);
  const drive = (seconds: number): number => {
    emit.mockClear();
    for (let t = 0; t < seconds; t++) siren.update(1);
    return emit.mock.calls.length;
  };
  expect(drive(40)).toBe(0);
  expect(drive(10)).toBe(1);
  siren.toggle();
  expect(drive(100)).toBe(0);
  siren.toggle();
  expect(drive(40)).toBe(0);
  player.mode = 'foot';
  expect(drive(100)).toBe(0);
});

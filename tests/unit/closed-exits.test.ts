// Exits and entries of the motorways that lead nowhere (src/world/closed-exits/, tools/traffic/closed_exits.mjs): the rule on made roads, what
// the traffic keeps of them, and in the real world (WORLD=/folder of a joined world, or public/world-full) that the list fits it.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import data from '@region/content/traffic/closed-exits.json';
import type { RoadLine } from '../../src/core/types';
import { Closure } from '../../src/traffic/closure';
import { MOTOR_KINDS } from '../../src/traffic/motorway/kinds';
import { endedAt, led, withoutClosed, without } from '../../src/traffic/motorway/closed';
import { MotorwayNet, type NetFile } from '../../src/traffic/motorway/net';
import { MotorwaySim } from '../../src/traffic/motorway/sim';
import { beside, closedStreets, pieces, problemsOf, solidOf, type ClosedExit } from '../../src/world/closed-exits/rules';
import * as far from '../../src/world/far';
import * as heightgrid from '../../src/world/heightgrid';
import { RaisedGround } from '../../src/world/raised';
import { RoadNetwork } from '../../src/world/roads';
import { regionDir } from '../../tools/region.mjs';
// @ts-expect-error a tool without types
import { closures, courses, drives } from '../../tools/traffic/exits/closures.mjs';
// @ts-expect-error a tool without types
import { slipRoads } from '../../tools/traffic/exits/rule.mjs';
// @ts-expect-error a tool without types
import { readWorld } from '../../tools/traffic/exits/world.mjs';
import { rng } from './helpers';

const LIST = data.closed as unknown as ClosedExit[];
interface Slip { place?: { line: number }; kind: string; way: string; state: string; id?: string; seg: number; node: number; next: number; goesOn: boolean; x: number; z: number }

const road = (id: string, cls: string, line: number[], more: Partial<RoadLine> = {}): RoadLine => ({ id, class: cls, width: 4, line, ...more }) as RoadLine;
const one = { oneway: true } as Partial<RoadLine>;
/** Two carriageways joined at both ends, with an exit to a village and back, one that stops, and an entry from nowhere. */
const TOWN = [
  road('east', 'motorway', [0, 0, 1000, 0, 2000, 0, 3000, 0, 4000, 0], one), road('turn1', 'motorway', [4000, 0, 4000, -50], one),
  road('west', 'motorway', [4000, -50, 2500, -50, 0, -50], one), road('turn2', 'motorway', [0, -50, 0, 0], one),
  road('off', 'motorway_link', [1000, 0, 1100, 60], one), road('village', 'residential', [1100, 60, 1500, 60]), road('on', 'motorway_link', [1500, 60, 2000, 0], one),
  road('stub', 'motorway_link', [2000, 0, 2200, 60], one), road('nowhere', 'motorway_link', [2800, 60, 3000, 0], one),
];

describe('the rule', () => {
  it('an exit goes on when one comes back from it, an entry when one gets to it', () => {
    const { list } = slipRoads(new RoadNetwork(TOWN)) as { list: Slip[] };
    const net = new RoadNetwork(TOWN);
    expect(Object.fromEntries(list.map((s) => [`${s.kind} ${net.segments[s.seg]!.road.id}`, s.goesOn]))).toEqual({ 'exit off': true, 'exit stub': false, 'entry on': true, 'entry nowhere': false });
  });

  it('one end of a slip road that forks is named by itself, and a wall across the only way on ends it', () => {
    const fork = [...TOWN, road('dead', 'motorway_link', [1100, 60, 1200, 200], one)];
    fork.find((r) => r.id === 'village')!.class = 'motorway_link';
    const { list } = slipRoads(new RoadNetwork(fork)) as { list: (Slip & { arm?: true })[] };
    expect(list.filter((s) => s.arm && s.kind === 'exit')).toHaveLength(1);
    const net = new RoadNetwork(TOWN.map((r) => ({ ...r, class: r.id === 'village' ? 'residential' : r.class })));
    for (const s of net.segments) if (s.road.id === 'village') s.walled = true;
    expect((slipRoads(net).list as Slip[]).filter((s) => s.goesOn)).toEqual([]);
  });
});

/** The same town; its eastern carriageway goes on past the turn to a place from which nothing leads back, with a way up to it from a street. */
const BEYOND = [
  ...TOWN.filter((r) => r.id !== 'stub' && r.id !== 'nowhere').map((r) => ({ ...r })), road('on1', 'motorway', [4000, 0, 6000, 0], one), road('up', 'motorway_link', [1500, 60, 5000, 0], one),
];

describe('a carriageway that leads nowhere', () => {
  it('is closed at the last junction with a way back, and so is the slip road up to it from a street', () => {
    const net = new RoadNetwork(BEYOND);
    const { list } = slipRoads(net) as { list: (Slip & { ramp?: true })[] };
    expect(list.filter((s) => !s.goesOn).map((s) => [s.kind, net.segments[s.seg]!.road.id, s.ramp ?? false])).toEqual([['exit', 'up', true], ['carriageway', 'on1', false]]);
    expect((slipRoads(new RoadNetwork(TOWN)).list as Slip[]).filter((s) => s.kind === 'carriageway')).toEqual([]);
  });

  it('ends for the traffic at the exit, its lanes one after the other, and it gets slower', () => {
    const across = { kind: 'carriageway', at: [2150, 0, 6], turn: Math.PI / 2, before: 200 } as const;
    const f = endedAt(FILE, [across]);
    expect(f.lines[0]!.length).toBe(2000);
    expect(f.lines[0]!.x).toHaveLength(201);
    expect(f.ways).toEqual(FILE.ways);
    const rows = f.lines[0]!.lanes;
    expect(rows.at(-1)!.slice(1)).toEqual([2, 3, 60]);
    expect(rows.every(([, lo, hi]) => hi > lo)).toBe(true);
    expect(rows.map((q) => q[1])).toEqual([...rows.map((q) => q[1])].sort());
    expect(rows.find(([at]) => at === 1000)![3]).toBe(100);
    // the exit's own lane begins behind the first beacon: the lane beside it stays till then
    expect(led([[0, 0, 2, 0], [900, 0, 3, 0]], 2, 3, 700, 1000).filter(([at]) => at < 900).at(-1)!.slice(1, 3)).toEqual([1, 2]);
    expect(endedAt(FILE, [{ ...across, turn: -Math.PI / 2 }])).toBe(FILE);
  });

  it('nobody drives past the exit, all of them leave there, and no queue stands before it', () => {
    const f = withoutClosed(FILE, [{ kind: 'carriageway', at: [2150, 0, 6], turn: Math.PI / 2, before: 200 }]);
    const sim = new MotorwaySim(new MotorwayNet(f), MOTOR_KINDS, rng(4));
    let [left, wrong, still, seen] = [0, 0, 0, 0];
    for (let t = 0; t < 6000; t++) {
      sim.step(0.1, { x: 1900, z: 0, vx: 0, vz: 0 });
      if (t < 600) continue;
      for (let i = 0; i < sim.alive.length; i++) if (sim.alive[i]) {
        seen++;
        if (sim.line[i]! > 0) left++;
        else if (sim.s[i]! > 1995 && sim.lane[i] !== 2) wrong++;
        if (sim.v[i]! < 1) still++;
      }
    }
    expect(left).toBeGreaterThan(0);
    expect(wrong).toBe(0);
    expect(still / seen).toBeLessThan(0.05);
  });
});

// a carriageway of 6 km with an exit lane from 1500 to 2000 and another slip road behind the exit
const straight = (z: number, length: number, x0 = 0): Pick<NetFile['lines'][number], 'x' | 'z' | 'y' | 'zero' | 'width' | 'length' | 'step'> => {
  const n = length / 10 + 1;
  const fill = (first: number, step = 0): number[] => Array.from({ length: n }, (_, k) => (k ? step : first));
  return { length, step: 10, x: fill(x0 * 100, 1000), z: fill(z * 100), y: fill(0), zero: fill(0), width: fill(375) };
};
const FILE: NetFile = {
  lines: [
    { kind: 'main', ref: 'A 1', ...straight(0, 6000), lanes: [[0, 0, 2, 0], [1500, 0, 3, 0], [2000, 0, 2, 0]], open: [true, true] },
    { kind: 'link', ref: null, ...straight(12, 400, 2000), lanes: [[0, 0, 1, 60]], open: [false, false] },
    { kind: 'link', ref: null, ...straight(12, 400, 2400), lanes: [[0, 0, 1, 60]], open: [false, true] },
  ],
  ways: [[0, 2000, 2, 1, 0, 0], [1, 400, 0, 2, 0, 0]],
};
const SHUT = { kind: 'exit', at: [2040, 0, 12], turn: Math.PI / 2, before: 50 } as const;

describe('the traffic of the motorway', () => {
  it('loses the way into a closed exit, all that lies behind it, and the lane before the beacons', () => {
    const f = withoutClosed(FILE, [SHUT]);
    expect(f.ways).toEqual([]);
    expect(f.closed!.map(([l]) => l).sort()).toEqual([1, 2]);
    expect(f.lines[0]!.lanes).toEqual([[0, 0, 2, 0], [1500, 0, 3, 0], [1910, 0, 2, 0], [2000, 0, 2, 0]]);
    expect(withoutClosed(FILE, [{ ...SHUT, at: [2040, 0, 40] }])).toBe(FILE);
    expect(without([[0, 0, 2, 0]], [0, 1], 10, 20)).toEqual([[0, 0, 2, 0], [10, 0, 2, 0]]);
  });

  it('nobody drives into it or stands behind it in ten minutes, though one in five would leave there', () => {
    const run = (file: NetFile): { behind: number; inBeacons: number; seen: number } => {
      const sim = new MotorwaySim(new MotorwayNet(file), MOTOR_KINDS, rng(4));
      const out = { behind: 0, inBeacons: 0, seen: 0 };
      for (let t = 0; t < 6000; t++) {
        sim.step(0.1, { x: 1900, z: 0, vx: 0, vz: 0 });
        if (t < 600) continue;
        for (let i = 0; i < sim.alive.length; i++) if (sim.alive[i]) {
          out.seen++;
          if (sim.line[i]! > 0) out.behind++;
          else if (sim.lane[i] === 2 && sim.s[i]! > 1950) out.inBeacons++;
        }
      }
      return out;
    };
    const [open, shut] = [run(FILE), run(withoutClosed(FILE, [SHUT]))];
    expect(open.behind).toBeGreaterThan(0);
    expect(shut.seen).toBeGreaterThan(0);
    expect(shut).toMatchObject({ behind: 0, inBeacons: 0 });
  });
});

describe('what stands there', () => {
  it('the list is sound', () => {
    expect(LIST.length).toBeGreaterThan(50);
    expect(problemsOf(LIST)).toEqual([]);
  });

  it('every closed exit is announced: a crossed board, or a sign before the fork that faces who comes', () => {
    for (const c of LIST.filter((e) => e.kind === 'exit')) {
      expect(c.boards.length > 0 || !!c.notice, c.id).toBe(true);
      if (!c.notice) continue;
      const [x, , z, turn] = c.notice;
      const ahead = (c.fork[0] - x) * Math.sin(turn) + (c.fork[1] - z) * Math.cos(turn);
      if (Math.hypot(c.at[0] - x, c.at[2] - z) < 6) continue; // behind the barrier, where two forks lie close together
      expect(ahead, c.id).toBeGreaterThan(8);
      expect(ahead, c.id).toBeLessThan(150);
    }
  });

  it('the solid reaches from end to end of the barrier, and its pieces fill it', () => {
    for (const c of LIST) {
      const b = solidOf(c);
      const [l, r] = [beside(c, -c.left), beside(c, c.right)];
      expect(Math.hypot(l.x - r.x, l.z - r.z)).toBeCloseTo(2 * b.hx, 5);
      // the box's own x axis turned by its heading lies along the barrier
      expect(Math.abs((Math.cos(b.rotation) * (r.x - l.x) - Math.sin(b.rotation) * (r.z - l.z)) / (2 * b.hx))).toBeCloseTo(1, 5);
      expect(pieces(c).reduce((n, p) => n + p.width, 0)).toBeCloseTo(c.left + c.right, 5);
    }
  });

  it('before a closed carriageway the beacons run without a gap, and a board tells it wherever there is room', () => {
    const across = LIST.filter((c) => c.kind === 'carriageway');
    expect(across.length).toBeGreaterThan(5);
    for (const c of across) c.beacons.forEach((b, k) => k && expect(Math.hypot(b[0] - c.beacons[k - 1]![0], b[2] - c.beacons[k - 1]![2]), `${c.id} ${k}`).toBeLessThan(60));
    expect(across.filter((c) => c.notices?.length).length / across.length).toBeGreaterThan(0.8);
  });

  it('closes the ways behind it, also under a bridge, and the ground across the barrier, but not the carriageway', () => {
    const c = LIST.find((e) => e.ways.length)!;
    const closed = new Closure('x', closedStreets(LIST));
    expect(closed.closes({ road: { id: c.ways[0]!, layer: -1 }, ax: 0, az: 0, bx: 1, bz: 0 })).toBe(true);
    for (const e of LIST) {
      const [a, b, far] = [beside(e, 0, -6), beside(e, 0, 6), beside(e, -e.left - 1.5, 0)];
      expect(closed.crosses(a.x, a.z, b.x, b.z)).toBe(true);
      if (!LIST.some((o) => o !== e && Math.hypot(o.at[0] - e.at[0], o.at[2] - e.at[2]) < 25)) expect(closed.inside(far.x, far.z)).toBe(false);
    }
  });
});

const DIR = [process.env.WORLD ?? '', join(import.meta.dirname, '../../public/world-full')].find((d) => d.startsWith('/') && existsSync(join(d, 'far/facts.json')) && existsSync(join(d, 'motorway-lanes.json'))) ?? '';

describe.skipIf(!DIR)('in the world of the region (needs public/world-full, or WORLD=/folder)', () => {
  let found: { all: Slip[]; net: RoadNetwork };
  let world: { net: RoadNetwork };
  const region = regionDir(join(import.meta.dirname, '../..'));
  beforeAll(async () => {
    world = await readWorld(DIR, { ...far, ...heightgrid, RaisedGround, RoadNetwork, MotorwayNet });
    found = closures(world, region);
  }, 120_000);

  it('every exit that leads nowhere is closed, and none that goes on (else run tools/traffic/closed_exits.mjs again)', () => {
    const [need, have] = [new Set(found.all.filter((s) => s.state === 'closed').map((s) => s.id!)), new Set(LIST.map((c) => c.id))];
    expect({ open: [...need].filter((i) => !have.has(i)), closedForNothing: [...have].filter((i) => !need.has(i)) }).toEqual({ open: [], closedForNothing: [] });
  });

  it('the traffic of the motorway keeps out of every closed slip road that is one of its lines', () => {
    const file = JSON.parse(readFileSync(join(DIR, 'motorway-lanes.json'), 'utf8')) as NetFile;
    const after = withoutClosed(file, LIST);
    const shut = new Set(after.closed!.slice(file.closed?.length ?? 0).map(([l]) => l));
    const on = found.all.filter((s) => s.state === 'closed' && (s.place?.line ?? -1) >= 0);
    expect(on.length).toBeGreaterThan(20);
    expect(on.filter((s) => !shut.has(s.place!.line)).map((s) => s.id)).toEqual([]);
    expect(after.ways.filter((w) => shut.has(w[0]) || shut.has(w[3]))).toEqual([]);
    // and nothing that is open: every line that is shut lies on a slip road without a way on or without one that leads to it
    const open = found.all.filter((s) => s.goesOn).map((s) => world.net.segments[s.seg]!);
    const net = new MotorwayNet(file);
    const p = { x: 0, y: 0, z: 0 };
    const wrong = [...shut].filter((i) => { const l = net.lines[i]!; net.at(l, l.length / 2, 0, p); return open.some((s) => { const t = ((p.x - s.ax) * (s.bx - s.ax) + (p.z - s.az) * (s.bz - s.az)) / (s.len * s.len); return t > 0 && t < 1 && Math.hypot(s.ax + (s.bx - s.ax) * t - p.x, s.az + (s.bz - s.az) * t - p.z) < 2; }); });
    expect(wrong).toEqual([]);
  });

  it('no race leads through a closed one', () => {
    const { net } = found;
    const near = found.all.filter((s) => s.state === 'closed' && s.kind !== 'entry');
    const at = (x: number, z: number): boolean => near.some((s) => Math.hypot(s.x - x, s.z - z) < 1500);
    const wrong = (courses(net, region, at) as { id: string; points: { x: number; z: number }[] }[]).flatMap(({ id, points }) => near.filter((s) => drives(net, points, net.segments[s.seg], s)).map((s) => `${id}: ${s.id}`));
    expect(wrong).toEqual([]);
  }, 240_000);

  it('the way shown to the player never leads into one', () => {
    const closed = new Closure('x', closedStreets(LIST));
    const { net } = found;
    net.setClosed((s) => closed.closes(s));
    for (const c of LIST.filter((e) => e.kind !== 'entry').filter((_, k) => k % 6 === 0)) {
      const [from, to] = [beside(c, 0, -200), beside(c, 0, 40)];
      const way = net.route(from, to, { for: 'car' }).points;
      const through = way.some((p, i) => i > 0 && [0, 0.25, 0.5, 0.75].some((t) => { const q = way[i - 1]!; return Math.hypot(q.x + (p.x - q.x) * t - c.at[0], q.z + (p.z - q.z) * t - c.at[2]) < 1; }));
      expect(through, c.id).toBe(false);
    }
    net.setClosed(null);
  }, 240_000);
});

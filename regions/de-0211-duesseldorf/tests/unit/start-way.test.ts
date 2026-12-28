// The way of a new player from his parked car to the first race, on the real tiles of the old town.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { apart } from '../../../../src/core/coords';
import { buildContent } from '../../../../src/core/content';
import type { RoadLine, TileData } from '../../../../src/core/types';
import { COURSES } from '../../../../src/game/street/races/courses';
import { CycleWays } from '../../../../src/cyclists/ways';
import { KINDS } from '../../../../src/traffic/kinds';
import { CLOSED, Lanes } from '../../../../src/traffic/lanes';
import { TrafficSim, type Body, type Vehicle } from '../../../../src/traffic/sim';
import { RoadNetwork, makeBlocked } from '../../../../src/world/roads';
import { readContent } from '../../../../tests/unit/content-helper';
import { rng } from '../../../../tests/unit/helpers';

const WORLD = join(import.meta.dirname, '../../../../public/world-full/tiles');
const [X0, X1, Z0, Z1] = [-15, -11, -20, -15]; // tiles of 500 m round the old town
const ids = Array.from({ length: (X1 - X0 + 1) * (Z1 - Z0 + 1) }, (_, k) => `${X0 + (k % (X1 - X0 + 1))}_${Z0 + Math.floor(k / (X1 - X0 + 1))}`);
const there = ids.every((id) => existsSync(join(WORLD, id, 'data.json')));

describe.skipIf(!there)('from the first car to the first race (needs public/world-full: pnpm world:get --full)', () => {
  const tiles = there ? ids.map((id) => JSON.parse(readFileSync(join(WORLD, id, 'data.json'), 'utf8')) as TileData) : [];
  const net = new RoadNetwork(tiles.flatMap((t) => t.roads), makeBlocked(tiles));
  const c = buildContent(readContent());
  const car = c.place(c.config.vehicles[0]!.place);
  const start = COURSES.filter((r) => r.first).map((r) => ({ x: r.via[0]![0], z: r.via[0]![1] })).sort((a, b) => apart(car, a) - apart(car, b))[0]!;
  const way = net.route(car, start, { for: 'car' })!;
  /** The road under the way, every few metres. */
  const roads: RoadLine[] = [];
  for (let i = 0; i + 1 < (way?.points.length ?? 0); i++) {
    const [a, b] = [way.points[i]!, way.points[i + 1]!];
    const l = apart(a, b);
    if (l < 1) continue;
    const [ux, uz, mx, mz] = [(b.x - a.x) / l, (b.z - a.z) / l, (a.x + b.x) / 2, (a.z + b.z) / 2];
    const under = net.segments.filter((s) => {
      const [sx, sz] = [(s.bx - s.ax) / s.len, (s.bz - s.az) / s.len];
      const t = (mx - s.ax) * sx + (mz - s.az) * sz;
      return !s.road.tunnel && t > -0.5 && t < s.len + 0.5 && Math.abs(sx * ux + sz * uz) > 0.98 && Math.abs((mx - s.ax) * sz - (mz - s.az) * sx) < 0.5;
    });
    if (under[0]) roads.push(under[0].road);
  }

  it('uses ordinary streets only, wide enough, none for pedestrians or deliveries', () => {
    expect(way.length).toBeLessThan(900);
    expect(roads.length).toBeGreaterThan(10);
    for (const r of roads) {
      expect(['residential', 'tertiary', 'secondary', 'primary'], `${r.name} ${r.id}`).toContain(r.class);
      expect(['private', 'no', 'delivery', 'destination']).not.toContain(r.access);
      expect(r.width, `${r.name} ${r.id}`).toBeGreaterThan(4.5);
    }
  });

  it('nobody of the traffic, no cyclist either, drives into the street he begins in', () => {
    const lanes = new Lanes(net, { x0: X0 * 500, x1: (X1 + 1) * 500, z0: Z0 * 500, z1: (Z1 + 1) * 500 });
    const start = tiles.flatMap((t) => t.roads).filter((r) => ['Burgplatz', 'Mühlenstraße'].includes(r.name ?? '') && CLOSED.has(r.id)).map((r) => r.id);
    expect(new Set(start).size).toBeGreaterThan(3);
    expect(new CycleWays(net, { x0: X0 * 500, x1: (X1 + 1) * 500, z0: Z0 * 500, z1: (Z1 + 1) * 500 }).edges.filter((e) => start.includes(e.road.id))).toEqual([]);
    const sim = new TrafficSim(lanes, KINDS, () => 0, new Set(), rng(3));
    // he stands where the queue was, and sees what is near
    const me: Body = { x: -6545, z: -8441, heading: -1.26, halfLength: 2.3, halfWidth: 0.9, speed: 0 };
    const around = { x: me.x, z: me.z, budget: 20, people: [], bodies: [me], sees: (x: number, z: number) => Math.hypot(x - me.x, z - me.z) < 120 };
    sim.fill(around);
    /** The road a vehicle is on. */
    const on = (v: Vehicle): RoadLine => v.path.edges.reduce((m, e) => {
      const far = (q: typeof e): number => Math.hypot(v.x - q.ax - q.ux * Math.max(0, Math.min(q.len, (v.x - q.ax) * q.ux + (v.z - q.az) * q.uz)), v.z - q.az - q.uz * Math.max(0, Math.min(q.len, (v.x - q.ax) * q.ux + (v.z - q.az) * q.uz)));
      return far(e) < far(m) ? e : m;
    }).road;
    let [inside, waited, why] = [0, 0, ''];
    const streets = new Set(roads.map((r) => r.id));
    for (let i = 0; i < 600 * 20; i++) {
      sim.step(1 / 20, around);
      // Mühlenstraße west of Liefergasse, and Burgplatz
      inside = Math.max(inside, sim.vehicles.filter((v) => ['Mühlenstraße', 'Burgplatz'].includes(on(v).name ?? '') && v.x < -6470).length);
      for (const v of sim.vehicles) if (streets.has(on(v).id) && v.waited > waited) [waited, why] = [v.waited, `${v.reason} behind ${v.behind?.reason} at ${v.x.toFixed()},${v.z.toFixed()} ${on(v).name} t${(i / 20).toFixed()}`];
    }
    if (process.env.TELL) console.log({ inside, waited, why, vehicles: sim.vehicles.length });
    expect(sim.vehicles.length).toBeGreaterThan(5);
    expect(inside).toBe(0);
    expect(waited, why).toBeLessThan(60);
  });
});

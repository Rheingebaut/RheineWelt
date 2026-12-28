// The buses of the city's lines near the player: there soon, on a way that grows as roads are read, gone behind him.
// Runs on the small town; WORLD=<larger world> AT=x,z looks somewhere else.
import { describe, expect, it } from 'vitest';
import { BUS, Bus } from '../../src/traffic/bus';
import cityData from '@region/content/traffic/city-lines.json';
import { KINDS } from '../../src/traffic/kinds';
import { Lanes } from '../../src/traffic/lanes';
import { CityBuses } from '../../src/traffic/roam';
import { TrafficSim, type Surroundings } from '../../src/traffic/sim';
import { loadTown } from './town';

const town = loadTown();
const { bounds: b } = town.world.manifest;

function city(known: (x: number, z: number) => boolean, sees: Surroundings['sees'] = () => false) {
  const lanes = new Lanes(town.net, b);
  const sim = new TrafficSim(lanes, KINDS, town.standAt);
  const env: Surroundings = { x: 0, z: 0, budget: 0, people: [], bodies: [], sees };
  const buses = new CityBuses({
    lines: cityData.lines, lanes, tracks: [], known: (x, z) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && known(x, z), quiet: () => false,
    put: (way, from) => {
      const v = new Bus(BUS, way.path, way.service, from);
      v.place(0, town.standAt);
      if (sim.vehicles.some((k) => Math.hypot(k.x - v.x, k.z - v.z) < 30)) return null;
      sim.enter(v);
      return v;
    },
    onto: (bus, way) => {
      Object.assign(bus, { path: way.path, hint: 0 });
      const next = bus.s + bus.nose + 1;
      bus.service!.stops = way.service.stops.filter((q) => q.s > next);
    },
    place: (bus, way, stop) => {
      bus.path = way.path;
      bus.service!.stops = way.service.stops.filter((q) => q.s >= stop.s).map((q) => ({ ...q }));
      bus.jumpTo(stop.s - bus.nose, town.standAt);
      bus.staying = stop.stay;
      return true;
    },
    has: (bus) => sim.vehicles.includes(bus),
    leave: (bus) => sim.leave(bus),
  });
  const run = (seconds: number, each: () => void = () => {}, fresh = false): void => {
    for (let i = 0; i < seconds * 30; i++) {
      buses.update(1 / 30, env, fresh && !i);
      sim.step(1 / 30, env);
      each();
    }
  };
  return { sim, env, buses, run };
}
const [x, z] = (process.env.AT ?? '480,-900').split(',').map(Number) as [number, number];

describe('buses of the city near the player', () => {
  it('at once after a jump, and within 20 s when nothing may appear in the picture', () => {
    for (const fresh of [true, false]) {
      const c = city(() => true, (px, pz) => Math.hypot(px - x, pz - z) < 120);
      Object.assign(c.env, { x, z });
      c.run(fresh ? 0.1 : 20, () => {}, fresh);
      const far = c.sim.vehicles.map((v) => Math.hypot(v.x - x, v.z - z));
      expect(far.length).toBeGreaterThan(0);
      expect(far.length).toBeLessThanOrEqual(6);
      expect(Math.min(...far)).toBeLessThan(400);
    }
  });

  it('its way grows as roads are read, and the bus does not jump', () => {
    let reach = 260;
    const c = city((px, pz) => Math.hypot(px - x, pz - z) < reach);
    Object.assign(c.env, { x, z });
    const last = new Map<number, { x: number; z: number; path: unknown }>();
    let [grown, leap, went] = [0, 0, 0];
    c.run(200, () => {
      reach = Math.min(2000, reach + 0.1);
      for (const v of c.sim.vehicles) {
        const p = last.get(v.id);
        if (p) {
          const d = Math.hypot(v.x - p.x, v.z - p.z);
          leap = Math.max(leap, d - v.v / 30);
          went += d;
          if (p.path !== v.path) grown++;
        }
        last.set(v.id, { x: v.x, z: v.z, path: v.path });
      }
    }, true);
    expect(grown).toBeGreaterThan(0);
    expect(leap, 'metres in one step beside its speed').toBeLessThan(0.15);
    expect(went).toBeGreaterThan(300);
  });

  it('knows the stops ahead on its line, and stands at the one asked for as soon as the roads there are read', () => {
    let read = true;
    const c = city(() => read);
    Object.assign(c.env, { x, z });
    c.run(1, () => {}, true);
    const found = c.buses.runs.map(({ bus }) => ({ bus, ahead: c.buses.ahead(bus)! })).map((r) => ({ ...r, to: r.ahead.find((q) => Math.hypot(q.x - r.bus.x, q.z - r.bus.z) > 60 && q.x > b.x0 + 60 && q.x < b.x1 - 60 && q.z > b.z0 + 60 && q.z < b.z1 - 60) })).find((r) => r.to);
    expect(found, 'a bus with a stop farther on in the small town').toBeDefined();
    const { bus, ahead } = found!;
    const to = found!.to!;
    ahead.reduce((p, q) => (expect(q.s).toBeGreaterThan(p.s), expect(q.seconds).toBeGreaterThan(p.seconds), q));
    bus.carries = true;
    read = false;
    expect(c.buses.bring(bus, to), 'not read yet').toBe(false);
    read = true;
    expect(c.buses.bring(bus, to)).toBe(true);
    Object.assign(c.env, { x: to.x, z: to.z });
    const front = { x: 0, z: 0, y: null as number | null };
    bus.path.at(bus.s + bus.nose, front);
    expect(Math.hypot(front.x - to.x, front.z - to.z)).toBeLessThan(15);
    // its body lies along its way, not across it
    const back = { x: 0, z: 0, y: null as number | null };
    bus.path.at(bus.s - bus.base, back);
    bus.path.at(bus.s, front);
    expect(Math.cos(Math.atan2(back.x - front.x, back.z - front.z) - bus.heading)).toBeGreaterThan(0.99);
    expect(c.buses.ahead(bus)![0]?.name).toBe(ahead[ahead.indexOf(to) + 1]?.name);
    c.run(5);
    expect(bus.v).toBe(0);
    c.run(40);
    expect(c.sim.vehicles).toContain(bus);
    expect(bus.rolled).toBeGreaterThan(15);
  });

  it('is taken away when the player is far', () => {
    const c = city(() => true);
    Object.assign(c.env, { x, z });
    c.run(1, () => {}, true);
    expect(c.buses.runs.length).toBeGreaterThan(0);
    Object.assign(c.env, { x: x + 3000 });
    c.run(1);
    expect(c.buses.runs.length + c.sim.vehicles.length).toBe(0);
  });
});

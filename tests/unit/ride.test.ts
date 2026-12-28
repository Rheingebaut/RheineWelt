// Riding along as a passenger: in at a stop, on through the stops of the line, out at any of them.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import data from '@region/content/traffic/rails/lines.json';
import { RoadNetwork } from '../../src/world/roads';
import { Lanes } from '../../src/traffic/lanes';
import type { RailLine } from '../../src/traffic/rails/path';
import { FollowCamera } from '../../src/player/camera';
import { Carried } from '../../src/player/carried';
import type { Physics } from '../../src/player/physics';
import type { Player } from '../../src/player/player';
import type { MenuSpec } from '../../src/game/menu';
import { Rider, words, type RideWorld } from '../../src/traffic/rails/ride';
import type { Train } from '../../src/traffic/rails/train';
import { Seat } from '../../src/traffic/rails/ride/seat';
import { RailRuns } from '../../src/traffic/rails/runs';
import { samePlatform } from '../../src/world/stations/plan';
import { TrafficSim, type Surroundings } from '../../src/traffic/sim';

const DT = 1 / 30;
const LINES = data.lines as unknown as RailLine[];

/** A line alone in the world, the player beside the body `body` of its train at a stop. */
function waiting(ref: string, to: string, name: string, body: number) {
  const sim = new TrafficSim(new Lanes(new RoadNetwork([]), { x0: -9000, x1: 9000, z0: -9000, z1: 9000 }), [], () => 0, new Set(), () => 0.5);
  const line = LINES.find((l) => l.ref === ref && l.to === to)!;
  const world = { there: true };
  const runs = new RailRuns(sim, [line], () => world.there, () => 0.1);
  const at = runs.tracks[0]!.path.spot(line.stops.find((s) => s.name === name)!.s);
  const env: Surroundings = { x: at.x, z: at.z, budget: 0, people: [], bodies: [], sees: () => false };
  const seat = new Seat({ vehicles: () => runs.trains, ground: () => 40 });
  const step = (dt = DT): void => {
    const p = seat.place();
    if (p) [env.x, env.z] = [p.x, p.z];
    runs.update(dt, env);
    sim.step(dt, env);
  };
  const here = () => runs.trains.find((t) => t.staying > 5 && t.v === 0 && Math.hypot(t.x - at.x, t.z - at.z) < 90);
  for (let i = 0; i < 700 / DT && !here(); i++) step();
  const train = here()!;
  const b = train.boxes()[body]!;
  const me = { x: b.x + Math.cos(b.heading) * (b.halfWidth + 2), y: b.y!, z: b.z - Math.sin(b.heading) * (b.halfWidth + 2) };
  return { seat, step, train, me, line, world, runs, env };
}

/** Confirms the rows with these ids, one list after the other. */
function choose(...ids: string[]): (spec: MenuSpec) => boolean {
  return (spec) => {
    const id = ids.shift() ?? 'ride-on';
    spec.rows().find((r) => r.id === id)!.run();
    return true;
  };
}
const world = (runs: RailRuns, openList: (spec: MenuSpec) => boolean, more: Partial<RideWorld> = {}): RideWorld => ({
  vehicles: () => runs.trains, ground: () => 40, openList, closeList: () => {}, drive: () => null, bound: () => null,
  ahead: (v) => runs.ahead(v as Train), bring: (v, stop) => runs.forward(v as Train, stop), prepare: () => Promise.resolve(() => {}), ready: () => true, later: () => {}, ...more,
});

describe('a passenger', () => {
  it('rides the S-Bahn through every stop and gets out at the one he wants', () => {
    const { seat, step, train, me, line } = waiting('S6', 'Köln', 'Düsseldorf-Benrath', 1);
    const offer = seat.offer(me)!;
    expect(offer).toMatchObject({ train, body: 1 });
    seat.board(offer.train, offer.body);
    expect(seat.halt()).toMatchObject({ name: 'Düsseldorf-Benrath', here: true, last: false });
    const names = line.stops.map((s) => s.name);
    const seen: string[] = [];
    for (let i = 0; i < 900 / DT && !seat.mustLeave(); i++) {
      step();
      const h = seat.halt()!;
      if (h.here && seen[seen.length - 1] !== h.name) seen.push(h.name);
      if (train.v > 1) expect(seat.mayLeave()).toBe(false);
    }
    expect(seen).toEqual(names.slice(names.indexOf('Düsseldorf-Benrath')));
    expect(names, 'the whole line in the built area').toHaveLength(11);
    const out = seat.leave()!;
    expect(train.away(out.x, out.z)).toBeLessThan(2);
    expect(seat.train).toBeNull();
  });

  it('is let in from a few metres away and below, until the train leaves', () => {
    const { seat, step, train } = waiting('S6', 'Essen', 'Düsseldorf-Reisholz', 0);
    const at = (body: number, off: number, down: number) => {
      const b = train.boxes()[body]!;
      const d = b.halfWidth + off;
      return { x: b.x + Math.cos(b.heading) * d, y: b.y! - down, z: b.z - Math.sin(b.heading) * d };
    };
    train.boxes().forEach((_, body) => expect(seat.offer(at(body, 5.5, 3.5)), `coach ${body}`).toMatchObject({ train }));
    expect(seat.offer(at(1, 7, 0)), 'too far').toBeNull();
    while (train.staying > 0.1) step();
    expect(seat.offer(at(1, 2, 0)), 'in the last moment').toMatchObject({ train });
  });

  it('is let in from anywhere on the platform beside the train, however wide it is', () => {
    for (const [to, name] of [['Köln', 'Düsseldorf-Derendorf'], ['Köln', 'Düsseldorf-Garath'], ['Köln', 'Düsseldorf-Reisholz'], ['Essen', 'Düsseldorf-Benrath'], ['Essen', 'Düsseldorf Wehrhahn'], ['Essen', 'Düsseldorf-Reisholz']] as const) {
      const { seat, train } = waiting('S6', to, name, 0);
      let far = 0;
      train.boxes().forEach((b) => {
        const [s, c] = [Math.sin(b.heading), Math.cos(b.heading)];
        for (const side of [-1, 1]) for (let off = 0.8; off < 13; off += 0.4) {
          const d = side * (b.halfWidth + off);
          const at = { x: b.x + c * d, y: b.y! + 0.9, z: b.z - s * d };
          const first = side * (b.halfWidth + 0.8);
          if (!samePlatform(at.x, at.z, b.x + c * first, b.z - s * first)) continue;
          expect(seat.offer(at), `${to} ${name}, ${off.toFixed(1)} m beside it`).toMatchObject({ train });
          far = Math.max(far, off);
        }
      });
      expect(far, `${to} ${name}: a platform beside the train`).toBeGreaterThan(3);
    }
  });

  it('gets out where the platform is', () => {
    for (const [name, side] of [['Düsseldorf-Benrath', -1], ['Düsseldorf-Reisholz', 1]] as const) {
      const { seat, train, me } = waiting('S6', 'Köln', name, 1);
      seat.board(train, seat.offer(me)!.body);
      const p = seat.place()!;
      const out = seat.leave()!;
      const right = (out.x - p.x) * Math.cos(p.heading) - (out.z - p.z) * Math.sin(p.heading);
      expect(Math.sign(right), name).toBe(side);
    }
  });

  it('stays in his train where the ground is not loaded yet', () => {
    const { seat, step, train, me, world } = waiting('S6', 'Köln', 'Düsseldorf-Benrath', 1);
    seat.board(train, seat.offer(me)!.body);
    world.there = false;
    for (let i = 0; i < 60 / DT; i++) step();
    expect(train.v).toBeGreaterThan(5);
    expect(seat.mustLeave()).toBe(false);
  });

  it('sees his train stand still in the picture at full speed, however unevenly the pictures come', () => {
    const { step, train, me, runs } = waiting('S6', 'Köln', 'Düsseldorf-Benrath', 1);
    const free = { castRay: () => null, foliage: { clear: (_f: unknown, _d: unknown, want: number) => want } } as unknown as Physics;
    const cam = new FollowCamera(new THREE.PerspectiveCamera(), free, () => null);
    const along = new Carried();
    const walker = { curr: { ...me }, prev: { ...me }, heading: 0, setEnabled: () => {} };
    const player = { mover: null, mode: 'foot', cam, walker, carried: (turn: number) => void along.go(cam.camera, walker.curr, turn) } as unknown as Player;
    const rider = new Rider(player, { emit: () => {}, on: () => {} } as never, world(runs, choose()));
    rider.action('E')!.run();
    const figure = new THREE.Group();
    /** One picture as the game makes it: first the camera, then the traffic. */
    const picture = (dt: number): THREE.Vector3 => {
      rider.render(figure);
      cam.update({ ...walker.curr }, dt, null);
      along.set(cam.camera, walker.curr);
      step(dt);
      rider.after();
      const p = train.parts[rider.seat.body]!;
      return cam.camera.position.clone().sub(new THREE.Vector3(p.x, p.y, p.z)).applyAxisAngle(new THREE.Vector3(0, 1, 0), -p.heading);
    };
    let fastest = 0;
    let shift = 0;
    let guess = 0; // what it was as long as the camera guessed the next place from the last picture's time
    let last: { at: THREE.Vector3; dt: number } | null = null;
    for (let i = 0; i < 6000; i++) {
      const dt = [0.0167, 0.0167, 0.025, 0.0083, 0.0333][i % 5]!;
      const at = picture(dt);
      if (last && i > 200) {
        shift = Math.max(shift, at.distanceTo(last.at));
        guess = Math.max(guess, Math.abs(train.v * (dt - last.dt)));
      }
      last = { at, dt };
      fastest = Math.max(fastest, train.v);
    }
    expect(fastest).toBeGreaterThan(25);
    expect(guess).toBeGreaterThan(0.5);
    expect(shift).toBeLessThan(0.002);
  });

  it('chooses his stop, is there at once with the clock moved on, and gets out by himself while the train stands there', async () => {
    const { step, train, me, runs, line, env } = waiting('S6', 'Essen', 'Düsseldorf-Benrath', 1);
    const walker = { curr: { ...me }, prev: { ...me }, heading: 0, setEnabled: () => {}, place: (x: number, z: number, _h: number, y: number) => void (walker.curr = { x, y, z }), safe: null as unknown };
    const cam = { yaw: 0, pitch: 0, distance: 5, firstPerson: () => false };
    const player = { mover: null, mode: 'foot', cam, walker, carried: () => {} } as unknown as Player;
    let hours = 0;
    const black: boolean[] = [];
    const events = { emit: (name: string, e: { on: boolean }) => void (name === 'screen.black' && black.push(e.on)), on: () => {} } as never;
    const ahead = runs.ahead(train);
    const names = line.stops.map((s) => s.name);
    expect(ahead.map((q) => q.name)).toEqual(names.slice(names.indexOf('Düsseldorf-Benrath') + 1));
    ahead.reduce((a, b) => (expect(b.seconds).toBeGreaterThan(a.seconds + 20), b));
    const rider = new Rider(player, events, world(runs, choose('ride-stop-1'), { later: (h) => void (hours += h) }));
    rider.action('E')!.run();
    expect(player.mover).toBe(rider);
    while (train.v < 5) (rider.drive(DT), step(), rider.after());
    const to = runs.ahead(train).find((q) => q.name === ahead[1]!.name)!;
    expect(rider.action('E')!.hint).toContain(`vorspulen bis ${to.name}`);
    rider.action('E')!.run();
    expect(rider.action('E'), 'in the dark nothing can be done').toBeNull();
    for (let i = 0; i < 5 / DT && player.mover; i++) {
      await Promise.resolve();
      rider.drive(DT);
      Object.assign(env, { x: walker.curr.x, z: walker.curr.z });
      step();
      rider.after();
    }
    expect(player.mover, 'out at the stop he wanted').toBeNull();
    expect(black).toEqual([true, false]);
    expect(hours * 3600).toBeCloseTo(to.seconds, 0);
    expect(train.v).toBe(0);
    expect(train.staying).toBeGreaterThan(5);
    expect(train.away(walker.curr.x, walker.curr.z)).toBeLessThan(2);
    expect(Math.hypot(walker.curr.x - to.x, walker.curr.z - to.z)).toBeLessThan(60);
    // and it goes on from there as always
    for (let i = 0; i < 60 / DT && train.v < 10; i++) step();
    expect(train.v).toBeGreaterThan(9);
    expect(runs.ahead(train)[0]!.name).toBe(ahead[2]!.name);
  });

  it('is asked in a tram whether he rides along or drives, and it waits for his answer', () => {
    const { step, train, me, runs } = waiting('701', 'Benrath Betriebshof', 'Schloss Benrath', 1);
    const player = { mover: null, mode: 'foot', cam: {}, walker: { curr: me } } as unknown as Player;
    let list: MenuSpec | null = null;
    let driven = 0;
    const rider = new Rider(player, { emit: () => {}, on: () => {} } as never, world(runs, (s) => ((list = s), true), { drive: () => () => driven++ }));
    rider.action('E')!.run();
    expect(list!.rows().map((r) => r.label)).toEqual(['Mitfahren', 'Selbst fahren']);
    for (let i = 0; i < 60 / DT; i++) (rider.drive(DT), step());
    expect(train.v, 'a minute later').toBe(0);
    list!.rows()[1]!.run();
    expect(driven).toBe(1);
    list!.onClose!();
    for (let i = 0; i < 20 / DT; i++) (rider.drive(DT), step());
    expect(train.v).toBeGreaterThan(1);
  });

  it('gets into a tram along its whole length', () => {
    const { seat, train, me } = waiting('701', 'Benrath Betriebshof', 'Schloss Benrath', 1);
    expect(seat.offer(me)).toMatchObject({ train });
    const b = train.boxes()[0]!;
    expect(seat.offer({ x: b.x + Math.cos(b.heading) * 2.4, y: b.y!, z: b.z - Math.sin(b.heading) * 2.4 })).toMatchObject({ train, body: 0 });
    expect(seat.offer({ ...me, y: me.y - 5 }), 'not from the street under the bridge').toBeNull();
  });

  it('reads the line and the next stop', () => {
    expect(words('S6', 'Köln', { name: 'Garath', metres: 1240, here: false, last: false })).toBe('S6 Köln · Nächster Halt: Garath · 1,2 km');
    expect(words('S6', 'Köln', { name: 'Hellerhof', metres: 0, here: true, last: true })).toBe('S6 Köln · Endstation Hellerhof');
  });
});

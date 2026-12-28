// The main station round its passage (src/world/main-station/): one can walk from the hall to a platform and into a train.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Departure } from '../../src/traffic/rails/departures';
import { LENGTH } from '../../src/traffic/stock/parts';
import { rowOf, rows, trackOf } from '../../src/world/main-station/boards';
import { buildBelow, buildLight, buildPlatforms, buildRoofs, buildSteps } from '../../src/world/main-station/build';
import { across, blocked, DATA, FLIGHTS, floorAt, FRONTS, hallRoom, isParked, LIFTS, LOOSE, LOOSE_SIZE, PARKED, PASSAGE, people, PILLAR, PILLARS, PLATFORMS, railAt, ROOF, SIZE, solids, takenBelow, THINGS, tracksOf } from '../../src/world/main-station/plan';
import { rounded } from '../../src/world/main-station/walkers';
import { localOf, worldOf } from '../../src/world/underground/plan';
import lines from '@region/content/traffic/rails/lines.json';

const TRACKS = ['4', '5', '6', '7', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'];

describe('main station', () => {
  it('has eight platforms with sixteen tracks, two flights and five pillars each', () => {
    expect(PLATFORMS.flatMap((p) => tracksOf(p).map((k) => k.name)).sort((a, b) => Number(a) - Number(b))).toEqual(TRACKS);
    for (const p of PLATFORMS) {
      expect(FLIGHTS.filter((f) => f.p === p).map((f) => f.way).sort(), p.tracks).toEqual([-1, 1]);
      expect(PILLARS.filter((q) => q.p === p).length, p.tracks).toBe(5);
    }
  });

  it('has flights that rise evenly from the passage to the platform', () => {
    for (const f of FLIGHTS) {
      expect(f.low).toBe(PASSAGE.floor);
      const [rise, run] = [(f.high - f.low) / f.n, Math.abs(f.to - f.from) / f.n];
      expect(rise, f.p.tracks).toBeGreaterThan(0.14);
      expect(rise, f.p.tracks).toBeLessThan(0.18);
      expect(run, f.p.tracks).toBeCloseTo(0.3, 1);
      const e = across(f.p, f.to)!;
      expect(f.t0, f.p.tracks).toBeGreaterThan(e[0]);
      expect(f.t1, f.p.tracks).toBeLessThan(e[1]);
    }
  });

  it('keeps the head of every stair free, and a way past everything on the platforms', () => {
    for (const f of FLIGHTS) for (const t of [f.t0 + 0.4, f.t1 - 0.4]) for (const d of [0.3, 1, 2]) {
      const u = f.to + f.way * d;
      expect(PILLARS.some((q) => q.p === f.p && Math.abs(q.t - t) < PILLAR / 2 + 0.3 && Math.abs(q.u - u) < PILLAR / 2 + 0.3), `${f.p.tracks} ${d}`).toBe(false);
      expect(THINGS.some((o) => o.p === f.p && SIZE[o.kind] && Math.abs(o.t - t) < SIZE[o.kind]![0] + 0.3 && Math.abs(o.u - u) < SIZE[o.kind]![1] + 0.3), `${f.p.tracks} ${d}`).toBe(false);
    }
    for (const p of PLATFORMS) for (let u = -56; u < 83; u += 0.5) {
      const e = across(p, u)!;
      // behind the white line, a person wide: on both sides, beside a stair at least on one
      const free = [-1, 1].filter((side) => !blocked(p, (side > 0 ? e[1] : e[0]) - side * 0.75, u)).length;
      expect(free, `${p.tracks} at ${u}`).toBeGreaterThanOrEqual(Math.abs(u) < 27 ? 1 : 2);
    }
  });

  it('hangs the letters of the sections clear of the signs with the name', () => {
    for (const a of THINGS.filter((o) => o.kind === 'letter')) for (const b of THINGS) {
      if (b.p === a.p && b.kind === 'name') expect(Math.abs(a.u - b.u), `${a.p.tracks} at ${a.u}`).toBeGreaterThan(2.2 + 0.31 + 0.8);
    }
  });

  it('has slanting bands on the floor of the hall, inside its walls', () => {
    const [p, h] = [buildBelow().getAttribute('position'), hallRoom()!];
    const flat = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]).filter(([t, y]) => Math.abs(y! - PASSAGE.floor - 0.012) < 1e-3 && t! >= h[0]! - 0.01);
    expect(flat.length).toBeGreaterThan(60);
    for (const [t, , u] of flat) expect(t! < h[1]! + 0.01 && u! > h[2]! - 0.01 && u! < h[3]! + 0.01).toBe(true);
  });

  it('has a way for everybody who walks through hall and passage', () => {
    const h = hallRoom()!;
    for (const o of LOOSE) {
      const [a, b] = LOOSE_SIZE[o.kind](o.n);
      const [ht, hu] = o.turn % 2 ? [b, a] : [a, b];
      expect(o.t - ht >= h[0]! && o.t + ht <= h[1]! && o.u - hu >= h[2]! && o.u + hu <= h[3]!, o.kind).toBe(true);
    }
    for (const w of DATA.walkers) {
      const long = w.line.reduce((n, [t, u], i) => n + Math.hypot(w.line[(i + 1) % w.line.length]![0] - t, w.line[(i + 1) % w.line.length]![1] - u), 0);
      for (let at = 0; at < long; at += 0.4) {
        const [t, u] = rounded(w.line, at);
        expect(PASSAGE.foyers.some((f) => t > f[0]! - 0.01 && t < f[1]! + 0.01 && u > f[2]! + 0.4 && u < f[3]! - 0.4), `${w.look} at ${t.toFixed(1)}, ${u.toFixed(1)}`).toBe(true);
        expect(takenBelow(t, u, 0.4), `${w.look} at ${t.toFixed(1)}, ${u.toFixed(1)}`).toBe(false);
        for (const f of PASSAGE.stairs) if (f.axis === 't' && f.high === PASSAGE.floor) expect(t > Math.min(f.a, f.b) - 0.3 && t < Math.max(f.a, f.b) + 0.3 && u > f.m0 - 0.3 && u < f.m1 + 0.3).toBe(false);
      }
    }
  });

  it('stands clear of every train, under roofs that are high enough', () => {
    for (const l of lines.lines) {
      if (l.kind !== 'sbahn') continue;
      const stop = l.stops.find((s) => s.name === DATA.railway);
      expect(stop, `${l.ref} ${l.to}`).toBeDefined();
      for (let i = 0; i < l.line.length; i += 3) {
        const [t, u] = localOf(PASSAGE, l.line[i]!, l.line[i + 2]!);
        if (Math.abs(t) > 90 || u < -56 || u > 83) continue;
        expect(ROOF.soffit - l.line[i + 1]!).toBeGreaterThan(5.8);
        for (const q of PARKED.flatMap((s) => s.parts)) expect(Math.abs(localOf(PASSAGE, q.x, q.z)[0] - t), `${l.ref} beside a parked train`).toBeGreaterThan(3.2);
        for (const b of solids()) {
          if (b.y0 > l.line[i + 1]! + 4 || b.y1 < l.line[i + 1]! + 0.3 || PARKED.some((s) => s.parts.some((q) => q.x === b.x && q.z === b.z))) continue;
          const [bt, bu] = localOf(PASSAGE, b.x, b.z);
          expect(Math.abs(bt - t) > b.hx + 1.5 || Math.abs(bu - u) > b.hz + 0.2, `${l.ref} at ${u.toFixed(0)}`).toBe(true);
        }
      }
    }
  });

  it('has its parked trains on their tracks, beside the platform and as long as it', () => {
    expect(PARKED.length).toBe(DATA.parked.length);
    PARKED.forEach((s, n) => {
      const q = DATA.parked[n]!;
      const p = PLATFORMS.find((o) => tracksOf(o).some((k) => k.name === q.track))!;
      const { side } = tracksOf(p).find((k) => k.name === q.track)!;
      s.parts.forEach((b, i) => {
        const [t, u] = localOf(PASSAGE, b.x, b.z);
        expect(Math.abs(t - railAt(p, side, u)!), `${q.track} ${i}`).toBeLessThan(0.3);
        expect(floorAt(p, t, u) - b.y).toBeCloseTo(p.height, 1);
        const next = s.parts[i + 1];
        if (next) expect(Math.hypot(next.x - b.x, next.z - b.z)).toBeCloseTo((LENGTH[b.id] + LENGTH[next.id]) / 2, 0);
      });
    });
  });

  it('has shops that leave the passage open, and nobody stands in anything', () => {
    for (const f of FRONTS) expect(f.t1 - f.t0).toBeGreaterThan(4);
    const boxes = solids();
    for (const where of ['up', 'down'] as const) {
      const all = people(where);
      expect(all.length).toBeGreaterThan(20);
      for (const o of all) {
        if (o.sits) continue;
        const hit = boxes.find((b) => {
          const [dx, dz] = [o.x - b.x, o.z - b.z];
          const [c, s] = [Math.cos(b.rotation), Math.sin(b.rotation)];
          return o.y < b.y1 && o.y + 1.7 > b.y0 && Math.abs(dx * c - dz * s) < b.hx + 0.1 && Math.abs(dx * s + dz * c) < b.hz + 0.1;
        });
        expect(hit, `${where} ${localOf(PASSAGE, o.x, o.z).map((v) => v.toFixed(1))}`).toBeUndefined();
      }
    }
    expect(hallRoom()![4]! - PASSAGE.floor).toBeGreaterThan(10);
    expect(LIFTS.length).toBe(8);
  });

  it('puts the trains of the game on the boards of their tracks, the others by the timetable', () => {
    const at = (track: string, ref: string, to: string, seconds: number): Departure => {
      const p = PLATFORMS.find((o) => tracksOf(o).some((k) => k.name === track))!;
      const { side } = tracksOf(p).find((k) => k.name === track)!;
      return { ref, to, ...worldOf(PASSAGE, railAt(p, side, 10)!, 10), y: 41.8, seconds };
    };
    const live = [at('11', 'S6', 'Köln', 12), at('16', 'RE1', 'Aachen', 170)];
    expect(live.map(trackOf)).toEqual(['11', '16']);
    const all = rows(live, 23 * 60 + 50, 9);
    expect(all.length).toBe(9);
    expect(all[0]).toMatchObject({ when: 'jetzt', ref: 'S6', track: '11' });
    expect(all[1]).toMatchObject({ when: '3 min', ref: 'RE1', track: '16' });
    for (const r of all.slice(2)) expect(r.when).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    for (const t of TRACKS) {
      const r = rowOf(t, live, 600);
      if (isParked(t)) expect(r).toBeNull();
      else expect(r?.track).toBe(t);
    }
    expect(rowOf('11', live, 600)!.when).toBe('jetzt');
  });

  let shapes: [string, { getAttribute(n: string): { array: ArrayLike<number>; count: number } }][];
  beforeAll(() => {
    shapes = [['roofs', buildRoofs()], ['platforms', buildPlatforms()], ['steps', buildSteps().geometry], ['light', buildLight()]] as never;
  });
  it('is sound, and small enough to draw', () => {
    for (const [name, g] of shapes) {
      const p = g.getAttribute('position');
      let [low, high] = [Infinity, -Infinity];
      for (let i = 0; i < p.array.length; i++) {
        expect(Number.isFinite(p.array[i]), name).toBe(true);
        if (i % 3 === 1) [low, high] = [Math.min(low, p.array[i]!), Math.max(high, p.array[i]!)];
      }
      expect(low, name).toBeGreaterThan(PASSAGE.floor - 0.6);
      expect(high, name).toBeLessThan(ROOF.ridge + 0.5);
      console.log(`${name}: ${(p.count / 3) | 0} triangles`);
      expect(p.count / 3, name).toBeLessThan(60000);
    }
  });
});

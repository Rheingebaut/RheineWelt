// Benrath station (switch `stationBenrath`): nothing of the canopies stands in the edge of a platform, in a stair or in a lift.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { coversOf, floorOf } from '../../src/world/stations/benrath/floor';
import { guides } from '../../src/world/stations/benrath/guide';
import { ticketMachineAt, ticketMachines } from '../../src/world/stations/benrath/machines';
import { columns, fitOf, goneRoofs, seatsOf, solidFit, wing } from '../../src/world/stations/benrath/plan';
import { TODAY } from '../../src/world/stations/ways';
import { solids, STATIONS, topAt, type Platform } from '../../src/world/stations/plan';

const platforms = STATIONS.find((s) => s.name === 'Düsseldorf-Benrath')!.platforms;
const inHole = (p: Platform, t: number, u: number, room: number): boolean => p.holes.some((h) => {
  const [ts, us] = [0, 1].map((k) => h.filter((_, i) => i % 2 === k)) as [number[], number[]];
  return t > Math.min(...ts) - room && t < Math.max(...ts) + room && u > Math.min(...us) - room && u < Math.max(...us) + room;
});

describe('Benrath station', () => {
  beforeEach(() => setSwitch('stationBenrath', true));
  afterEach(() => setSwitch('stationBenrath', false));

  it('is there with the switch only', () => {
    expect(platforms.every((p) => fitOf(p))).toBe(true);
    expect(STATIONS.flatMap((s) => s.platforms).filter((p) => fitOf(p))).toHaveLength(2);
    const on = solids(platforms[0]!);
    setSwitch('stationBenrath', false);
    expect(platforms.some((p) => fitOf(p))).toBe(false);
    expect(goneRoofs()).toEqual([]);
    expect(solids(platforms[0]!).posts.length).toBeLessThan(on.posts.length);
  });

  it('columns stand clear of stairs, lifts and the edge', () => {
    for (const p of platforms) for (const [t, u] of columns(fitOf(p)!)) {
      expect(inHole(p, t, u, 0.2), `${p.tracks} at ${t}`).toBe(false);
      for (const { line } of p.edges) {
        const i = Array.from({ length: line.length / 2 }, (_, k) => k).reduce((a, b) => (Math.abs(line[b * 2]! - t) < Math.abs(line[a * 2]! - t) ? b : a));
        expect(Math.abs(line[i * 2 + 1]! - u), `${p.tracks} at ${t}`).toBeGreaterThan(1.7);
      }
    }
  });

  it('the roof ends over the platform and leaves room to walk', () => {
    for (const p of platforms) {
      const f = fitOf(p)!;
      for (const [t, y, u] of solidFit(p, f).roof.flat()) {
        expect(y - topAt(p, t)).toBeGreaterThan(3.3);
        const at = p.edges.map(({ line }) => line[2 * Math.round(line.findIndex((v, i) => i % 2 === 0 && v >= t) / 2) + 1]!);
        expect(u, `${p.tracks} at ${t}`).toBeGreaterThan(Math.min(...at) - 0.35);
        expect(u, `${p.tracks} at ${t}`).toBeLessThan(Math.max(...at) + 0.35);
      }
      expect(wing(f, f.frames[0]![0]!).half).toBeGreaterThan(3);
    }
  });

  it('the floor looks up everywhere, lies on the platform and costs little', () => {
    for (const p of platforms) {
      const pieces = floorOf(p, fitOf(p)!);
      expect(pieces.map((q) => q.kind)).toEqual(expect.arrayContaining(['platform_slabs', 'platform_asphalt', 'platform_kerb', 'platform_patch', 'mark_line', 'guide_ribs', 'guide_studs']));
      expect(pieces.some((q) => q.kind === 'mark_area')).toBe(p.tracks === '1;2');
      let n = 0;
      for (const { kind, geometry } of pieces) {
        const [P, I] = [geometry.getAttribute('position'), geometry.index!];
        n += I.count / 3;
        for (let k = 0; k < I.count; k += 3) {
          const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
          const up = (P.getZ(b) - P.getZ(a)) * (P.getX(c) - P.getX(a)) - (P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a));
          expect(up, `${p.tracks} ${kind}`).toBeGreaterThan(-1e-6);
        }
        for (let i = 0; i < P.count; i++) expect(Math.abs(P.getY(i) + p.y[0]! - topAt(p, -P.getZ(i)))).toBeLessThan(kind === 'platform_asphalt' ? 2 : 0.03);
      }
      expect(n).toBeLessThan(4000);
      for (const [t, u] of coversOf(p, fitOf(p)!)) expect(inHole(p, t, u, 0.5), `${p.tracks} at ${t}`).toBe(false);
    }
  });

  it('seats stand clear of stairs, columns, each other and the strips for the blind', () => {
    for (const p of platforms) {
      const f = fitOf(p)!;
      const places = seatsOf(p, f).map(({ model, t, u, turn }) => {
        // the middle of what it covers; both kinds lie along the platform
        const row = model === 'seatrow';
        return { t: t + (row ? Math.cos(turn) * 0.28 : 0), u: u - (row ? Math.sin(turn) * 0.28 : 0), long: row ? 1.12 : 1, deep: row ? 0.26 : 0.6 };
      });
      expect(places.length).toBeGreaterThan(10);
      const guide = floorOf(p, f).filter((q) => q.kind.startsWith('guide')).map((q) => q.geometry.getAttribute('position'));
      places.forEach((a, i) => {
        const name = `${p.tracks} at ${a.t.toFixed(1)}`;
        expect(inHole(p, a.t, a.u, 0.9), name).toBe(false);
        for (const [t, u] of columns(f)) expect(Math.abs(t - a.t) > a.long + 0.1 || Math.abs(u - a.u) > a.deep + 0.1, `${name}: column`).toBe(true);
        for (const b of places.slice(i + 1)) expect(Math.abs(b.t - a.t) > a.long + b.long - 0.01 || Math.abs(b.u - a.u) > a.deep + b.deep - 0.05, `${name}: seat at ${b.t}`).toBe(true);
        for (const P of guide) for (let k = 0; k < P.count; k++) {
          expect(Math.abs(-P.getZ(k) - a.t) > a.long || Math.abs(P.getX(k) - a.u) > a.deep + 0.2, `${name}: strip`).toBe(true);
        }
      });
    }
  });

  it('a stick finds one unbroken way from the forecourt and from the green entrance to every stair, lift and machine', () => {
    const way = TODAY[0]!;
    const { strips, fields } = guides(way);
    // in which field a point lies, with some centimetres to spare
    const inField = ([x, z]: readonly [number, number], y: number): number => fields.findIndex((f) => {
      const [dx, dz] = [x - f.at[0], z - f.at[1]];
      return Math.abs(f.y - y) < 0.2 && Math.abs(dx * f.d[0] + dz * f.d[1]) < f.long / 2 + 0.05 && Math.abs(dz * f.d[0] - dx * f.d[1]) < f.wide / 2 + 0.05;
    });
    const joined = fields.map((_, i) => i);
    const root = (i: number): number => (joined[i] === i ? i : root(joined[i]!));
    const join = (a: number, b: number): void => void (joined[root(a)] = root(b));
    for (const { a, b, y } of strips) {
      const [i, j] = [inField(a, y), inField(b, y)];
      expect([i, j], `${a} to ${b}`).not.toContain(-1);
      join(i, j);
    }
    // a stair leads on from its foot to its head; the green one has two flights, the ones to the platforms end where floor.ts goes on
    const near = (x: number, z: number): number => {
      const d = fields.map((f) => Math.hypot(f.at[0] - x, f.at[1] - z));
      return d.indexOf(Math.min(...d));
    };
    const at = way.stairs;
    join(near(at[0]![2]!, at[0]![3]!), near(at[2]![0]!, at[2]![1]!));
    for (const k of [4, 5]) join(near(at[k]![0]!, at[k]![1]!), near(at[k]![2]!, at[k]![3]!));
    // two shorter fields lie outside the doors: the threshold is between them and the next
    for (const z of [-1001.85, -994.65]) join(near(648.05, z), near(650.17, z));
    expect(new Set(joined.map((_, i) => root(i))).size).toBe(1);
    for (const m of ticketMachines()) expect(inField([m.stand.x, m.stand.z], m.y)).toBeGreaterThan(-1);
  });

  it('the game finds the ticket machines where they stand', () => {
    const all = ticketMachines();
    expect(all).toHaveLength(2);
    for (const m of all) {
      expect(ticketMachineAt(m.stand)?.id).toBe(m.id);
      // in front of it, looking at it
      const a = (m.stand.compass * Math.PI) / 180;
      const [dx, dz] = [m.x - m.stand.x, m.z - m.stand.z];
      expect((dx * Math.sin(a) - dz * Math.cos(a)) / Math.hypot(dx, dz)).toBeCloseTo(1, 5);
      expect(Math.hypot(dx, dz)).toBeGreaterThan(0.72 + 0.4);
    }
    expect(ticketMachineAt({ x: all[0]!.x - 6, y: all[0]!.y, z: all[0]!.z })).toBeNull();
    setSwitch('stationBenrath', false);
    expect(ticketMachines()).toEqual([]);
  });
});

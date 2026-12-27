// Benrath station (switch `stationBenrath`): nothing of the canopies stands in the edge of a platform, in a stair or in a lift.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { columns, fitOf, goneRoofs, solidFit, wing } from '../../src/world/stations/benrath/plan';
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
});

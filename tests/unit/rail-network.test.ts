// The whole rail network of region 0211: every train comes from outside the world or turns, stops beside a platform,
// and trains of different lines get along on shared track.
import { describe, expect, it } from 'vitest';
import lineData from '@region/content/traffic/rails/lines.json';
import stationData from '@region/content/traffic/rails/stations.json';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';
import { sharedPlaces } from '../../src/traffic/rails/shared';
import { PARKED } from '../../src/world/main-station/plan';

const sbahn = (lineData.lines as RailLine[]).filter((l) => l.kind === 'sbahn');

describe('the railway lines of the town', () => {
  it('carries every S-Bahn line but the one to the airport, in both directions', () => {
    for (const ref of ['S1', 'S6', 'S8', 'S28', 'S68', 'RE1', 'RE3', 'RE5', 'RE10']) {
      const both = sbahn.filter((l) => l.ref === ref);
      expect(both, ref).toHaveLength(2);
      expect(both.every((l) => !!l.more === !['S6', 'RE1'].includes(ref)), ref).toBe(true);
    }
  });

  it('has a platform beside every stop', () => {
    const corners = new Map<string, { x: number; z: number }[]>();
    for (const s of stationData.stations) {
      corners.set(s.name, s.platforms.flatMap(({ x, z, dx, dz, ring }) => {
        // the outline is in metres along the platform and to the right of its middle line
        const v = (ring as unknown[]).flat(3) as number[];
        return v.flatMap((t, i) => (i % 2 ? [] : [{ x: x + dx * t - dz * v[i + 1]!, z: z + dz * t + dx * v[i + 1]! }]));
      }));
    }
    const far: string[] = [];
    for (const l of sbahn) {
      const path = new RailPath(l);
      for (const stop of l.stops) {
        const p = path.spot(stop.s);
        const d = Math.min(Infinity, ...(corners.get(stop.name) ?? []).map((c) => Math.hypot(c.x - p.x, c.z - p.z)));
        if (d > 60) far.push(`${l.ref} ${l.to}: ${stop.name} (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) ${d.toFixed(0)} m`);
      }
    }
    expect(far).toEqual([]);
  });

  it('runs no train through one that only stands at the main station', () => {
    const paths = sbahn.map((l) => new RailPath(l));
    const hit = new Set<string>();
    for (const t of PARKED) for (const part of t.parts) for (const path of paths) {
      for (let i = 1; i < path.points.length; i++) {
        const [a, b] = [path.points[i - 1]!, path.points[i]!];
        const u = Math.max(0, Math.min(1, ((part.x - a.x) * (b.x - a.x) + (part.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2)));
        if (Math.hypot(part.x - a.x - (b.x - a.x) * u, part.z - a.z - (b.z - a.z) * u) < 2.5) hit.add(`${path.line.ref} ${path.line.to} at (${part.x.toFixed(0)}, ${part.z.toFixed(0)})`);
      }
    }
    expect([...hit]).toEqual([]);
  });

  it('works out the shared places of all tracks in a moment', () => {
    const t = performance.now();
    const sides = sharedPlaces((lineData.lines as RailLine[]).map((l) => new RailPath(l)));
    expect(sides.size).toBe(lineData.lines.length);
    expect(performance.now() - t).toBeLessThan(5000);
  });
});

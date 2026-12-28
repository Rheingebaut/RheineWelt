// The plain ways to the platforms (switch `railNetwork`): every stop without a way of its own has one, and one can walk it.
import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../../src/player/physics';
import { setSwitch } from '../../src/core/switches';
import lines from '@region/content/traffic/rails/lines.json';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';

setSwitch('railNetwork', true);
const { ACCESS, WAYS } = await import('../../src/world/stations/ways');
const { buildWay } = await import('../../src/world/stations/build-ways');
const { walkWays, WORLD } = await import('./walk-ways');

beforeAll(async () => {
  await initPhysics();
});

describe('the steps and footbridges to the platforms', () => {
  it('lead to every stop that has no way in otherwise, with an even rise', () => {
    const stations = new Set(ACCESS.map((w) => w.station));
    expect(stations.size).toBe(10);
    for (const w of ACCESS) {
      expect(WAYS).toContain(w);
      for (const [, , , , , a, b, n] of w.stairs) expect(Math.abs(b! - a!) / n!, w.station).toBeLessThan(0.19);
      expect(buildWay(w).body.getAttribute('position').count / 3, w.station).toBeLessThan(6000);
    }
  });

  it('keep clear of every train: beside its track, or high above it', () => {
    const near: string[] = [];
    for (const l of lines.lines as RailLine[]) {
      const path = new RailPath(l);
      for (let s = 0; s < path.length; s += 1) {
        const p = path.spot(s);
        for (const w of ACCESS) {
          if (Math.abs(w.x - p.x) > 90 || Math.abs(w.z - p.z) > 90) continue;
          for (const q of w.parts) {
            const n = q.ring.length / 2;
            const under = q.u ? Math.min(...q.u) : Math.min(...q.f);
            if (under > p.y! + 4.5 || Math.max(...q.f) < p.y!) continue;
            for (let i = 0; i < n; i++) {
              const [ax, az, bx, bz] = [q.ring[i * 2]!, q.ring[i * 2 + 1]!, q.ring[((i + 1) % n) * 2]!, q.ring[((i + 1) % n) * 2 + 1]!];
              const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
              if (Math.hypot(p.x - ax - (bx - ax) * t, p.z - az - (bz - az) * t) < 1.5) near.push(`${w.station} ${w.name}: ${l.ref} at (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`);
            }
          }
        }
      }
    }
    expect([...new Set(near.map((v) => v.split(' at ')[0]))]).toEqual([]);
  });

  it.runIf(existsSync(`${WORLD}/manifest.json`))('can be walked from the street to the platform', () => {
    expect(walkWays(ACCESS)).toEqual([]);
  }, 300_000);
});

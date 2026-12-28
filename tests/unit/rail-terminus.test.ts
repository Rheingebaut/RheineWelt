// The regional lines that end at the main station: their trains stand there, change ends and go back.
import { describe, expect, it } from 'vitest';
import lineData from '@region/content/traffic/rails/lines.json';
import { Lanes } from '../../src/traffic/lanes';
import type { RailLine } from '../../src/traffic/rails/path';
import { RailRuns } from '../../src/traffic/rails/runs';
import type { Train } from '../../src/traffic/rails/train';
import { boxDistance, TrafficSim, type Surroundings } from '../../src/traffic/sim';

const lines = (lineData.lines as RailLine[]).filter((l) => l.kind === 'sbahn');
const empty = { segments: [], nodes: [] } as unknown as ConstructorParameters<typeof Lanes>[0];

describe('the lines that end at the main station', () => {
  for (const ref of ['RE3', 'RE10']) {
    it(`${ref}: comes in, changes ends where it stands and goes back, among all the other trains`, () => {
      const sim = new TrafficSim(new Lanes(empty, { x0: -9e4, x1: 9e4, z0: -9e4, z1: 9e4 }), [], () => 0, new Set(), () => 0.5);
      const runs = new RailRuns(sim, lines, () => true, () => 0.5);
      const [into, out] = [runs.tracks.find((k) => k.line.ref === ref && k.line.turns)!, runs.tracks.find((k) => k.line.ref === ref && k.line.fed)!];
      expect(into.other).toBe(out);
      expect(out.runs).toEqual([]);
      const p = into.path.spot(into.path.length - 30);
      const env: Surroundings = { x: p.x + 14, z: p.z + 14, budget: 0, people: [], bodies: [], sees: (a, b) => Math.hypot(a - p.x, b - p.z) < 300 };
      let turned = 0;
      let jump = 0;
      let queue = 0;
      const stood = new Map<Train, number>();
      let last: Train[] = [];
      for (let i = 0; i < 45 * 60 * 10; i++) {
        runs.update(0.1, env, false, i === 0);
        sim.step(0.1, env);
        const now = runs.trains;
        for (const old of last) {
          if (now.includes(old) || runs.trackOf(old) || old.line.ref !== ref || !old.line.turns) continue;
          const next = now.find((t) => !last.includes(t) && t.line.ref === ref && t.line.fed);
          if (!next) continue;
          turned++;
          jump = Math.max(jump, ...old.boxes().map((b) => Math.min(...next.boxes().map((c) => boxDistance(b, c.x, c.z)))));
        }
        for (const t of now) {
          stood.set(t, t.v === 0 && t.staying <= 0 ? (stood.get(t) ?? 0) + 0.1 : 0);
          if (Math.hypot(t.x - p.x, t.z - p.z) < 1500) queue = Math.max(queue, stood.get(t)!);
        }
        last = [...now];
      }
      expect(turned).toBeGreaterThanOrEqual(2);
      expect(jump).toBeLessThan(2);
      expect(queue).toBeLessThan(120);
    });
  }
});

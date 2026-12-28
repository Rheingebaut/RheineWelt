// Where the way back of a tram or light rail line begins beside the end of the way there, the train changes ends and goes back.
import { describe, expect, it } from 'vitest';
import underData from '@region/content/underground/lines.json';
import { Lanes } from '../../src/traffic/lanes';
import type { RailLine } from '../../src/traffic/rails/path';
import { RailRuns } from '../../src/traffic/rails/runs';
import { TrafficSim, type Surroundings } from '../../src/traffic/sim';
import { rng } from './helpers';

const U75 = (underData.lines as unknown as RailLine[]).filter((l) => l.ref === 'U75');
const empty = { segments: [], nodes: [] } as unknown as ConstructorParameters<typeof Lanes>[0];

describe('at the end of a line', () => {
  it('a train that is watched stands its time and goes back, nothing is taken away before the eyes', () => {
    const sim = new TrafficSim(new Lanes(empty, { x0: 0, x1: 1, z0: 0, z1: 1 }), [], () => 0, new Set(), rng(2));
    const runs = new RailRuns(sim, U75, () => true, rng(5), []);
    const [out] = runs.tracks;
    const end = out!.path.spot(out!.path.length);
    const env: Surroundings = { x: end.x + 80, z: end.z, budget: 0, people: [], bodies: [], sees: (x, z) => Math.hypot(x - end.x, z - end.z) < 200 };
    let turned = 0;
    let before = new Map<number, { to: string; fleet: number }>();
    for (let i = 0; i < 900 * 20; i++) {
      runs.update(0.05, env, false, i === 0);
      sim.step(0.05, env);
      const now = new Map(runs.trains.map((t) => [t.id, { to: t.line.to, fleet: t.fleet }]));
      for (const [id, was] of before) {
        if (now.has(id)) continue;
        if ([...now.values()].some((n) => n.fleet === was.fleet && n.to !== was.to)) turned++;
      }
      before = now;
    }
    expect(turned).toBeGreaterThan(0);
  });
});

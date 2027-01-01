import { describe, expect, it } from 'vitest';
import { withoutDecks } from '../../src/world/barriers/over-water';
import type { BarrierFile, BarrierRun } from '../../src/world/barriers/plan';

const bridge = { line: [0, 25, 50, 25], width: 3, bridge: true };
const canal = [{ id: 'w', kind: 'water', rings: [[10, 0, 40, 0, 40, 50, 10, 50]] }];
const run = (id: string, line: number[], from = 'map'): BarrierRun => ({ t: 'rail', h: 1.4, from, why: 'map', id, line }) as BarrierRun;
const file = (...runs: BarrierRun[]): BarrierFile => ({ version: 1, runs, pieces: [], hedges: [] });
const left = (f: BarrierFile): (string | undefined)[] => f.runs.map((r) => r.id);

describe('railings of bridges over water', () => {
  it('go where they run along the deck, and nothing else does', () => {
    const f = file(run('deck', [5, 23, 45, 23]), run('bank', [9, 0, 9, 50]), run('ramp', [0, 23, 9, 23]), run('quay', [10, 30, 10, 50]), run('rule', [5, 23, 45, 23], 'rule'));
    expect(left(withoutDecks(f, [bridge], canal))).toEqual(['bank', 'ramp', 'quay', 'rule']);
  });

  it('stay without a bridge or without water', () => {
    const f = file(run('deck', [5, 23, 45, 23]));
    expect(withoutDecks(f, [{ ...bridge, bridge: undefined }], canal)).toBe(f);
    expect(withoutDecks(f, [bridge], [])).toBe(f);
  });
});

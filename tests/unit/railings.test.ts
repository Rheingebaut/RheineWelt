// Railings of one design in whole runs (switch `oneRailing`): what is laid, and that nothing of it stops or starts.
import { describe, expect, it } from 'vitest';
import data from '../../regions/de-0211-duesseldorf/content/railings.json';
import { type BarrierFile, type BarrierRun, inUse, planBarriers } from '../../src/world/barriers/plan';
import { isRailing, paintOf, posts, shapeOf, wholeRailings } from '../../src/world/barriers/railings';

const slope = (x: number, z: number): number => 40 + x * 0.05 - z * 0.02;
const run = (line: number[], more: Partial<BarrierRun> = {}): BarrierRun => ({ t: 'rail', h: 1, from: 'map', why: 'map', id: 'w1', whole: [0, 0], line, ...more });
const plan = (...runs: BarrierRun[]) => planBarriers({ runs, pieces: [] }, slope);
const tiles = data.tiles as unknown as Record<string, { was: number[]; runs: BarrierRun[] }>;

describe('posts of a run', () => {
  it('stand evenly, at both ends and at a corner', () => {
    const p = posts([0, 0, 0.4, 0, 9, 0, 9, 7]);
    const steps = Array.from({ length: p.length / 2 - 1 }, (_, i) => Math.hypot(p[i * 2 + 2]! - p[i * 2]!, p[i * 2 + 3]! - p[i * 2 + 1]!));
    expect(p.slice(0, 2)).toEqual([0, 0]);
    expect(p.slice(-2)).toEqual([9, 7]);
    expect(steps.some((_, i) => p[i * 2] === 9 && p[i * 2 + 1] === 0)).toBe(true);
    for (const s of steps) expect(Math.abs(s - 2)).toBeLessThan(0.4);
  });

  it('go round a bend of many short pieces without crowding', () => {
    const bend = Array.from({ length: 60 }, (_, i) => [20 * Math.cos(i / 40), 20 * Math.sin(i / 40)]).flat();
    const p = posts(bend);
    for (let i = 0; i + 3 < p.length; i += 2) expect(Math.abs(Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!) - 2)).toBeLessThan(0.15);
  });
});

describe('a planned run', () => {
  it('has no gap, follows the slope, and one post at each joint', () => {
    const { panels, boxes } = plan(run([0, 0, 13, 0, 21, 6]));
    panels.slice(1).forEach((p, i) => expect(p.a).toEqual(panels[i]!.b));
    for (const p of panels) expect(p.a[1]).toBeCloseTo(slope(p.a[0], p.a[2]));
    expect(panels.flatMap((p) => p.one!.posts).filter(Boolean)).toHaveLength(panels.length + 1);
    expect(panels.map((p) => p.one!.ends)).toEqual(panels.map((_, i) => [i === 0, i === panels.length - 1]));
    expect(boxes.reduce((sum, b) => sum + 2 * b.hx, 0)).toBeCloseTo(23, 0);
    expect(boxes.length).toBeLessThan(panels.length);
  });

  it('goes on across the border of a tile with one post and one paint', () => {
    const [a, b] = [plan(run([0, 0, 20, 0], { whole: [0, 1] })).panels, plan(run([20, 0, 31, 0], { whole: [1, 0] })).panels];
    expect(a[a.length - 1]!.b).toEqual(b[0]!.a);
    expect([a[a.length - 1]!.one!.posts[1], b[0]!.one!.posts[0]]).toEqual([false, true]);
    expect([a[a.length - 1]!.one!.ends[1], b[0]!.one!.ends[0]]).toEqual([false, false]);
    expect(paintOf(a[0]!.age!)).toEqual(paintOf(b[0]!.age!));
  });

  it('leaves a way down open and closes both sides of it', () => {
    const { panels } = planBarriers({ runs: [run([0, 0, 20, 0])], pieces: [] }, slope, (x) => x > 8.5 && x < 9.5);
    const at = panels.findIndex((p) => p.a[0] >= 9.5);
    expect(panels[at]!.one!.posts[0] && panels[at]!.one!.ends[0] && panels[at - 1]!.one!.ends[1]).toBe(true);
  });
});

describe('the runs of the region', () => {
  const file = (runs: BarrierRun[]): BarrierFile => ({ version: 1, runs, pieces: [], hedges: [] });

  it('take the place of the railings they were made from, and of no others', () => {
    const [old, fence] = [run([0, 0, 10, 0], { whole: undefined }), run([0, 5, 10, 5], { why: 'front garden' })];
    const from = { t: { was: [1, 10], runs: [run([0, 0, 30, 0])] } };
    expect(wholeRailings('t', file([old, fence]), from).runs.map((r) => r.line[2])).toEqual([10, 30]);
    expect(wholeRailings('t', file([old, old]), from).runs).toHaveLength(2);
    expect(wholeRailings('x', file([old]), from).runs).toEqual([old]);
    expect(inUse('x', file([old]), false, false).runs).toEqual([old]);
  });

  it('meet at the borders of tiles', () => {
    const ends = Object.values(tiles).flatMap((t) => t.runs.flatMap((r) => [[r, 0, r.line[0]!, r.line[1]!], [r, 1, r.line[r.line.length - 2]!, r.line[r.line.length - 1]!]] as const));
    const border = ends.filter(([r, k]) => r.whole![k]);
    expect(border.length).toBeGreaterThan(0);
    for (const [r, , x, z] of border) {
      const tile = (v: number): boolean => Math.abs(v - Math.round(v / 500) * 500) < 0.03;
      expect(tile(x) || tile(z), `${r.id} at ${x}, ${z}`).toBe(true);
    }
    // the railing along the Itter: one line through two tiles
    const itter = border.filter(([r]) => r.id === 'w934643707').map(([, , x, z]) => [x, z]);
    expect(itter).toHaveLength(2);
    expect(itter[0]).toEqual(itter[1]);
  });

  it('keep one shape from end to end of a mapped railing', () => {
    const shapes = new Map<string, Set<string>>();
    for (const t of Object.values(tiles)) for (const r of t.runs) if (r.id && r.t !== 'tube') shapes.set(r.id, (shapes.get(r.id) ?? new Set()).add(shapeOf(r)));
    for (const [id, s] of shapes) expect([...s], id).toHaveLength(1);
    expect([...shapes.get('w934643707')!]).toEqual(['rails']);
  });

  it('are railings in posts of even distance, everywhere', () => {
    for (const t of Object.values(tiles)) for (const r of t.runs) {
      expect(isRailing(r)).toBe(true);
      const p = posts(r.line);
      for (let i = 0; i + 3 < p.length; i += 2) expect(Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!), `${r.id ?? r.why} ${p[i]} ${p[i + 1]}`).toBeLessThan(3.05);
    }
  });
});

// The indicators of the U-line car: when they blink, to which side, how fast, and that the light lies over the amber glass.
import { describe, expect, it, vi } from 'vitest';
import trams from '@region/content/traffic/tram-lines.json';
import light from '@region/content/underground/lines.json';
import type { RailLine } from '../../src/traffic/rails/path';

vi.stubGlobal('location', { search: '?on=tramModels,railBodies' });
const { RailPath } = await import('../../src/traffic/rails/path');
const { stepTurns, turnsOf, wayOf } = await import('../../src/traffic/rails/turns');
const { boards, doorsOf, stepDoors } = await import('../../src/traffic/stock/tram-doors');
const { part } = await import('../../src/traffic/stock/parts');

/** North, then a quarter of a circle of 25 m to the right, then east. */
const line = (under?: number[], way = 1): RailLine => {
  const at: number[] = [];
  for (let s = 0; s <= 200; s += 4) at.push(0, 0, -s);
  for (let a = 10; a <= 90; a += 10) at.push(way * 25 * (1 - Math.cos((a * Math.PI) / 180)), 0, -200 - 25 * Math.sin((a * Math.PI) / 180));
  for (let s = 4; s <= 200; s += 4) at.push(way * (25 + s), 0, -225);
  return { ref: 'U1', kind: 'tram', to: 'x', stops: [], line: at, speed: at.filter((_, i) => i % 3 === 0).map(() => 30), under };
};
const MOUTHS = [{ from: 215, to: 222 }];
const train = (path: InstanceType<typeof RailPath>, more = {}) => ({ path, parts: [part('u_front')], end: 0, v: 8, staying: 0, reason: '', mouths: MOUTHS, kind: { length: 56 }, blinks: 0 as -1 | 0 | 1, ...more });

describe('the indicators of a U-line car', () => {
  it('announce a bend across a street, to its side, and nothing else', () => {
    const path = new RailPath(line());
    const [turn, ...more] = turnsOf(path, MOUTHS, []);
    expect(more).toHaveLength(0);
    expect(turn!.way).toBe(1);
    expect(turn!.from).toBeGreaterThan(190);
    expect(turn!.to).toBeLessThan(250);
    expect(turnsOf(new RailPath(line(undefined, -1)), MOUTHS, [])[0]!.way).toBe(-1);
    expect(turnsOf(path, [], [])).toHaveLength(0);
    expect(turnsOf(new RailPath(line([100, 300])), MOUTHS, [])).toHaveLength(0);
  });

  it('announce that the train leaves another line, which itself goes on without', () => {
    const [bent, straight] = [new RailPath(line()), new RailPath({ ...line(), line: Array.from({ length: 101 }, (_, i) => [0, 0, -4 * i]).flat(), speed: Array.from({ length: 101 }, () => 30) })];
    expect(turnsOf(bent, [], [bent, straight])).toHaveLength(1);
    expect(turnsOf(straight, [], [bent, straight])).toHaveLength(0);
  });

  it('begin before the bend, end behind it, and wait while the doors are open', () => {
    const path = new RailPath(line());
    const turns = turnsOf(path, MOUTHS, []);
    expect(wayOf(train(path, { end: 120 }), turns)).toBe(0);
    expect(wayOf(train(path, { end: 175 }), turns)).toBe(1);
    expect(wayOf(train(path, { end: 175, v: 0, staying: 12 }), turns)).toBe(0);
    expect(wayOf(train(path, { end: 175, v: 0, staying: 3 }), turns)).toBe(1);
    expect(wayOf(train(path, { end: 300 }), turns)).toBe(0);
  });

  it('announce that it leaves a stop: when the doors shut, away from the platform, until it is out', () => {
    const run = (platform?: 'left' | 'right', more = {}, under?: number[]): { seen: (staying: number, end: number, v?: number) => number } => {
      const t = train(new RailPath(line(under)), { mouths: [], ...more });
      return { seen: (staying, end, v = 0) => {
        Object.assign(t, { staying, end, v });
        let got = 0;
        for (let i = 0; i < 80; i++) stepTurns(t, 0.01, () => [], platform), (got ||= t.blinks);
        return got;
      } };
    };
    const right = run('right');
    expect([right.seen(10, 80), right.seen(3, 80), right.seen(0, 90, 4), right.seen(0, 110, 8)]).toEqual([0, -1, -1, 0]);
    expect([run('left').seen(3, 80), run().seen(3, 80), run('right', {}, [0, 300]).seen(3, 80)]).toEqual([1, -1, 0]);
    const held = run('right', { reason: 'signal' });
    expect([held.seen(3, 80), held.seen(0, 80, 0), held.seen(0, 82, 2)]).toEqual([-1, 0, -1]);
  });

  it('begin in the very moment the buttons lock', () => {
    const t = train(new RailPath(line()), { end: 80, v: 0, staying: 12, mouths: [] });
    let locked = 0;
    for (let i = 0; i < 1100; i++) {
      t.staying -= 0.01;
      stepDoors(t, 0.01, 'right');
      stepTurns(t, 0.01, () => [], 'right');
      const free = doorsOf(t.parts[0]!).some((d) => d.light !== 'locked');
      expect(free).toBe(boards(t));
      if (free) expect(t.blinks).toBe(0);
      else if (!locked++) expect(t.blinks).toBe(-1);
    }
    expect(locked).toBeGreaterThan(200);
  });

  it('blink one and a half times a second', () => {
    const t = train(new RailPath(line()), { end: 190 });
    let [on, was] = [0, 0];
    for (let i = 0; i < 1000; i++) {
      stepTurns(t, 0.01, () => []);
      if (t.blinks && !was) on++;
      was = t.blinks;
    }
    expect(on).toBe(15);
  });

  it('have something to announce on the real lines, but not all the time', () => {
    const paths = [...(trams.lines as unknown as RailLine[]), ...(light.lines as unknown as RailLine[])].map((l) => new RailPath(l));
    for (const p of paths.filter((k) => k.line.under)) {
      const turns = turnsOf(p, [], paths);
      const metres = turns.reduce((sum, q) => sum + q.to - q.from, 0);
      if (process.env.SHOW) console.log(p.line.ref, p.line.to, turns.map((q) => `${q.way > 0 ? 'R' : 'L'}${q.from}-${q.to} (${Math.round(p.spot(q.from).x)},${Math.round(p.spot(q.from).z)})`).join('  '));
      expect(metres, p.line.ref).toBeLessThan(p.length / 10);
    }
  });
});

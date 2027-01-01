import { describe, expect, it } from 'vitest';
import def from '@region/content/funfair/fair.json';
import { dayMatches, numberOf } from '../../../src/game/calendar/dates';
import { SaveService } from '../../../src/core/save';
import event from '@region/content/events/rheinkirmes.json';
import { BALLS, Cans, CANS, payOut } from '../../../src/game/events/funfair/cans';
import { at, fromWorld, gondola, isBooth, LANE, liftAt, lowest, onLane, ROUND, solids, STANDS, standOf, swingAt, WHEEL, wonOn } from '../../../src/game/events/funfair/plan';

describe('cans', () => {
  it('fall when a ball touches them, with all that stood on them', () => {
    const g = new Cans();
    expect(g.throw(0, 0.33)).toEqual([5]);
    expect(g.throw(-0.115, 0.06).sort()).toEqual([0, 3]);
    expect([...g.standing].sort()).toEqual([1, 2, 4]);
  });
  it('stay when the ball goes by, and there are three balls', () => {
    const g = new Cans();
    for (let i = 0; i < BALLS + 1; i++) expect(g.throw(0.6, 0.2)).toEqual([]);
    expect(g.left).toBe(0);
    expect(g.done).toBe(true);
    expect(g.fallen).toBe(0);
  });
  it('can all be down with three balls', () => {
    const g = new Cans();
    for (const i of [0, 1, 2]) g.throw(CANS[i]!.x, 0.05);
    expect(g.fallen).toBe(CANS.length);
  });
  it('pay the large prize once a day and never more than it costs after that', () => {
    expect(payOut(5, false, def.cans)).toBe(0);
    expect(payOut(6, false, def.cans)).toBe(def.cans.prize);
    expect(payOut(6, true, def.cans)).toBeLessThanOrEqual(def.cans.price);
  });
});

describe('the fair', () => {
  it('has known stands with names of their own', () => {
    expect(new Set(STANDS.map((q) => q.id)).size).toBe(STANDS.length);
    for (const id of [...Object.keys(def.food), def.cans.stand, def.ride.stand]) expect(standOf(id), id).toBeDefined();
  });
  it('turns places there and back', () => {
    const p = onLane(40, -7);
    expect(fromWorld(p.x, p.z).s).toBeCloseTo(40);
    expect(fromWorld(p.x, p.z).t).toBeCloseTo(-7);
  });
  it('looks at its lane from both sides and leaves it free for a car', () => {
    for (const q of STANDS) {
      const p = at(q, 0, 1);
      expect(Math.abs(fromWorld(p.x, p.z).t), q.id).toBeLessThan(Math.abs(q.t));
    }
    for (const b of solids()) for (const e of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const [c, s] = [Math.cos(b.rotation), Math.sin(b.rotation)];
      const p = fromWorld(b.x + e[0] * b.hx * c + e[1] * b.hz * s, b.z - e[0] * b.hx * s + e[1] * b.hz * c);
      expect(Math.abs(p.t)).toBeGreaterThan(LANE.half);
    }
  });
  it('has no two stands in each other', () => {
    const half = (q: (typeof STANDS)[number]): number => (isBooth(q.kind) ? 3.6 : { wheel: 12.6, chains: 10.8, ship: 8.6, tower: 4.5, scooter: 12.1, tent: 13.1 }[q.kind as 'wheel']);
    for (const a of STANDS) for (const b of STANDS) if (a !== b && a.t * b.t > 0) expect(Math.abs(a.s - b.s), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(half(a) + half(b) - 0.001);
  });
  it('runs on ten days of July', () => {
    expect(event.days).toHaveLength(10);
    expect(event.days.some((d) => dayMatches(d, numberOf('2006-07-23')!))).toBe(true);
  });
});

describe('the saved game', () => {
  const disk = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  };
  it('of a time before the fair has nothing won, and keeps all it had when the fair writes', () => {
    const store = disk();
    const player = { x: 1, z: 2, heading: 3, mode: 'foot' as const, vehicles: {} };
    const old = new SaveService(store);
    old.set('game', { money: 1234 });
    old.set('player', player);
    const now = new SaveService(store);
    expect(wonOn(now.get('funfair'))).toBeNull();
    now.set('funfair', { won: '2006-07-16' });
    const again = new SaveService(store);
    expect(wonOn(again.get('funfair'))).toBe('2006-07-16');
    expect([again.get('game'), again.get('player')]).toEqual([{ money: 1234 }, player]);
  });
  it('with something else in that place does no harm', () => {
    for (const raw of [undefined, null, 5, 'x', [], {}, { won: 7 }]) expect(wonOn(raw)).toBeNull();
  });
});

describe('the rides', () => {
  it('bring every gondola round once and name the lowest', () => {
    for (const t of [0, 7, 33.3, 95]) {
      const car = lowest(t);
      const high = (i: number): number => Math.cos(gondola(i, t));
      for (let i = 0; i < WHEEL.cars; i++) expect(high(car)).toBeLessThanOrEqual(high(i) + 1e-9);
    }
    expect(gondola(0, ROUND + 1) - gondola(0, 1)).toBeCloseTo(0);
  });
  it('move without a jump', () => {
    for (let t = 0; t < 160; t += 1 / 60) {
      expect(Math.abs(liftAt(t + 1 / 60) - liftAt(t))).toBeLessThan(0.04);
      expect(Math.abs(swingAt(t + 1 / 60) - swingAt(t))).toBeLessThan(0.05);
    }
  });
});

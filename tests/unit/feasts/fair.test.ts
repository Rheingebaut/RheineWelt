import { describe, expect, it } from 'vitest';
import DEF from '../../../regions/de-0211-duesseldorf/content/feasts/fair.json';
import EVENT from '../../../regions/de-0211-duesseldorf/content/events/schuetzenfest-benrath.json';
import { BirdShoot, ORDER, PIECES, Sight, wind, worth } from '../../../src/game/events/feasts/bird';
import { FAIR_CLOTHES, FAIR_COSTUMES, guests, kerbs, parade } from '../../../src/game/events/feasts/fair-folk';
import { OWN } from '../../../src/game/events/feasts/folk';
import { Way } from '../../../src/game/events/feasts/way';
import { MOVES, wrongMoments } from '../../../src/game/events/shared/crowd/moves';
import { PATTERN } from '../../../src/game/events/shared/crowd/material';

describe('the bird shoot', () => {
  it('brings the pieces down in their order, and the body makes the king', () => {
    const g = new BirdShoot([]);
    const fell: string[] = [];
    for (let i = 0; i < 100 && g.piece; i++) {
      const s = g.shoot(...(PIECES[g.piece].at as [number, number]))!;
      expect(s.worth).toBe(2);
      if (s.falls) fell.push(s.piece);
    }
    expect(fell).toEqual(ORDER);
    expect(g.king).toBe(0);
    expect(g.shoot(0, 0)).toBeNull();
  });
  it('counts only the piece whose turn it is', () => {
    const [x, y] = PIECES.body.at;
    expect(worth('head', x, y)).toBe(0);
    const g = new BirdShoot([]);
    g.shoot(x, y);
    expect(g.left).toBe(PIECES.head.holds);
  });
  it('goes round: everybody shoots once, and a rival never on the player\'s turn', () => {
    const g = new BirdShoot([0.6, 0.6, 0.6]);
    expect(g.rival()).toBeNull();
    g.shoot(9, 9);
    for (const by of [1, 2, 3]) expect(g.rival()!.by).toBe(by);
    expect(g.turn).toBe(0);
  });
  it('can be won by who shoots well, and is lost by who does not', () => {
    const play = (good: number, seed: number): number => {
      const g = new BirdShoot(DEF.rivals.map((r) => r.skill), seed);
      const random = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(seed + 5);
      for (let i = 0; i < 400 && g.piece; i++) {
        if (g.turn) g.rival();
        else {
          const [x, y] = PIECES[g.piece].at;
          g.shoot(random() < good ? x : 9, y);
        }
      }
      return g.king!;
    };
    const wins = (good: number): number => Array.from({ length: 200 }, (_, i) => play(good, i + 1)).filter((k) => k === 0).length / 200;
    expect(wins(0.95)).toBeGreaterThan(0.35);
    expect(wins(0)).toBe(0);
  });
  it('has a sight that is steadier with held breath, until the air is gone', () => {
    const range = (hold: boolean, from: number): number => {
      const s = new Sight();
      let [lo, hi] = [9, -9];
      for (let i = 0; i < 60 * 8; i++) {
        s.step(1 / 60, 0, 0, hold);
        const t = i / 60;
        if (t > from && t < from + 2.2) [lo, hi] = [Math.min(lo, s.aim[1]), Math.max(hi, s.aim[1])];
      }
      return hi - lo;
    };
    expect(range(true, 1)).toBeLessThan(range(false, 1) * 0.6);
    expect(range(true, 5)).toBeGreaterThan(range(true, 1) * 1.5);
  });
  it('has wind to both sides, never more than full', () => {
    const w = Array.from({ length: 300 }, (_, i) => wind(i));
    expect(Math.min(...w)).toBeLessThan(-0.4);
    expect(Math.max(...w)).toBeGreaterThan(0.4);
    for (const v of w) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });
});

describe('the people of the fair', () => {
  const way = new Way(DEF.way);
  const everybody = [...parade(), ...guests(() => 0), ...kerbs((s, side) => way.spot(s, side), 0, way.length, () => 0)];
  it('have clothes, movements and patterns that are there', () => {
    const wear = { ...OWN.wear, ...FAIR_CLOTHES };
    for (const p of everybody) {
      expect(FAIR_COSTUMES).toHaveProperty(p.costume);
      expect(OWN.kinds).toContain(p.kind);
      expect({ ...MOVES, ...OWN.moves }).toHaveProperty(p.move);
    }
    for (const [name, c] of Object.entries(FAIR_COSTUMES)) {
      expect(PATTERN).toHaveProperty(c.topAs);
      for (const w of [...c.wear, ...(c.perhaps ?? [])]) if (!['trumpet', 'tuba', 'drumhip', 'sticks', 'straw', 'skirt'].includes(w)) expect(wear, name).toHaveProperty(w);
    }
    for (const [name, make] of Object.entries(FAIR_CLOTHES)) {
      const p = make().done().getAttribute('position');
      expect(p.count, name).toBeGreaterThan(0);
      expect(Array.from(p.array).every(Number.isFinite), name).toBe(true);
    }
  });
  it('never raise a stiff arm', () => {
    const all = { ...MOVES, ...OWN.moves };
    for (const move of new Set(everybody.flatMap((p) => ('rest' in p ? [p.move, p.rest as string] : [p.move])))) expect(wrongMoments(all[move as keyof typeof all]!), move).toEqual([]);
  });
});

describe('the places of the fair', () => {
  it('lead without a leap to the palace, over the streets that were chosen', () => {
    const way = new Way(DEF.way);
    expect(way.length).toBeGreaterThan(700);
    expect(way.nearest(DEF.stop[0]!, DEF.stop[1]!).off).toBeLessThan(0.5);
    for (let s = 0; s < way.length; s++) {
      const [a, b] = [way.spot(s), way.spot(s + 1)];
      expect(Math.hypot(b.x - a.x, b.z - a.z), `at ${s}`).toBeLessThan(1.6);
    }
  });
  it('are on the first Sunday of July', () => {
    for (const d of EVENT.days) {
      const at = new Date(`${d}T12:00:00Z`);
      expect([at.getUTCDay(), at.getUTCMonth(), at.getUTCDate() <= 7], d).toEqual([0, 6, true]);
    }
  });
});

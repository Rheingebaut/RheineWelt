import { describe, expect, it } from 'vitest';
import DEF from '../../../regions/de-0211-duesseldorf/content/feasts/martin.json';
import MARCHES from '../../../regions/de-0211-duesseldorf/content/feasts/marches.json';
import { Cut } from '../../../src/game/events/feasts/cut';
import { givingHand, SHOULDER } from '../../../src/game/events/feasts/saint';
import { PACE, Together } from '../../../src/game/events/feasts/together';
import { chord, read, TUNES, under } from '../../../src/game/events/feasts/tunes';
import { corridor, Way } from '../../../src/game/events/feasts/way';
import { Closure } from '../../../src/traffic/closure';

const run = (t: Together, seconds: number, wish: number): Together => {
  for (let i = 0; i < seconds * 30; i++) t.step(1 / 30, wish);
  return t;
};

describe('riding ahead of the children', () => {
  it('keeps them close when the horse goes as it likes', () => {
    const t = new Together(0, 1700);
    for (let i = 0; i < 600; i++) {
      run(t, 1, 0);
      expect(t.lead).toBeGreaterThanOrEqual(0);
    }
    expect(t.touch).toBe(true);
    expect(t.share).toBeGreaterThan(0.95);
    expect(t.head).toBeGreaterThan(550);
  });
  it('loses them when he urges it on, but never by more than a few metres', () => {
    const t = run(new Together(0, 1700), 60, 1);
    expect(t.touch).toBe(false);
    expect(t.lead).toBeLessThan(PACE.far + 2);
    run(t, 30, -1);
    expect(t.v).toBe(0);
    expect(t.lead).toBeLessThan(0.5);
    expect(t.walk).toBeLessThan(0.1);
  });
  it('stops on its place before the palace, whatever he does', () => {
    for (const wish of [0, 1]) {
      const t = run(new Together(0, 60), 120, wish);
      expect(t.arrived, `${wish}`).toBe(true);
      expect(t.horse).toBeCloseTo(60, 1);
      expect(t.horse).toBeLessThanOrEqual(60.001);
    }
  });
});

describe('sharing the cloak', () => {
  const until = (c: Cut, test: () => boolean): void => {
    for (let i = 0; i < 1200 && !test(); i++) c.step(1 / 60);
    expect(test()).toBe(true);
  };
  it('takes one clean stroke on the seam, and then runs to its end', () => {
    const c = new Cut();
    until(c, () => c.t > 0.5 && c.good);
    expect(c.press()).toBe('hit');
    expect(c.press()).toBeNull();
    until(c, () => c.phase === 'done');
    expect(c.shared).toBe(true);
  });
  it('leaves the cloth whole beside the seam, and is easier after that', () => {
    const c = new Cut();
    const { reach } = c;
    until(c, () => c.t > 0.5 && !c.good);
    expect(c.press()).toBe('miss');
    expect(c.shared).toBe(false);
    until(c, () => c.phase === 'ready');
    expect(c.reach).toBeGreaterThan(reach);
  });
  it('happens without the player too', () => {
    const c = new Cut(true);
    until(c, () => c.phase === 'done');
  });
  it('holds the half out low: the free hand never comes up to the shoulder', () => {
    for (let i = 0; i <= 20; i++) expect(givingHand(i / 20)[1]).toBeLessThan(SHOULDER - 0.2);
  });
});

describe('the tunes of the band', () => {
  it('fill whole bars, one chord each', () => {
    for (const t of [...TUNES, ...MARCHES.tunes]) {
      const { notes, long } = read(t);
      const bars = t.chords.split(' ').length;
      expect((long / t.beats) % 1, t.id).toBeCloseTo(0);
      expect(bars * t.beats, t.id).toBe(long);
      for (const n of notes) expect(n.key, t.id).toBeGreaterThan(59);
      // every bar in the reader's lines is full
      t.notes.split('|').slice(1, -1).forEach((bar, i) => expect(bar.trim().split(/\s+/).reduce((sum, w) => sum + Number(w.split(':')[1]), 0), `${t.id} bar ${i + 1}`).toBe(t.beats));
    }
  });
  it('have a second voice from the chord, under the first', () => {
    const { keys } = chord('G');
    expect(keys.map((k) => k % 12).sort((a, b) => a - b)).toEqual([2, 7, 11]);
    for (let k = 60; k < 80; k++) {
      expect(under(k, keys)).toBeLessThanOrEqual(k - 3);
      expect([2, 7, 11]).toContain(under(k, keys) % 12);
    }
  });
});

describe('the streets of the way', () => {
  it('are closed under everybody who walks', () => {
    const way = new Way(DEF.way);
    const closed = new Closure('martin', { areas: [corridor(way, 0, way.length, 6.5)] });
    let out = 0;
    for (let s = 2; s < way.length - 2; s += 2) {
      const p = way.point(s);
      if (!closed.inside(p.x, p.z)) out++;
    }
    expect(out).toBeLessThan(8);
    expect(closed.inside(DEF.way[0]! + 60, DEF.way[1]!)).toBe(false);
  });
});

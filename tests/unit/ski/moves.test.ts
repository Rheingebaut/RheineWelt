// Nobody at the ski race ever lifts a straight arm, neither the people beside the track nor the skiers.
import { describe, expect, it } from 'vitest';
import { checkRows, MOVES as SHARED, RATE, straightViews, wrongMoments, type Move } from '../../../src/game/events/shared/crowd/moves';
import { MOVES } from '../../../src/game/events/ski/moves';
import { pose } from '../../../src/game/events/ski/skier';

describe('arms', () => {
  it.each(Object.entries(MOVES))('%s: no raised arm is straight, at any moment', (_name, move) => expect(wrongMoments(move)).toEqual([]));
  it.each(Object.entries(MOVES))('%s: no arm looks straight in a picture from any side', (_name, move) => expect(straightViews(move)).toEqual([]));
  it('the shared movements used here pass the same look', () => {
    for (const n of ['idle', 'clap', 'shout', 'guard'] as const) expect(straightViews(SHARED[n]), n).toEqual([]);
  });
  it('the table of movements is short enough for a graphics chip', () => {
    const rows = (m: Move): number => Math.round((m.seconds as number) * (m.there ? 2 : 1) * RATE);
    const all = [...Object.values<Move>(MOVES), SHARED.idle, SHARED.clap, SHARED.shout, SHARED.guard].reduce((n, m) => n + rows(m), 0);
    expect(() => checkRows(all * 16, 16, 12)).not.toThrow();
  });
  it('a skier: a hand near or above the shoulder is on a bent arm', () => {
    for (const t of ['skate', 'pole', 'tuck', 'stand', 'aim', 'prone'] as const) for (let k = 0; k < 60; k++) {
      const q = pose(t, k / 60);
      for (const i of [0, 1] as const) {
        const [s, h] = [q.shoulders[i], q.hands[i]];
        expect(h[1], `${t} ${k}`).toBeLessThan(s[1] + 0.05);
        if (h[1] > s[1] - 0.15) expect(Math.hypot(h[0] - s[0], h[1] - s[1], h[2] - s[2]) / 0.57, `${t} ${k}`).toBeLessThan(0.9);
      }
    }
  });
});

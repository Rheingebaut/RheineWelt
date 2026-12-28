// The crier's auction: he praises a bag, throws it to the left or to the right, and one catches it with the hand of that side:
// best when it arrives, just so with a hand that was up too early. Now and then he only pretends. It gets faster. Pure.
export type Hand = 'left' | 'right';
export type Call = 'caught' | 'fumbled' | 'dropped' | 'fooled' | 'wise';

export interface Throw {
  hand: Hand;
  /** Seconds he praises it, and seconds it flies. */
  calls: number;
  flies: number;
  /** He keeps it in his hand. */
  feint: boolean;
}
export const COUNT = 10;
/** Seconds before or after its arrival: held safely; held just so. Who sees the bag at his hand and only then presses needs 0.25 to 0.35. */
export const SAFE = 0.25;
export const JUST = 0.45;
/** Seconds the first and the last bag fly: time to see the side and to find the key. */
const FLIES = { first: 1.6, last: 1 };
/** Seconds one sees what became of it. */
const REST = 0.9;
/** How long he holds a bag back after a feint. */
const TRICK = 0.7;
export const POINTS: Record<Call, number> = { caught: 2, fumbled: 1, dropped: 0, fooled: -1, wise: 1 };

/** The throws of one auction; `random` 0..1. The first two are honest and slow. */
export function plan(random: () => number): Throw[] {
  let feints = 0;
  return Array.from({ length: COUNT }, (_, i) => {
    const feint = i > 1 && feints < 3 && random() < 0.3;
    if (feint) feints++;
    const fast = i / (COUNT - 1);
    return { hand: random() < 0.5 ? 'left' : 'right', calls: 1.9 - 0.7 * fast + random() * 0.8, flies: FLIES.first + (FLIES.last - FLIES.first) * fast, feint };
  });
}

export class Auction {
  /** Which throw, and what of it: he praises, it flies, one sees what came of it. */
  index = 0;
  phase: 'calls' | 'flies' | 'rest' = 'calls';
  time = 0;
  points = 0;
  caught = 0;
  last: Call | null = null;
  done = false;
  /** The hand that went up too early and is still there. */
  up: Hand | null = null;

  constructor(readonly throws: readonly Throw[]) {}

  get now(): Throw {
    return this.throws[Math.min(this.index, this.throws.length - 1)]!;
  }
  /** 0..1 of the flight; null = nothing in the air. */
  get flight(): number | null {
    return this.phase === 'flies' && !this.now.feint ? Math.min(1.1, this.time / this.now.flies) : null;
  }

  /** The bag is at his hand: now is the moment. */
  get ripe(): boolean {
    return this.flight !== null && Math.abs(this.time - this.now.flies) <= SAFE;
  }

  step(dt: number): Call | null {
    if (this.done) return null;
    this.time += dt;
    const { calls, flies, feint } = this.now;
    if (this.phase === 'calls' && this.time >= calls) this.to('flies', this.time - calls);
    else if (this.phase === 'flies' && feint && this.time > TRICK) return this.settle('wise');
    else if (this.phase === 'flies' && !feint && this.time > flies + JUST) return this.settle(this.up === this.now.hand ? 'fumbled' : 'dropped');
    else if (this.phase === 'rest' && this.time >= REST) {
      this.index++;
      if (this.index >= this.throws.length) this.done = true;
      else this.to('calls', 0);
    }
    return null;
  }

  /** A hand goes up. While he only talks that means nothing; before the bag is there the hand waits, and may still change. */
  press(hand: Hand): Call | null {
    if (this.done || this.phase !== 'flies') return null;
    if (this.now.feint) return this.settle('fooled');
    const off = this.time - this.now.flies;
    if (off < -JUST) {
      this.up = hand;
      return null;
    }
    if (hand !== this.now.hand) return this.settle('dropped');
    return this.settle(Math.abs(off) <= SAFE ? 'caught' : 'fumbled');
  }

  private settle(c: Call): Call {
    this.last = c;
    this.points = Math.max(0, this.points + POINTS[c]);
    if (c === 'caught' || c === 'fumbled') this.caught++;
    this.to('rest', 0);
    return c;
  }
  private to(phase: Auction['phase'], time: number): void {
    this.phase = phase;
    this.time = time;
    this.up = null;
  }
}

/** 0 = the best, … 3. */
export const rank = (points: number): number => (points >= 17 ? 0 : points >= 12 ? 1 : points >= 6 ? 2 : 3);

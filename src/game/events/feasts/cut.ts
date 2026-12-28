// Sharing the cloak: one stroke at the right moment, then the beggar comes and gets his half. Pure rules and times.
export type Phase = 'ready' | 'slip' | 'cut' | 'comes' | 'give' | 'thanks' | 'done';

/** Seconds of each part that ends by itself, and what follows. */
const LASTS: Partial<Record<Phase, readonly [number, Phase]>> = { slip: [0.8, 'ready'], cut: [1.2, 'comes'], comes: [2.6, 'give'], give: [1.3, 'thanks'], thanks: [3.2, 'done'] };
/** Seconds for the sword's way along the seam and back. */
const ROUND = 2.6;
/** Half of the good stretch, 0..1 of the seam; each miss makes it wider. */
const GOOD = 0.09;
const EASIER = 0.035;

export class Cut {
  phase: Phase = 'ready';
  t = 0;
  misses = 0;

  /** `alone`: nobody presses a key, the rider does it himself. */
  constructor(readonly alone = false) {}

  /** Where the sword is on the seam, 0..1; the middle is right. */
  get mark(): number {
    return 0.5 - 0.5 * Math.cos((this.t / ROUND) * Math.PI * 2);
  }
  get reach(): number {
    return Math.min(0.3, GOOD + EASIER * this.misses);
  }
  get good(): boolean {
    return this.phase === 'ready' && Math.abs(this.mark - 0.5) < this.reach;
  }
  /** 0..1 of a part that ends by itself. */
  get share(): number {
    const l = LASTS[this.phase];
    return l ? Math.min(1, this.t / l[0]) : this.phase === 'done' ? 1 : 0;
  }
  /** 0..1 of the stroke for the sword arm; null = the sword is away. */
  get strike(): number | null {
    if (this.phase === 'ready') return 0;
    if (this.phase === 'slip') return 0.22 * Math.sin(this.share * Math.PI);
    return this.phase === 'cut' ? this.share : this.phase === 'comes' && this.share < 0.25 ? 1 : null;
  }
  /** 0..1: how far the free hand holds the half out. */
  get out(): number {
    if (this.phase === 'comes') return Math.min(1, this.share * 2.2);
    if (this.phase === 'give') return 1;
    return this.phase === 'thanks' ? Math.max(0, 1 - this.share * 3) : 0;
  }
  get shared(): boolean {
    return this.phase === 'comes' || this.phase === 'give' || this.phase === 'thanks' || this.phase === 'done';
  }

  /** The stroke. Null = not now. */
  press(): 'hit' | 'miss' | null {
    if (this.phase !== 'ready' || this.t < 0.4) return null;
    const { good } = this;
    if (!good) this.misses++;
    this.go(good ? 'cut' : 'slip');
    return good ? 'hit' : 'miss';
  }

  /** True when a new part has begun. */
  step(dt: number): boolean {
    const was = this.phase;
    this.t += dt;
    if (this.alone && this.good && this.t > 2) this.press();
    const l = LASTS[this.phase];
    if (l && this.t >= l[0]) this.go(l[1]);
    return this.phase !== was;
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }
}

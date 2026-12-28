// A parachute jump by numbers. How he falls and how the canopy flies is taken over from ruhrside.com
// (src/vendor/ruhrside/parachute/flight.ts); here are the heights of this game and its headings: 0 = north (−z), positive = left.
import { headingToDir } from '../../../core/coords';
import { Flight } from '../../../vendor/ruhrside/parachute/flight';
import { wrap } from '../../../vendor/ruhrside/sums';

export const JUMP = {
  /** Metres above whatever is below: lower than this nobody jumps; so low it opens at once, however slowly he falls yet. */
  least: 35,
  soon: 60,
  /** m/s at the touch: faster ends on the seat of the trousers. */
  hard: 11,
  /** m/s that count as full speed, for the wind in the ears. */
  fastest: 76,
} as const;

export interface JumpWish {
  /** −1 … 1: braked … front risers (falling: backwards … forwards); left … right. */
  ahead: number;
  right: number;
  /** Falling: head down. */
  dive: boolean;
  /** Heading the camera looks along: falling, he goes that way. */
  view: number;
}

const clamp1 = (v: number): number => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

export class Fall extends Flight {
  /** Where the keys send him, for the pose: over the ground, and to the left. */
  readonly goes = { x: 0, z: 0, left: 0 };

  constructor(v: { x: number; y: number; z: number }, heading: number) {
    super(v, heading + Math.PI);
  }

  get heading(): number {
    return wrap(this.course - Math.PI);
  }

  /** Has it to open by itself now? */
  forgotten(): boolean {
    return this.late() || (!this.pulled && this.clear < JUMP.soon);
  }

  go(wish: JumpWish, dt: number): void {
    const ahead = clamp1(wish.ahead);
    const right = clamp1(wish.right);
    const f = headingToDir(wish.view);
    const long = Math.max(1, Math.hypot(ahead, right));
    this.goes.x = (f.x * ahead - f.z * right) / long;
    this.goes.z = (f.z * ahead + f.x * right) / long;
    this.goes.left = -right;
    this.step(dt, { x: this.goes.x, z: this.goes.z, ahead, left: -right, head: wish.dive ? 1 : 0 });
  }
}

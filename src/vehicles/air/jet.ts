// The jet: flies as the propeller plane does (plane.ts), with numbers of its own. It is fast, needs a long run to get off
// the ground and much room to turn, and it pulls its gear in. It carries nothing that shoots or falls.
import { clamp, type CarControls } from '../../player/car';
import { AIRFRAME } from '../../vendor/ruhrside/jet/airframe';
import { PLANE, Plane, type PlaneSpec } from './plane';

export const JET: PlaneSpec = {
  ...PLANE,
  // m/s
  stall: 52,
  rotate: 60,
  pull: 8.5,
  fade: 0.55,
  cruise: 0.35,
  up: 0.45,
  down: 0.45,
  bank: 1.15,
  hard: 6,
  nimble: 1.35,
  span: AIRFRAME.span,
  wing: 1.7,
  chord: { z: 1.9, half: 1.3 },
  grab: 2.2,
  throw: 0.7,
  spool: 2.5,
  edge: { turn: 900, clear: 1050 },
  tail: { nose: 0.13, more: 0.06 },
};

/** Seconds the gear takes, and metres above which it goes up (and, coming down slower than that, out again). */
export const GEAR = { time: 2.2, up: 12, out: 45, fast: 95 };

export class Jet extends Plane {
  /** 0 = gear out, 1 = folded away. */
  folded = 0;
  private folding = false;

  override get spec(): PlaneSpec {
    return JET;
  }

  override fixedUpdate(controls: CarControls | null, dt: number): void {
    super.fixedUpdate(controls, dt);
    // no lever for it: it goes in when well off the ground, and comes out low and slow
    if (this.wheelsOnGround() > 0) this.folding = false;
    else if (this.height > GEAR.out || this.forwardSpeed() > GEAR.fast) this.folding = true;
    else if (this.height > GEAR.up && this.body.linvel().y > 0.5) this.folding = true;
    else if (this.body.linvel().y < -0.5) this.folding = false;
    this.folded = clamp(this.folded + ((this.folding ? 1 : -1) * dt) / GEAR.time, 0, 1);
  }

  override placeUpright(x: number, z: number, heading: number, nearY?: number): void {
    super.placeUpright(x, z, heading, nearY);
    this.folded = 0;
    this.folding = false;
  }
}

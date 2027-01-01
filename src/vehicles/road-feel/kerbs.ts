// Kerbs that count (switch `roadKerbs`): a wheel is a single ray that steps from gutter to pavement without noticing.
// Here the step costs what it costs a rolling tyre: some speed, and a blow upwards at that corner of the vehicle, so
// that the nose rises, then the tail. The faster and the higher, the more; big wheels take it better than small ones.
// Humps and ramps need nothing: there the springs do the work. Measured in tests/unit/driving.
import { KERB, stepBetween } from '../../player/kerbs';
import { isOn } from '../../core/switches';

export const BITE = {
  on: isOn('roadKerbs'),
  /** Share of the speed that all four wheels together lose at a step half as high as the wheel's radius, going up. */
  slows: 0.13,
  /** Upward speed at the corner for each m/s of travel, at such a step; it never exceeds `most` m/s. */
  lifts: 0.09,
  most: 1.1,
  /** Slower than this (m/s) the car climbs it gently. */
  slowest: 1.5,
};

type V = { x: number; y: number; z: number };
type Contact = { at: V; n: V } | null;

export interface Bite {
  /** Share of the speed this wheel takes from the vehicle. */
  slows: number;
  /** m/s upwards for the quarter of the vehicle above this wheel. */
  lifts: number;
}

/** What one wheel of `radius` feels of a step of `step` metres (up = positive) at `speed` m/s. */
export function biteOf(step: number, radius: number, speed: number): Bite | null {
  if (step < KERB.least || step > KERB.most || speed < BITE.slowest) return null;
  const high = Math.min(1, step / (radius / 2));
  return { slows: (BITE.slows * high) / 4, lifts: Math.min(BITE.most, BITE.lifts * high * speed) };
}

/** Remembers where the wheels stood; one for each vehicle. */
export class KerbBite {
  private last: Contact[] = [null, null, null, null];

  /** Every step, for each wheel: the bite of a step it has just climbed. */
  step(wheel: number, now: Contact, radius: number, speed: number, dt: number): Bite | null {
    const was = this.last[wheel];
    this.last[wheel] = now;
    // in the air, or put somewhere else instead of driven there
    if (!now || !was || Math.hypot(now.at.x - was.at.x, now.at.z - was.at.z) > speed * dt * 3 + 0.3) return null;
    return biteOf(stepBetween(was.at, was.n, now.at, now.n), radius, speed);
  }
}

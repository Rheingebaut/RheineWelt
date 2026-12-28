// The driver's lever: four notches of power, four of the brake, and it stays where it was left. A key moves it by one
// notch, held down it goes on. A trigger that is pressed halfway, or somebody at the wheel by program, moves it directly.

export const NOTCHES = 4;
/** Seconds a key is held before the lever goes on, and between two notches then. */
const HOLDS = 0.3;
const EACH = 0.13;

export class Lever {
  /** −4 … 4; 0 = it rolls. */
  notch = 0;
  private direct: number | null = null;
  private down = 0;
  private next = 0;

  /** To the full brake: he is not at the lever, or it was the emergency brake. */
  brake(): void {
    this.notch = -NOTCHES;
    this.direct = null;
  }

  rest(): void {
    this.notch = 0;
    this.direct = null;
    this.down = 0;
  }

  /** `forward` −1 … 1 as in a car. Gives the same for the train. */
  update(dt: number, forward: number): number {
    const part = Math.abs(forward);
    if (part > 0.04 && part < 0.96) this.direct = forward;
    else if (this.direct !== null) {
      // the trigger is let go, or pressed all the way
      if (part <= 0.04) return this.rest(), 0;
      this.direct = forward;
    }
    if (this.direct !== null) {
      this.notch = Math.round(this.direct * NOTCHES);
      return this.direct;
    }
    const key = part < 0.5 ? 0 : Math.sign(forward);
    if (key !== this.down) {
      this.down = key;
      this.next = HOLDS;
      if (key) this.move(key);
    } else if (key && (this.next -= dt) <= 0) {
      this.next += EACH;
      this.move(key);
    }
    return this.notch / NOTCHES;
  }

  /** From the brake to power it stops in the middle; from power to the brake it does not. */
  private move(way: number): void {
    const n = way > 0 && this.notch < 0 ? 0 : way < 0 && this.notch > 0 ? -1 : this.notch + way;
    this.notch = Math.max(-NOTCHES, Math.min(NOTCHES, n));
  }

  get pressed(): boolean {
    return this.down !== 0 || this.direct !== null;
  }

  words(): string {
    return this.notch > 0 ? `Fahren ${this.notch}` : this.notch < 0 ? `Bremsen ${-this.notch}` : 'Rollen';
  }
}

// Free fall, the opening, and the flight of a square canopy, from ruhrside.com. `course` is their heading: 0 = +z,
// positive = left. The way through the world (ground, roofs, walls) is not in here.
import { clamp, ease, mix, soft, wrap } from '../sums';

const G = 9.81;

// ---- the wing: it glides 8 m ahead for 4.2 m down with hands off
const GLIDE = { ahead: 8, sink: 4.2 };
const PACE = Math.hypot(GLIDE.ahead, GLIDE.sink);
const SLOPE = Math.atan2(GLIDE.sink, GLIDE.ahead);
const LIFT = (G * Math.cos(SLOPE)) / PACE ** 2;
const DRAG = (G * Math.sin(SLOPE)) / PACE ** 2;
/** Brakes held; `one`: only one side; how fast hands go down; `lets`: the other hand goes up in a turn. */
const BRAKES = { lift: 1.4, drag: 1.5, one: 0.2, pull: 5, lets: 0.8 };
/** Both pulled freshly: it swoops up for a moment, and has to fly again before it can once more. */
const SWOOP = { lift: 2.2, drag: 0.2, holds: 1.1, goes: 1.6, back: 0.7 };
const DIVE = { lift: 0.5, drag: 0.45 };
const BANK = { most: 0.85, ease: 2.6 };
const SPEEDS = [3, 24] as const;
const FLATTEST = -0.16;
const TWIST = { kick: 0.36, self: 0.1, rate: 1.1, bank: 0.3 };

export class Wing {
  v = PACE;
  path = -SLOPE;
  bank = 0;
  /** Brake lines 0 … 1, and the front risers. */
  left = 0;
  right = 0;
  dive = 0;
  turn = 0;
  /** Turns of the twisted lines. */
  twist = 0;
  private knot = 0;
  private kicked = 0;
  private fresh = 1;
  private pulled = 0;

  constructor(public course: number) {}

  tangle(turns: number): void {
    this.twist = this.knot = turns;
    this.kicked = 0;
  }

  /** Near the ground the lines come free by themselves. */
  straight(dt: number): void {
    if (this.knot) this.knot -= clamp(this.knot, -2 * dt, 2 * dt);
  }

  step(dt: number, wish: { left: number; ahead: number }): void {
    const side = clamp(wish.left || 0, -1, 1);
    const ahead = clamp(wish.ahead || 0, -1, 1);
    const k = ease(BRAKES.pull, dt);
    if (this.twist) this.untwist(dt, Math.abs(side) > 0.5 ? Math.sign(side) : 0);
    const steers = this.twist ? 0 : 1;
    const l = Math.max(0, side);
    const r = Math.max(0, -side);
    const brake = Math.max(0, -ahead);
    this.left += (steers * Math.max(l, brake * (1 - BRAKES.lets * r)) - this.left) * k;
    this.right += (steers * Math.max(r, brake * (1 - BRAKES.lets * l)) - this.right) * k;
    this.dive += (steers * Math.max(0, ahead) - this.dive) * k;
    const both = Math.min(this.left, this.right);
    const one = this.left - this.right;
    this.bank += ((this.twist ? Math.sign(this.twist) * TWIST.bank : one * BANK.most) - this.bank) * ease(BANK.ease, dt);
    this.pulled = both > 0.3 ? this.pulled + dt : 0;
    this.fresh += this.pulled > SWOOP.holds ? -this.fresh * ease(SWOOP.goes, dt) : this.pulled ? 0 : (1 - this.fresh) * ease(SWOOP.back, dt);
    const lift = LIFT * (1 + mix(BRAKES.lift, SWOOP.lift, this.fresh) * both - DIVE.lift * this.dive) * this.v ** 2;
    const drag = DRAG * (1 + mix(BRAKES.drag, SWOOP.drag, this.fresh) * both + BRAKES.one * Math.abs(one) - DIVE.drag * this.dive) * this.v ** 2;
    this.turn = (lift * Math.sin(this.bank)) / (this.v * Math.cos(this.path));
    this.course += this.turn * dt;
    const path = this.path + ((lift * Math.cos(this.bank) - G * Math.cos(this.path)) / this.v) * dt;
    this.v = clamp(this.v - (drag + G * Math.sin(this.path)) * dt, ...SPEEDS);
    this.path = clamp(path, -1.35, FLATTEST);
  }

  private untwist(dt: number, side: number): void {
    const n = Math.sign(this.twist);
    const less = (by: number): void => void (this.knot = n * Math.max(0, n * this.knot - by));
    less(TWIST.self * dt);
    if (side && side !== this.kicked) {
      this.kicked = side;
      less(TWIST.kick);
    }
    this.twist = n * Math.max(n * this.knot, n * this.twist - TWIST.rate * dt);
    if (Math.abs(this.twist) < 0.02) this.twist = this.knot = 0;
  }

  /** Its speed through the air: x, y, z. */
  way(): [number, number, number] {
    const over = Math.cos(this.path) * this.v;
    return [Math.sin(this.course) * over, Math.sin(this.path) * this.v, Math.cos(this.course) * over];
  }
}

// ---- the jumper: m/s he falls on his front and head down, how he steers
export const FALLS = { most: 48, head: 76, steer: 7, aims: 5.5, turn: 1.8, tips: 2.6 } as const;
/** Seconds: until the canopy stands, and until it flies on its own. */
const OPENS = { open: 1.1, ease: 2.4, own: [1.5, 2.6], firm: 14 } as const;
/** It opens by itself: this low, or so many seconds before the ground, once he falls this fast. */
const NET = { low: 85, secs: 1.95, fast: 12 } as const;
/** Pulled head down the lines twist: by so many turns; below `low` metres they come free. */
const TWISTS = { head: 0.45, turns: [1, 1.1], low: 14 } as const;
/** Seconds before the ground at which he gets ready for it. */
const READY = { from: 0.95, full: 0.2 } as const;

export interface Wish {
  /** Over the ground, at most 1 long: where he wants to go in free fall. */
  x: number;
  z: number;
  /** −1 … 1: braked … dived; to the right … to the left. */
  ahead: number;
  left: number;
  /** 0 … 1: head down. */
  head: number;
}

export class Flight {
  /** 0 in free fall … 1: the canopy stands. */
  open = 0;
  pulled = false;
  /** Seconds since the jump, and since the pull. */
  t = 0;
  since = 0;
  /** Radians per second to the left. */
  turn = 0;
  head = 0;
  /** Metres to whatever is below. */
  clear = Infinity;
  wing: Wing | null = null;
  private saved = false;

  constructor(readonly v: { x: number; y: number; z: number }, public course: number) {}

  /** The height at which it opens by itself. */
  net(): number {
    return Math.max(NET.low, -this.v.y * NET.secs);
  }

  get twist(): number {
    return this.wing?.twist ?? 0;
  }

  speed(): number {
    return Math.hypot(this.v.x, this.v.y, this.v.z);
  }

  /** 0 … 1: legs forward for the landing. */
  flare(): number {
    return this.open < 1 ? 0 : soft((READY.from - this.clear / Math.max(1, -this.v.y)) / (READY.from - READY.full));
  }

  pull(byItself = false): boolean {
    if (this.pulled) return false;
    this.saved = byItself;
    return (this.pulled = true);
  }

  /** Does it have to open now? */
  late(): boolean {
    return !this.pulled && this.clear < this.net() && this.v.y < -NET.fast;
  }

  step(dt: number, wish: Wish): void {
    const { v } = this;
    this.t += dt;
    const far = Math.hypot(wish.x, wish.z);
    if (this.pulled) {
      this.since += dt;
      this.open = Math.min(1, this.open + dt / OPENS.open);
    }
    const s = this.open ** 2;
    this.head += ((this.pulled ? 0 : wish.head) - this.head) * ease(FALLS.tips, dt);
    if (this.pulled && !this.wing) {
      const down = (this.head - TWISTS.head) / (1 - TWISTS.head);
      this.wing = new Wing(this.course);
      if (down > 0 && !this.saved) this.wing.tangle((this.turn < 0 ? -1 : 1) * (TWISTS.turns[0] + TWISTS.turns[1] * down));
    }
    if (!this.open) {
      const to = far > 0.1 ? Math.atan2(wish.x, wish.z) : this.course;
      this.turn += (clamp(wrap(to - this.course) * 2, -1, 1) * FALLS.turn * Math.min(1, far) - this.turn) * ease(4, dt);
    }
    const top = mix(FALLS.most, FALLS.head, this.head);
    const steer = mix(FALLS.steer, FALLS.aims, this.head);
    const air = (G / top ** 2) * this.speed() * (1 - s);
    v.x += ((1 - s) * wish.x * steer - air * v.x) * dt;
    v.z += ((1 - s) * wish.z * steer - air * v.z) * dt;
    v.y += (-(1 - s) * G - air * v.y) * dt;
    const { wing } = this;
    if (!wing) {
      this.course = wrap(this.course + this.turn * dt);
      return;
    }
    const own = soft((this.since - OPENS.own[0]) / (OPENS.own[1] - OPENS.own[0]));
    const k = ease(OPENS.ease * s + OPENS.firm * own, dt);
    if (this.clear < TWISTS.low) wing.straight(dt);
    wing.step(dt, this.open < 1 ? { left: 0, ahead: 0 } : wish);
    this.course = wrap(wing.course);
    this.turn += (wing.turn - this.turn) * ease(8, dt);
    const [x, y, z] = wing.way();
    v.x += (x - v.x) * k;
    v.z += (z - v.z) * k;
    v.y += (y - v.y) * k;
  }
}

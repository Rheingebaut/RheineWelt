// The nozzle on the ladder's basket and the water it throws. The keys push the nozzle, the nozzle moves with some weight, and every
// bit of water flies on as it left: so the arc follows a moment later, falls short, goes over the top, and drifts in the wind. Pure.
export interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds since it left the nozzle; below 0 = there is none. */
  age: number;
}

/** Bits of water in the air at most, and seconds between two of them. */
export const DROPS = 92;
const EVERY = 0.06;
/** m/s at the mouth with full pressure: from the ladder's basket the water climbs and falls on the roof instead of flying over it. */
const SPEED = 20;
const GRAVITY = 9.81;
/** What the air takes, per metre, and how much of the wind the water picks up a second. */
const DRAG = 0.0075;
const DRIFT = 0.55;
/** Radians a second the nozzle turns at most, how quickly it gets there, and its stops. */
const TURNS = 0.62;
const LIFTS = 0.42;
const WEIGHT = 3.2;
export const STOPS = { side: 1.25, low: -0.35, high: 1.05 };

export class Monitor {
  /** Heading (0 = north, positive = left) and pitch over the level, radians. */
  heading: number;
  pitch = 0.6;
  /** Share of the full pressure, 0 … 1. */
  pressure = 1;
  open = false;
  readonly drops: Drop[] = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: -1 }));
  /** Index of the drop that left last. */
  newest = 0;
  private speed = { side: 0, up: 0 };
  private due = 0;

  constructor(
    /** The middle of its reach. */
    readonly middle: number,
  ) {
    this.heading = middle;
  }

  /** `x` 1 = to the right, `y` 1 = up. `mouth`: where the water leaves. `hit` says whether a drop is stopped there; it is told where and takes it. */
  step(dt: number, keys: { x: number; y: number }, mouth: { x: number; y: number; z: number }, wind: { x: number; z: number }, hit: (d: Drop) => boolean): void {
    const ease = 1 - Math.exp(-WEIGHT * dt);
    this.speed.side += (-keys.x * TURNS - this.speed.side) * ease;
    this.speed.up += (keys.y * LIFTS - this.speed.up) * ease;
    const heading = this.heading + this.speed.side * dt;
    this.heading = Math.min(this.middle + STOPS.side, Math.max(this.middle - STOPS.side, heading));
    if (this.heading !== heading) this.speed.side = 0;
    const pitch = this.pitch + this.speed.up * dt;
    this.pitch = Math.min(STOPS.high, Math.max(STOPS.low, pitch));
    if (this.pitch !== pitch) this.speed.up = 0;

    for (const d of this.drops) {
      if (d.age < 0) continue;
      // small steps: a drop flies two metres in one picture
      const n = Math.max(1, Math.ceil(dt / 0.02));
      for (let i = 0; i < n && d.age >= 0; i++) this.fly(d, dt / n, wind, hit);
    }
    this.due -= dt;
    while (this.due <= 0) {
      this.due += EVERY;
      if (!this.open || this.pressure < 0.05) continue;
      this.newest = (this.newest + 1) % DROPS;
      const v = SPEED * Math.sqrt(this.pressure);
      const level = Math.cos(this.pitch) * v;
      Object.assign(this.drops[this.newest]!, { ...mouth, vx: -Math.sin(this.heading) * level, vy: Math.sin(this.pitch) * v, vz: -Math.cos(this.heading) * level, age: 0 });
    }
  }

  private fly(d: Drop, dt: number, wind: { x: number; z: number }, hit: (d: Drop) => boolean): void {
    const v = Math.hypot(d.vx, d.vy, d.vz);
    d.vx += (-DRAG * v * d.vx + DRIFT * wind.x) * dt;
    d.vy += (-DRAG * v * d.vy - GRAVITY) * dt;
    d.vz += (-DRAG * v * d.vz + DRIFT * wind.z) * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    d.age += dt;
    if (d.age > 6 || hit(d)) d.age = -1;
  }
}

// A hybrid drive as numbers: a store of energy, an electric motor that fills it while the car slows down and pushes
// while the driver gives gas, and an allowance that is given out anew every minute (a race gives it per lap).
// Pure rules, no physics and no drawing; index.ts puts them into a car. Joules, watts, newtons, m/s.

export interface HybridTraits {
  /** What the store holds. */
  capacity: number;
  /** What may leave it in one minute. */
  perMinute: number;
  /** The motor's most: pushing, slowing with the brake pedal, and slowing with the foot off the gas. */
  boost: number;
  recover: number;
  lift: number;
  /** Most force it gives, over all wheels it works on. */
  pull: number;
  /** Share of all that goes over the front axle. */
  front: number;
}

const MJ = 1e6;
const kW = 1e3;
export const HYBRIDS = {
  /** A strong motor at the front, the engine drives the rear. */
  proto_hybrid_v4: { capacity: 1.9 * MJ, perMinute: 3.6 * MJ, boost: 290 * kW, recover: 300 * kW, lift: 45 * kW, pull: 4600, front: 1 },
  /** Motors on both axles: the most power, and the soonest empty. */
  proto_hybrid_v6: { capacity: 1.9 * MJ, perMinute: 3.6 * MJ, boost: 340 * kW, recover: 340 * kW, lift: 55 * kW, pull: 5200, front: 0.55 },
  /** A small motor in the gearbox: rear wheels only, but it lasts. Stronger here than the 50 kW of the real one, or nobody would feel it. */
  proto_hybrid_v8: { capacity: 1.5 * MJ, perMinute: 3 * MJ, boost: 120 * kW, recover: 130 * kW, lift: 30 * kW, pull: 2200, front: 0 },
} as const satisfies Record<string, HybridTraits>;
export const hybridOf = (kind: string): HybridTraits | undefined => (HYBRIDS as Record<string, HybridTraits>)[kind];

/** Share of the braking that the motor may take; the rest is the discs'. */
const BLEND = 0.65;
/** Share of the recovered energy that arrives in the store. */
const KEEPS = 0.85;
/** m/s: below the first nothing is recovered, from the second on all of it. */
const SLOW = [3, 11] as const;
/** The pedal has to be this far down before the motor joins in; from the second value on it gives all. */
const PEDAL = [0.45, 0.85] as const;
/** Share of the top speed from which the push fades out. */
const FADES = 0.86;
/** Once empty it pushes again only from this share of the store on: else it would stutter with every spoonful. */
const AGAIN = 0.06;
/** Seconds the motor takes to its full power. */
const EASES = 0.18;
export const MINUTE = 60;

const share = (v: number, a = 0, b = 1): number => Math.max(0, Math.min(1, (v - a) / (b - a)));

export interface Moment {
  /** −1 … 1, as the driver has it. */
  throttle: number;
  /** m/s ahead. */
  speed: number;
  maxSpeed: number;
  /** Newtons of all brakes at full pedal. */
  brakes: number;
  /** Share of the push that a damaged car still has; 0 = none. Slowing needs none of it. */
  health?: number;
  /** False: wheels in the air, handbrake pulled. The motor rests. */
  free?: boolean;
}

export class HybridDrive {
  /** Joules in the store, and those that may still leave it in this minute. */
  charge: number;
  left: number;
  /** Watts at the wheels now: above nought it pushes, below it recovers. */
  power = 0;
  private clock = 0;
  private empty = false;

  constructor(readonly traits: HybridTraits) {
    this.charge = traits.capacity * 0.7;
    this.left = traits.perMinute;
  }

  /** One fixed step with somebody at the wheel. Returns newtons along the car: above nought ahead, below nought only the drag of a lifted foot, for the pedal's own braking is there already. */
  step(m: Moment, dt: number): number {
    const t = this.traits;
    if (!(dt > 0) || !Number.isFinite(dt)) return 0;
    if ((this.clock += dt) >= MINUTE) {
      this.clock %= MINUTE;
      this.left = t.perMinute;
    }
    const [speed, throttle] = [m.speed, Math.max(-1, Math.min(1, m.throttle))];
    if (m.free === false || !Number.isFinite(speed + throttle + m.maxSpeed + m.brakes)) return (this.power = 0);

    const rolls = share(speed, ...SLOW);
    if (throttle <= 0 && rolls > 0) {
      const wish = throttle < 0 ? Math.min(t.recover, -throttle * m.brakes * BLEND * speed) : t.lift;
      const room = (t.capacity - this.charge) / (KEEPS * dt);
      const watts = Math.min(this.eased(-wish * rolls, dt), room);
      this.charge = Math.min(t.capacity, this.charge + watts * KEEPS * dt);
      this.power = watts > 0 ? -watts : 0;
      if (this.charge > t.capacity * AGAIN) this.empty = false;
      return throttle < 0 ? 0 : this.power / speed;
    }

    if (throttle > 0 && speed > -0.8 && !this.empty) {
      const wish = Math.min(t.boost, t.pull * Math.max(1, speed)) * share(throttle, ...PEDAL) * (1 - share(speed / m.maxSpeed, FADES, 1)) * share(m.health ?? 1);
      const most = Math.min(this.charge, this.left) / dt;
      const watts = Math.min(this.eased(wish, dt), most);
      this.charge = Math.max(0, this.charge - watts * dt);
      this.left = Math.max(0, this.left - watts * dt);
      if (this.charge < 1) this.empty = true;
      this.power = watts;
      return watts / Math.max(1, speed);
    }
    return (this.power = 0);
  }

  /** The amount of power, rising softly and falling at once. */
  private eased(wish: number, dt: number): number {
    const was = this.power * wish > 0 ? Math.abs(this.power) : 0;
    const most = Math.max(this.traits.boost, this.traits.recover);
    return Math.min(Math.abs(wish), was + (most * dt) / EASES);
  }

  /** For the instruments: per cent of the store, megajoules left in this minute, kilowatts. */
  gauge(): { charge: number; left: number; kw: number } {
    return { charge: (this.charge / this.traits.capacity) * 100, left: this.left / MJ, kw: this.power / kW };
  }
}

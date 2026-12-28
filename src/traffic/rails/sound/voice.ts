// One train as a sound, worked out sample by sample: motors, gears, wheels, joints, brakes, fans. Every pitch follows the speed
// itself, so nothing is a loop that could click or run at a wrong pace. Runs in the audio thread (processor.ts) and, for tests and
// for listening without the game, anywhere else. Pure numbers, no audio in here.
import type { RailKind } from './kinds';

/** What the train does now. Sent some twenty times a second; in between it is followed smoothly. */
export interface RailState {
  /** Metres of its front along the track, m/s, and how its motors work: 1 = pull with all they have, −1 = brake with it. */
  s: number;
  v: number;
  pull: number;
  /** 0..1: brakes that rub. */
  rub: number;
  /** 1 / radius of the curve, 1/m. */
  curve: number;
  /** Metres behind the front where it is heard. */
  ear: number;
  /** 0..1: how much of the motors gets there. */
  motor: number;
  /** 0 = heard from outside, 1 = through its floor and walls. */
  inside: number;
  /** 0..1: the rail is wet and does not squeal. */
  wet: number;
  /** The compressor runs. */
  pump: boolean;
  /** Emergency brake: magnets on the rail. */
  magnets: boolean;
}
/** Of its track and its bodies, once. */
export interface RailBody {
  /** Metres behind the front end where its axles are. */
  axles: readonly number[];
  /** Metres of the track where a joint, a crossing or a set of points is hit, in order. */
  joints: readonly number[];
}

export const AT_REST: RailState = { s: 0, v: 0, pull: 0, rub: 0, curve: 0, ear: 0, motor: 1, inside: 0, wet: 0, pump: false, magnets: false };

const TAU = Math.PI * 2;
const BLOCK = 32;
/** Metres from the ear up to which single wheels are heard. */
const WHEELS = 26;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

/** A filter of second order whose pitch may move: state variable form, stays stable. */
class Band {
  private a = 0;
  private b = 0;
  private g = 0;
  private k = 1;
  private h = 1;
  constructor(private rate: number, hz: number, q: number) {
    this.tune(hz, q);
  }
  tune(hz: number, q: number): void {
    this.g = Math.tan((Math.PI * Math.min(hz, this.rate * 0.45)) / this.rate);
    this.k = 1 / q;
    this.h = 1 / (1 + this.g * (this.g + this.k));
  }
  low = 0;
  band = 0;
  high = 0;
  put(x: number): void {
    const v1 = this.h * (this.a + this.g * (x - this.b));
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.low = v2;
    this.band = v1 * this.k;
    this.high = x - this.k * v1 - v2;
  }
}

export class RailVoice {
  private to: RailState = { ...AT_REST };
  private now: RailState = { ...AT_REST };
  private fresh = true;
  /** Phases, in turns. */
  private ph = new Float64Array(24);
  private seed = 1;
  private hiss = 0;
  private hissPace = 1;
  private stage = 0;
  private sinceStep = 0;
  private fan: number;
  private squeal = 0;
  private wander = 0;
  private bite = 0;
  private carrier = 0;
  private ring: { hz: number; fall: number; inside: number; x: number; y: number; c: number; s: number }[];
  private hit = 0;
  private hitNoise = 0;
  private rumble: [Band, Band];
  private rough: [Band, Band];
  private rubs: Band;
  private airs: Band;
  private blow: [Band, Band];
  private body: Band;
  private flange: Band;
  private pumpOn = 0;
  private level = 0;

  constructor(private rate: number, private kind: RailKind, private train: RailBody) {
    this.fan = kind.fans.idle;
    // what rings when a wheel hits a joint: the rail outside, the body of the car inside
    const modes = [[62, 0.07, 1.5], [148, 0.05, 1], [410, 0.03, 0.35], [930, 0.016, 0.1], [2150, 0.009, 0.03]] as const;
    this.ring = modes.map(([hz, fall, inside]) => {
      const r = Math.exp(-1 / (fall * rate));
      return { hz, fall, inside, x: 0, y: 0, c: r * Math.cos((TAU * hz) / rate), s: r * Math.sin((TAU * hz) / rate) };
    });
    const two = (hz: number, q: number): [Band, Band] => [new Band(rate, hz, q), new Band(rate, hz, q)];
    this.rumble = two(90, 0.8);
    this.rough = two(400, 0.9);
    this.blow = two(kind.fans.hz * 1.6, 0.6);
    this.rubs = new Band(rate, 700, 0.7);
    this.airs = new Band(rate, 3400, 0.8);
    this.body = new Band(rate, 330, 1.1);
    this.flange = new Band(rate, 4300, 1.6);
  }

  set(state: RailState): void {
    for (const k of ['s', 'v', 'pull', 'rub', 'curve', 'ear', 'motor', 'inside', 'wet'] as const) if (!Number.isFinite(state[k])) return;
    // air goes out when the brake lets go, and a little when it is put on
    if (!this.fresh && this.kind.air) {
      if (state.rub < this.to.rub - 0.15) this.puff(0.8, 0.9);
      else if (state.rub > this.to.rub + 0.15) this.puff(0.35, 0.25);
    }
    this.to = { ...state };
    if (this.fresh || Math.abs(state.s - this.now.s) > 4) this.now = { ...state };
    this.fresh = false;
  }

  /** Air that is let out: how loud, and seconds until it is gone. */
  puff(loud: number, seconds: number): void {
    this.hiss = Math.max(this.hiss, loud);
    this.hissPace = seconds;
  }

  private noise(): number {
    // xorshift: the same for every run, so that a test hears the same
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x;
    return x / 2147483648;
  }

  /** Fills both ears. They differ in what comes from everywhere (rolling, fans), and are one in what has a note. */
  render(left: Float32Array, right: Float32Array): void {
    for (let i = 0; i < left.length; i += BLOCK) this.block(left, right, i, Math.min(left.length, i + BLOCK));
  }

  private block(left: Float32Array, right: Float32Array, from: number, end: number): void {
    const { kind, now, to, rate, ph } = this;
    const n = end - from;
    const dt = n / rate;
    const ease = (k: 'pull' | 'rub' | 'curve' | 'ear' | 'motor' | 'inside' | 'wet', seconds: number): void => void (now[k] += (to[k] - now[k]) * (1 - Math.exp(-dt / seconds)));
    now.v += (to.v - now.v) * (1 - Math.exp(-dt / 0.08));
    if (to.v < 0.02 && now.v < 0.02) now.v = 0;
    ease('pull', 0.12);
    ease('rub', 0.15);
    ease('curve', 0.3);
    ease('ear', 0.2);
    ease('motor', 0.25);
    ease('inside', 0.12);
    ease('wet', 1);
    const { v, inside } = now;
    // the state comes in steps; the place itself runs on and is pulled after it
    to.s += to.v * dt;
    const was = now.s;
    now.s += (v + clamp((to.s - now.s) * 2, -3, 3) * (v > 0 ? 1 : 0)) * dt;
    this.wheels(was, now.s, v);

    const load = Math.abs(now.pull);
    // ---- the step switch: as long as it pulls harder or goes faster, one step after another
    if (kind.steps) {
      const want = v > 0.05 && now.pull > 0.1 ? Math.round(clamp(v / 14) * 16 * clamp(0.4 + load) + 1) : 0;
      this.sinceStep += dt;
      if (want !== this.stage && this.sinceStep > (want ? kind.steps.every : 0.09)) {
        this.stage += Math.sign(want - this.stage);
        this.sinceStep = 0;
        this.hitNoise = Math.max(this.hitNoise, kind.steps.loud * now.motor * (want ? 1 : 0.5));
      }
    }

    // ---- pitches of this block, turns per sample
    const wheel = v / (Math.PI * kind.wheel);
    const motor = wheel * kind.gear;
    const mesh = wheel * kind.teeth;
    const fast = clamp(v / 9) ** 1.2;
    const near = now.motor;
    const whine = kind.whine * near * fast * (0.22 + 0.78 * load) * (1 - 0.5 * clamp((mesh - 1500) / 1800)) * 0.13;
    const growl = kind.growl * near * clamp(v / 1.2) * load * (1 - 0.45 * clamp(v / 16)) * 0.3;
    const pulses = (kind.pulses ?? 0) * near * load * clamp(v / 0.6) * 0.3;
    const inv = kind.inverter;
    const current = inv ? motor * inv.poles + (v > 0.05 ? 1.2 * now.pull : 0) : 0;
    let sing = 0;
    let base = 0;
    if (inv) {
      base = Math.max(0, current);
      const at = inv.chop.find((c) => base < c[0])!;
      const want = at[1] ? at[1] * base : at[2]!;
      // from one pace to the next within a few hundredths of a second
      this.carrier += (want - this.carrier) * (this.carrier ? 1 - Math.exp(-dt / 0.012) : 1);
      sing = inv.loud * near * clamp(load * 1.5) * clamp(base / 1.5) * (at[1] === 1 ? 0.35 : 1) * (1 - 0.6 * clamp(v / 22)) * 0.26;
    }
    // ---- fans follow the work slowly
    const fanTo = kind.fans.idle + (kind.fans.full - kind.fans.idle) * clamp(load * 1.3 + (v > 1 ? 0.15 : 0));
    this.fan += (fanTo - this.fan) * (1 - Math.exp(-dt / (fanTo > this.fan ? 3 : 7)));
    const fan = this.fan * near * 0.16;
    const fanHz = kind.fans.hz * (0.55 + 0.45 * (this.fan / kind.fans.full));
    this.pumpOn += ((to.pump ? 1 : 0) - this.pumpOn) * (1 - Math.exp(-dt / 0.35));
    const pump = kind.pump[1] * this.pumpOn * Math.max(0.25, near) * 0.5;
    const hum = kind.hum[1] * (0.35 + 0.65 * near) * 0.14;

    // ---- wheels on the rail
    const roll = kind.roll * (v / 14) ** 1.35;
    for (const b of this.rough) b.tune(clamp(v / 0.034, 160, 1500), 0.75);
    const rust = 1 + 0.18 * Math.sin(TAU * ph[0]!); // no wheel is quite round
    const low = roll * (0.4 + 0.4 * inside) * 1.15 * rust;
    const mid = roll * (1 - 0.15 * inside) * 0.36 * rust;
    // a curve that is tight for this car
    const { bend, hz, loud } = kind.squeal;
    const tight = bend ? clamp((now.curve - 1 / bend) * bend * 0.8) * clamp((v - 0.8) / 2) * clamp((17 - v) / 5) * (1 - 0.85 * now.wet) : 0;
    this.wander += (this.noise() - this.wander) * (1 - Math.exp(-dt / 0.25));
    const bites = tight > 0.02 && this.wander * 9 + tight > 0.45 ? tight : 0;
    this.squeal += (bites - this.squeal) * (1 - Math.exp(-dt / (bites > this.squeal ? 0.07 : 0.12)));
    const squeal = this.squeal * loud * (1 - 0.55 * inside) * 0.16;
    const squealHz = hz * (1 + 0.5 * this.wander + 0.012 * v);
    const scrape = tight * loud * (1 - 0.6 * inside) * 0.05;

    // ---- brakes: they rub, and bite just before it stands
    const rub = kind.rub * now.rub * clamp(v / 2) * 0.11;
    this.bite = now.rub * clamp(v / 0.25) * clamp((3.4 - v) / 2);
    const groan = this.bite * kind.rub * 0.12;
    const shriek = this.bite * kind.brakeSqueal * (1 - 0.6 * inside) * 0.12;
    const magnets = to.magnets && v > 0.4 ? 0.22 : 0;
    const falls = Math.exp(-1 / (this.hissPace * rate));

    const step = (i: number, hzNow: number): number => {
      const p = (ph[i]! += Math.min(hzNow, rate * 0.4) / rate);
      if (p >= 1) ph[i] = p - Math.floor(p);
      return ph[i]!;
    };
    const sin = (turns: number): number => Math.sin(TAU * turns);
    const c = this.carrier;
    const b2 = base * 2;
    const [rumbleL, rumbleR] = this.rumble;
    const [roughL, roughR] = this.rough;
    const [blowL, blowR] = this.blow;
    for (let i = from; i < end; i++) {
      const w1 = this.noise();
      const w2 = this.noise();
      const w3 = this.noise();
      let one = 0;
      // gears of two motors that are not quite alike
      step(0, wheel);
      if (whine > 1e-5) {
        const a = step(1, mesh);
        const b = step(2, mesh * 1.004);
        one += whine * rust * (sin(a) + 0.8 * sin(b) + 0.4 * sin(2 * a) + 0.16 * sin(3 * b));
      }
      if (growl > 1e-5) {
        const a = step(3, motor);
        const teeth = step(4, motor * 11);
        this.body.put(sin(a) + 0.7 * sin(2 * a + 0.1) + 0.6 * sin(3 * a) + 0.5 * sin(5 * a + 0.3) + 0.45 * sin(7 * a) + 0.55 * sin(teeth) + 0.25 * sin(2 * teeth));
        one += growl * (0.5 * this.body.band + 0.5 * this.body.low) * (1 + 0.35 * w1);
      }
      if (sing > 1e-5) {
        const p = step(5, c);
        const q = step(6, b2);
        one += sing * (0.55 * sin(p) + 0.6 * sin(p + q) + 0.6 * sin(p - q) + 0.35 * sin(2 * p + q / 2) + 0.35 * sin(2 * p - q / 2) + 0.12 * sin(3 * p) + 0.4 * sin(3 * q));
      }
      if (pulses > 1e-5) {
        const p = step(7, 100 / 3);
        // cut on late in each wave: a hard edge, with all the overtones of 33 hertz
        one += pulses * (0.5 * sin(p) + 0.55 * sin(2 * p) + 0.5 * sin(3 * p) + 0.3 * sin(6 * p + 0.2) + 0.2 * sin(9 * p) + 0.14 * sin(15 * p) + 0.1 * sin(21 * p) + 0.07 * sin(30 * p));
      }
      const h = step(8, kind.hum[0]);
      one += hum * (sin(h) + 0.5 * sin(2 * h) + 0.25 * sin(3 * h) + 0.12 * sin(6 * h));
      if (pump > 1e-5) {
        const p = step(9, kind.pump[0]);
        const stroke = Math.max(0, sin(p)) ** 3;
        one += pump * (stroke * (0.8 + 0.7 * w2) * 0.6 + 0.22 * sin(2 * p) + 0.2 * sin(3 * p) + 0.16 * sin(5 * p) + 0.1 * sin(9 * p));
      }
      const f = step(10, fanHz);
      one += fan * 0.22 * (sin(f) + 0.35 * sin(2 * f));

      if (squeal > 1e-6) {
        const p = step(11, squealHz);
        const q = step(12, squealHz * 2.34);
        one += squeal * (sin(p) + 0.35 * sin(2 * p) + 0.3 * sin(q)) * (0.8 + 0.4 * w3);
      }
      if (scrape > 1e-6) {
        this.flange.put(w3);
        one += scrape * this.flange.band;
      }
      if (rub > 1e-6) {
        this.rubs.put(w2);
        one += rub * (this.rubs.band + 0.5 * this.rubs.low) * (1 + 0.3 * sin(ph[0]!));
      }
      if (groan > 1e-6) {
        const p = step(13, 34 + 24 * v);
        one += groan * ((2 * p - 1) * 0.6 + 0.4 * sin(3 * p));
      }
      if (shriek > 1e-6) {
        const p = step(14, 2380 + 130 * v);
        one += shriek * (sin(p) + 0.4 * sin(step(15, 3710 + 210 * v)));
      }
      if (magnets) {
        const p = step(16, 47 + 2 * v);
        one += magnets * (0.6 * (2 * p - 1) + 0.5 * w1) * 0.5;
      }
      if (this.hiss > 1e-4) {
        this.hiss *= falls;
        this.airs.put(w1);
        one += this.hiss * kind.air * (this.airs.high * 0.35 + this.airs.band * 0.5) * (1 - 0.5 * inside) * 0.13;
      }
      // joints and switches ring
      const knock = this.hit + this.hitNoise * w1 * 0.35;
      this.hit = 0;
      this.hitNoise *= 0.996;
      let rings = 0;
      for (const m of this.ring) {
        const x = m.x * m.c - m.y * m.s + knock;
        m.y = m.x * m.s + m.y * m.c;
        m.x = x;
        rings += m.y * (inside * m.inside + (1 - inside) * (1.3 - 0.6 * m.inside));
      }
      one += rings * 0.12;

      rumbleL.put(w1);
      rumbleR.put(w2);
      roughL.put(w1);
      roughR.put(w3);
      blowL.put(w2);
      blowR.put(w1);
      const both = 0.3 * (rumbleL.low + rumbleR.low);
      const l = low * (both + 0.5 * rumbleL.low) + mid * roughL.band + fan * blowL.band * 0.5;
      const r = low * (both + 0.5 * rumbleR.low) + mid * roughR.band + fan * blowR.band * 0.5;
      this.level += (kind.loud - this.level) * (1 / (0.3 * rate));
      left[i] = soft((one + l) * this.level);
      right[i] = soft((one + r) * this.level);
    }
  }

  /** What the wheels near the ear run over between two places of the front. */
  private wheels(was: number, s: number, v: number): void {
    if (s <= was || v < 0.3) return;
    const { kind, now, train } = this;
    const [every, weak] = kind.weld;
    const hard = clamp(v / 12, 0.15, 1.2);
    for (const back of train.axles) {
      const away = Math.abs(back - now.ear);
      if (away > WHEELS) continue;
      const near = (1 - away / WHEELS) ** 2 * hard;
      const [a, b] = [was - back, s - back];
      const n = Math.floor(b / every);
      if (n !== Math.floor(a / every)) this.hit += near * weak * (0.5 + (((n * 7919) % 97) + 97) % 97 / 97); // no weld is like the next
      for (const j of train.joints) {
        if (j > b) break;
        if (j > a) this.hit += near;
      }
      // the flat place comes round once a turn
      const round = Math.PI * kind.wheel;
      if (kind.flat && away < 9 && Math.floor(b / round + back) !== Math.floor(a / round + back)) this.hit += near * kind.flat * 0.12;
    }
  }
}

/** Never harder than the speaker takes: round at the top. */
const soft = (x: number): number => (Math.abs(x) < 0.6 ? x : Math.sign(x) * (0.6 + 0.4 * Math.tanh((Math.abs(x) - 0.6) / 0.4)));

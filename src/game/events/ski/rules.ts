// The rules of skiing and shooting in this race, without pictures: rhythm and glide, breath and pulse, five discs, penalty loops, and
// rivals who do the same with a pace and an aim of their own. All tests of the race run on this file.
import { ahead, type SkiPlan } from './plan';

// ---------------------------------------------------------------- skiing
export const SKI = {
  /** m/s gained by a perfect stroke with one ski, and by pushing with both poles. */
  stroke: 0.62,
  poles: 0.8,
  /** Seconds between two strokes at a stand, and less per m/s; between two pushes with both poles. */
  beat: 0.74,
  beatFaster: 0.017,
  polesBeat: 1.02,
  /** Seconds off the beat at which nothing is left of a stroke. */
  slack: 0.6,
  /** Seconds off the beat that cost nothing. */
  clean: 0.1,
  /** What stops him, m/s²: snow and wind; low in the tuck the wind has less of him. */
  snow: 0.3,
  wind: 0.0112,
  windTuck: 0.0062,
  /** Strength used by a stroke, and more by one that comes too late or, dearer, too early; and what comes back a second, standing up and in the tuck. */
  cost: 0.0105,
  fight: 0.012,
  haste: 0.05,
  polesCost: 0.008,
  rest: 0.014,
  /** m/s a good stroke gives at least: empty and uphill he is slow, but he never stands still. */
  least: 1.8,
  restTuck: 0.045,
} as const;

export type Push = 'left' | 'right' | 'both';
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

export class Skiing {
  v = 0;
  /** 1 = fresh, 0 = he can hardly go on. */
  strength = 1;
  /** 0.3 = calm, 1 = as hard as it beats. */
  pulse = 0.35;
  tuck = false;
  /** Seconds since the last push, which it was, how well it came. */
  since = 9;
  last: Push | null = null;
  quality = 0;
  /** Good strokes in a row. */
  row = 0;
  private work = 0;

  /** Seconds between two pushes that would be just right now. */
  beat(push: Push = 'left'): number {
    return push === 'both' ? SKI.polesBeat : SKI.beat - SKI.beatFaster * Math.min(12, this.v);
  }

  /** Returns 0..1: how well it came. */
  push(which: Push): number {
    if (this.tuck) return 0;
    const first = this.since > 1.8;
    const off = first ? 0 : Math.abs(this.since - this.beat(which));
    let q = clamp(1 - Math.max(0, off - SKI.clean) / SKI.slack);
    // twice on the same leg is a stumble
    if (!first && which !== 'both' && which === this.last) q *= 0.2;
    const power = 0.6 + 0.4 * clamp(this.strength * 2.2);
    // a push that comes too early is a short one: haste brings no more than the rhythm
    const long = first ? 1 : clamp((this.since + 0.03) / this.beat(which)) ** 2;
    // both poles need some speed, one ski after the other pulls at any
    const gain = which === 'both' ? SKI.poles * clamp(0.45 + this.v / 7) : SKI.stroke;
    this.v = Math.max(this.v + gain * q * power * long, SKI.least * q);
    this.strength = clamp(this.strength - (which === 'both' ? SKI.polesCost : SKI.cost) - (this.since < this.beat(which) ? SKI.haste : SKI.fight) * (1 - q) * (first ? 0 : 1));
    this.work = Math.min(1, this.work + (which === 'both' ? 0.1 : 0.14) * (0.6 + 0.4 * q));
    this.row = q > 0.6 ? this.row + 1 : 0;
    this.quality = q;
    this.since = 0;
    this.last = which;
    return q;
  }

  /** `climb` = metres up per metre. */
  step(dt: number, climb: number): void {
    this.since += dt;
    const wind = this.tuck ? SKI.windTuck : SKI.wind;
    this.v = Math.max(0, this.v - (SKI.snow + wind * this.v * this.v + 9.81 * climb * 0.8) * dt);
    this.strength = clamp(this.strength + (this.tuck ? SKI.restTuck : SKI.rest) * dt);
    this.work = Math.max(0, this.work - 0.17 * dt);
    const want = 0.32 + 0.6 * this.work + 0.12 * (1 - this.strength);
    this.pulse += (clamp(want) - this.pulse) * Math.min(1, dt / (want > this.pulse ? 9 : 24));
  }

  /** Beats a minute, for the display. */
  get beats(): number {
    return Math.round(58 + 128 * this.pulse);
  }
}

// ---------------------------------------------------------------- shooting
export type Bout = 'prone' | 'standing';
/** Metres to the discs, and how large what counts is, metres. */
export const DISTANCE = 50;
export const DISC = { prone: 0.0225, standing: 0.0575 } as const;
/** Metres between two discs. */
export const APART = 0.26;
/** Seconds until the next shot can be fired, and how long one can hold one's breath. */
export const RELOAD = 1;
export const BREATH = 4;

export class Shooting {
  readonly hit = [false, false, false, false, false];
  shots = 0;
  /** Where he points, metres on the target from the middle disc: x to the right, y up. */
  aim = { x: -2 * APART, y: 0.12 };
  time = 0;
  /** Seconds of breath left. */
  breath: number = BREATH;
  private gasp = 0;
  private wait = 0.6;

  constructor(readonly bout: Bout, private pulse: number, private seed: number) {}

  get done(): boolean {
    return this.shots >= 5;
  }
  get missed(): number {
    return this.shots - this.hit.filter(Boolean).length;
  }
  get ready(): boolean {
    return this.wait <= 0 && !this.done;
  }

  /** The sight, with what breath and heart do to it. */
  get sight(): { x: number; y: number } {
    const { time: t, seed: s } = this;
    const r = this.reach;
    const beat = Math.max(0, Math.sin(t * (1 + this.pulse) * 2 * Math.PI)) ** 6;
    return {
      x: this.aim.x + r * (0.7 * Math.sin(t * 1.13 + s) + 0.3 * Math.sin(t * 2.71 + s * 2)),
      y: this.aim.y + r * (0.75 * Math.sin(t * 1.57 + s * 3) + 0.25 * Math.sin(t * 3.3 + s)) + r * 0.5 * beat,
    };
  }

  /** How far it sways, metres on the target. */
  get reach(): number {
    const calm = this.bout === 'prone' ? 0.03 : 0.075;
    return calm * (0.45 + 1.9 * this.pulse ** 2) * (this.gasp > 0 ? 1.6 : 1) * (this.holding ? 0.4 : 1);
  }
  private holding = false;

  step(dt: number, dx: number, dy: number, hold: boolean): void {
    this.time += dt;
    this.wait -= dt;
    this.gasp -= dt;
    this.pulse += (0.33 - this.pulse) * Math.min(1, dt / 26); // it calms down while he waits
    this.holding = hold && this.breath > 0 && this.gasp <= 0;
    this.breath = this.holding ? this.breath - dt : Math.min(BREATH, this.breath + dt * 1.4);
    if (this.breath <= 0) this.gasp = 2;
    this.aim.x = clamp(this.aim.x + dx, -0.9, 0.9);
    this.aim.y = clamp(this.aim.y + dy, -0.35, 0.35);
  }

  /** The disc hit, 'miss', or null: not loaded yet. */
  fire(): number | 'miss' | null {
    if (!this.ready) return null;
    this.shots++;
    this.wait = RELOAD;
    const at = this.sight;
    const i = this.hit.findIndex((down, k) => !down && Math.hypot(at.x - (k - 2) * APART, at.y) < DISC[this.bout]);
    // the shot moves the rifle a little
    this.aim.y += 0.02;
    if (i < 0) return 'miss';
    this.hit[i] = true;
    return i;
  }
}

// ---------------------------------------------------------------- the race
export interface Length {
  id: string;
  name: string;
  laps: number;
  /** Bouts in their order: the first at the range on the second lap, and so on. */
  bouts: Bout[];
  /** Seconds the rivals start before or after the player; empty = all together. */
  gaps?: number[];
}

export interface RivalDef {
  name: string;
  team: string;
  /** m/s on the flat. */
  pace: number;
  prone: number;
  standing: number;
  colours: [number, number, number];
}

export type Stage = 'wait' | 'ski' | 'range' | 'penalty' | 'done';
export interface Runner {
  name: string;
  team: string;
  /** null = the player. */
  def: RivalDef | null;
  stage: Stage;
  /** Metres skied along the track since the start line, laps included. */
  d: number;
  v: number;
  /** Bouts done, misses of each. */
  misses: number[];
  /** Penalty loops still to do, and metres into the present one. */
  loops: number;
  round: number;
  /** Seconds in the present stage. */
  t: number;
  /** Of a rival at the range: what falls when. */
  plan: { at: number; hit: boolean }[];
  /** Which lane he has. */
  lane: number;
  /** Seconds after the first start he may go, and when he was through. */
  from: number;
  time: number | null;
  /** Metres right of the middle. */
  u: number;
}

/** Seconds a rival needs from the track to his first shot, between two, and back. */
const SETTLES = 11;
const RISES = 6;

export class Race {
  time = 0;
  readonly runners: Runner[];
  readonly me: Runner;
  /** Metres from the start line to where the range begins, ends, and to the penalty loop. */
  readonly marks: { in: number; out: number; gate: number; lap: number; penalty: number };

  constructor(plan: Pick<SkiPlan, 'loop' | 'penalty' | 'start' | 'rangeIn' | 'rangeOut' | 'gate'>, readonly length: Length, rivals: readonly RivalDef[], private random: () => number = Math.random) {
    const lap = plan.loop.length;
    this.marks = { in: ahead(plan.start, plan.rangeIn, lap), out: ahead(plan.start, plan.rangeOut, lap), gate: ahead(plan.start, plan.gate, lap), lap, penalty: plan.penalty.length };
    const runner = (def: RivalDef | null, i: number): Runner => {
      const from = def && length.gaps ? length.gaps[(i - 1) % length.gaps.length]! : 0;
      return { name: def?.name ?? '', team: def?.team ?? '', def, stage: 'wait', d: length.gaps ? 0 : -Math.floor(i / 3) * 2.4, v: 0, misses: [], loops: 0, round: 0, t: 0, plan: [], lane: i, from, time: null, u: ((i % 3) - 1) * 1.4 };
    };
    this.runners = [runner(null, 0), ...rivals.map((r, i) => runner(r, i + 1))];
    this.me = this.runners[0]!;
    // who starts before the player starts before zero: then the first of them starts the clock
    const first = Math.min(...this.runners.map((r) => r.from));
    for (const r of this.runners) r.from -= first;
  }

  get goal(): number {
    return this.length.laps * this.marks.lap;
  }

  /** Metres to where the next bout begins; null = none is left. */
  toRange(r: Runner): number | null {
    const n = r.misses.length;
    return n < this.length.bouts.length ? (n + 1) * this.marks.lap + this.marks.in - r.d : null;
  }

  /** Place in the race, 1 = first: who is through goes by time, the others by the way they still have, penalty loops included. */
  place(r: Runner = this.me): number {
    const left = (o: Runner): number => (o.time !== null ? o.time - o.from - 1e6 : this.goal - o.d + o.loops * this.marks.penalty - o.round);
    return 1 + this.runners.filter((o) => o !== r && left(o) < left(r)).length;
  }

  /** The table at the end; whoever is still under way gets the time he would need. */
  table(): { name: string; team: string; me: boolean; time: number; misses: number[] }[] {
    return this.runners
      .map((r) => ({ name: r.name, team: r.team, me: !r.def, misses: r.misses, time: (r.time ?? this.time + (this.goal - r.d + r.loops * this.marks.penalty) / (r.def?.pace ?? 5) + (this.length.bouts.length - r.misses.length) * 32) - (this.length.gaps ? 0 : r.from) }))
      .sort((a, b) => a.time - b.time);
  }

  /** The player has left the range with so many misses. */
  leaveRange(misses: number): void {
    this.done(this.me, misses);
  }

  /** The player has skied so many metres on. */
  move(metres: number): void {
    const { me } = this;
    if (me.stage === 'penalty') this.round(me, metres);
    else if (me.stage === 'ski') this.on(me, metres);
  }

  /** The clock and the rivals. `climb` = metres up per metre, at so many metres from the start line. */
  step(dt: number, climb: (d: number) => number): void {
    this.time += dt;
    for (const r of this.runners) {
      r.t += dt;
      if (r.stage === 'wait' && this.time >= r.from) this.to(r, 'ski');
      if (!r.def) continue;
      if (r.stage === 'range') {
        const last = r.plan[r.plan.length - 1]!.at + RISES;
        if (r.t >= last) this.done(r, r.plan.filter((p) => !p.hit).length);
        continue;
      }
      if (r.stage !== 'ski' && r.stage !== 'penalty') continue;
      const slope = r.stage === 'ski' ? climb(r.d) : 0;
      // tired towards the end, faster on the last 200 metres
      const left = this.goal - r.d;
      const want = r.def.pace * (1 - 0.05 * (r.d / this.goal)) * (left < 200 ? 1.06 : 1) * (1 - 4.2 * Math.max(-0.075, slope)) * (r.stage === 'penalty' ? 0.88 : 1);
      r.v += (want - r.v) * Math.min(1, dt / 1.6);
      if (r.stage === 'penalty') this.round(r, r.v * dt);
      else this.on(r, r.v * dt);
    }
  }

  private to(r: Runner, stage: Stage): void {
    r.stage = stage;
    r.t = 0;
  }

  private on(r: Runner, metres: number): void {
    const range = this.toRange(r);
    r.d += metres;
    if (range !== null && metres >= range) {
      r.d = r.d - metres + range;
      this.to(r, 'range');
      if (r.def) {
        const share = r.def[this.length.bouts[r.misses.length]!];
        let at = SETTLES + this.random() * 4;
        r.plan = Array.from({ length: 5 }, () => ({ at: (at += 1.9 + this.random() * 1.8), hit: this.random() < share }));
      }
      return;
    }
    // the gate of the penalty loop, on the way back from the range
    if (r.loops > 0) {
      const gate = r.misses.length * this.marks.lap + this.marks.gate;
      if (r.d >= gate) {
        r.d = gate;
        r.round = 0;
        this.to(r, 'penalty');
      }
      return;
    }
    if (r.d >= this.goal) {
      r.time = this.time;
      this.to(r, 'done');
    }
  }

  private round(r: Runner, metres: number): void {
    r.round += metres;
    if (r.round < this.marks.penalty) return;
    r.round -= this.marks.penalty;
    if (--r.loops > 0) return;
    r.round = 0;
    this.to(r, 'ski');
  }

  private done(r: Runner, misses: number): void {
    r.misses.push(misses);
    r.loops = misses;
    r.d += this.marks.out - this.marks.in;
    this.to(r, 'ski');
  }
}

export const clockOf = (seconds: number): string => {
  const t = Math.round(seconds * 10);
  return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, '0')},${t % 10}`;
};

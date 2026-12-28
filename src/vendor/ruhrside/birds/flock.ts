// How birds scatter and come back, from ruhrside.com: the nearest leave first, steeply up and away from the one who came,
// they circle over the place, come down again one after the other and peck about; or fly off when nothing is free or
// somebody is still there. Their headings: 0 = +z.
import { clamp, ease, wrap } from '../sums';

export interface BirdKind {
  size: number;
  /** m/s, beats of the wings per second, share of the time it glides. */
  speed: number;
  flap: number;
  glide: number;
  /** Metres at which somebody who walks past frightens it, and how fast it walks itself. */
  fear: number;
  walk: number;
  looks: readonly number[];
}

export interface Spot { x: number; y: number; z: number }
export interface Around {
  /** Metres free along a heading, at most 26. */
  free(from: Spot, heading: number): number;
  /** Ground one can stand on there, near this height; null = none. */
  stand(x: number, z: number, y: number): number | null;
}
export interface Comes { x: number; y: number; z: number; speed: number; car: boolean }

export interface FlyingBird extends Spot {
  vx: number;
  vy: number;
  vz: number;
  h: number;
  pitch: number;
  bank: number;
  state: 'wait' | 'climb' | 'fly' | 'land' | 'sit';
  /** Seconds in this state; sitting: until it does the next thing. */
  t: number;
  wait: number;
  spread: number;
  flap: number;
  tips: number;
  beat: number;
  peck: number;
  pecking: number;
  bob: number;
  step: number;
  stance: number;
  size: number;
  look: number;
  /** Its place in the flock. */
  ox: number;
  oy: number;
  oz: number;
  gliding: number;
  luck: number;
  /** Not seen before it leaves the leaves. */
  hidden: boolean;
  from: Spot;
  way: { heading: number; free: number };
  spot: Spot | null;
  down: { heading: number; free: number } | null;
  near: boolean;
  goal: (Spot & { hurry: boolean }) | null;
  turn: number | null;
  v: number;
}

const FULL = Math.PI * 2;
/** Seconds: nobody follows the first ones at once; how long they fly off for before they are gone. */
const LATER = 0.8;
const GONE = 22;

/** The way with most room, rather away than towards. */
function freeWay(around: Around, from: Spot, luck: number, away: number | null): { heading: number; free: number } {
  let best = { heading: 0, free: 0, score: -1 };
  for (let i = 0; i < 8; i++) {
    const heading = luck * Math.PI + (i * Math.PI) / 4;
    const free = around.free(from, heading);
    const score = free * (away === null ? 1 : 0.55 + 0.45 * Math.cos(heading - away));
    if (score > best.score) best = { heading, free, score };
  }
  return best;
}

export class Flock {
  readonly birds: FlyingBird[] = [];
  mode: 'up' | 'landing' | 'down' | 'leave' = 'up';
  private t = 0;
  private until: number;
  private away: number | null = null;
  private phase: number;
  private spin: number;
  private out = 0;
  private clock = 0;

  /** `places`: where they sit in the leaves; `top`: height over all roofs near. */
  constructor(readonly kind: BirdKind, readonly x: number, readonly y: number, readonly z: number, private top: number, places: readonly Spot[], from: { x: number; z: number }, private around: Around, private random: () => number = Math.random) {
    this.phase = random() * FULL;
    this.spin = random() < 0.5 ? 1 : -1;
    for (const p of places) {
      this.birds.push({
        ...p, vx: 0, vy: 0, vz: 0, h: random() * FULL, pitch: 0, bank: 0, state: 'sit', t: 0, wait: 0, spread: 0, flap: 0, tips: 0, beat: random() * FULL, peck: 0, pecking: 0, bob: 0, step: 0, stance: 1,
        size: kind.size * (0.93 + random() * 0.14), look: kind.looks[Math.floor(random() * kind.looks.length)]!, ox: random() - 0.5, oy: random(), oz: random() - 0.5, gliding: random() * 4, luck: random(),
        hidden: true, from: p, way: { heading: 0, free: 0 }, spot: null, down: null, near: false, goal: null, turn: null, v: 0,
      });
    }
    this.until = this.rand(7, 14);
    this.scare(from.x, from.z);
  }

  private rand(a: number, b: number): number {
    return a + this.random() * (b - a);
  }

  get gone(): boolean {
    return !this.birds.length;
  }

  /** They are on the ground already, and stay there for as long as nobody comes. */
  rest(): void {
    this.mode = 'down';
    this.t = 0;
    this.until = Infinity;
    for (const b of this.birds) Object.assign(b, { state: 'sit', hidden: false, wait: 0, t: this.random() * 4 });
  }

  /** Off they go, the nearest first. */
  scare(x: number, z: number): void {
    if (this.mode === 'leave') return;
    if (this.mode === 'up' && this.t > 0) return void (this.until = Math.max(this.until, this.t + 6));
    this.until = this.rand(7, 14);
    this.mode = 'up';
    this.t = 0;
    this.away = Math.atan2(this.x - x, this.z - z);
    const nearest = Math.min(...this.birds.map((b) => Math.hypot(b.x - x, b.z - z)));
    for (const b of this.birds) {
      b.luck = this.random();
      if (b.state === 'sit') {
        b.state = 'wait';
        b.wait = Math.min(0.9, (Math.hypot(b.x - x, b.z - z) - nearest) / 14) + this.random() * 0.18;
      } else if (b.state === 'land') b.state = 'fly';
    }
  }

  /** `comes`: everybody who moves near them. True when they are frightened anew. */
  update(dt: number, comes: readonly Comes[]): boolean {
    this.t += dt;
    this.clock += dt;
    let scared = false;
    if (this.mode === 'down' || this.mode === 'landing') {
      const who = comes.find((c) => this.fears(c));
      if (who) {
        this.scare(who.x, who.z);
        scared = true;
      }
    }
    if (this.mode === 'down' && this.t > this.until) this.leave();
    else if (this.mode === 'up' && this.t > this.until - LATER) this.settle(comes);
    else if (this.mode === 'landing') {
      if (this.birds.every((b) => b.state === 'sit')) {
        this.mode = 'down';
        this.t = 0;
        this.until = this.rand(20, 60);
      } else if (this.t > 25) this.leave();
    } else if (this.mode === 'leave' && this.t > GONE) this.birds.length = 0;
    this.phase += (this.spin * this.kind.speed * dt) / this.round();
    for (const b of this.birds) this.move(b, dt);
    return scared;
  }

  private fears(c: Comes): boolean {
    if (this.mode === 'landing') return c.speed > 0.4 && Math.hypot(c.x - this.x, c.z - this.z) < 4 + this.kind.fear * 0.5 && Math.abs(c.y - this.y) < 5;
    const reach = c.car ? (c.speed < 0.8 ? 0.4 : 1.6 + Math.min(14, c.speed * 0.75)) + 1 : 0.3 + (c.speed < 0.3 ? 0.7 : this.kind.fear * (0.45 + 0.28 * c.speed));
    return this.birds.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < reach && Math.abs(b.y - c.y) < 3);
  }

  /** Down again beside the bush, where there is ground for all of them and nobody stands. */
  private settle(comes: readonly Comes[]): void {
    const n = this.birds.length;
    const wide = 2 + Math.sqrt(n) * 1.1;
    const spots: Spot[] = [];
    if (!comes.some((c) => Math.hypot(c.x - this.x, c.z - this.z) < 6 + this.kind.fear)) for (let i = 0; i < n * 8 && spots.length < n; i++) {
      const [a, r] = [this.random() * FULL, 1.6 + Math.sqrt(this.random()) * wide];
      const [x, z] = [this.x + Math.sin(a) * r, this.z + Math.cos(a) * r];
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 0.42)) continue;
      const y = this.around.stand(x, z, this.y);
      if (y !== null) spots.push({ x, y, z });
    }
    if (spots.length < n) return this.leave();
    this.mode = 'landing';
    this.t = 0;
    [...this.birds].sort((a, b) => a.ox - b.ox).forEach((b, i) => {
      Object.assign(b, { state: 'land', spot: spots[i], near: false, down: null, wait: LATER + i * 0.16 + this.random() * 0.3, luck: this.random() });
    });
  }

  private leave(): void {
    this.mode = 'leave';
    this.t = 0;
    this.out = this.random() * FULL;
    for (const b of this.birds) {
      if (b.state === 'sit') [b.state, b.wait] = ['wait', LATER + this.random() * 1.6];
      else if (b.state !== 'wait') b.state = 'fly';
    }
  }

  /** Metres round which they circle. */
  private round(): number {
    return this.kind.speed * 1.5 + this.birds.length * 0.3;
  }

  private move(b: FlyingBird, dt: number): void {
    if (b.state === 'sit') return this.sit(b, dt);
    if (b.state === 'wait') {
      b.wait -= dt;
      if (b.wait > 0) return b.hidden ? undefined : this.sit(b, dt);
      b.state = 'climb';
      b.t = 0;
      b.hidden = false;
      b.goal = null;
      b.from = { x: b.x, y: b.y, z: b.z };
      b.way = freeWay(this.around, b, b.luck, this.away);
      const pace = Math.min(1.2, b.way.free * 0.3);
      [b.vx, b.vy, b.vz] = [Math.sin(b.way.heading) * pace, 2.6, Math.cos(b.way.heading) * pace];
    }
    b.t += dt;
    const high = this.top + 1 + b.oy * 5;
    let to: Spot;
    let pace = this.kind.speed;
    let turns = 16;
    if (b.state === 'climb') {
      const far = Math.min(b.way.free * 0.5, 12);
      const wide = Math.min(1.6, far * 0.15);
      to = { x: b.from.x + Math.sin(b.way.heading) * far + b.ox * wide, y: high, z: b.from.z + Math.cos(b.way.heading) * far + b.oz * wide };
      pace = Math.min(pace, 4.5 + b.t * 3);
      turns = 24;
      if (b.y > high - 0.6 || b.t > 14) b.state = 'fly';
    } else if (b.state === 'land' && b.wait <= 0 && b.spot) {
      const { spot } = b;
      b.down ??= freeWay(this.around, { ...spot, y: spot.y + 0.5 }, b.luck, null);
      const far = Math.min(b.down.free * 0.45, 10);
      to = b.near ? spot : { x: spot.x + Math.sin(b.down.heading) * far, y: high, z: spot.z + Math.cos(b.down.heading) * far };
      const left = Math.hypot(to.x - b.x, to.y - b.y, to.z - b.z);
      if (b.near) {
        pace = clamp(left * 1.5, 0.9, 6);
        turns = 26;
        if (left < 0.2) return this.touch(b, spot);
      } else {
        pace = clamp(left * 1.3, 3, pace);
        if (left < 1.4 || (b.t > 12 && left < 3)) b.near = true;
      }
    } else if (this.mode === 'leave' && this.t > LATER) {
      to = { x: b.x + Math.sin(this.out) * 30 + b.ox * 4, y: this.top + 2 + this.t * 0.5, z: b.z + Math.cos(this.out) * 30 + b.oz * 4 };
    } else {
      if (b.state === 'land') {
        b.wait -= dt;
        b.t = 0;
      }
      const a = this.phase + b.ox * 0.9 + this.spin * 0.5;
      const r = this.round() + b.oz * 4;
      to = { x: this.x + Math.sin(a) * r, y: high + 2 + Math.sin(this.phase * 0.7) * 1.2, z: this.z + Math.cos(a) * r };
    }
    this.steer(b, to, pace, turns, dt);
  }

  private steer(b: FlyingBird, to: Spot, pace: number, turns: number, dt: number): void {
    const [x, y, z] = [to.x - b.x, to.y - b.y, to.z - b.z];
    const far = Math.hypot(x, y, z) || 1;
    const [ax, ay, az] = [(x / far) * pace - b.vx, (y / far) * pace - b.vy, (z / far) * pace - b.vz];
    const more = Math.hypot(ax, ay, az);
    const k = more > turns * dt ? (turns * dt) / more : 1;
    b.vx += ax * k;
    b.vy += ay * k;
    b.vz += az * k;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const over = Math.hypot(b.vx, b.vz);
    let turned = 0;
    if (over > 0.4) b.h += turned = wrap(Math.atan2(b.vx, b.vz) - b.h) * ease(8, dt);
    const slow = clamp(1 - over / 5, 0, 1);
    b.pitch += (clamp(Math.atan2(b.vy, Math.max(over, 3)), -0.5, 0.6) + slow * 0.55 - b.pitch) * ease(7, dt);
    b.bank += (clamp((-turned / Math.max(dt, 0.001)) * 0.35, -0.8, 0.8) - b.bank) * ease(6, dt);
    b.stance += ((b.near && slow > 0.3 ? 0.8 : 0) - b.stance) * ease(7, dt);
    b.spread += (1 - b.spread) * ease(12, dt);
    b.peck -= b.peck * ease(10, dt);
    b.gliding += dt;
    const works = clamp(0.45 + b.vy * 0.2 + slow * 0.6, 0, 1);
    const glides = works < 0.5 && b.gliding % 4 < 4 * this.kind.glide;
    b.beat += dt * FULL * this.kind.flap * (0.75 + 0.45 * works);
    b.flap += ((glides ? 0.14 : Math.sin(b.beat) * (0.5 + 0.5 * works)) - b.flap) * ease(glides ? 10 : 60, dt);
    b.tips += ((glides ? 0.2 : Math.sin(b.beat - 0.95) * (0.52 + 0.52 * works)) - b.tips) * ease(glides ? 8 : 60, dt);
  }

  private touch(b: FlyingBird, spot: Spot): void {
    Object.assign(b, { ...spot, state: 'sit', goal: null, near: false, t: this.random() * 2, vx: 0, vy: 0, vz: 0 });
  }

  /** On the ground: it folds its wings, looks about, pecks and walks a little. */
  private sit(b: FlyingBird, dt: number): void {
    const rest = ease(9, dt);
    for (const k of ['spread', 'flap', 'tips', 'pitch', 'bank'] as const) b[k] -= b[k] * rest;
    b.stance += (1 - b.stance) * ease(8, dt);
    b.t -= dt;
    if (b.goal) {
      const [x, z] = [b.goal.x - b.x, b.goal.z - b.z];
      const far = Math.hypot(x, z);
      b.v += (this.kind.walk * (b.goal.hurry ? 3 : 1) - b.v) * rest;
      const go = Math.min(far, b.v * dt);
      b.turn = null;
      b.h += wrap(Math.atan2(x, z) - b.h) * rest;
      b.peck -= b.peck * ease(10, dt);
      if (far > 1e-4) {
        b.x += (x / far) * go;
        b.z += (z / far) * go;
        b.y += (b.goal.y - b.y) * Math.min(1, go / far);
      }
      b.step += (go / (0.07 * b.size)) * Math.PI;
      // the head stays where it is while the body goes on, then it comes after
      const e = (b.step / Math.PI) % 1;
      const s = clamp((e - 0.68) / 0.32, 0, 1);
      b.bob = 0.022 * (e < 0.68 ? 1 - (2 * e) / 0.68 : -1 + 2 * s * s * (3 - 2 * s));
      if (far < 0.03) Object.assign(b, { goal: null, v: 0, t: 0.3 + this.random() * 1.5 });
      return;
    }
    b.bob -= b.bob * ease(8, dt);
    if (b.turn !== null) {
      const left = wrap(b.turn - b.h);
      const by = clamp(left, -4 * dt, 4 * dt);
      b.h += by;
      b.step += Math.abs(by) * 2.6;
      if (Math.abs(left) < 0.02) b.turn = null;
    } else b.step = Math.round(b.step / Math.PI) * Math.PI;
    b.pecking = Math.max(0, b.pecking - dt);
    const nod = Math.cos(this.clock * 11 + b.ox * 30);
    b.peck += ((b.pecking > 0 ? 0.62 + 0.38 * Math.sign(nod) * Math.abs(nod) ** 0.5 : 0) - b.peck) * ease(19, dt);
    if (b.t > 0 || b.state === 'wait') return;
    b.t = 0.6 + this.random() * 2.4;
    const what = this.random();
    if (what < 0.45) b.pecking = 0.5 + this.random() * 1.4;
    else if (what < 0.8) {
      const lost = Math.hypot(b.x - this.x, b.z - this.z) > 4 + this.birds.length * 0.15;
      const h = lost ? Math.atan2(this.x - b.x, this.z - b.z) + this.random() - 0.5 : b.h + (this.random() - 0.5) * 2.6;
      const far = 0.3 + this.random() * 1.1;
      const [x, z] = [b.x + Math.sin(h) * far, b.z + Math.cos(h) * far];
      const y = this.around.stand(x, z, b.y);
      if (y !== null && Math.abs(y - b.y) < 0.06 + far * 0.1 && !this.birds.some((o) => o !== b && Math.hypot(o.x - x, o.z - z) < 0.42 * this.kind.size)) b.goal = { x, y, z, hurry: false };
    } else b.turn = b.h + (this.random() - 0.5) * 1.8;
  }
}

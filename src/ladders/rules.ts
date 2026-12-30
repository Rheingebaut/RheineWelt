// Quay ladders and how one climbs them: the geometry of a ladder, who is near enough to take hold, and the climb as
// a small state machine. No drawing, no physics. docs/dev/ladders.md.

export interface V {
  x: number;
  y: number;
  z: number;
}

export interface Ladder {
  /** Stays for good. */
  id: string;
  /** The run from the foot to the edge of the deck, at least two points, rising. Upright on a quay wall, sloping on a bank of stones. */
  path: V[];
  /** Unit vector from the wall towards the water. */
  out: { x: number; z: number };
  /** Where somebody stands on top: on the deck, behind the edge. */
  stand: V;
}

export const CLIMB = {
  /** m/s along the ladder. */
  speed: 1.1,
  /** The climber's feet stand this far out from the run of the ladder. */
  off: 0.3,
  /** Metres from the ladder, in the plan, at which one can take hold: below and on top. */
  reach: 1.5,
  reachTop: 1.7,
  /** A ladder is only offered where there is this much to climb: more than one could step up. */
  least: 0.6,
  /** Feet this far below the deck: from there he steps over the edge. */
  over: 0.9,
  overSeconds: 1.2,
  mountSeconds: 0.35,
  /** In water his feet hang this far below the surface before he lets go. */
  sink: 0.9,
};

/** The surface under a place: the ground, or the water's surface where `wet`. */
export type Surface = (x: number, z: number) => { y: number; wet: boolean } | null;

const dist = (a: V, b: V): number => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

export const lengthOf = (l: Ladder): number => l.path.reduce((s, p, i) => (i ? s + dist(l.path[i - 1]!, p) : 0), 0);

/** The point `s` metres up the run, and the direction of the run there. */
export function pointAt(l: Ladder, s: number): { p: V; dir: V } {
  let rest = Math.max(0, s);
  for (let i = 1; ; i++) {
    const [a, b] = [l.path[i - 1]!, l.path[i]!];
    const d = dist(a, b);
    if (rest <= d || i === l.path.length - 1) {
      const t = d ? Math.min(1, rest / d) : 0;
      return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }, dir: { x: (b.x - a.x) / (d || 1), y: (b.y - a.y) / (d || 1), z: (b.z - a.z) / (d || 1) } };
    }
    rest -= d;
  }
}

/** The place of the run nearest to a point, in metres from the foot. */
export function nearest(l: Ladder, q: V): number {
  let best = { s: 0, d: Infinity };
  let done = 0;
  for (let i = 1; i < l.path.length; i++) {
    const [a, b] = [l.path[i - 1]!, l.path[i]!];
    const len = dist(a, b);
    const t = len ? Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y) + (q.z - a.z) * (b.z - a.z)) / (len * len))) : 0;
    const d = Math.hypot(a.x + (b.x - a.x) * t - q.x, a.y + (b.y - a.y) * t - q.y, a.z + (b.z - a.z) * t - q.z);
    if (d < best.d) best = { s: done + len * t, d };
    done += len;
  }
  return best.s;
}

/** Where on the run the climber steps over the edge. */
export function topOf(l: Ladder): number {
  const length = lengthOf(l);
  const y = l.stand.y - CLIMB.over;
  let done = 0;
  for (let i = 1; i < l.path.length; i++) {
    const [a, b] = [l.path[i - 1]!, l.path[i]!];
    const len = dist(a, b);
    if (b.y >= y && b.y > a.y) return Math.max(length - CLIMB.over, done + len * Math.max(0, (y - a.y) / (b.y - a.y)));
    done += len;
  }
  return Math.max(0, length - CLIMB.over);
}

/** Can somebody whose feet are at `feet` take hold of it: from below going up, or from the deck going down? */
export function reachOf(l: Ladder, feet: V, surface: Surface): 'up' | 'down' | null {
  const top = l.path[l.path.length - 1]!;
  if (Math.abs(feet.y - l.stand.y) < 0.7) {
    const near = Math.min(Math.hypot(feet.x - top.x, feet.z - top.z), Math.hypot(feet.x - l.stand.x, feet.z - l.stand.z));
    if (near > CLIMB.reachTop) return null;
    // is there anything to climb down to, or is it all under water?
    const low = surface(top.x + l.out.x, top.z + l.out.z);
    return !low || l.stand.y - low.y >= CLIMB.least ? 'down' : null;
  }
  if (l.stand.y - feet.y < CLIMB.least) return null;
  const { p } = pointAt(l, nearest(l, feet));
  if (Math.hypot(feet.x - p.x, feet.z - p.z) > CLIMB.reach || feet.y - p.y > 1.2 || p.y - feet.y > 2.5) return null;
  return 'up';
}

export interface ClimbInput {
  /** 1 = up, -1 = down, 0 = hold on. */
  dir: number;
  letGo: boolean;
}

export type Phase = 'mount' | 'climb' | 'over' | 'under';

export interface Step {
  /** The climber's feet. */
  feet: V;
  /** 'top': he stands on the deck. 'bottom': back in the water or on the ground. 'drop': he let go. */
  done: 'top' | 'bottom' | 'drop' | null;
}

export class Climb {
  phase: Phase;
  /** Metres up the run. */
  s: number;
  /** Share of the step over the edge or of taking hold. */
  t = 0;
  /** Metres climbed so far, up and down alike: drives hands and feet. */
  climbed = 0;
  moving = false;
  private from: V;
  private top: number;

  constructor(readonly ladder: Ladder, from: V, way: 'up' | 'down', private surface: Surface) {
    this.from = { ...from };
    this.top = topOf(ladder);
    if (way === 'down') {
      this.phase = 'under';
      this.t = 1;
      this.s = this.top;
    } else {
      this.phase = 'mount';
      this.s = Math.min(this.top, Math.max(nearest(ladder, from), this.lowest()));
    }
  }

  /** The feet of somebody who climbs at `s`. */
  private feetAt(s: number): V {
    const { p } = pointAt(this.ladder, s);
    const { out } = this.ladder;
    return { x: p.x + out.x * CLIMB.off, y: p.y, z: p.z + out.z * CLIMB.off };
  }

  private below(s: number): boolean {
    const feet = this.feetAt(s);
    const g = this.surface(feet.x, feet.z);
    return s <= 0 || (g !== null && feet.y <= g.y - (g.wet ? CLIMB.sink : 0));
  }

  /** The lowest place on the run where the feet can be: down to the water or the ground. */
  private lowest(): number {
    let s = this.top;
    while (s > 0 && !this.below(s)) s = Math.max(0, s - 0.1);
    return s;
  }

  step(input: ClimbInput, dt: number): Step {
    this.moving = false;
    const { stand, path } = this.ladder;
    if (this.phase === 'over' || this.phase === 'under') {
      this.t += ((this.phase === 'over' ? 1 : -1) * dt) / CLIMB.overSeconds;
      this.moving = true;
      if (this.t >= 1) return { feet: { ...stand }, done: 'top' };
      if (this.t > 0) return { feet: this.overAt(this.t, path[path.length - 1]!), done: null };
      this.phase = 'climb';
      this.t = 0;
    }
    if (input.letGo) return { feet: this.feetAt(this.s), done: 'drop' };
    if (this.phase === 'mount') {
      this.t = Math.min(1, this.t + dt / CLIMB.mountSeconds);
      const [a, b] = [this.from, this.feetAt(this.s)];
      const feet = { x: a.x + (b.x - a.x) * this.t, y: a.y + (b.y - a.y) * this.t, z: a.z + (b.z - a.z) * this.t };
      if (this.t >= 1) {
        this.phase = 'climb';
        this.t = 0;
      }
      return { feet, done: null };
    }
    const dir = Math.sign(input.dir);
    if (dir) {
      const by = CLIMB.speed * dt;
      this.moving = true;
      this.climbed += by;
      this.s = Math.max(0, Math.min(this.top, this.s + dir * by));
      if (dir > 0 && this.s >= this.top) {
        this.phase = 'over';
        this.t = 0;
      } else if (dir < 0 && this.below(this.s)) return { feet: this.feetAt(this.s), done: 'bottom' };
    }
    return { feet: this.feetAt(this.s), done: null };
  }

  /** Over the edge: up to just above it, then down onto the deck. */
  private overAt(t: number, edge: V): V {
    const a = this.feetAt(this.top);
    const b = { x: edge.x, y: this.ladder.stand.y + 0.35, z: edge.z };
    const [p, q, k] = t < 0.55 ? [a, b, t / 0.55] : [b, this.ladder.stand, (t - 0.55) / 0.45];
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k };
  }
}

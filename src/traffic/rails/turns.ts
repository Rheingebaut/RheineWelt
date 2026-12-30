// The indicators of a U-line car (switch `railBodies`): amber lamps on both long sides, at the front and the rear of each car.
// The German tram rules (BOStrab § 40 (2) no. 3, § 51 (8)) want them there and in use where the train runs on sight, so not in the
// tunnel; on both sides at once they mean a train that has broken down, so it is always one side: that of a bend it announces, or,
// before it leaves a stop, that away from the platform, where the traffic is. No three.js in here.
import { boards, type Standing } from '../stock/tram-doors';
import type { Mouth } from '../sim';
import type { RailPath } from './path';

/** A bend before and in which the lamps blink: metres of the track, −1 left, 1 right. */
export interface Turn {
  from: number;
  to: number;
  way: -1 | 1;
}

/** The track is looked at every so many metres; it turns when it does so by more than this in one of them, radians. */
const STEP = 4;
const TURNS = 0.012;
/** Pieces of a bend nearer than this are one. */
const JOIN = 12;
/** Radians a bend has to have where a street is crossed in it, and where another line goes straight on. */
const ACROSS = 0.4;
const APART = 0.08;
/** Metres round the bend in which that street may lie. */
const ROUND = 6;
/** Another line on the same track before the bend: so near, metres; it has parted when it is farther away than this behind it. */
const SAME = 0.6;
const PARTED = 2;
/** They blink from so many seconds, at least so many metres, before the bend. */
const SECONDS = 5;
const METRES = 35;
/** From a stop: on from when nobody can get in any more (`boards`) until its front is so many metres farther. */
const GONE = 25;
/** One and a half times a second, a little longer on than off. */
const PERIOD = 1 / 1.5;
const ON = 0.55;

const turned = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Metres along `other` at this place, null = it does not run there. */
function along(other: RailPath, x: number, z: number, near: number): number | null {
  let [best, at] = [near, null as number | null];
  const p = other.points;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i]!, p[i + 1]!];
    const len = b.s - a.s;
    if (len <= 0 || Math.abs(x - a.x) > len + near || Math.abs(z - a.z) > len + near) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (len * len)));
    const d = Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z);
    if (d < best) [best, at] = [d, a.s + len * t];
  }
  return at;
}

/** Does another line share the track before this bend and run elsewhere behind it? */
function parts(path: RailPath, t: Turn, others: readonly RailPath[]): boolean {
  const [a, b, end] = [path.spot(t.from - 14), path.spot(t.from - 4), path.spot(t.to + 10)];
  return others.some((o) => {
    if (o === path) return false;
    const [s0, s1] = [along(o, a.x, a.z, SAME), along(o, b.x, b.z, SAME)];
    return s0 !== null && s1 !== null && s1 > s0 && along(o, end.x, end.z, PARTED) === null;
  });
}

/** The bends of a track that a train announces: those in which it crosses a street, and those in which it leaves another line. */
export function turnsOf(path: RailPath, mouths: readonly Mouth[], others: readonly RailPath[]): Turn[] {
  const under = path.line.under;
  const heading = (s: number): number => {
    const [p, q] = [path.spot(s - 3), path.spot(s + 3)];
    return Math.atan2(q.x - p.x, p.z - q.z); // grows to the right
  };
  const found: (Turn & { angle: number })[] = [];
  let was = heading(STEP);
  for (let s = 2 * STEP; s < path.length - STEP; s += STEP) {
    const now = heading(s);
    const by = turned(was, now);
    was = now;
    if (Math.abs(by) < TURNS || (under && s > under[0]! && s < under[1]!)) continue;
    const way = by > 0 ? 1 : -1;
    const last = found[found.length - 1];
    if (last && last.way === way && s - STEP - last.to < JOIN) [last.to, last.angle] = [s, last.angle + Math.abs(by)];
    else found.push({ from: s - STEP, to: s, way, angle: Math.abs(by) });
  }
  return found
    .filter((t) => (t.angle > ACROSS && mouths.some((m) => m.from < t.to + ROUND && m.to > t.from - ROUND)) || (t.angle > APART && parts(path, t, others)))
    .map(({ from, to, way }) => ({ from, to, way }));
}

/** What the lamps have to know of a train. */
interface Turning extends Standing {
  readonly path: RailPath;
  /** Metres of its front. */
  readonly end: number;
  readonly mouths: readonly Mouth[];
  /** What holds it up (sim.ts). */
  readonly reason: string;
  readonly kind: { readonly length: number };
  /** −1, 1 = the lamps on this side as it travels are lit just now. */
  blinks: -1 | 0 | 1;
}
const known = new WeakMap<RailPath, { mouths: readonly Mouth[]; turns: Turn[] }>();
const since = new WeakMap<Turning, number>();
/** Where its front stood at the last stop, and the side away from the platform there. */
const left = new WeakMap<Turning, { at: number; way: -1 | 1 }>();

/** Which way a train announces now: from before the bend until half of it is through. */
export function wayOf(t: Omit<Turning, 'blinks'>, turns: readonly Turn[]): -1 | 0 | 1 {
  if (boards(t)) return 0;
  return turns.find((q) => t.end > q.from - Math.max(METRES, SECONDS * t.v) && t.end - t.kind.length / 2 < q.to)?.way ?? 0;
}

/** Which way it announces that it leaves its stop: with doors that shut until it is out of it, but not while a red light still holds it. */
function leaves(t: Turning, platform?: 'left' | 'right'): -1 | 0 | 1 {
  // no platform on the map: the left, as from the edge of a road
  if (t.staying > 0) left.set(t, { at: t.end, way: platform === 'left' ? 1 : -1 });
  const stop = left.get(t);
  const under = t.path.line.under;
  if (!stop || boards(t) || t.end > stop.at + GONE || (under && t.end > under[0]! && t.end < under[1]!)) return 0;
  return t.staying <= 0 && t.v < 0.3 && t.reason === 'signal' ? 0 : stop.way;
}

/** Lets the lamps of a train blink on. `platform` = its side at the stop where it stands; `others`: the tracks of all lines, asked for once for each track. */
export function stepTurns(t: Turning, dt: number, others: () => readonly RailPath[], platform?: 'left' | 'right'): void {
  let k = known.get(t.path);
  if (!k || k.mouths !== t.mouths) known.set(t.path, (k = { mouths: t.mouths, turns: turnsOf(t.path, t.mouths, others()) }));
  const out = leaves(t, platform);
  const way = wayOf(t, k.turns) || out;
  const clock = way ? (since.get(t) ?? -dt) + dt : -dt;
  since.set(t, way ? clock : -dt);
  t.blinks = way && clock % PERIOD < PERIOD * ON ? way : 0;
}

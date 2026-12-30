// Which detailed tiles are loaded and dropped, and in which order. Pure functions, tested in
// tests/unit/tile-loading.test.ts; stream.ts applies the result.
import { SLOWING, brakingWay, speedBefore } from '../../vendor/ruhrside/loading/course';
import { STEP, type Way } from './way';

export interface Reach {
  /** A tile this near (metres to its edge) is loaded … */
  load: number;
  /** … and dropped when everybody is farther than this. */
  drop: number;
}

/** More than the 707 m between opposite tiles of a 2 x 2 world, so that such a world stays whole. */
export const REACH: Reach = { load: 400, drop: 750 };
/** By picture quality: near, normal, far. */
export const REACHES: Record<'low' | 'medium' | 'high', Reach> = { low: { load: 200, drop: 450 }, medium: REACH, high: REACH };
/** Seconds the look ahead covers: whoever drives fast gets the tiles on his way first. */
const AHEAD = [0, 2, 4, 6, 8];
/** On the way ahead a tile is wanted when the path comes this near. */
const AHEAD_REACH = 200;
/** Faster than this (m/s), a tile behind waits for all that lie ahead: it is added to its urgency. */
const FAST = 20;
const BEHIND = 1000;

/**
 * For somebody whose `way` is known: from `from` m/s (90 km/h) on it counts, not the distance: what he drives through comes first, in the order he gets
 * there. From `narrow` m/s (130 km/h) on nothing else is built but a strip `wide` metres to each side of the way.
 * `on`: so near the way goes through a square. `s`: seconds of the way ahead on top of the reach that are loaded.
 */
export const COURSE = { from: 25, narrow: 36, wide: 150, on: 30, s: 8, most: 75 };
/** Squares beside the course come after those on it, behind him last. */
const ASIDE = 2000;
/** On the course, but he has driven most of it (`MOST`) before it could stand: after those he still sees, the farthest of them first. */
const TOO_LATE = 1000;
const MOST = 0.7;

const speedOf = (a: Anchor): number => Math.hypot(a.vx, a.vz);
/** Metres ahead that are loaded for somebody fast. */
export const lookAhead = (v: number, reach: Reach): number => reach.load + Math.min(v, COURSE.most) * COURSE.s;

/** Somebody fast whose way is known. */
const rides = (a: Anchor): a is Anchor & { way: Way } => a.way !== undefined && speedOf(a) > COURSE.from;
const isBehind = (t: TileSpot, a: Anchor, size: number): boolean => (t.x0 + size / 2 - a.x) * a.vx + (t.z0 + size / 2 - a.z) * a.vz < 0;

/** Metres along his way to where it comes this near to a tile, and to where it leaves it again; null = not within `far`. */
export function onWay(t: TileSpot, a: Anchor & { way: Way }, beside: number, far: number, size = 500): { from: number; to: number } | null {
  if (gap(t, a.x, a.z, size) > far + beside) return null;
  let from = -1;
  for (let n = 0; n < a.way.length; n++) {
    const p = a.way[n]!;
    const near = gap(t, p.x, p.z, size) <= beside;
    if (from < 0 && n * STEP >= far) return null;
    if (near && from < 0) from = n * STEP;
    else if (!near && from >= 0) return { from, to: n * STEP };
  }
  return from < 0 ? null : { from, to: Infinity };
}

/** The rank of a tile for somebody fast; `takes`: seconds until a tile begun now stands. */
function onCourse(t: TileSpot, a: Anchor & { way: Way }, reach: Reach, size: number, takes: number): number {
  const v = speedOf(a);
  const far = lookAhead(v, reach);
  const on = onWay(t, a, COURSE.on, far, size);
  if (on) return takes > 0 && on.from + (Math.min(on.to, on.from + 2 * size) - on.from) * MOST < v * takes ? TOO_LATE + (1 - on.from / far) * 500 : on.from;
  const strip = onWay(t, a, COURSE.wide, far, size);
  if (strip) return ASIDE + strip.from;
  const d = gap(t, a.x, a.z, size);
  if (v > COURSE.narrow || d >= reach.load) return Infinity;
  return ASIDE + d + (isBehind(t, a, size) ? BEHIND : 0);
}

export interface TileSpot {
  id: string;
  x0: number;
  z0: number;
}

/** Something that must have ground under it: the player, the parked car. Speeds in m/s. */
export interface Anchor {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Where he will drive (way.ts), for somebody fast; without it only distance and heading count. */
  way?: Way;
}

/** Metres on the map from a point to the tile; 0 inside. */
export const gap = (t: TileSpot, x: number, z: number, size = 500): number =>
  Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - size), Math.max(t.z0 - z, 0, z - t.z0 - size));

/** Those with a finite rank, the lowest first. Asked while driving: notes are made only of those. */
export function ranked<T>(list: readonly T[], rank: (t: T) => number): T[] {
  const out: { t: T; r: number }[] = [];
  for (const t of list) {
    const r = rank(t);
    if (r < Infinity) out.push({ t, r });
  }
  return out.sort((a, b) => a.r - b.r).map((e) => e.t);
}

/** Seconds-weighted urgency of a tile; Infinity = not wanted. */
export function urgency(t: TileSpot, anchors: readonly Anchor[], reach: Reach, size: number, takes = 0): number {
  let best = Infinity;
  for (const a of anchors) {
    if (rides(a)) {
      best = Math.min(best, onCourse(t, a, reach, size, takes));
      continue;
    }
    // not the tile under him, however he goes
    const behind = speedOf(a) > FAST && gap(t, a.x, a.z, size) > 0 && isBehind(t, a, size) ? BEHIND : 0;
    for (const s of AHEAD) {
      const d = gap(t, a.x + a.vx * s, a.z + a.vz * s, size);
      if (d < (s === 0 ? reach.load : Math.min(AHEAD_REACH, reach.load))) best = Math.min(best, d + s * 40 + behind);
    }
  }
  return best;
}

/** Whoever is in the air. Heights over the terrain, metres; speeds in m/s, `sinking` positive downwards. */
export const AIR = {
  /** From here on he is in the air, not on a roof's edge or a bridge: the way ahead gets its solids before anything is drawn. */
  aloft: 20,
  /** Higher than this in `SOON` seconds, and faster than `slow`: the far view is enough, nothing comes in, nothing is read. */
  low: 90,
  slow: 15,
};
const SOON = 12;
/** The solids are made for so many seconds of the way ahead, and this far beside it. */
const FOOTING = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const BESIDE = 60;

export type Flight = 'ground' | 'low' | 'high';

/** `was`: what it was a moment ago; near the limit it stays that. */
export function flightOf(height: number, sinking: number, speed: number, was: Flight = 'high'): Flight {
  if (height < AIR.aloft) return 'ground';
  return speed > AIR.slow && height - Math.max(0, sinking) * SOON > AIR.low + (was === 'low' ? 25 : 0) ? 'high' : 'low';
}

/** Squares below and ahead of somebody in the air that need their solids, the first he reaches first. */
export function footing<T extends TileSpot>(tiles: readonly T[], a: Anchor, size = 500): T[] {
  return ranked(tiles, (t) => FOOTING.find((s) => gap(t, a.x + a.vx * s, a.z + a.vz * s, size) < BESIDE) ?? Infinity);
}

/** Milliseconds until a tile that failed `n` times in a row is tried again: 1 s, then twice as long, at most a minute. */
export const retryAfter = (n: number): number => Math.min(60_000, 1000 * 2 ** (n - 1));

/** Within so many seconds, and metres beside the way, a missing tile is pressing. */
const PRESSING = { seconds: 4, metres: 60 };

/** Is somebody on this tile's ground, or about to be? */
export const needed = (t: TileSpot, anchors: readonly Anchor[], size = 500): boolean =>
  anchors.some((a) => [0, PRESSING.seconds / 2, PRESSING.seconds].some((s) => gap(t, a.x + a.vx * s, a.z + a.vz * s, size) < PRESSING.metres));

/** So far ahead a gap is looked for. */
const SECONDS = 10;

/** Seconds until somebody fast is where the detailed ground is not `there`; Infinity = nowhere on what is loaded ahead. */
export function untilGap<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], there: (t: T) => boolean, size = 500): number {
  let least = Infinity;
  for (const a of anchors) {
    if (!rides(a)) continue;
    const v = speedOf(a);
    for (const t of tiles) {
      const on = onWay(t, a, COURSE.on, v * SECONDS, size);
      if (on && on.from / v < least && !there(t)) least = on.from / v;
    }
  }
  return least;
}

/** The speed (m/s) somebody may have towards the first place on his way where the ground is not `ready`; Infinity = all is well. */
export function speedTowards(a: Anchor & { way: Way }, ready: (x: number, z: number) => boolean): number {
  const v = speedOf(a);
  if (v <= SLOWING.crawl) return Infinity;
  // the way is some moments old: what he has driven of it since is behind him
  const driven = Math.hypot(a.x - a.way[0]!.x, a.z - a.way[0]!.z);
  const far = driven + brakingWay(v) + STEP;
  for (let n = Math.floor(driven / STEP); n < a.way.length && n * STEP < far; n++) if (!ready(a.way[n]!.x, a.way[n]!.z)) return speedBefore((n - 1) * STEP - driven);
  return Infinity;
}

/** Ground laid ahead stays while it is near (farther than it is laid, or it would come and go at the limit) or still before him, also when the course swings away from it in a bend. */
export const floorStays = (t: TileSpot, anchors: readonly Anchor[], reach: Reach, size = 500): boolean =>
  anchors.some((a) => {
    const d = gap(t, a.x, a.z, size);
    return d < (reach.load + reach.drop) / 2 || (rides(a) && d < lookAhead(speedOf(a), reach) && !isBehind(t, a, size));
  });

/** Metres round somebody within which a tile has to stand before the game is shown (switch `quickStart`). */
const UNDERFOOT = 120;

/** At a quick start: the tiles somebody stands on or right beside. The rest come in once the game shows. */
export const underFoot = <T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], size = 500): T[] =>
  tiles.filter((t) => anchors.some((a) => gap(t, a.x, a.z, size) < UNDERFOOT));

/** Of the tiles to load, most urgent first, so many may have their ground laid ahead of being built. */
const LAID_AHEAD = 4;

/** Whose ground is laid next (switch `groundFirst`): the most urgent that has none and is not being built. */
export const nextToLay = <T extends { floor: unknown }>(load: readonly T[], coming: T | null): T | null =>
  load.slice(0, LAID_AHEAD + 1).find((t) => t !== coming && !t.floor) ?? null;

/** Tiles to load, the most urgent first. `takes`: seconds until a tile begun now stands; one that somebody fast has left by then waits. */
export function toLoad<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], loaded: ReadonlySet<string>, reach: Reach, size = 500, takes = 0): T[] {
  return ranked(tiles, (t) => (loaded.has(t.id) ? Infinity : urgency(t, anchors, reach, size, takes)));
}

/** Ground is laid so many seconds and metres before he gets there, no sooner: it takes a second or two (`takes`), and the road may turn off. */
const LAID = { s: 6, m: 150, takes: 2.5 };

/** Tiles whose ground may be laid ahead, in the order he gets there. From 130 km/h on only those he soon drives through: each takes time from the one being built. One he leaves before its ground could lie is left out. */
export function toLay<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], reach: Reach, size = 500): T[] {
  const narrow = anchors.length > 0 && anchors.every((a) => rides(a) && speedOf(a) > COURSE.narrow);
  const soon = Math.max(0, ...anchors.map(speedOf)) * LAID.s + LAID.m;
  return ranked(tiles, (t) => {
    const u = urgency(t, anchors, reach, size, narrow ? LAID.takes : 0);
    return narrow && u >= soon ? Infinity : u;
  });
}

/** Has everybody passed the tile, all of them fast? */
const leftBehind = (t: TileSpot, anchors: readonly Anchor[], reach: Reach, size: number): boolean =>
  anchors.length > 0 && anchors.every((a) => rides(a) && gap(t, a.x, a.z, size) > 0 && isBehind(t, a, size)) && urgency(t, anchors, reach, size) >= ASIDE;

/** Is the tile being built left behind by somebody fast, while one on his course waits? Then it is given up. */
export const overtaken = (t: TileSpot, waiting: readonly TileSpot[], anchors: readonly Anchor[], reach: Reach, size = 500): boolean =>
  leftBehind(t, anchors, reach, size) && waiting.some((o) => urgency(o, anchors, reach, size) < ASIDE);

/** Metres in one step from which on it is a jump and no way: a tile and a half. */
export const JUMP = 750;
export const jumped = (was: { x: number; z: number } | null, now: { x: number; z: number }): boolean => was !== null && Math.hypot(now.x - was.x, now.z - was.z) > JUMP;

/**
 * Whatever he has left standing (his car) wants the tiles round it only while he is this near. Farther away nothing is
 * loaded for it, and from `drop` on its tiles go; the ground it stands on stays solid.
 */
export const LEFT = { load: 1000, drop: 1500 };
export const notLeft = (him: Anchor, anchors: readonly Anchor[], metres: number): Anchor[] => anchors.filter((a) => Math.hypot(a.x - him.x, a.z - him.z) <= metres);

/** Will nobody get to this tile as they go now? Passed by somebody fast, or farther away than what comes in: he turned off, or jumped to another place. */
export const passed = (t: TileSpot, anchors: readonly Anchor[], reach: Reach, size = 500): boolean =>
  leftBehind(t, anchors, reach, size) || outOfReach(t, anchors, reach, size);

/** Some way beyond the limit of loading, so that nothing is begun and ended again by turn there. */
const outOfReach = (t: TileSpot, anchors: readonly Anchor[], reach: Reach, size: number): boolean =>
  anchors.length > 0 && urgency(t, anchors, reach, size) === Infinity && anchors.every((a) => gap(t, a.x, a.z, size) > (reach.load + reach.drop) / 2);

export interface Begun {
  /** Little is left to do: it is finished, unless it would be dropped at once. */
  nearly: boolean;
  /** It was given up a moment ago already: whoever circles gets it the second time. */
  again: boolean;
  /** He flies so high that nothing waits for him; then what lies behind him is given up all the same. */
  high: boolean;
  /** He has jumped, and the tile he came down on does not stand yet: it goes before everything else. The first of the anchors is he. */
  jumped?: boolean;
}

/** Is a tile that was begun given up? */
export function givenUp(t: TileSpot, waiting: readonly TileSpot[], anchors: readonly Anchor[], reach: Reach, { nearly, again, high, jumped = false }: Begun, size = 500): boolean {
  // what was nearly done at the old place, or given up there before, is no use here
  if (jumped && anchors[0]) return gap(t, anchors[0].x, anchors[0].z, size) > 0 && (!nearly || outOfReach(t, anchors, reach, size));
  const beyond = (metres: number): boolean => anchors.length > 0 && anchors.every((a) => gap(t, a.x, a.z, size) > metres);
  if (again && !beyond(2 * reach.drop)) return false;
  if (outOfReach(t, anchors, reach, size)) return !nearly || beyond(reach.drop);
  return !nearly && (overtaken(t, waiting, anchors, reach, size) || (high && leftBehind(t, anchors, reach, size)));
}

/** Loaded tiles to drop, the farthest first. Nothing goes that would be wanted again at once. */
export function toDrop<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], loaded: ReadonlySet<string>, reach: Reach, size = 500): T[] {
  if (!anchors.length) return [];
  return ranked(tiles, (t) => {
    const d = loaded.has(t.id) && urgency(t, anchors, reach, size) === Infinity ? Math.min(...anchors.map((a) => gap(t, a.x, a.z, size))) : 0;
    return d > reach.drop ? -d : Infinity;
  });
}

/** At the start: the tiles under somebody's feet with their eight neighbours. */
export function atStart<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], size = 500): T[] {
  return tiles.filter((t) => anchors.some((a) => Math.abs(Math.floor(a.x / size) - Math.round(t.x0 / size)) <= 1 && Math.abs(Math.floor(a.z / size) - Math.round(t.z0 / size)) <= 1));
}

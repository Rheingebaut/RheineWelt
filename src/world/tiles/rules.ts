// Which detailed tiles are loaded and dropped, and in which order. Pure functions, tested in
// tests/unit/tile-loading.test.ts; stream.ts applies the result.
import { SLOWING, brakingWay, speedBefore, through } from '../../vendor/ruhrside/loading/course';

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
 * From `from` m/s (90 km/h) on the course counts, not the distance: what he drives through comes first, in the order he gets
 * there. From `narrow` m/s (130 km/h) on nothing else is built but a strip `wide` metres to each side of the course.
 * `on`: so near the course goes through a square. `s`: seconds of the way ahead on top of the reach that are loaded.
 */
export const COURSE = { from: 25, narrow: 36, wide: 150, on: 30, s: 8, most: 75 };
/** Squares beside the course come after those on it, behind him last. */
const ASIDE = 2000;
/** On the course, but he is past its middle before it could stand: after those he still sees, the farthest of them first. */
const TOO_LATE = 1000;

const speedOf = (a: Anchor): number => Math.hypot(a.vx, a.vz);
/** Metres ahead that are loaded for somebody fast. */
export const lookAhead = (v: number, reach: Reach): number => reach.load + Math.min(v, COURSE.most) * COURSE.s;

/** The rank of a tile for somebody fast; `takes`: seconds until a tile begun now stands. */
function onCourse(t: TileSpot, a: Anchor, reach: Reach, size: number, takes: number): number {
  const v = speedOf(a);
  const way = through(t, size, a, COURSE.on);
  const far = lookAhead(v, reach);
  if (way && way.from < far) return takes > 0 && way.to - size / 2 < v * takes ? TOO_LATE + (1 - way.from / far) * 500 : way.from;
  const strip = through(t, size, a, COURSE.wide);
  if (strip && strip.from < lookAhead(v, reach)) return ASIDE + strip.from;
  const d = gap(t, a.x, a.z, size);
  if (v > COURSE.narrow || d >= reach.load) return Infinity;
  return ASIDE + d + ((t.x0 + size / 2 - a.x) * a.vx + (t.z0 + size / 2 - a.z) * a.vz < 0 ? BEHIND : 0);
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
    if (speedOf(a) > COURSE.from) {
      best = Math.min(best, onCourse(t, a, reach, size, takes));
      continue;
    }
    // not the tile under him, however he goes
    const behind = speedOf(a) > FAST && gap(t, a.x, a.z, size) > 0 && (t.x0 + size / 2 - a.x) * a.vx + (t.z0 + size / 2 - a.z) * a.vz < 0 ? BEHIND : 0;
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

/** Seconds until somebody fast is where the detailed ground is not `there`; Infinity = nowhere on what is loaded ahead. */
export function untilGap<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], there: (t: T) => boolean, size = 500): number {
  let least = Infinity;
  for (const a of anchors) {
    const v = speedOf(a);
    if (v <= COURSE.from) continue;
    for (const t of tiles) {
      const way = through(t, size, a, COURSE.on);
      if (way && way.from / v < least && !there(t)) least = way.from / v;
    }
  }
  return least;
}

/** Metres between two looks along the way ahead. */
const LOOKS = 20;

/** The speed (m/s) somebody may have towards the first place straight ahead of him where the ground is not `ready`; Infinity = all is well. */
export function speedTowards(a: Anchor, ready: (x: number, z: number) => boolean): number {
  const v = speedOf(a);
  if (v <= SLOWING.crawl) return Infinity;
  const way = brakingWay(v);
  for (let d = 0; d < way + LOOKS; d += LOOKS) if (!ready(a.x + (a.vx / v) * d, a.z + (a.vz / v) * d)) return speedBefore(d - LOOKS);
  return Infinity;
}

/** Ground laid ahead stays while it is near (farther than it is laid, or it would come and go at the limit) or still before him, also when the course swings away from it in a bend. */
export const floorStays = (t: TileSpot, anchors: readonly Anchor[], reach: Reach, size = 500): boolean =>
  anchors.some((a) => {
    const d = gap(t, a.x, a.z, size);
    return d < (reach.load + reach.drop) / 2 || (speedOf(a) > COURSE.from && d < lookAhead(speedOf(a), reach) && (t.x0 + size / 2 - a.x) * a.vx + (t.z0 + size / 2 - a.z) * a.vz > 0);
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

/** Tiles whose ground may be laid ahead, in the order he gets there. From 130 km/h on only those he drives through: each takes time from the one being built. */
export function toLay<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], reach: Reach, size = 500): T[] {
  const narrow = anchors.length > 0 && anchors.every((a) => speedOf(a) > COURSE.narrow);
  return ranked(tiles, (t) => {
    const u = urgency(t, anchors, reach, size);
    return narrow && u >= ASIDE ? Infinity : u;
  });
}

/** Is the tile being built left behind by somebody fast, while one on his course waits? Then it is given up. */
export function overtaken(t: TileSpot, waiting: readonly TileSpot[], anchors: readonly Anchor[], reach: Reach, size = 500): boolean {
  if (!anchors.length) return false;
  const behind = anchors.every((a) => speedOf(a) > COURSE.from && gap(t, a.x, a.z, size) > 0 && (t.x0 + size / 2 - a.x) * a.vx + (t.z0 + size / 2 - a.z) * a.vz < 0);
  return behind && urgency(t, anchors, reach, size) >= ASIDE && waiting.some((o) => urgency(o, anchors, reach, size) < ASIDE);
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

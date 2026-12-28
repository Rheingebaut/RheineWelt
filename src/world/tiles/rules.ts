// Which detailed tiles are loaded and dropped, and in which order. Pure functions, tested in
// tests/unit/tile-loading.test.ts; stream.ts applies the result.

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
export function urgency(t: TileSpot, anchors: readonly Anchor[], reach: Reach, size: number): number {
  let best = Infinity;
  for (const a of anchors) {
    // not the tile under him, however he goes
    const behind = Math.hypot(a.vx, a.vz) > FAST && gap(t, a.x, a.z, size) > 0 && (t.x0 + size / 2 - a.x) * a.vx + (t.z0 + size / 2 - a.z) * a.vz < 0 ? BEHIND : 0;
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

/** Tiles to load, the most urgent first. */
export function toLoad<T extends TileSpot>(tiles: readonly T[], anchors: readonly Anchor[], loaded: ReadonlySet<string>, reach: Reach, size = 500): T[] {
  return ranked(tiles, (t) => (loaded.has(t.id) ? Infinity : urgency(t, anchors, reach, size)));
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

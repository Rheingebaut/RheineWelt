// How much of a tile is built (switch `lightTiles`): `light` = the baked streets, the simple houses, plants and fences, about
// 3 s of work; `full` = kerbs, street kit and the fronts of the houses as well, about 11 s. What `full` adds is drawn only
// near the eye, so a tile far away or at speed does without; it is raised later. Pure, tested in tests/unit/tile-level.test.ts;
// stream.ts applies the result.
import { gap, needed, ranked, type Anchor, type TileSpot } from './rules';

export type Level = 'light' | 'full';

/** Metres per second: from 85 km/h on tiles come in light, below 70 km/h they are full again. */
export const FAST = { from: 85 / 3.6, until: 70 / 3.6 };
/** Metres to a tile within which it is full, by picture quality: a little more than its details are drawn (`DETAIL` in src/main.ts). */
export const NEAR: Record<'low' | 'medium' | 'high', number> = { low: 150, medium: 200, high: 280 };
/** Seconds of the way ahead that count as near: about what raising a tile takes. */
const AHEAD = [0, 2, 4, 6, 8];
/** A tile being raised may fall so many metres behind before it is left as it is. */
const LEFT = 100;

export const isFast = (speed: number, was: boolean): boolean => speed > (was ? FAST.until : FAST.from);

/** Metres from the tile to the nearest of them, now or in the next seconds. */
export const nearest = (t: TileSpot, who: readonly Anchor[], size = 500): number =>
  Math.min(...who.flatMap((a) => AHEAD.map((s) => gap(t, a.x + a.vx * s, a.z + a.vz * s, size))));

/** Whoever it is asked for: the player with his camera, not the car he left somewhere. */
export interface Seen {
  who: readonly Anchor[];
  fast: boolean;
  /** One of `NEAR`. */
  near: number;
}

/**
 * How a tile comes in. `waiting`: light tiles that are in; while a nearer one still waits to be raised, this one comes in
 * light too, so that first everything is there and then the nearest gets its details.
 */
export function levelOf(t: TileSpot, { who, fast, near }: Seen, waiting: readonly TileSpot[] = [], size = 500): Level {
  if (fast) return 'light';
  const d = nearest(t, who, size);
  return d > near || waiting.some((o) => nearest(o, who, size) <= d) ? 'light' : 'full';
}

/** The light tile that is raised next, the nearest first; null = none is near enough, or he is too fast for it. `held`: those of a race come whole. */
export function nextToRaise<T extends TileSpot>(light: readonly T[], { who, fast, near }: Seen, held: ReadonlySet<string>, size = 500): T | null {
  if (fast) return null;
  return ranked(light, (t) => {
    const d = nearest(t, who, size);
    return d <= near || held.has(t.id) ? d : Infinity;
  })[0] ?? null;
}

/** Does a tile still to be loaded go before raising one? Only where it would be seen missing. */
export const loadsFirst = (load: readonly TileSpot[], { who, near }: Seen, held: ReadonlySet<string>, size = 500): boolean =>
  load.some((t) => held.has(t.id) || nearest(t, who, size) <= near);

/** Is raising this tile given up? He has become fast or gone away, or somebody is about to be where nothing stands. */
export const givesUp = (t: TileSpot, load: readonly TileSpot[], { who, fast, near }: Seen, held: ReadonlySet<string>, size = 500): boolean =>
  fast || (!held.has(t.id) && nearest(t, who, size) > near + LEFT) || load.some((o) => needed(o, who, size));

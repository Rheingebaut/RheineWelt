// Which landmarks hold their detailed ("near") model (switch `landmarksBySight`): those whose detailed level is drawn now or
// soon, by the same distance as `Landmark.update` draws it. Pure, tested in tests/unit/near-marks.test.ts; stream.ts applies it.
import { ranked } from './rules';

/** Metres beyond the distance at which it is drawn: about what fetching and unpacking takes below 85 km/h. */
export const MARGIN = 200;
/** So many metres further out it is freed. */
export const LATER = 100;

interface Point {
  x: number;
  y: number;
  z: number;
}

/** What the rule needs to know of a landmark (`Landmark` in ../landmarks.ts has it). */
export interface Mark {
  entry: { anchor: readonly [number, number, number]; farDistance: number };
  /** The boxes of its building parts, in the world. */
  boxes: readonly { min: Point; max: Point }[];
  /** The part of `farDistance` within which it is drawn in detail (picture quality). */
  share: number;
  detailed: boolean;
}

export interface Sight {
  /** The player and his camera, not the car he left somewhere: a detailed model is drawn for the eye alone. */
  who: readonly { x: number; z: number }[];
  /** How high the eye is: from an aeroplane the town below is far away. */
  y: number;
  /** As for light tiles (`isFast` in level.ts). */
  fast: boolean;
  /** Ways that are held for a race. */
  ways: readonly { distance(x: number, z: number): number; rolls: boolean }[];
}

const beside = (v: number, from: number, to: number): number => Math.max(from - v, 0, v - to);

/** Metres from a place to the nearest part of the building; 0 inside. */
export function toMark({ boxes, entry }: Mark, x: number, y: number, z: number): number {
  if (!boxes.length) return Math.hypot(entry.anchor[0] - x, entry.anchor[2] - z);
  return Math.min(...boxes.map(({ min, max }) => Math.hypot(beside(x, min.x, max.x), beside(y, min.y, max.y), beside(z, min.z, max.z))));
}

/** Metres from a way to the whole building, rather too few than too many: a way knows its distance to points only, and asking it is dear. */
function toWay({ boxes, entry }: Mark, way: Sight['ways'][number]): number {
  if (!boxes.length) return way.distance(entry.anchor[0], entry.anchor[2]);
  const [x0, x1] = [Math.min(...boxes.map((b) => b.min.x)), Math.max(...boxes.map((b) => b.max.x))];
  const [z0, z1] = [Math.min(...boxes.map((b) => b.min.z)), Math.max(...boxes.map((b) => b.max.z))];
  return way.distance((x0 + x1) / 2, (z0 + z1) / 2) - Math.hypot(x1 - x0, z1 - z0) / 2;
}

/** Metres that are missing until it is drawn in detail; 0 or less = it is drawn. */
const untilDrawn = (m: Mark, d: number): number => d - m.entry.farDistance * m.share;
const fromEye = (m: Mark, { who, y }: Sight): number => untilDrawn(m, Math.min(Infinity, ...who.map((a) => toMark(m, a.x, y, a.z))));
const fromWays = (m: Mark, ways: Sight['ways']): number => untilDrawn(m, Math.min(Infinity, ...ways.map((w) => toWay(m, w))));

/**
 * The landmarks whose detailed model is to be fetched, the nearest first. At speed only what would be drawn already; what
 * a race holds comes whole at any speed, as its tiles do, unless its way is too long to be held at once.
 */
export function marksToLoad<T extends Mark>(marks: readonly T[], sight: Sight): T[] {
  const ways = sight.fast ? sight.ways.filter((w) => !w.rolls) : sight.ways;
  return ranked(marks.filter((m) => !m.detailed), (m) => {
    const eye = fromEye(m, sight);
    if (eye < (sight.fast ? 0 : MARGIN)) return eye + m.entry.farDistance * m.share;
    // after all that is near himself
    return fromWays(m, ways) < MARGIN ? 1e6 + eye : Infinity;
  });
}

/** Is it so far away that its detailed model is freed, or no longer fetched? */
export const markLeft = (m: Mark, sight: Sight): boolean =>
  fromEye(m, sight) > MARGIN + LATER && fromWays(m, sight.ways) > MARGIN + LATER;

// How far the small map reaches, from the player to its rim.
import type { Me } from './state';

/** Metres: on foot, in a standing and in a fast car, and the most in a race. */
export const RANGE = { foot: 95, car: 130, fast: 210, race: 640 };
const FAST = 20; // m/s
/** The symbols stick a little inside the rim: so much more than the distance is shown. */
const ROOM = 1.12;

/** `legs` = the course beyond the next point of a race: the first two are to be in the picture, as far as that goes. */
export function rangeFor(me: Pick<Me, 'x' | 'z' | 'mode' | 'speed'>, legs: readonly (readonly { x: number; z: number }[])[]): number {
  if (me.mode === 'foot') return RANGE.foot;
  let range = RANGE.car + (RANGE.fast - RANGE.car) * Math.min(1, Math.abs(me.speed) / FAST);
  for (const leg of legs.slice(0, 2)) for (const p of leg) range = Math.max(range, Math.hypot(p.x - me.x, p.z - me.z) * ROOM);
  return Math.min(RANGE.race, range);
}

/** Those within `reach` metres, the nearest first; if there is none, the nearest of all. The list is a city's, and this runs in every picture. */
export function nearStops<T extends { x: number; z: number }>(stops: readonly T[], me: { x: number; z: number }, reach: number): T[] {
  let nearest: T | null = null;
  let least = Infinity;
  const near: { s: T; d: number }[] = [];
  for (const s of stops) {
    const d = (s.x - me.x) ** 2 + (s.z - me.z) ** 2;
    if (d < reach * reach) near.push({ s, d });
    if (d < least) [least, nearest] = [d, s];
  }
  return near.length ? near.sort((a, b) => a.d - b.d).map((n) => n.s) : nearest ? [nearest] : [];
}

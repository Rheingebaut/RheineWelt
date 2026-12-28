// Ferns, ivy and leaves on the floor of woods and under park trees (switch `undergrowth`): where they grow, how they look in the
// year, and one family of greens with the lawn. Their pictures are half as bright as the lawn (green 0.07 for ferns and 0.06 for
// ivy against 0.13), and under trees that left black shapes; a colour factor per plant brings them up, the shader stays as it is.
import type { Ground } from './grass';

/** Factors that bring the mean of a picture to the green beside the lawn: a little darker and cooler than it, as shade plants are. */
const GREEN = { fern: [2.1, 1.8, 2.6], ivy: [2.0, 1.85, 2.5] } as const;
/** A fern in winter: dead fronds, brown as old leaves. */
const DEAD = [3.9, 1.35, 3.6] as const;
/** Metres of wood a plant wants on every side: ferns keep away from paths and lawns, ivy less so. */
const ROOM = { fern: 2.5, ivy: 0.8 } as const;
/** One fern in so many keeps its green through the winter (shield fern); as many of the others are still there as a brown mat. */
const EVERGREEN = 0.2;
const LEFT = 0.45;

const sort = (kind: string): 'fern' | 'ivy' | null => (kind.startsWith('fern') ? 'fern' : kind.startsWith('ivy') ? 'ivy' : null);
/** Damp and shady places, some 8 to 15 m wide with plain leaf litter between them, 0 … 1. */
export const damp = (x: number, z: number): number => 0.5 + 0.28 * Math.sin(x * 0.17 + 1.9 * Math.sin(z * 0.11)) + 0.22 * Math.sin(z * 0.23 + 1.4 * Math.sin(x * 0.13 + 2));

/** Whether this plant grows here. `own`: 0 … 1 of the plant. */
export function growsHere(kind: string, x: number, z: number, own: number, groundAt: (x: number, z: number) => Ground): boolean {
  const s = sort(kind);
  if (!s) return true;
  if (damp(x, z) < (s === 'fern' ? 0.6 : 0.45) + 0.14 * own) return false;
  const r = ROOM[s];
  return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => groundAt(x + a!, z + b!) === 'forest');
}

export interface Look {
  /** Colour factor over the picture; the fourth number as `aTree` in foliage.ts wants it. */
  tint: [number, number, number, number];
  /** Height over that of the model. */
  tall: number;
}
/** How it looks; null: not there at this time of the year. `t`: its brightness, about 0.82 … 1.12. */
export function lookOf(kind: string, t: number, own: number, winter: number): Look | null {
  const s = sort(kind);
  const by = (f: readonly [number, number, number]): Look['tint'] => [f[0] * t, f[1] * t, f[2] * t, 1];
  if (s === 'fern' && winter > 0 && own > EVERGREEN) return own < EVERGREEN + LEFT ? { tint: by(DEAD), tall: 0.4 } : null;
  if (s) return { tint: by(GREEN[s]), tall: s === 'fern' && winter > 0 ? 0.75 : 1 };
  return { tint: kind.startsWith('litter') ? [t * 0.6, t * 0.62, t * 0.7, 2] : [t, t, t, 1], tall: 1 };
}

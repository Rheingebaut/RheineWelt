// Paving laid over the ground plan of a tile after it was made: the kinds of ground, and the borders worked out anew. Runs in
// the picture worker, for the canal street and the shop rows. Pure.
import { REACH } from './ground-plan';

export interface Layers {
  classes: Uint8Array;
  drawn?: Uint8Array;
  angle?: Uint8Array;
  distance?: Uint8Array;
}
export const PAVED = 2;
/** Asphalt and paving: what a pavement is made of. */
export const PAVING: ReadonlySet<number> = new Set([1, PAVED]);
const BUILT = new Set([1, 2, 9, 11]);
export const GROWN = new Set([3, 4, 5, 6, 7]);

/** The way to the border of laid ground, worked out anew round the pixels that have changed. */
export function borders(g: Layers, touched: readonly number[], metres: number): void {
  const n = Math.sqrt(g.classes.length);
  if (g.distance && touched.length) {
    const seen = g.drawn ?? g.classes;
    const R = Math.ceil(REACH / metres);
    const again = new Set<number>();
    for (const k of touched) for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const [i, j] = [(k % n) + a, Math.floor(k / n) + b];
      if (i >= 0 && j >= 0 && i < n && j < n) again.add(j * n + i);
    }
    for (const k of again) {
      const own = BUILT.has(seen[k]!);
      if (!own && !GROWN.has(seen[k]!)) continue;
      let near = REACH;
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
        const [i, j] = [(k % n) + a, Math.floor(k / n) + b];
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const c = seen[j * n + i]!;
        if (own ? GROWN.has(c) : BUILT.has(c)) near = Math.min(near, (Math.hypot(a, b) - 0.5) * metres);
      }
      g.distance[k] = Math.round(128 + ((own ? 1 : -1) * near * 127) / REACH);
    }
  }
}

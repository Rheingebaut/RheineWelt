// The promenade along the moat in the ground plan of a tile: paved, where the picture from the air saw the crowns of the
// trees and took them for a lawn. Runs in the picture worker (tiles/worker.ts), so nothing of its own is drawn for it. Pure.
import { REACH } from '../ground-plan';
import { crest, paved, ROAD } from './plan';

export interface Layers {
  classes: Uint8Array;
  drawn?: Uint8Array;
  angle?: Uint8Array;
  distance?: Uint8Array;
}
export const PAVED = 2;
const BUILT = new Set([1, 2, 9, 11]);
export const GROWN = new Set([3, 4, 5, 6, 7]);

/** `x0`, `z0`: corner of the tile, `metres`: size of a pixel. Changes the layers it is given. */
export function pave(g: Layers, x0: number, z0: number, metres: number): number {
  const n = Math.sqrt(g.classes.length);
  // direction of the stones: along the avenue
  const way = Math.atan2(500, crest('east', -7700) - crest('east', -8200)) % (Math.PI / 2);
  const angle = Math.round((way / (Math.PI / 2) + 1) * 256) & 255;
  const touched: number[] = [];
  for (let j = 0; j < n; j++) {
    const z = z0 + (j + 0.5) * metres;
    const [from, to] = [Math.floor((crest('west', z) - 20 - x0) / metres), Math.ceil((crest('east', z) + 18 - x0) / metres)];
    for (let i = Math.max(0, from); i < Math.min(n, to); i++) {
      const k = j * n + i;
      const x = x0 + (i + 0.5) * metres;
      if (!paved(x, z) || Math.abs(z - ROAD.middle[1]) < 11) continue;
      let is = false;
      for (const a of [g.classes, g.drawn]) if (a && GROWN.has(a[k]!)) (a[k] = PAVED), (is = true);
      if (!is) continue;
      if (g.angle) g.angle[k] = angle;
      touched.push(k);
    }
  }
  borders(g, touched, metres);
  return touched.length;
}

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

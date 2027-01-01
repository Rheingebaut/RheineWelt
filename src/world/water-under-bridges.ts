// Water goes on under a bridge. The picture from the air sees the deck there, so the ground classes of the baked world have a strip of
// paving or asphalt across the river, at the height of the water: seen from below it was a floor of concrete. Where a mapped bridge has
// water on both sides at one place, the ground between is water too. Runs in the picture worker (tiles/worker.ts), so nothing of
// its own is drawn for it. Pure.
import type { RoadLine } from '../core/types';
import { borders, type Layers } from './laid-ground';

export const WATER = 8;
/** Metres beside the mapped width where the picture may still have seen the deck, a second deck beside it or a parapet. */
const BESIDE = 9;
/** Ground that stands this far over the water beside it is no water: a dam with a pipe through it, or the foot of a pier. */
const STANDS = 0.3;
/** What the air picture takes for a deck. Grown ground and houses are seen beside it or stand there. */
const DECK = new Set([0, 1, 2, 3, 9, 10, 11]);

type Crossing = Pick<RoadLine, 'line' | 'width'> & { bridge?: unknown };

/**
 * `heights`: the terrain of the tile, `samples` a side, its rows from north to south like those of the classes. `x0`, `z0`: corner of the
 * tile, `metres`: size of a pixel. Changes the layers it is given; returns how many pixels.
 */
export function wetUnder(g: Layers, ways: readonly Crossing[], heights: { at: Float32Array; samples: number }, x0: number, z0: number, metres: number): number {
  const n = Math.sqrt(g.classes.length);
  const was = g.classes.slice();
  const cell = (n * metres) / (heights.samples - 1);
  const pixel = (x: number, z: number): number => {
    const [i, j] = [Math.floor((x - x0) / metres), Math.floor((z - z0) / metres)];
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i;
  };
  const high = (x: number, z: number): number => {
    const [i, j] = [Math.round((x - x0) / cell), Math.round((z - z0) / cell)];
    return heights.at[Math.max(0, Math.min(heights.samples - 1, j)) * heights.samples + Math.max(0, Math.min(heights.samples - 1, i))]!;
  };
  const touched = new Set<number>();
  const step = metres * 0.7;
  for (const { bridge, line, width } of ways) {
    if (!bridge) continue;
    const reach = (width || 3) / 2 + BESIDE;
    for (let s = 0; s + 3 < line.length; s += 2) {
      const [ax, az, dx, dz] = [line[s]!, line[s + 1]!, line[s + 2]! - line[s]!, line[s + 3]! - line[s + 1]!];
      const long = Math.hypot(dx, dz);
      const [nx, nz] = [-dz / long, dx / long];
      for (let m = 0; m <= long; m += step) {
        const [x, z] = [ax + (dx * m) / long, az + (dz * m) / long];
        /** Metres to the first water on a side; what is grown there ends the search. */
        const shore = (side: number): number => {
          for (let o = 0; o <= reach; o += step) {
            const k = pixel(x + nx * o * side, z + nz * o * side);
            if (k < 0) return -1;
            if (was[k] === WATER) return o;
            if (!DECK.has(was[k]!)) return -1;
          }
          return -1;
        };
        const left = shore(-1);
        const right = left < 0 ? -1 : shore(1);
        if (right < 0 || left + right === 0) continue;
        const top = Math.max(high(x - nx * left, z - nz * left), high(x + nx * right, z + nz * right)) + STANDS;
        for (let o = -left; o <= right; o += step) {
          const [px, pz] = [x + nx * o, z + nz * o];
          const k = pixel(px, pz);
          if (k >= 0 && was[k] !== WATER && high(px, pz) < top) touched.add(k);
        }
      }
    }
  }
  const list = [...touched];
  for (const k of list) {
    g.classes[k] = WATER;
    if (g.drawn) g.drawn[k] = WATER;
  }
  borders(g, list, metres);
  return list.length;
}

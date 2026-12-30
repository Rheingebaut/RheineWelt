// The pavement before rows of shops in a ground plan that was worked out before there were shops: the picture from the air
// saw shade and crowns there and took them for a lawn. Runs in the picture worker (tiles/worker.ts). Pure.
import { borders, GROWN, PAVED, type Layers } from '../koenigsallee/ground';
import { beforeShops, type TownMap } from '../town';
import { ROWS } from './plan';

const FAR = 12;

/** `x0`, `z0`: corner of the tile, `metres`: size of a pixel. Changes the layers it is given; answers how many pixels. */
export function paveShops(g: Layers, map: TownMap, x0: number, z0: number, metres: number): number {
  const n = Math.sqrt(g.classes.length);
  const laid = beforeShops(map);
  const touched = new Set<number>();
  for (const { frame } of ROWS) {
    // the stones lie along the wall
    const angle = Math.round((Math.atan2(frame.u[1], frame.u[0]) / (Math.PI / 2) + 1) * 256) & 255;
    for (let t = 0; t <= frame.long; t += metres / 2) for (let d = 0; d < FAR; d += metres / 2) {
      const p = frame.at(t, d);
      const [i, j] = [Math.floor((p.x - x0) / metres), Math.floor((p.z - z0) / metres)];
      if (i < 0 || j < 0 || i >= n || j >= n || !laid(p.x, p.z)) continue;
      const k = j * n + i;
      for (const a of [g.classes, g.drawn]) if (a && GROWN.has(a[k]!)) (a[k] = PAVED), touched.add(k);
      if (g.angle && touched.has(k)) g.angle[k] = angle;
    }
  }
  borders(g, [...touched], metres);
  return touched.size;
}

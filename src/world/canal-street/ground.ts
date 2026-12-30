// The promenade along the canal in the ground plan of a tile: paved, where the picture from the air saw the crowns of the
// trees and took them for a lawn. Runs in the picture worker (tiles/worker.ts), so nothing of its own is drawn for it. Pure.
import { borders, GROWN, PAVED, type Layers } from '../laid-ground';
import { crest, paved, ROAD, STREET } from './plan';

/** `x0`, `z0`: corner of the tile, `metres`: size of a pixel. Changes the layers it is given. */
export function pave(g: Layers, x0: number, z0: number, metres: number): number {
  const n = Math.sqrt(g.classes.length);
  // direction of the stones: along the street
  const [north, south] = STREET.paving.z;
  const [wide, by] = [STREET.paving.wide, 5];
  const way = Math.atan2(south - north, crest('east', south) - crest('east', north)) % (Math.PI / 2);
  const angle = Math.round((way / (Math.PI / 2) + 1) * 256) & 255;
  const touched: number[] = [];
  for (let j = 0; j < n; j++) {
    const z = z0 + (j + 0.5) * metres;
    const [from, to] = [Math.floor((crest('west', z) - wide.west - by - x0) / metres), Math.ceil((crest('east', z) + wide.east + by - x0) / metres)];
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

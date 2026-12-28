// Where nobody of the town walks: motorways with their hard shoulders and verges, slip roads, and building sites. The way
// across a slip road's mouth and the pavement beside a site stay open: they belong to a street of the town. Pure.
import type { RoadLine, TileData } from '../core/types';
import { placeOn, RingIndex, RoadIndex, Squares, addTo } from '../world/lines';

/** Metres beside the mapped carriageway: hard shoulder, rail and bank of a motorway; of a slip road. */
const VERGE = { motorway: 10, motorway_link: 6 } as const;
/** Metres beside a street of the town that are its pavement. */
const PAVEMENT = 5;
const TOWN = /^(primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)(_link)?$/;
/** Squares of this side, metres; no verge reaches farther than into the next. */
const SIDE = 32;

type Piece = { ax: number; az: number; bx: number; bz: number; reach: number };

/** Over or under the ground: who walks there is not on it. */
const level = (r: RoadLine): boolean => !r.bridge && !r.tunnel;

export function noGo(tiles: Iterable<Pick<TileData, 'roads' | 'areas'>>): (x: number, z: number) => boolean {
  const motorways = new Squares<Piece>(SIDE);
  const streets: RoadLine[] = [];
  const sites: number[][] = [];
  for (const t of tiles) {
    for (const a of t.areas ?? []) if (a.kind === 'construction' && a.rings[0]) sites.push(a.rings[0]);
    for (const r of t.roads) {
      if (!level(r)) continue;
      if (TOWN.test(r.class)) streets.push(r);
      const verge = VERGE[r.class as keyof typeof VERGE];
      if (!verge) continue;
      const reach = (r.width || 7) / 2 + verge;
      const l = r.line;
      for (let i = 0; i + 3 < l.length; i += 2) addTo(motorways, { ax: l[i]!, az: l[i + 1]!, bx: l[i + 2]!, bz: l[i + 3]!, reach });
    }
  }
  const site = new RingIndex(sites);
  const town = new RoadIndex(streets);
  const byMotorway = (x: number, z: number): boolean => {
    const [cx, cz] = [motorways.of(x), motorways.of(z)];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const s of motorways.in(cx + i, cz + j)) {
        const t = placeOn(s, x, z);
        if (Math.hypot(s.ax + (s.bx - s.ax) * t - x, s.az + (s.bz - s.az) * t - z) < s.reach) return true;
      }
    }
    return false;
  };
  return (x, z) => (site.has(x, z) || byMotorway(x, z)) && town.clearance(x, z, 24) > PAVEMENT;
}

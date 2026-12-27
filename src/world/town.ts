// The pedestrian zone of a town centre: laid from house wall to house wall. The map draws its streets as ways five metres wide; the
// photo from the air shows shade and awnings beside them, which became lawn before the shop windows. Here the whole room between
// the fronts is found: seen from the way, up to the first wall or the next street with cars. The middle is laid in setts, what lies
// before the shops in small stones. A market square with ground of its own is left as it is. Pure.
import { RingIndex } from './lines';

interface Way {
  line: readonly number[];
  class?: string;
  surface?: string;
  width?: number;
  tunnel?: unknown;
  bridge?: unknown;
}
export interface TownMap {
  roads: readonly Way[];
  areas: readonly { kind: string; rings: number[][] }[];
  buildings: readonly { ring: number[] }[];
  /** Places of the map; one of type `marketplace` makes the square it lies in a market. */
  pois?: readonly { type?: string; x: number; z: number }[];
}
export type Town = (x: number, z: number) => boolean;

const CELL = 0.5;
/** Farthest front from the middle of the way, metres. */
const FAR = 14;
const RAYS = 48;
const LAID = /^(sett|paving_stones|cobblestone|unhewn_cobblestone)$/;
const DRIVEN = /^(primary|secondary|tertiary|unclassified|residential|living_street)/;
const key = (x: number, z: number): number => (Math.floor(x / CELL) + 40000) * 100003 + Math.floor(z / CELL) + 40000;

/** Null where the tile has no such street. */
export function townOf(m: TownMap): Town | null {
  const ways = m.roads.filter((r) => r.class === 'pedestrian' && !r.tunnel && !r.bridge && LAID.test(r.surface ?? 'sett'));
  if (!ways.length) return null;
  const houses = new RingIndex(m.buildings.map((b) => b.ring));
  const stalls = (m.pois ?? []).filter((p) => p.type === 'marketplace');
  const squares = stalls.length ? m.areas.filter((a) => a.kind === 'square' && a.rings[0]).map((a) => new RingIndex([a.rings[0]!])) : [];
  const market = squares.filter((s) => stalls.some((p) => s.has(p.x, p.z)));
  const along = (r: Way, step: number, visit: (x: number, z: number, nx: number, nz: number) => void): void => {
    for (let i = 0; i + 3 < r.line.length; i += 2) {
      const [ax, az, bx, bz] = [r.line[i]!, r.line[i + 1]!, r.line[i + 2]!, r.line[i + 3]!];
      const l = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < l; s += step) visit(ax + ((bx - ax) * s) / l, az + ((bz - az) * s) / l, -(bz - az) / l, (bx - ax) / l);
    }
  };
  const cars = new Set<number>();
  for (const r of m.roads) if (DRIVEN.test(r.class ?? '')) along(r, CELL, (x, z, nx, nz) => {
    for (let o = -(r.width ?? 5) / 2; o <= (r.width ?? 5) / 2; o += CELL) cars.add(key(x + nx * o, z + nz * o));
  });
  const town = new Set<number>();
  for (const w of ways) along(w, 1, (x, z) => {
    for (let a = 0; a < RAYS; a++) {
      const [dx, dz] = [Math.cos((a / RAYS) * 2 * Math.PI), Math.sin((a / RAYS) * 2 * Math.PI)];
      for (let d = 0; d < FAR; d += 0.4) {
        const [px, pz] = [x + dx * d, z + dz * d];
        const k = key(px, pz);
        if (cars.has(k) || (!town.has(k) && houses.has(px, pz))) break;
        town.add(k);
      }
    }
  });
  return (x, z) => town.has(key(x, z)) && !market.some((s) => s.has(x, z));
}

// What stands round a carport, from the map alone: house walls, fences, hedges, and the road straight out from a side.
// No way is laid here: drives begin at the openings (openings.ts) and are planned on their own. Pure.
import { CAR_ROAD, type SiteTile } from '../dressing/site';
import { RingIndex } from '../lines';

export interface GroundTile extends Pick<SiteTile, 'roads'> {
  buildings: readonly { fn?: string; h?: number; ring: number[] }[];
  barriers?: SiteTile['barriers'];
  mapped?: SiteTile['mapped'];
  areas?: SiteTile['areas'];
}

/** Metres looked straight out for a road. */
export const LOOK = 40;
const CELL = 8;
/** A mapped fence in the way may have a gate: it counts as so many metres more. */
const GATE = 12;
/** A car needs so many metres between what stands left and right. */
const GAP = 2.4;

export class Surroundings {
  readonly houses: RingIndex;
  /** Buildings with rooms above a ground floor or a roof one lives under, not garages and sheds. */
  readonly tall: RingIndex;
  private greens: RingIndex;
  /** Pieces of fences, hedges and walls by squares of 8 m. */
  private lines = new Map<string, [number, number, number, number][]>();
  private roads: { ax: number; az: number; bx: number; bz: number; half: number }[] = [];
  /** Sides of buildings. */
  readonly walls: { ax: number; az: number; bx: number; bz: number }[] = [];

  constructor(tiles: readonly GroundTile[], canopy: RegExp) {
    const solid = tiles.flatMap((t) => t.buildings).filter((b) => !canopy.test(b.fn ?? ''));
    this.houses = new RingIndex(solid.map((b) => b.ring));
    this.tall = new RingIndex(solid.filter((b) => (b.h ?? 0) > 4).map((b) => b.ring));
    this.greens = new RingIndex(tiles.flatMap((t) => (t.areas ?? []).filter((a) => a.kind === 'hedge_area' && a.rings[0]).map((a) => a.rings[0]!)));
    for (const { ring: r } of solid) for (let i = 0, n = r.length; i < n; i += 2) this.walls.push({ ax: r[i]!, az: r[i + 1]!, bx: r[(i + 2) % n]!, bz: r[(i + 3) % n]! });
    for (const r of tiles.flatMap((t) => t.roads))
      if (CAR_ROAD.test(r.class) && !r.bridge) for (let i = 0; i + 3 < r.line.length; i += 2) this.roads.push({ ax: r.line[i]!, az: r.line[i + 1]!, bx: r.line[i + 2]!, bz: r.line[i + 3]!, half: r.width / 2 });
    for (const b of tiles.flatMap((t) => t.mapped?.barriers ?? t.barriers ?? []))
      if (/hedge|fence|wall/.test(b.kind))
        for (let i = 0; i + 3 < b.line.length; i += 2) {
          const [ax, az, bx, bz] = [b.line[i]!, b.line[i + 1]!, b.line[i + 2]!, b.line[i + 3]!];
          for (let u = Math.floor((Math.min(ax, bx) - 1) / CELL); u <= Math.floor((Math.max(ax, bx) + 1) / CELL); u++)
            for (let v = Math.floor((Math.min(az, bz) - 1) / CELL); v <= Math.floor((Math.max(az, bz) + 1) / CELL); v++) {
              const k = `${u}_${v}`;
              const list = this.lines.get(k);
              if (list) list.push([ax, az, bx, bz]);
              else this.lines.set(k, [[ax, az, bx, bz]]);
            }
        }
  }

  /** A fence, hedge or free wall within `r` metres. */
  fenced(x: number, z: number, r: number): boolean {
    if (this.greens.has(x, z)) return true;
    for (const [ax, az, bx, bz] of this.lines.get(`${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`) ?? []) {
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return true;
    }
    return false;
  }

  /** Metres from a point along (nx, nz) to the edge of the first road met fairly squarely; Infinity = a house first, or none. */
  private ray(x: number, z: number, nx: number, nz: number): number {
    let end = Infinity;
    for (const s of this.roads) {
      const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
      const det = nz * dx - nx * dz;
      const steep = Math.abs(det) / (Math.hypot(dx, dz) || 1);
      if (steep < 0.6) continue;
      const [ox, oz] = [s.ax - x, s.az - z];
      const [t, f] = [(oz * dx - ox * dz) / det, (nx * oz - nz * ox) / det];
      if (t > 0 && t < LOOK && f >= 0 && f <= 1) end = Math.min(end, Math.max(0, t - s.half / steep));
    }
    if (end === Infinity) return end;
    let shut = false;
    for (let t = 0.3; t < end; t += 0.3) {
      if (this.houses.has(x + nx * t, z + nz * t)) return Infinity;
      shut ||= this.fenced(x + nx * t, z + nz * t, 0.2);
    }
    return end + (shut ? GATE : 0);
  }

  /** The road straight out from a side `wide` metres long about (x, z), where a car gets through; Infinity = none. */
  out(x: number, z: number, nx: number, nz: number, wide: number): number {
    const n = Math.max(1, Math.floor(wide / 0.4));
    const seen = Array.from({ length: n + 1 }, (_, k) => {
      const u = (k / n - 0.5) * wide;
      return this.ray(x - nz * u, z + nx * u, nx, nz);
    });
    const room = Math.min(n, Math.ceil(GAP / 0.4 - 0.5));
    let best = Infinity;
    for (let k = 0; k + room <= n; k++) best = Math.min(best, Math.max(...seen.slice(k, k + room + 1)));
    return best;
  }
}

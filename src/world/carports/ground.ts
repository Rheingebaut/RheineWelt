// What stands round a carport and how a car gets there: buildings, fences, hedges and walls stop it, paved ground is
// easier than grass. Pure, from the map data and the drawn streets.
import { CAR_ROAD, type SiteTile } from '../dressing/site';
import { Surface, type SurfaceMap } from '../dressing/surface-map';
import { RingIndex, RoadIndex } from '../lines';

/** Metres looked at round a carport; what is farther away is no drive. */
export const LOOK = 34;
const N = LOOK * 2 + 1;
/** What a metre over grass counts, against one over paving. */
const GRASS = 1.8;

export interface GroundTile extends Pick<SiteTile, 'roads'> {
  buildings: readonly { fn?: string; h?: number; ring: number[] }[];
  barriers?: SiteTile['barriers'];
  mapped?: SiteTile['mapped'];
  runs?: SiteTile['runs'];
  areas?: SiteTile['areas'];
}
/** Metres to the nearest carriageway for a car that starts at (x, z); Infinity = no way. */
export type Drive = (x: number, z: number) => number;

const CELL = 8;
/** Ways longer than this are not looked for. */
const FAR = 50;

export class Surroundings {
  readonly houses: RingIndex;
  /** Buildings with rooms above a ground floor or a roof one lives under, not garages and sheds. */
  readonly tall: RingIndex;
  private roads: RoadIndex;
  private greens: RingIndex;
  /** Pieces of fences, hedges and walls by squares of 8 m. */
  private lines = new Map<string, [number, number, number, number][]>();
  /** Sides of buildings: from, to, belongs to a tall one. */
  readonly walls: { ax: number; az: number; bx: number; bz: number; tall: boolean }[] = [];

  constructor(tiles: readonly GroundTile[], canopy: RegExp, hedges: readonly { line: number[] }[] = [], private surface: SurfaceMap | null = null) {
    const solid = tiles.flatMap((t) => t.buildings).filter((b) => !canopy.test(b.fn ?? ''));
    this.houses = new RingIndex(solid.map((b) => b.ring));
    this.tall = new RingIndex(solid.filter((b) => (b.h ?? 0) > 4).map((b) => b.ring));
    this.roads = new RoadIndex(tiles.flatMap((t) => t.roads).filter((r) => CAR_ROAD.test(r.class) && !r.bridge));
    this.greens = new RingIndex(tiles.flatMap((t) => (t.areas ?? []).filter((a) => a.kind === 'hedge_area' && a.rings[0]).map((a) => a.rings[0]!)));
    for (const b of solid)
      for (let i = 0, n = b.ring.length; i < n; i += 2) this.walls.push({ ax: b.ring[i]!, az: b.ring[i + 1]!, bx: b.ring[(i + 2) % n]!, bz: b.ring[(i + 3) % n]!, tall: (b.h ?? 0) > 4 });
    const stop = tiles.flatMap((t) => [...(t.mapped?.barriers ?? t.barriers ?? []).filter((b) => /hedge|fence|wall/.test(b.kind)).map((b) => b.line), ...(t.runs ?? []).map((r) => r.line)]);
    for (const l of [...stop, ...hedges.map((h) => h.line)])
      for (let i = 0; i + 3 < l.length; i += 2) {
        const [ax, az, bx, bz] = [l[i]!, l[i + 1]!, l[i + 2]!, l[i + 3]!];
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

  private onRoad(x: number, z: number): boolean {
    if (this.surface && !this.surface.empty && this.surface.at(x, z) === Surface.lane) return true;
    const n = this.roads.nearest(x, z, 8);
    return !!n && n.distance < Math.max(1.5, n.road.width / 2);
  }

  /** What a square metre costs a car, by its middle: 0 = shut, below 0 = the street. Worked out once for all carports round it. */
  private squares = new Map<string, Float32Array>();
  private square(x: number, z: number, block: Float32Array): number {
    const k = (z & 63) * 64 + (x & 63);
    if (Number.isNaN(block[k]!)) {
      const s = this.surface && !this.surface.empty ? this.surface.at(x, z) : Surface.none;
      if (this.houses.has(x, z) || this.fenced(x, z, 0.6)) block[k] = 0;
      else block[k] = (s === Surface.none || s === Surface.verge ? GRASS : 1) * (this.onRoad(x, z) ? -1 : 1);
    }
    return block[k]!;
  }
  private block(x: number, z: number): Float32Array {
    const key = `${x >> 6}_${z >> 6}`;
    let b = this.squares.get(key);
    if (!b) this.squares.set(key, (b = new Float32Array(4096).fill(NaN)));
    return b;
  }

  /** The ways to the street from round (x0, z0), one square a metre. `not` = ground no car crosses: the carport itself. */
  drives(mx: number, mz: number, not: (x: number, z: number) => boolean): Drive {
    const [x0, z0] = [Math.round(mx), Math.round(mz)];
    const way = new Float32Array(N * N).fill(Infinity);
    const cost = new Float32Array(N * N);
    /** Squares by whole metres of way: near ones first. */
    const queue: number[][] = [[]];
    for (let j = 0; j < N; j++) {
      let block: Float32Array | null = null;
      for (let i = 0; i < N; i++) {
        const [x, z] = [x0 + i - LOOK, z0 + j - LOOK];
        const k = j * N + i;
        if (!block || !(x & 63)) block = this.block(x, z);
        const c = this.square(x, z, block);
        if (!c || not(x, z)) continue;
        cost[k] = Math.abs(c);
        if (c < 0) {
          way[k] = 0;
          queue[0]!.push(k);
        }
      }
    }
    for (let d = 0; d < queue.length; d++)
      for (const k of queue[d] ?? []) {
        if (way[k]! < d) continue;
        const i = k % N;
        for (const o of [i > 0 ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) {
          if (o < 0 || o >= N * N || !cost[o]) continue;
          const w = way[k]! + cost[o]!;
          if (w >= way[o]! || w > FAR) continue;
          way[o] = w;
          (queue[Math.floor(w)] ??= []).push(o);
        }
      }
    return (x, z) => {
      const [i, j] = [Math.round(x - x0) + LOOK, Math.round(z - z0) + LOOK];
      return i < 0 || j < 0 || i >= N || j >= N ? Infinity : way[j * N + i]!;
    };
  }
}

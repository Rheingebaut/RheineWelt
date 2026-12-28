// A harbour basin with upright walls and a paved quay round it, as numbers. The surveyed ground knows only a soft slope
// down to the water: it goes down behind the walls, floors and walls come as solids. The water is the ground itself: the
// tile paints it where the map has water. The files of the world stay as they are. Pure.
//
// Each side is told in metres along it (`s`) and out from the water over the land (`d`).
import DATA from '@region/content/riverside/old-harbour.json';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { sampleTile, type HeightTile } from '../heightgrid';
import { insideRing } from '../lines';
import { RaisedGround } from '../raised';
import type { NearFiles } from '../tiles/near';
import { join, noHouses, without } from './bank';
import { lidOf, NO_LID, outside, type Lid } from './tube';

type XZ = readonly [number, number];
type P3 = readonly [number, number, number];
interface Side {
  at: number[];
  /** Height of the quay at both ends. */
  top: number[];
  /** Metres of flat paving behind the edge; 0 = a house stands on the wall. */
  path: number;
}
export interface BasinData {
  id: string;
  tile: string;
  level: number;
  sides: Side[];
  /** Low walls of the map data that stood on the slope. */
  cuts: number[][];
  boat: { name: string; side: number; from: number; off: number; length: number; wide: number };
  stairs: { side: number; from: number; wide: number };
  /** Side, metres along it. */
  benches: number[][];
  lamps: number[][];
}

/** The ground is dug this far behind the wall (the diagonal of its grid), and rises over as much again: our paving covers both. */
const DUG = 2.9;
export const OUT = 5.8;
/** Metres from which a step up to the ground behind gets a wall of stone. */
export const STEP = 0.12;
/** Our paving over the surveyed ground. */
const OVER = 0.05;
export const RUN = 0.32;

export class Basin {
  readonly corners: readonly XZ[];
  /** Where a corner goes per metre out from the water. */
  readonly mitres: readonly XZ[];
  readonly ring: readonly number[];
  before: HeightTile | null = null;
  /** Pavements and the slab over the road tunnel, as they lay there. */
  private laid = new RaisedGround();
  /** The slab over the road tunnel alone: it is paved, and drawn by the world. */
  private slab = new RaisedGround();
  lid: Lid = NO_LID;

  constructor(readonly data: BasinData) {
    this.corners = data.sides.map((o) => o.at as unknown as XZ);
    this.ring = this.corners.flat();
    const n = this.corners.map((_, i) => this.normal(i));
    this.mitres = n.map((q, i) => {
      const p = n[(i + n.length - 1) % n.length]!;
      const k = Math.max(0.3, 1 + p[0] * q[0] + p[1] * q[1]);
      return [(p[0] + q[0]) / k, (p[1] + q[1]) / k];
    });
  }

  private next = (i: number): number => (i + 1) % this.corners.length;
  long(i: number): number {
    const [a, b] = [this.corners[i]!, this.corners[this.next(i)]!];
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  /** Out from the water. */
  normal(i: number): XZ {
    const [a, b, l] = [this.corners[i]!, this.corners[this.next(i)]!, this.long(i)];
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  }

  /** A point of a side; `s` from 0 to its length, `d` metres out from the water. The sides meet in the bisector of their corner; over the water (`d` below 0) they go straight. */
  at(i: number, s: number, d: number): { x: number; z: number } {
    const [a, b, t] = [this.corners[i]!, this.corners[this.next(i)]!, s / this.long(i)];
    const [m, o] = d > 0 ? [this.mitres[i]!, this.mitres[this.next(i)]!] : [this.normal(i), this.normal(i)];
    return { x: a[0] + (b[0] - a[0]) * t + (m[0] + (o[0] - m[0]) * t) * d, z: a[1] + (b[1] - a[1]) * t + (m[1] + (o[1] - m[1]) * t) * d };
  }

  top(i: number, s: number): number {
    const [a, b] = this.data.sides[i]!.top as [number, number];
    return a + ((b - a) * s) / this.long(i);
  }

  /** Height of the paving: flat beside the water, behind that the ground as surveyed. */
  floor(i: number, s: number, d: number): number {
    const top = this.top(i, s);
    if (d <= (this.data.sides[i]!.path || OUT)) return top;
    const p = this.at(i, s, d);
    // over a road tunnel the survey gives the floor of the tunnel: there the slab over it counts
    const y = Math.max((this.before && sampleTile(this.before, p.x, p.z)) ?? top, this.laid.topAt(p.x, p.z, top + 3) ?? -Infinity);
    return y < top - 0.8 ? top : Math.min(y, top + 3) + OVER;
  }

  /** Metres from the edge of the water, below 0 over it. */
  away(x: number, z: number): number {
    let best = Infinity;
    this.corners.forEach((a, i) => {
      const [b, l] = [this.corners[this.next(i)]!, this.long(i)];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (l * l)));
      best = Math.min(best, Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1])));
    });
    return insideRing(x, z, this.ring as number[]) ? -best : best;
  }

  /** Outline of water and paving. */
  outline(d: number): number[] {
    return this.corners.flatMap(([x, z], i) => [x + this.mitres[i]![0] * d, z + this.mitres[i]![1] * d]);
  }

  readonly lower = (x: number, z: number): number => 0.25 * Math.min(1, Math.max(0, OUT - this.away(x, z)) * 2);

  /** Steps down to the landing at the water. */
  get flight(): { n: number; side: number; from: number; to: number; low: number; end: number } {
    const { side, from } = this.data.stairs;
    const low = this.data.level + 0.35;
    const n = Math.ceil((this.top(side, from) - low) / 0.17);
    return { n, side, from, to: from + n * RUN, low, end: from + n * RUN + 5 };
  }

  edit(f: NearFiles, before: HeightTile, tunnels = f.walls): void {
    this.before = before;
    this.laid = new RaisedGround();
    this.slab = new RaisedGround();
    if (tunnels) this.slab.add(tunnels, 'walls');
    for (const [id, t] of [['walls', tunnels], ['road', f.road?.solid]] as const) if (t) this.laid.add(t, id);
    const { heights: t } = f;
    this.lid = lidOf(tunnels, Math.min(...this.data.sides.map((o) => o.top[0]!)) + 0.4, before);
    const step = t.size / (t.samples - 1);
    const [xs, zs] = [0, 1].map((k) => this.corners.map((c) => c[k]!)) as [number[], number[]];
    for (let j = 0; j < t.samples; j++) for (let i = 0; i < t.samples; i++) {
      const [x, z] = [t.x0 + i * step, t.z0 + j * step];
      if (x < Math.min(...xs) - OUT || x > Math.max(...xs) + OUT || z < Math.min(...zs) - OUT || z > Math.max(...zs) + OUT) continue;
      const d = this.away(x, z);
      const k = j * t.samples + i;
      // the bed is exactly level: the shader takes the lowest ground near by for the water's height
      if (d < 0 && this.lid.at(x, z) === null) t.heights[k] = this.data.level;
      else if (d < DUG) t.heights[k] = Math.min(t.heights[k]!, this.data.level);
      // our paving follows this ground in pieces of two metres: the ground must not look through between them
      else if (d < OUT - 0.4) t.heights[k]! -= 0.12;
    }
    const ring = this.outline(OUT - 0.8);
    const pairs = Array.from({ length: ring.length / 2 }, (_, i): [number, number] => [ring[i * 2]!, ring[i * 2 + 1]!]);
    const { floors, walls } = this.solids();
    if (f.road) {
      const { vertices: v } = (f.road.solid = without(f.road.solid, [pairs]));
      for (let i = 0; i < v.length; i += 3) v[i + 1]! -= this.lower(v[i]!, v[i + 2]!);
      f.road.solid = join(f.road.solid, floors);
    }
    f.walls = f.walls ? join({ ...f.walls, indices: noHouses(f.walls, this.data.cuts, this.data.level) }, walls) : walls;
    const gone = (r: { x: number; z: number }): boolean => this.away(r.x, r.z) < 3.4;
    f.trees = f.trees.filter((r) => !gone(r));
    f.shrubs = f.shrubs.filter((r) => !gone(r));
    f.invented = f.invented.filter((r) => !gone(r));
    if (f.fences) f.fences = { ...f.fences, runs: f.fences.runs.filter((r) => this.away(r.line[0]!, r.line[1]!) > OUT || this.away(r.line[r.line.length - 2]!, r.line[r.line.length - 1]!) > OUT) };
  }

  private paved(i: number, a: number, c: number, from: number): boolean {
    return [a, (a + c) / 2, c].every((s) => [from, (from + OUT) / 2, OUT].every((d) => {
      const [p, y] = [this.at(i, s, d), this.top(i, s)];
      const at = this.slab.topAt(p.x, p.z, y + 3);
      return at !== null && Math.abs(at - y) < 0.4;
    }));
  }

  /** Every flat piece of the paving, as [s, height, d] of a side; `face` = upright. */
  pieces(put: (i: number, kind: 'path' | 'step' | 'back', q: readonly [P3, P3, P3, P3]) => void): void {
    this.data.sides.forEach(({ path }, i) => {
      const [L, w] = [this.long(i), path || OUT];
      const n = Math.max(1, Math.round(L / 2));
      for (let k = 0; k < n; k++) {
        const [a, c] = [(L * k) / n, (L * (k + 1)) / n];
        const y = (s: number, d: number): number => this.floor(i, s, d);
        put(i, 'path', [[a, y(a, w), w], [c, y(c, w), w], [c, y(c, 0), 0], [a, y(a, 0), 0]]);
        if (!path) continue;
        const e = w + 0.01;
        // where the slab over the tunnel lies there already, a second paving close over it would only show through in rags
        if (!this.paved(i, a, c, e)) for (const [d0, d1] of [[e, (e + OUT) / 2], [(e + OUT) / 2, OUT]] as const) put(i, 'back', [[a, y(a, d1), d1], [c, y(c, d1), d1], [c, y(c, d0), d0], [a, y(a, d0), d0]]);
        if (Math.max(Math.abs(y(a, e) - y(a, w)), Math.abs(y(c, e) - y(c, w))) > 0.03) put(i, 'step', [[a, y(a, w), w], [c, y(c, w), w], [c, y(c, e), w], [a, y(a, e), w]]);
      }
    });
  }

  /** Where the quay of one side ends higher than that of the next: corner, the lower and the higher end. */
  get cheeks(): { i: number; s: number; low: number; high: number }[] {
    return this.data.sides.flatMap((o, i) => {
      const p = this.data.sides[this.next(i)]!;
      const [y0, y1] = [o.top[1]!, p.top[0]!];
      if (Math.abs(y0 - y1) < 0.2) return [];
      return [{ i, s: this.long(i), low: Math.min(y0, y1), high: Math.max(y0, y1) }];
    });
  }

  solids(): { floors: ReturnType<Net['done']>; walls: ReturnType<Net['done']> } {
    const [floors, walls] = [new Net(this), new Net(this)];
    this.pieces((i, kind, q) => (kind === 'step' ? walls : floors).quad(i, ...q));
    const low = this.data.level - 2;
    this.data.sides.forEach((_, i) => {
      const L = this.long(i);
      walls.quad(i, [0, low, 0], [L, low, 0], [L, this.top(i, L), 0], [0, this.top(i, 0), 0]);
    });
    for (const c of this.cheeks) walls.quad(c.i, [c.s, c.low - 1, 0], [c.s, c.low - 1, OUT], [c.s, c.high, OUT], [c.s, c.high, 0]);
    const { side, from, to, low: y, end } = this.flight;
    const w = -this.data.stairs.wide;
    floors.quad(side, [from, this.top(side, from), 0], [to, y, 0], [to, y, w], [from, this.top(side, from), w]);
    floors.quad(side, [to, y, 0], [end, y, 0], [end, y, w], [to, y, w]);
    return { floors: floors.done(), walls: walls.done() };
  }

  /** Railing, benches, lamps and the boat: what is bumped into. */
  things(): BoxCollision[] {
    const out: BoxCollision[] = [];
    const box = (i: number, s: number, d: number, y: number, hx: number, h: number, hz: number): void => {
      const [p, n] = [this.at(i, s, d), this.normal(i)];
      out.push({ x: p.x, z: p.z, y0: y - 0.1, y1: y + h, hx, hz, rotation: Math.atan2(n[0], n[1]) });
    };
    for (const [i, a, c] of this.rails()) for (let s = a; s < c - 0.01; s += 4) box(i, Math.min(s + 2, (s + c) / 2), 0.28, Math.min(this.top(i, s), this.top(i, Math.min(c, s + 4))), Math.min(2, (c - s) / 2), 1.2, 0.06);
    for (const [i, s] of this.data.benches as [number, number][]) box(i, s, this.data.sides[i]!.path - 0.45, this.top(i, s), 0.9, 0.46, 0.25);
    for (const [i, s] of this.data.lamps as [number, number][]) box(i, s, this.data.sides[i]!.path - 0.3, this.top(i, s), 0.09, 4, 0.09);
    const b = this.data.boat;
    box(b.side, b.from, b.off, this.data.level - 0.8, b.length / 2 - 0.6, 1.9, b.wide / 2 - 0.2);
    return out;
  }

  /** Pieces of the railing at the edge: side, from, to. None before the house, a gap at the steps. */
  rails(): [number, number, number][] {
    return this.data.sides.flatMap(({ path }, i): [number, number, number][] => {
      if (!path) return [];
      const L = this.long(i);
      const { side, from } = this.flight;
      return i === side ? [[i, 0, from - 1.5], [i, from, L]] : [[i, 0, L]];
    });
  }

  /** Height of our paving there; null beside it. */
  heightAt(x: number, z: number): number | null {
    const far = this.away(x, z);
    if (far < 0 || far > OUT) return null;
    let [best, y]: [number, number | null] = [Infinity, null];
    this.corners.forEach((a, i) => {
      const n = this.normal(i);
      const d = (x - a[0]) * n[0] + (z - a[1]) * n[1];
      const s = (x - a[0]) * n[1] - (z - a[1]) * n[0];
      const off = Math.max(0, -s, s - this.long(i));
      if (d >= 0 && off + Math.abs(d - far) < best) (best = off + Math.abs(d - far)), (y = this.floor(i, Math.min(this.long(i), Math.max(0, s)), d));
    });
    return y;
  }
}

class Net {
  private v: number[] = [];
  private i: number[] = [];
  constructor(private b: Basin) {}
  /** Corners as [s, height, d] of side `i`. */
  quad(i: number, ...c: readonly P3[]): void {
    const p = c.map(([s, y, d]): P3 => {
      const o = this.b.at(i, s, d);
      return [o.x, y, o.z];
    });
    for (const [a, b, e] of [[0, 1, 2], [0, 2, 3]] as const) {
      const t = [p[a]!, p[b]!, p[e]!] as const;
      for (const w of outside(this.b.lid, ...t) ?? [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]]) for (const q of w) {
        this.i.push(this.v.length / 3);
        this.v.push(...[0, 1, 2].map((k) => q[0]! * t[0][k]! + q[1]! * t[1][k]! + q[2]! * t[2][k]!));
      }
    }
  }
  done(): { vertices: Float32Array; indices: Uint32Array } {
    return { vertices: Float32Array.from(this.v), indices: Uint32Array.from(this.i) };
  }
}

let made: Basin | null = null;
/** The basins of this town. */
export const basins = (): readonly Basin[] => (isOn('riverside') ? [(made ??= new Basin(DATA as BasinData))] : []);
export const basinsIn = (tile: string): readonly Basin[] => basins().filter((b) => b.data.tile === tile);

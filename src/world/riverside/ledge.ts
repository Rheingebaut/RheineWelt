// A low wall that holds a promenade over a lawn. The world has a sheet of paving there that runs down the slope in folds,
// over ground dug out for the road tunnel: the sheet ends at the wall now, and a bed of gravel lies at its foot.
// Told in metres along the wall (`s`, from north to south) and out from it over the lawn (`d`).
import DATA from '@region/content/riverside/mannesmann-wall.json';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { sampleTile, type HeightTile } from '../heightgrid';
import type { NearFiles } from '../tiles/near';
import type { Triangles } from '../tiles/solids';
import { banks, join } from './bank';
import { P, plain } from './build';
import { stretches } from './plan';
import type { Shape, V } from './shape';
import { ITEMS } from './terrace';
import { lidOf, NO_LID, outside, type Lid } from './tube';

/** Our paving goes on this far behind the wall, over the cut edge of the old sheet. */
const BACK = 4;
const RAIL = -0.2;

export class Ledge {
  readonly length: number;
  private at0: number[] = [0];
  before: HeightTile | null = null;
  lid: Lid = NO_LID;

  constructor(readonly data: typeof DATA) {
    const l = data.line;
    for (let i = 1; i < l.length; i++) this.at0.push(this.at0[i - 1]! + Math.hypot(l[i]![0]! - l[i - 1]![0]!, l[i]![1]! - l[i - 1]![1]!));
    this.length = this.at0[l.length - 1]!;
  }

  private piece(i: number): { a: number[]; tx: number; tz: number; from: number; long: number } {
    const [a, b] = [this.data.line[i]!, this.data.line[i + 1]!];
    const long = this.at0[i + 1]! - this.at0[i]!;
    return { a, tx: (b[0]! - a[0]!) / long, tz: (b[1]! - a[1]!) / long, from: this.at0[i]!, long };
  }

  at(s: number, d: number): { x: number; z: number } {
    let i = 0;
    while (i < this.data.line.length - 2 && this.at0[i + 1]! < s) i++;
    const { a, tx, tz, from } = this.piece(i);
    return { x: a[0]! + tx * (s - from) - tz * d, z: a[1]! + tz * (s - from) + tx * d };
  }

  find(x: number, z: number): { s: number; d: number } {
    let best = { s: 0, d: Infinity, off: Infinity };
    for (let i = 0; i + 1 < this.data.line.length; i++) {
      const { a, tx, tz, from, long } = this.piece(i);
      const [s, d] = [(x - a[0]!) * tx + (z - a[1]!) * tz, -(x - a[0]!) * tz + (z - a[1]!) * tx];
      const off = Math.max(0, -s, s - long) + Math.abs(d);
      if (off < best.off) best = { s: from + s, d, off };
    }
    return best;
  }

  /** Height of the bed: level across, as the lawn begins behind it. */
  bed(s: number): number {
    const p = this.at(s, this.data.bed + 0.8);
    const y = this.before && sampleTile(this.before, p.x, p.z);
    return Math.min(this.data.top - 0.15, y ?? this.data.top - 1) + 0.07;
  }

  /** Where the drawn paths of the world go: they ran down the slope with the sheet. */
  get ring(): [number, number][] {
    const s = [0, ...this.at0.slice(1, -1), this.length];
    const side = (d: number): [number, number][] => s.map((q) => {
      const p = this.at(q, d);
      return [p.x, p.z];
    });
    return [...side(-0.6), ...side(this.data.bed + 0.4).reverse()];
  }

  /** Belongs to the folds of the old sheet. */
  private readonly stale = (x: number, y: number, z: number): boolean => {
    const q = this.find(x, z);
    return y > 32.4 && y < this.data.top + 0.6 && q.s > -0.5 && q.s < this.length + 0.5 && q.d > 0.1 && q.d < this.data.bed + 1.5;
  };
  readonly bare = (v: ArrayLike<number>, index: ArrayLike<number>): Uint32Array => {
    const keep: number[] = [];
    const old = (i: number): boolean => this.stale(v[i * 3]!, v[i * 3 + 1]!, v[i * 3 + 2]!);
    for (let k = 0; k < index.length; k += 3) if (!old(index[k]!) && !old(index[k + 1]!) && !old(index[k + 2]!)) keep.push(index[k]!, index[k + 1]!, index[k + 2]!);
    return Uint32Array.from(keep);
  };

  edit(f: NearFiles, before: HeightTile, tunnels = f.walls): void {
    this.before = before;
    this.lid = lidOf(tunnels, this.data.top - 1.5, before);
    // the edge of the lawn must not look out of the bed
    const { heights: t } = f;
    const step = t.size / (t.samples - 1);
    for (let k = 0; k < t.heights.length; k++) {
      const q = this.find(t.x0 + (k % t.samples) * step, t.z0 + Math.floor(k / t.samples) * step);
      if (q.s > -2.9 && q.s < this.length && q.d > -BACK && q.d < this.data.bed) t.heights[k] = Math.min(t.heights[k]!, this.bed(q.s) - 0.12);
    }
    // the map's wall stood out on the lawn, where the old sheet ended; what grew or stood where our wall runs goes as well
    const near = (x: number, z: number, from: number, to: number): boolean => {
      const q = this.find(x, z);
      return q.s > 0 && q.s < this.length && q.d > from && q.d < to;
    };
    if (f.fences) f.fences = { ...f.fences, runs: f.fences.runs.filter(({ line: l }) => !near(l[0]!, l[1]!, -BACK, this.data.bed) && !near(l[l.length - 2]!, l[l.length - 1]!, -BACK, this.data.bed)) };
    const clear = (r: { x: number; z: number }): boolean => !near(r.x, r.z, -BACK, 0.8);
    f.trees = f.trees.filter(clear);
    f.shrubs = f.shrubs.filter(clear);
    f.invented = f.invented.filter(clear);
    const [floors, walls] = [new Net(this), new Net(this)];
    this.pieces((q, wall) => (wall ? walls : floors).quad(q));
    for (const q of this.apron()) floors.world(q);
    if (f.road) f.road.solid = join({ ...f.road.solid, indices: this.bare(f.road.solid.vertices, f.road.solid.indices) }, floors.done());
    f.walls = f.walls ? join({ ...f.walls, indices: this.bare(f.walls.vertices, f.walls.indices) }, walls.done()) : walls.done();
  }

  /** Paving from the foot of the wall to the path at the water, in quads of world metres. */
  apron(): [V, V, V, V][] {
    const { from, to, bank } = this.data.apron;
    const b = banks().find((o) => o.data.id === bank);
    if (!b) return [];
    const n = 8;
    const row = (k: number): V[] => {
      const s = from + ((to - from) * k) / n;
      const p = this.at(s, this.data.bed - 0.05);
      const q = b.find(p.x, p.z)!;
      const e = b.at(Math.max(0, q.s), 0.05);
      return Array.from({ length: 5 }, (_, i): V => {
        const [x, z] = [p.x + ((e.x - p.x) * i) / 4, p.z + ((e.z - p.z) * i) / 4];
        const y = (this.before && sampleTile(this.before, x, z)) ?? b.data.foot;
        return [x, i === 0 ? this.bed(Math.max(0, s)) + 0.01 : i === 4 ? b.data.foot + 0.01 : Math.max(y, b.data.foot) + 0.05, z];
      });
    };
    const rows = Array.from({ length: n + 1 }, (_, k) => row(k));
    return rows.slice(1).flatMap((r, k) => r.slice(1).map((_, i): [V, V, V, V] => [rows[k]![i + 1]!, r[i + 1]!, r[i]!, rows[k]![i]!]));
  }

  /** Floors and wall in pieces of two metres, corners as [s, height, d]. */
  pieces(put: (q: readonly [V, V, V, V], wall: boolean, bed: boolean) => void): void {
    const { top, bed } = this.data;
    for (const [a, c] of stretches(0, this.length, [], 2)) {
      const [p, q] = [this.bed(a), this.bed(c)];
      put([[a, top, 0], [c, top, 0], [c, top, -BACK], [a, top, -BACK]], false, false);
      put([[a, p, bed], [c, q, bed], [c, q, 0], [a, p, 0]], false, true);
      put([[a, p - 0.6, 0], [c, q - 0.6, 0], [c, top, 0], [a, top, 0]], true, false);
    }
  }

  things(): BoxCollision[] {
    const box = (s: number, d: number, hx: number, h: number, hz: number): BoxCollision => {
      const [p, a, b] = [this.at(s, d), this.at(s - 0.1, 0), this.at(s + 0.1, 0)];
      return { x: p.x, z: p.z, y0: this.data.top - 0.2, y1: this.data.top + h, hx, hz, rotation: Math.atan2(a.z - b.z, b.x - a.x) };
    };
    return [
      ...stretches(0, this.length, [], 4).map(([a, c]) => box((a + c) / 2, RAIL, (c - a) / 2, 1.05, 0.06)),
      ...this.data.benches.map((s) => box(s, -1.5, 0.9, 0.46, 0.25)), ...this.data.lamps.map((s) => box(s, -0.7, 0.09, 4, 0.09)),
    ];
  }

  heightAt(x: number, z: number): number | null {
    const q = this.find(x, z);
    return q.s > 0 && q.s < this.length && q.d < 0 && q.d > -BACK ? this.data.top : null;
  }

  get lampSpots(): { x: number; z: number }[] {
    return this.data.lamps.map((s) => this.at(s, -0.7));
  }

  draw(m: Shape, back: (v: V) => V, halos: number[]): void {
    m.warp = ([s, y, d]) => {
      const p = this.at(s, d);
      return back([p.x, y, p.z]);
    };
    const { top } = this.data;
    this.pieces((q, wall, bed) => bed || m.quad(...q, wall ? P.ashlar : P.setts));
    // the lawn comes up to the wall; a strip of gravel along it, and an uneven seam to the grass of the world
    const rough = (s: number, k: number): number => 0.5 + 0.5 * Math.sin(s * 1.7 + k) * Math.sin(s * 0.61 + k * 2.3);
    const y = (s: number): number => this.bed(Math.min(this.length, s));
    const seam = (s: number): number => this.data.bed - (s < this.data.apron.to + 0.5 ? 0 : 0.7 * rough(s * 2.1, 5));
    for (const [a, c] of stretches(0, this.length, [], 0.4)) {
      const [i0, i1, o0, o1] = [0.45 + 0.5 * rough(a, 1), 0.45 + 0.5 * rough(c, 1), seam(a), seam(c)];
      m.quad([a, y(a), i0], [c, y(c), i1], [c, y(c), 0], [a, y(a), 0], P.gravel);
      m.quad([a, y(a), o0], [c, y(c), o1], [c, y(c), i1], [a, y(a), i0], P.lawn);
    }
    const steel = plain('#6c7376');
    for (const [a, c] of stretches(0, this.length, [], 2)) {
      m.block(a, c, -0.42, 0.07, [top - 0.06, top - 0.06], [top + 0.1, top + 0.1], P.pale, 'ulr');
      for (const h of [0.45, 0.72, 1.02]) m.rod([a, top + h, RAIL], [c, top + h, RAIL], h > 1 ? 0.028 : 0.014, steel, h > 1 ? 6 : 4);
      m.rod([a, top, RAIL], [a, top + 1.02, RAIL], 0.024, steel, 5);
    }
    const free = m.warp;
    m.warp = back;
    for (const q of this.apron()) m.quad(...q, P.asphalt);
    for (const [list, kind, d] of [[this.data.benches, 'bench', -1.5], [this.data.lamps, 'lamp', -0.7]] as const) for (const s of list) {
      m.warp = ([x, y, z]) => free([s + x, top + y, d + z]);
      ITEMS[kind]!(m, null!, null!, (x, y, z) => void halos.push(...m.warp([x, y, z])));
    }
  }
}

class Net {
  private v: number[] = [];
  constructor(private o: Ledge) {}
  quad(c: readonly [V, V, V, V]): void {
    const p = c.map(([s, y, d]): V => {
      const q = this.o.at(s, d);
      return [q.x, y, q.z];
    }) as [V, V, V, V];
    this.world(p);
  }
  /** Corners in world metres. */
  world(p: readonly [V, V, V, V]): void {
    for (const t of [[p[0], p[1], p[2]], [p[0], p[2], p[3]]] as [V, V, V][]) for (const w of outside(this.o.lid, ...t) ?? [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]]) for (const q of w) this.v.push(...[0, 1, 2].map((k) => q[0]! * t[0][k]! + q[1]! * t[1][k]! + q[2]! * t[2][k]!));
  }
  done(): Triangles {
    return { vertices: Float32Array.from(this.v), indices: Uint32Array.from({ length: this.v.length / 3 }, (_, i) => i) };
  }
}

let made: Ledge | null = null;
export const ledges = (): readonly Ledge[] => (isOn('riverside') ? [(made ??= new Ledge(DATA))] : []);
export const ledgesIn = (tile: string): readonly Ledge[] => ledges().filter((o) => o.data.tile === tile);

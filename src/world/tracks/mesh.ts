// Tools of the tracks: strips and boxes with the corners that streets.ts wants, things found by their place, and
// the surfaces of a tile asked for at a point. Pure geometry.
import type * as THREE from 'three';
import { geometryOf } from '../meshes';

export interface Surface {
  geometry: THREE.BufferGeometry;
  kind: string;
}
/** Long work in steps of a few milliseconds: whoever runs it can pause at each. */
export type Steps<T> = Generator<void, T>;
/** All steps at once. */
export function now<T>(steps: Steps<T>): T {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}
/** How low the bare ground has to lie below a track (`part` 1 = all of it, less towards the sides), or it would stick out of the bed. */
export type Floor = (x: number, z: number) => { y: number; part: number } | null;
/** What is only made when somebody comes near: tier 1 = fittings and the shape of the bed, 2 = single stones. */
export interface Near {
  tier: 1 | 2;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** In steps, so that whoever makes it can pause. */
  make: () => Steps<Surface[]>;
}
export type P2 = readonly [number, number];

export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The same number at the same place every time, 0 to 1. */
export const noise = (x: number, z: number): number => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** The strips of a mesh being made. uv = what the shader reads as place, uv1 = (dirt, amount). */
export class Mesh {
  readonly pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private more: number[] = [];
  private idx: number[] = [];

  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, dirt = 0, amount = 1): number {
    this.pos.push(x, y, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    this.nrm.push(nx / l, ny / l, nz / l);
    this.uv.push(u, v);
    this.more.push(dirt, amount);
    return this.pos.length / 3 - 1;
  }

  /** a → b along one edge, c → d along the other; turned so that it faces the way of its corners' normals. */
  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(c, b, d);
  }

  tri(a: number, b: number, c: number): void {
    const [p, n] = [this.pos, this.nrm];
    const [ax, ay, az] = [p[a * 3]!, p[a * 3 + 1]!, p[a * 3 + 2]!];
    const [bx, by, bz] = [p[b * 3]! - ax, p[b * 3 + 1]! - ay, p[b * 3 + 2]! - az];
    const [cx, cy, cz] = [p[c * 3]! - ax, p[c * 3 + 1]! - ay, p[c * 3 + 2]! - az];
    const s = (k: number): number => n[a * 3 + k]! + n[b * 3 + k]! + n[c * 3 + k]!;
    if ((by * cz - bz * cy) * s(0) + (bz * cx - bx * cz) * s(1) + (bx * cy - by * cx) * s(2) >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }

  /** A box without its underside: middle, half sizes along `d` (x, z) and across, from y0 to y1. */
  box([x, z]: P2, [dx, dz]: P2, along: number, across: number, y0: number, y1: number, u = 0, amount = 0): void {
    const at = (a: number, c: number, y: number, na: number, nc: number, ny: number): number =>
      this.corner(x + dx * a - dz * c, y, z + dz * a + dx * c, dx * na - dz * nc, ny, dz * na + dx * nc, u + c, a, 0, amount);
    this.quad(at(-along, -across, y1, 0, 0, 1), at(along, -across, y1, 0, 0, 1), at(-along, across, y1, 0, 0, 1), at(along, across, y1, 0, 0, 1));
    for (const s of [-1, 1]) {
      this.quad(at(-along, across * s, y1, 0, s, 0), at(along, across * s, y1, 0, s, 0), at(-along, across * s, y0, 0, s, 0), at(along, across * s, y0, 0, s, 0));
      this.quad(at(along * s, -across, y1, s, 0, 0), at(along * s, across, y1, s, 0, 0), at(along * s, -across, y0, s, 0, 0), at(along * s, across, y0, s, 0, 0));
    }
  }

  to(out: Surface[], kind: string): void {
    if (this.idx.length) out.push({ kind, geometry: geometryOf({ position: [this.pos, 3], normal: [this.nrm, 3], uv: [this.uv, 2], uv1: [this.more, 2] }, this.idx) });
  }
}

const cellKey = (i: number, j: number): number => (i + 60000) * 120000 + j + 60000;

/** Things by their place; `near` gives all within one cell's size, and some beyond. */
export class Grid<T extends { x: number; z: number }> {
  private cells = new Map<number, T[]>();
  constructor(private size: number, items: Iterable<T> = []) {
    for (const t of items) this.add(t);
  }

  add(t: T): void {
    const k = cellKey(Math.floor(t.x / this.size), Math.floor(t.z / this.size));
    const list = this.cells.get(k);
    if (list) list.push(t);
    else this.cells.set(k, [t]);
  }

  each(x: number, z: number, see: (t: T) => void): void {
    const [i, j] = [Math.floor(x / this.size), Math.floor(z / this.size)];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) this.cells.get(cellKey(a, b))?.forEach(see);
  }

  nearest(x: number, z: number, most: number, fits: (t: T) => boolean = () => true): T | null {
    let best: T | null = null;
    let d = most;
    this.each(x, z, (t) => {
      const e = Math.hypot(t.x - x, t.z - z);
      if (e < d && fits(t)) [best, d] = [t, e];
    });
    return best;
  }
}

const CELL = 4;
export interface Top {
  y: number;
  kind: string;
}
/** What lies uppermost at a point. Only squares within `reach` metres of the `spots` are looked through. */
export function* topOf(parts: readonly Surface[], spots: Iterable<P2>, reach: number): Steps<(x: number, z: number) => Top | null> {
  const wanted = new Set<number>();
  const n = Math.ceil(reach / CELL);
  for (const [x, z] of spots) {
    const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    if (wanted.has(cellKey(i, j)) && wanted.has(cellKey(i - n, j - n)) && wanted.has(cellKey(i + n, j + n)) && wanted.has(cellKey(i - n, j + n)) && wanted.has(cellKey(i + n, j - n))) continue;
    for (let a = i - n; a <= i + n; a++) for (let b = j - n; b <= j + n; b++) wanted.add(cellKey(a, b));
  }
  type T = { ax: number; az: number; ay: number; bx: number; bz: number; by: number; cx: number; cz: number; cy: number; area: number; kind: string };
  const cells = new Map<number, T[]>();
  for (const { geometry: g, kind } of parts) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k + 2 < I.count; k += 3) {
      if (k % 9000 === 0) yield;
      const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      const [ax, az, bx, bz, cx, cz] = [P.getX(a), P.getZ(a), P.getX(b), P.getZ(b), P.getX(c), P.getZ(c)];
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-6) continue;
      let t: T | null = null;
      for (let i = Math.floor(Math.min(ax, bx, cx) / CELL); i <= Math.floor(Math.max(ax, bx, cx) / CELL); i++) {
        for (let j = Math.floor(Math.min(az, bz, cz) / CELL); j <= Math.floor(Math.max(az, bz, cz) / CELL); j++) {
          const key = cellKey(i, j);
          if (!wanted.has(key)) continue;
          t ??= { ax, az, ay: P.getY(a), bx, bz, by: P.getY(b), cx, cz, cy: P.getY(c), area, kind };
          const list = cells.get(key);
          if (list) list.push(t);
          else cells.set(key, [t]);
        }
      }
    }
  }
  return (x, z) => {
    let top: Top | null = null;
    for (const t of cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const v = ((x - t.ax) * (t.cz - t.az) - (t.cx - t.ax) * (z - t.az)) / t.area;
      const w = ((t.bx - t.ax) * (z - t.az) - (x - t.ax) * (t.bz - t.az)) / t.area;
      if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue;
      const y = t.ay + (t.by - t.ay) * v + (t.cy - t.ay) * w;
      if (!top || y > top.y) top = { y, kind: t.kind };
    }
    return top;
  };
}

/** A line across the ground: a point on it and the way it is crossed. */
export interface Cut {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/**
 * The triangles of a surface sorted anew by what `kindAt` says for their middle; those that lie across one of the
 * `cuts` (within 2.5 m of it) are cut there, so that one surface ends in a straight line and the next begins.
 */
export function resort(g: THREE.BufferGeometry, cuts: readonly Cut[], kindAt: (x: number, z: number) => string, yAt?: (x: number, z: number, y: number, kind: string) => number): Map<string, Mesh> {
  const [P, N, U, M, I] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv'), g.getAttribute('uv1'), g.index!];
  const near = new Grid(6, cuts);
  type V = number[];
  const read = (i: number): V => [P.getX(i), P.getY(i), P.getZ(i), N ? N.getX(i) : 0, N ? N.getY(i) : 1, N ? N.getZ(i) : 0, U.getX(i), U.getY(i), M ? M.getX(i) : 0, M ? M.getY(i) : 1];
  const out = new Map<string, Mesh>();
  const put = (poly: V[]): void => {
    const [mx, mz] = [0, 2].map((k) => poly.reduce((s, v) => s + v[k]!, 0) / poly.length) as [number, number];
    const kind = kindAt(mx, mz);
    let m = out.get(kind);
    if (!m) out.set(kind, (m = new Mesh()));
    const ids = poly.map((v) => m.corner(v[0]!, yAt ? yAt(v[0]!, v[2]!, v[1]!, kind) : v[1]!, v[2]!, v[3]!, v[4]!, v[5]!, v[6]!, v[7]!, v[8]!, v[9]!));
    for (let k = 1; k + 1 < ids.length; k++) m.tri(ids[0]!, ids[k]!, ids[k + 1]!);
  };
  for (let k = 0; k + 2 < I.count; k += 3) {
    let polys: V[][] = [[read(I.getX(k)), read(I.getX(k + 1)), read(I.getX(k + 2))]];
    const [x, z] = [polys[0]!.reduce((s, v) => s + v[0]!, 0) / 3, polys[0]!.reduce((s, v) => s + v[2]!, 0) / 3];
    near.each(x, z, (c) => {
      if (Math.hypot(c.x - x, c.z - z) > 3.2) return;
      polys = polys.flatMap((poly) => {
        const d = poly.map((v) => (v[0]! - c.x) * c.dx + (v[2]! - c.z) * c.dz);
        if (d.every((v) => v > -1e-3) || d.every((v) => v < 1e-3)) return [poly];
        const [before, after]: [V[], V[]] = [[], []];
        poly.forEach((v, i) => {
          const j = (i + 1) % poly.length;
          (d[i]! < 0 ? before : after).push(v);
          if (d[i]! < 0 !== d[j]! < 0) {
            const f = d[i]! / (d[i]! - d[j]!);
            const q = v.map((a, n) => a + (poly[j]![n]! - a) * f);
            before.push(q);
            after.push(q);
          }
        });
        return [before, after].filter((p) => p.length > 2);
      });
    });
    polys.forEach(put);
  }
  return out;
}

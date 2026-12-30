// Height of raised pavements and kerbs (`collision.bin` of the real streets) above the terrain.
// Pure maths like heightgrid.ts: used by the game and by headless tests.

import { boundsOf, pushTo } from './lines';
import type { Triangles } from './tiles/solids';

const CELL = 2;
/** Squares by which the meshes of a place are found, metres. */
const SQUARE = 250;
const squareOf = (i: number, j: number): number => i * 100003 + j;

interface Raised {
  id: string;
  mesh: Triangles;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  start: Uint32Array;
  list: Uint16Array | Uint32Array;
}

/** Looks up the top of a triangle mesh at a point, over any number of tiles. */
export class RaisedGround {
  private squares = new Map<number, Raised[]>();

  /**
   * `slack`: metres by which every triangle counts as larger. Corners are kept to half a millimetre out here, so floors laid side by
   * side have hairlines between them; who stands in one must not be told that there is no floor.
   */
  constructor(private slack = 0) {}

  /** `id`: of the tile, to take it out again. */
  add(mesh: Triangles, id = ''): void {
    const { vertices: v, indices: t } = mesh;
    if (!t.length) return;
    const b = boundsOf(v, 3);
    const [x0, x1, z0, z1] = [b.x0 - this.slack, b.x1 + this.slack, b.z0 - this.slack, b.z1 + this.slack];
    const nx = Math.floor((x1 - x0) / CELL) + 1;
    const nz = Math.floor((z1 - z0) / CELL) + 1;
    const start = new Uint32Array(nx * nz + 1);
    const eachCell = (f: (cell: number, tri: number) => void): void => {
      for (let k = 0; k < t.length; k += 3) {
        const [a, b, c] = [t[k]! * 3, t[k + 1]! * 3, t[k + 2]! * 3];
        const i0 = Math.floor((Math.min(v[a]!, v[b]!, v[c]!) - this.slack - x0) / CELL);
        const i1 = Math.floor((Math.max(v[a]!, v[b]!, v[c]!) + this.slack - x0) / CELL);
        const j0 = Math.floor((Math.min(v[a + 2]!, v[b + 2]!, v[c + 2]!) - this.slack - z0) / CELL);
        const j1 = Math.floor((Math.max(v[a + 2]!, v[b + 2]!, v[c + 2]!) + this.slack - z0) / CELL);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i, k);
      }
    };
    eachCell((cell) => start[cell + 1]!++);
    for (let i = 0; i < nx * nz; i++) start[i + 1]! += start[i]!;
    // triangles by their number: a tile has fewer than 65,536, so half the room will do
    const list = new (t.length / 3 > 0xffff ? Uint32Array : Uint16Array)(start[nx * nz]!);
    const next = start.slice();
    eachCell((cell, tri) => (list[next[cell]!++] = tri / 3));
    const made: Raised = { id, mesh, x0, z0, nx, nz, start, list };
    for (let i = Math.floor(x0 / SQUARE); i * SQUARE <= x0 + nx * CELL; i++) {
      for (let j = Math.floor(z0 / SQUARE); j * SQUARE <= z0 + nz * CELL; j++) {
        pushTo(this.squares, squareOf(i, j), made);
      }
    }
  }

  remove(id: string): void {
    for (const [key, list] of this.squares) {
      const rest = list.filter((m) => m.id !== id);
      if (!rest.length) this.squares.delete(key);
      else if (rest.length < list.length) this.squares.set(key, rest);
    }
  }

  /** Height above sea level of the highest raised surface at a point that is not above `below`, or null where there is none. */
  readonly topAt = (x: number, z: number, below = Infinity): number | null => {
    const near = this.squares.get(squareOf(Math.floor(x / SQUARE), Math.floor(z / SQUARE)));
    if (!near) return null;
    let top: number | null = null;
    for (const m of near) {
      const i = Math.floor((x - m.x0) / CELL);
      const j = Math.floor((z - m.z0) / CELL);
      if (!(i >= 0 && j >= 0 && i < m.nx && j < m.nz)) continue;
      const { vertices: v, indices: t } = m.mesh;
      const cell = j * m.nx + i;
      for (let n = m.start[cell]!; n < m.start[cell + 1]!; n++) {
        const k = m.list[n]! * 3;
        // one by one, not as lists: this runs thousands of times per picture
        const a = t[k]! * 3;
        const b = t[k + 1]! * 3;
        const c = t[k + 2]! * 3;
        const ax = v[a]!;
        const az = v[a + 2]!;
        const bx = v[b]!;
        const bz = v[b + 2]!;
        const cx = v[c]!;
        const cz = v[c + 2]!;
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(d) < 1e-9) continue;
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
        const w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        if (this.slack) {
          // the same slack in metres for all three sides
          const far = this.slack / Math.abs(d);
          const beyond = (long: number): number => -Math.min(0.5, long * far);
          if (u < beyond(Math.hypot(bx - cx, bz - cz)) || w < beyond(Math.hypot(ax - cx, az - cz)) || 1 - u - w < beyond(Math.hypot(ax - bx, az - bz))) continue;
        } else if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
        const y = u * v[a + 1]! + w * v[b + 1]! + (1 - u - w) * v[c + 1]!;
        if (y <= below && (top === null || y > top)) top = y;
      }
    }
    return top;
  };
}

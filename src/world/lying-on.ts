// How high the paving lies at a spot, asked of the drawn triangles themselves: stones laid along its edge must lie on it, or the
// slabs, which rise towards the kerb, come up through them here and there and the row seems to jump sideways. Pure.
import type * as THREE from 'three';
import { atOnce, type Steps } from './tiles/pace';

const CELL = 1;

export class LyingOn {
  /** Nine numbers for each triangle, and the triangles by the squares they reach into. */
  private corners: number[] = [];
  private cells = new Map<number, number[]>();

  add(g: THREE.BufferGeometry): this {
    atOnce(this.adding(g));
    return this;
  }

  *adding(g: THREE.BufferGeometry): Steps<void> {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k < I.count; k += 3) {
      if (k % 3000 === 2997) yield;
      const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      const [ax, az, bx, bz, cx, cz] = [P.getX(a), P.getZ(a), P.getX(b), P.getZ(b), P.getX(c), P.getZ(c)];
      const n = this.corners.length;
      this.corners.push(ax, P.getY(a), az, bx, P.getY(b), bz, cx, P.getY(c), cz);
      const [i1, j0, j1] = [Math.floor(Math.max(ax, bx, cx) / CELL), Math.floor(Math.min(az, bz, cz) / CELL), Math.floor(Math.max(az, bz, cz) / CELL)];
      for (let i = Math.floor(Math.min(ax, bx, cx) / CELL); i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const key = i * 100003 + j;
          const list = this.cells.get(key);
          if (list) list.push(n);
          else this.cells.set(key, [n]);
        }
      }
    }
  }

  /** The highest triangle over a spot; -Infinity = none. */
  readonly at = (x: number, z: number): number => {
    let top = -Infinity;
    const l = this.corners;
    const here = this.cells.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
    if (!here) return top;
    for (const k of here) {
      const [ax, az, bx, bz, cx, cz] = [l[k]!, l[k + 2]!, l[k + 3]!, l[k + 5]!, l[k + 6]!, l[k + 8]!];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) top = Math.max(top, u * l[k + 1]! + w * l[k + 4]! + (1 - u - w) * l[k + 7]!);
    }
    return top;
  };
}

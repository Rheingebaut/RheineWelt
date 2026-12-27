// How high the paving lies at a spot, asked of the drawn triangles themselves: stones laid along its edge must lie on it, or the
// slabs, which rise towards the kerb, come up through them here and there and the row seems to jump sideways. Pure.
import type * as THREE from 'three';

const CELL = 1;

export class LyingOn {
  private cells = new Map<number, number[]>();

  add(g: THREE.BufferGeometry): this {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k < I.count; k += 3) {
      const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      const t = [P.getX(a), P.getY(a), P.getZ(a), P.getX(b), P.getY(b), P.getZ(b), P.getX(c), P.getY(c), P.getZ(c)] as const;
      for (let i = Math.floor(Math.min(t[0], t[3], t[6]) / CELL); i <= Math.floor(Math.max(t[0], t[3], t[6]) / CELL); i++) {
        for (let j = Math.floor(Math.min(t[2], t[5], t[8]) / CELL); j <= Math.floor(Math.max(t[2], t[5], t[8]) / CELL); j++) {
          const key = i * 100003 + j;
          const list = this.cells.get(key);
          if (list) list.push(...t);
          else this.cells.set(key, [...t]);
        }
      }
    }
    return this;
  }

  /** The highest triangle over a spot; -Infinity = none. */
  readonly at = (x: number, z: number): number => {
    let top = -Infinity;
    const l = this.cells.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) ?? [];
    for (let k = 0; k < l.length; k += 9) {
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

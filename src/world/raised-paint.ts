// Paint on bridges that lies under the road: where two sheets of asphalt overlap, each with corners of its own, the bake lays a line
// on one of them, and the other comes up through it by a few millimetres or centimetres: of a dash only a pointed piece is seen.
// Every corner of the paint is lifted until the line lies on the upper sheet all along.
import type * as THREE from 'three';
import type { Steps } from './tiles/pace';

/** Metres above the road: paint with less than LOW under it is lifted to HIGH, as the bake lays it. */
const LOW = 0.004;
const HIGH = 0.011;
/** A sheet so far above the paint is another road. */
const DEEP = 0.06;
/** Metres: side of the squares by which a sheet's triangles are found. */
const CELL = 4;
/** Where a triangle of paint is measured: corners, middles of its sides, its middle. */
const AT = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]] as const;

/** Lifts the paint in place and says how many of its triangles lay too low. */
export function* raisedPaint(paint: readonly THREE.BufferGeometry[], roads: readonly THREE.BufferGeometry[]): Steps<number> {
  // the squares in which there is paint: only there the road is looked at
  const cells = new Map<number, number[]>();
  const key = (i: number, j: number): number => (i + 30000) * 60000 + j + 30000;
  let steps = 0;
  for (const g of paint) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k < I.count; k += 3) {
      if (++steps % 200 === 0) yield;
      const [x, z] = [[0, 1, 2].map((c) => P.getX(I.getX(k + c)) / CELL), [0, 1, 2].map((c) => P.getZ(I.getX(k + c)) / CELL)];
      for (let i = Math.floor(Math.min(...x)); i <= Math.max(...x); i++) for (let j = Math.floor(Math.min(...z)); j <= Math.max(...z); j++) if (!cells.has(key(i, j))) cells.set(key(i, j), []);
    }
  }
  if (!cells.size) return 0;
  /** Corners of the road's triangles, nine numbers each. */
  const T: number[] = [];
  for (const g of roads) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k < I.count; k += 3) {
      if (++steps % 200 === 0) yield;
      const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      const [ax, az, bx, bz, cx, cz] = [P.getX(a), P.getZ(a), P.getX(b), P.getZ(b), P.getX(c), P.getZ(c)];
      let n = -1;
      for (let i = Math.floor(Math.min(ax, bx, cx) / CELL); i <= Math.max(ax, bx, cx) / CELL; i++) {
        for (let j = Math.floor(Math.min(az, bz, cz) / CELL); j <= Math.max(az, bz, cz) / CELL; j++) {
          const list = cells.get(key(i, j));
          if (!list) continue;
          if (n < 0) n = T.push(ax, P.getY(a), az, bx, P.getY(b), bz, cx, P.getY(c), cz) / 9 - 1;
          list.push(n);
        }
      }
    }
  }
  /** The highest road there that is not another one above. */
  const roadAt = (x: number, y: number, z: number): number => {
    let top = -Infinity;
    for (const n of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const o = n * 9;
      const [ax, az] = [T[o]!, T[o + 2]!];
      const [ux, uz, vx, vz] = [T[o + 3]! - ax, T[o + 5]! - az, T[o + 6]! - ax, T[o + 8]! - az];
      const d = ux * vz - uz * vx;
      if (Math.abs(d) < 1e-6) continue;
      const u = ((x - ax) * vz - (z - az) * vx) / d;
      const v = (ux * (z - az) - uz * (x - ax)) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const h = T[o + 1]! + u * (T[o + 4]! - T[o + 1]!) + v * (T[o + 7]! - T[o + 1]!);
      if (h < y + DEEP && h > top) top = h;
    }
    return top;
  };
  // by place, not by corner: neighbours that share a place rise together
  const lift = new Map<string, number>();
  const place = (x: number, y: number, z: number): string => `${Math.round(x * 100)},${Math.round(y * 20)},${Math.round(z * 100)}`;
  let low = 0;
  for (const g of paint) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k < I.count; k += 3) {
      if (++steps % 50 === 0) yield;
      const c = [0, 1, 2].map((i) => [P.getX(I.getX(k + i)), P.getY(I.getX(k + i)), P.getZ(I.getX(k + i))] as const);
      let by = 0;
      for (const w of AT) {
        const at = [0, 1, 2].map((i) => c[0]![i]! * w[0] + c[1]![i]! * w[1] + c[2]![i]! * w[2]) as [number, number, number];
        const under = at[1] - roadAt(...at);
        if (under < LOW) by = Math.max(by, HIGH - under);
      }
      if (!by) continue;
      low++;
      for (const p of c) lift.set(place(...p), Math.max(by, lift.get(place(...p)) ?? 0));
    }
  }
  if (!low) return 0;
  for (const g of paint) {
    const P = g.getAttribute('position');
    for (let v = 0; v < P.count; v++) {
      if (++steps % 500 === 0) yield;
      P.setY(v, P.getY(v) + (lift.get(place(P.getX(v), P.getY(v), P.getZ(v))) ?? 0));
    }
    P.needsUpdate = true;
  }
  return low;
}

// Paint on bridges: where two ways share a lane line, the bake paints it once for each and takes the second set out again, but
// here and there half a dash is left, a long thin triangle, or two of them back to back: a diamond on the asphalt.
// A patch of paint made of nothing but such halves goes; lines and whole dashes have both halves of every piece and stay.
// Where a dash stays but the bake lost one half of its last piece, it ends in a point: that half is laid again.
import * as THREE from 'three';
import type { Steps } from './tiles/pace';

/** Long sides and the short side of half a piece of a line, metres. */
const LONG = 1;
const THIN = [0.03, 0.3] as const;
/** So near the tile's edge the other half may lie in the neighbour. */
const EDGE = 0.1;

/** The corner of half a piece at which the side across the dash and the one along it meet at a right angle; -1 = none does. */
function square(g: THREE.BufferGeometry, v: readonly number[]): number {
  const P = g.getAttribute('position');
  return [0, 1, 2].findIndex((c) => {
    const [a, b, d] = [v[c]!, v[(c + 1) % 3]!, v[(c + 2) % 3]!];
    const [bx, bz, dx, dz] = [P.getX(b) - P.getX(a), P.getZ(b) - P.getZ(a), P.getX(d) - P.getX(a), P.getZ(d) - P.getZ(a)];
    const short = Math.min(Math.hypot(bx, bz), Math.hypot(dx, dz));
    return short < THIN[1] && Math.abs(bx * dx + bz * dz) < 0.3 * short * short;
  });
}

/** The attribute with one corner more for each entry: across from the first of its three, so that the four make a parallelogram. */
function withCorners(A: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, lay: readonly (readonly [number, number, number])[], across: boolean): THREE.BufferAttribute {
  const all = new THREE.Float32BufferAttribute((A.count + lay.length) * A.itemSize, A.itemSize);
  for (let c = 0; c < A.itemSize; c++) {
    for (let v = 0; v < A.count; v++) all.setComponent(v, c, A.getComponent(v, c));
    lay.forEach(([a, b, d], i) => all.setComponent(A.count + i, c, across ? A.getComponent(b, c) + A.getComponent(d, c) - A.getComponent(a, c) : A.getComponent(d, c)));
  }
  return all;
}

/** Takes the remains out of the index of the tile's lines and says how many triangles went; `mended.n` counts the halves laid again. */
export function* dashRemains(lines: readonly THREE.BufferGeometry[], t: { x0: number; z0: number; size: number }, mended = { n: 0 }): Steps<number> {
  const places = new Map<string, number>();
  const patch: number[] = [];
  const top = (a: number): number => {
    while (patch[a] !== a) a = patch[a] = patch[patch[a]!]!;
    return a;
  };
  const sides = new Map<number, number>();
  const pieces: { v: [number, number, number]; long: number[]; sound: boolean }[] = [];
  const side = (a: number, b: number): number => Math.min(a, b) * 1e7 + Math.max(a, b);
  const nearEdge = (x: number, from: number): boolean => Math.min(Math.abs(x - from), Math.abs(x - from - t.size)) < EDGE;
  for (const g of lines) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k < I.count; k += 3) {
      if (pieces.length % 500 === 499) yield;
      const at = [0, 1, 2].map((c) => [P.getX(I.getX(k + c)), P.getZ(I.getX(k + c))] as const);
      const v = at.map(([x, z]) => {
        const key = `${Math.round(x * 100)},${Math.round(z * 100)}`;
        let n = places.get(key);
        if (n === undefined) places.set(key, (n = patch.push(patch.length) - 1));
        return n;
      }) as [number, number, number];
      const length = at.map(([x, z], c) => Math.hypot(x - at[(c + 1) % 3]![0], z - at[(c + 1) % 3]![1]));
      const long: number[] = [];
      for (let c = 0; c < 3; c++) {
        if (length[c]! <= LONG) continue;
        const s = side(v[c]!, v[(c + 1) % 3]!);
        long.push(s);
        sides.set(s, (sides.get(s) ?? 0) + 1);
      }
      const short = Math.min(...length);
      const half = long.length === 2 && short > THIN[0] && short < THIN[1];
      pieces.push({ v, long, sound: !half || at.some(([x, z]) => nearEdge(x, t.x0) || nearEdge(z, t.z0)) });
      patch[top(v[1])] = top(v[0]);
      patch[top(v[2])] = top(v[0]);
    }
  }
  yield;
  const stays = new Set<number>();
  for (const p of pieces) if (p.sound || p.long.some((s) => sides.get(s)! > 1)) stays.add(top(p.v[0]));
  let [n, gone] = [0, 0];
  for (const g of lines) {
    const I = g.index!;
    const keep: number[] = [];
    /** Corners to lay: the tip, and the side across the dash whose far end has none opposite. */
    const lay: [number, number, number][] = [];
    for (let k = 0; k < I.count; k += 3) {
      const p = pieces[n++]!;
      if (!stays.has(top(p.v[0]))) continue;
      const v = [I.getX(k), I.getX(k + 1), I.getX(k + 2)] as const;
      keep.push(...v);
      if (p.sound) continue;
      const a = square(g, v);
      if (a < 0 || sides.get(side(p.v[(a + 1) % 3]!, p.v[(a + 2) % 3]!))! > 1) continue;
      keep.push(v[(a + 1) % 3]!, g.getAttribute('position').count + lay.length, v[(a + 2) % 3]!);
      lay.push([v[a]!, v[(a + 1) % 3]!, v[(a + 2) % 3]!]);
    }
    if (!lay.length && keep.length === I.count) continue;
    gone += (I.count - keep.length) / 3 + lay.length;
    mended.n += lay.length;
    for (const [name, A] of Object.entries(lay.length ? g.attributes : {})) g.setAttribute(name, withCorners(A, lay, name !== 'normal'));
    g.setIndex(keep);
    yield;
  }
  return gone;
}

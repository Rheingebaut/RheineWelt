// Paint on bridges: where two ways share a lane line, the bake paints it once for each and takes the second set out again, but
// here and there half a dash is left, a long thin triangle, or two of them back to back: a diamond on the asphalt.
// A patch of paint made of nothing but such halves goes; lines and whole dashes have both halves of every piece and stay.
import type * as THREE from 'three';
import type { Steps } from './tiles/pace';

/** Long sides and the short side of half a piece of a line, metres. */
const LONG = 1;
const THIN = [0.03, 0.3] as const;
/** So near the tile's edge the other half may lie in the neighbour. */
const EDGE = 0.1;

/** Takes the remains out of the index of the tile's lines and says how many triangles went. */
export function* dashRemains(lines: readonly THREE.BufferGeometry[], t: { x0: number; z0: number; size: number }): Steps<number> {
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
    for (let k = 0; k < I.count; k += 3) if (stays.has(top(pieces[n++]!.v[0]))) keep.push(I.getX(k), I.getX(k + 1), I.getX(k + 2));
    if (keep.length === I.count) continue;
    gone += (I.count - keep.length) / 3;
    g.setIndex(keep);
    yield;
  }
  return gone;
}

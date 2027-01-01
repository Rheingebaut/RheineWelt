// Lamps on bridges whose baked mast has a head but no arm: the head hangs free in the air, two metres from the mast. They get the
// arm that the other masts have, a bar from the top of the mast to the head.
import type * as THREE from 'three';
import { geometryOf } from './meshes';
import type { Steps } from './tiles/pace';

type Spot = [x: number, y: number, z: number];
/** A mast is an upright face at least this high and no wider, metres. */
const MAST = { high: 7, wide: 0.6 };
/** How far the head of a mast is from it, and how much lower or higher than its top. */
const REACH = { min: 1, max: 3.2, up: 0.8 };
/** The arm: half its width, its height, how far its top lies below that of the mast, and how far it ends before the middle of the head. */
const ARM = { half: 0.04, high: 0.1, below: 0.01, short: 0.25 };

function* boxes(meshes: readonly THREE.BufferGeometry[]): Steps<Float64Array[]> {
  const out: Float64Array[] = [];
  for (const g of meshes) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    const all = new Float64Array(I.count * 2);
    for (let k = 0; k < I.count; k += 3) {
      if (k % 6000 === 5997) yield;
      const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      all.set([
        Math.min(P.getX(a), P.getX(b), P.getX(c)), Math.min(P.getY(a), P.getY(b), P.getY(c)), Math.min(P.getZ(a), P.getZ(b), P.getZ(c)),
        Math.max(P.getX(a), P.getX(b), P.getX(c)), Math.max(P.getY(a), P.getY(b), P.getY(c)), Math.max(P.getZ(a), P.getZ(b), P.getZ(c)),
      ], k * 2);
    }
    out.push(all);
    yield;
  }
  return out;
}

/** Boxes near each other as one: its middle, and the top of it. */
function gather(into: { box: number[] }[], b: ArrayLike<number>, near: number): void {
  const [x, z] = [(b[0]! + b[3]!) / 2, (b[2]! + b[5]!) / 2];
  const one = into.find(({ box }) => Math.abs((box[0]! + box[3]!) / 2 - x) < near && Math.abs((box[2]! + box[5]!) / 2 - z) < near && b[1]! < box[4]! + near && b[4]! > box[1]! - near);
  if (one) one.box = one.box.map((v, i) => (i < 3 ? Math.min(v, b[i]!) : Math.max(v, b[i]!)));
  else into.push({ box: Array.from(b) });
}

/** The missing arms of one tile: `steel` the masts and railings, `lamps` the heads. Null when every mast has its own. */
export function* lampArms(steel: readonly THREE.BufferGeometry[], lamps: readonly THREE.BufferGeometry[]): Steps<THREE.BufferGeometry | null> {
  if (!steel.length || !lamps.length) return null;
  const bars = yield* boxes(steel);
  const masts: { box: number[] }[] = [];
  for (const all of bars) {
    for (let k = 0; k < all.length; k += 6) if (all[k + 4]! - all[k + 1]! > MAST.high && all[k + 3]! - all[k]! < MAST.wide && all[k + 5]! - all[k + 2]! < MAST.wide) gather(masts, all.subarray(k, k + 6), 0.5);
  }
  if (!masts.length) return null;
  const heads: { box: number[] }[] = [];
  for (const all of yield* boxes(lamps)) for (let k = 0; k < all.length; k += 6) gather(heads, all.subarray(k, k + 6), 0.8);
  const middle = ({ box }: { box: number[] }): Spot => [(box[0]! + box[3]!) / 2, box[4]!, (box[2]! + box[5]!) / 2];
  const [pos, nrm, uv, dirt, index]: number[][] = [[], [], [], [], []];
  for (const mast of masts) {
    const [mx, top, mz] = middle(mast);
    for (const head of heads) {
      const [hx, hy, hz] = middle(head);
      const far = Math.hypot(hx - mx, hz - mz);
      if (far < REACH.min || far > REACH.max || Math.abs(hy - top) > REACH.up) continue;
      const [x, z] = [(hx + mx) / 2, (hz + mz) / 2];
      const held = bars.some((all) => {
        for (let k = 0; k < all.length; k += 6) if (all[k]! < x + 0.2 && all[k + 3]! > x - 0.2 && all[k + 2]! < z + 0.2 && all[k + 5]! > z - 0.2 && all[k + 4]! > top - 0.6 && all[k + 1]! < top + 0.6) return true;
        return false;
      });
      if (held) continue;
      const [ux, uz, long] = [(hx - mx) / far, (hz - mz) / far, far - ARM.short];
      const at = (along: number, side: number, up: number): Spot => [mx + ux * along - uz * side, top - ARM.below + up, mz + uz * along + ux * side];
      const [h, low] = [ARM.half, -ARM.high];
      const faces: [Spot, Spot, Spot, Spot, Spot][] = [
        [[0, 1, 0], at(0, -h, 0), at(0, h, 0), at(long, h, 0), at(long, -h, 0)],
        [[0, -1, 0], at(0, h, low), at(0, -h, low), at(long, -h, low), at(long, h, low)],
        [[-uz, 0, ux], at(0, h, 0), at(0, h, low), at(long, h, low), at(long, h, 0)],
        [[uz, 0, -ux], at(long, -h, 0), at(long, -h, low), at(0, -h, low), at(0, -h, 0)],
        [[ux, 0, uz], at(long, h, 0), at(long, h, low), at(long, -h, low), at(long, -h, 0)],
      ];
      for (const [n, ...corners] of faces) {
        const first = pos.length / 3;
        for (const c of corners) {
          pos.push(...c);
          nrm.push(...n);
          uv.push(0, 0);
          dirt.push(0, 0);
        }
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }
  return index.length ? geometryOf({ position: [pos, 3], normal: [nrm, 3], uv: [uv, 2], uv1: [dirt, 2], aDirt: [dirt, 2] }, index) : null;
}

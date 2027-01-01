// Guard rails of a bridge that the bake set on the ground below it, because the deck has a gap between its directions there (switch `fallenRails`).
// They cross the streets under the bridge as a wall. Here beams, posts and solid are lifted onto the deck by the list in the region's
// content/fallen-rails.json. Until the bake does it. Pure but for the geometry it moves.
import type * as THREE from 'three';
import data from '@region/content/fallen-rails.json';
import { isOn } from '../../core/switches';
import type { RoadsideTile } from './roadside';

export interface FallenRail {
  /** What it is, for the reader. */
  at: string;
  tiles: readonly string[];
  /** x, z and metres to rise, point by point. */
  line: readonly number[];
}

/** What stands this close to the line belongs to the rail, metres. */
const NEAR = 0.6;

/** Side of a square in which the pieces of a line are looked up, metres. */
const CELL = 8;
const key = (i: number, j: number): number => i * 100_000 + j;
/** The pieces of a line by square; a beam has thousands of corners. */
const squares = new WeakMap<FallenRail, Map<number, number[]>>();
function piecesAt(r: FallenRail): Map<number, number[]> {
  let all = squares.get(r);
  if (all) return all;
  squares.set(r, (all = new Map()));
  const l = r.line;
  for (let i = 0; i + 5 < l.length; i += 3) {
    const [x0, x1, z0, z1] = [Math.min(l[i]!, l[i + 3]!), Math.max(l[i]!, l[i + 3]!), Math.min(l[i + 1]!, l[i + 4]!), Math.max(l[i + 1]!, l[i + 4]!)];
    for (let a = Math.floor((x0 - NEAR) / CELL); a <= (x1 + NEAR) / CELL; a++) {
      for (let b = Math.floor((z0 - NEAR) / CELL); b <= (z1 + NEAR) / CELL; b++) {
        const list = all.get(key(a, b));
        if (list) list.push(i);
        else all.set(key(a, b), [i]);
      }
    }
  }
  return all;
}

/** How far a place rises: 0 beside the rail. */
export function riseAt(x: number, z: number, r: FallenRail): number {
  const l = r.line;
  let [near, up] = [NEAR, 0];
  for (const i of piecesAt(r).get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
    const [ax, az, a, b] = [l[i]!, l[i + 1]!, l[i + 2]!, l[i + 5]!];
    const [dx, dz] = [l[i + 3]! - ax, l[i + 4]! - az];
    // the nearest place on the piece: a corner of the beam in the bend between two pieces belongs to both
    const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - dx * f, z - az - dz * f);
    if (d < near) [near, up] = [d, a + (b - a) * f];
  }
  return up;
}

const RAILS: readonly FallenRail[] = data.rails;
const rails = (tile: string, on: boolean): readonly FallenRail[] => (on ? RAILS.filter((r) => r.tiles.includes(tile)) : []);
const rise = (list: readonly FallenRail[], x: number, z: number): number => list.reduce((most, r) => Math.max(most, riseAt(x, z, r)), 0);

/** The file of a square with solid and posts on the deck. */
export function liftRoadside(tile: string, t: RoadsideTile, on = isOn('fallenRails')): RoadsideTile {
  const list = rails(tile, on);
  if (!list.length) return t;
  // a guard line begins with two marks, then x, y, z and a direction for each point; a post is x, y, z and its turn
  const guard = t.guard?.map((g) => g.map((v, k) => (k > 1 && (k - 2) % 5 === 1 ? v + rise(list, g[k - 1]!, g[k + 1]!) : v)));
  const rail = t.rail.map((v, k) => (k % 4 === 1 ? v + rise(list, t.rail[k - 1]!, t.rail[k + 1]!) : v));
  return { ...t, rail, ...(guard && { guard }) };
}

/** Lifts the beams in a square's model. */
export function liftRails(tile: string, g: THREE.BufferGeometry, on = isOn('fallenRails')): void {
  const list = rails(tile, on);
  if (!list.length) return;
  const P = g.getAttribute('position');
  for (let v = 0; v < P.count; v++) P.setY(v, P.getY(v) + rise(list, P.getX(v), P.getZ(v)));
  P.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

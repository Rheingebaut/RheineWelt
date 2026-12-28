// Which field is where in a tile, and how far it is to its edge: two more numbers in the picture of the ground classes,
// for the ground's shader, the grass and the plants. No canvas, no graphics card; runs in the tiles' worker.
import { SURFACE_CLASSES } from '../surfaces';
import type { GroundPlan } from '../ground-plan';
import { MAP_N, REACH, STEP, type Field } from './data';

/** What the ground may be where something is grown; roads, water and yards stay out of a field. */
const TILLED = new Set(['unknown', 'lawn', 'meadow', 'soil'].map((c) => SURFACE_CLASSES.indexOf(c as (typeof SURFACE_CLASSES)[number])));

/** Rows of a square whose middle lies in the field: calls back with the first and the last + 1 cell. */
function rows(f: Field, x0: number, z0: number, cell: number, n: number, span: (j: number, from: number, to: number) => void): void {
  const cuts: number[] = [];
  for (let j = Math.max(0, Math.floor((f.z0 - z0) / cell)); j < Math.min(n, Math.ceil((f.z1 - z0) / cell)); j++) {
    const z = z0 + (j + 0.5) * cell;
    cuts.length = 0;
    for (const r of f.rings) {
      for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
        const [az, bz] = [r[k + 1]!, r[i + 1]!];
        if (az > z !== bz > z) cuts.push(r[k]! + ((z - az) / (bz - az)) * (r[i]! - r[k]!));
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const from = Math.max(0, Math.ceil((cuts[i]! - x0) / cell - 0.5));
      const to = Math.min(n, Math.ceil((cuts[i + 1]! - x0) / cell - 0.5));
      if (to > from) span(j, from, to);
    }
  }
}

/**
 * Numbers per cell: ground class, two more, and what these are: 0 = place of the field + 1 and steps to its edge, 255 = no field
 * here; then they are the direction of the stones and the distance to laid ground (ground-plan.ts), if the classes were put in order.
 */
const EACH = 4;

/**
 * The ground class and the field of every cell. Row 0 is the SOUTH, as the graphics card wants it;
 * in `classes` it is the north. Null = no field here after all. `plan`: that of the classes, if they were put in order.
 */
export function mapFields(fields: readonly Field[], x0: number, z0: number, size: number, classes: Uint8Array, plan: Pick<GroundPlan, 'angle' | 'distance'> | null = null): Uint8Array | null {
  const n = MAP_N;
  const cell = size / n;
  const own = new Uint8Array(n * n);
  fields.forEach((f, i) => rows(f, x0, z0, cell, n, (j, from, to) => own.fill(i + 1, j * n + from, j * n + to)));
  let any = false;
  for (let o = 0; o < own.length; o++) {
    if (!own[o]) continue;
    if (TILLED.has(classes[o]!)) any = true;
    else own[o] = 0;
  }
  if (!any) return null;
  // half a cell where the neighbour is another field or none, then outward in two sweeps; the border of the tile is no edge
  const far = REACH / cell;
  const d = new Float32Array(n * n);
  for (let j = 0, o = 0; j < n; j++) {
    for (let i = 0; i < n; i++, o++) {
      const v = own[o]!;
      if (v) d[o] = (i > 0 && own[o - 1] !== v) || (i < n - 1 && own[o + 1] !== v) || (j > 0 && own[o - n] !== v) || (j < n - 1 && own[o + n] !== v) ? 0.5 : far;
    }
  }
  for (const s of [1, -1] as const) {
    for (let a = 0; a < n; a++) {
      const j = s > 0 ? a : n - 1 - a;
      for (let b = 0; b < n; b++) {
        const i = s > 0 ? b : n - 1 - b;
        const o = j * n + i;
        if (!d[o]) continue;
        let v = d[o]!;
        if (b > 0) v = Math.min(v, d[o - s]! + 1);
        if (a > 0) {
          v = Math.min(v, d[o - s * n]! + 1);
          if (i > 0) v = Math.min(v, d[o - s * n - 1]! + 1.414);
          if (i < n - 1) v = Math.min(v, d[o - s * n + 1]! + 1.414);
        }
        d[o] = v;
      }
    }
  }
  const out = new Uint8Array(n * n * EACH);
  for (let j = 0, o = 0; j < n; j++) {
    for (let i = 0, to = (n - 1 - j) * n * EACH; i < n; i++, o++, to += EACH) {
      out[to] = classes[o]!;
      if (!own[o]) {
        if (plan) [out[to + 1], out[to + 2]] = [plan.angle[o]!, plan.distance[o]!];
        out[to + 3] = 255;
        continue;
      }
      out[to + 1] = own[o]!;
      out[to + 2] = Math.round(Math.min(REACH, d[o]! * cell) / STEP);
    }
  }
  return out;
}

/** Place of the field + 1 (0 = none) and metres to its edge, as far as they are held, at a point of the tile. */
export function readMap(map: Uint8Array, x0: number, z0: number, size: number, x: number, z: number): { field: number; edge: number } {
  const i = Math.min(MAP_N - 1, Math.max(0, Math.floor(((x - x0) / size) * MAP_N)));
  const j = Math.min(MAP_N - 1, Math.max(0, Math.floor(((z - z0) / size) * MAP_N)));
  const o = ((MAP_N - 1 - j) * MAP_N + i) * EACH;
  return map[o + 3] ? { field: 0, edge: 0 } : { field: map[o + 1]!, edge: map[o + 2]! * STEP };
}

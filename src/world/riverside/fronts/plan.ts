// The house fronts that look at the river: which walls they are (content/riverside/fronts.json) and what the world has on each of them.
// The houses themselves stay as the world has them; dress.ts lays cornices, plinths and frames before their walls, round the windows that are there.
import DATA from '@region/content/riverside/fronts.json';
import type * as THREE from 'three';
import type { V } from '../shape';

export type Style = 'stucco' | 'plain' | 'office' | 'cottage' | 'brick' | 'chapel' | 'tufa' | 'palace' | 'theatre' | 'loft' | 'glass';
export interface WallData {
  house: string;
  a: number[];
  b: number[];
  /** Height of the street at `a` and at `b`. */
  ground: number[];
  /** Upper edge of the wall; `gable` = its highest point where it has a gable. */
  top: number;
  gable?: number;
  /** Colour of the plaster. */
  wall: string;
  style: string;
  /** Metres from `a` to the middle of a great door of ours. */
  portal?: number;
  /** Row of its business in `signs`. */
  sign?: number;
}
export const SECTIONS: Readonly<Record<string, readonly WallData[]>> = DATA.sections;
export const SIGNS = DATA.signs;

/** A window, door or fitting of the world on a wall: `s` metres along it to its middle, heights above sea level. */
export interface Opening {
  kind: string;
  s: number;
  w: number;
  y0: number;
  y1: number;
  /** Out of the outline of the house. */
  d: number;
}

export class Wall {
  readonly long: number;
  readonly u: readonly [number, number];
  readonly n: readonly [number, number];
  constructor(readonly data: WallData, readonly seed: number) {
    const [a, b] = [data.a, data.b];
    this.long = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
    this.u = [(b[0]! - a[0]!) / this.long, (b[1]! - a[1]!) / this.long];
    this.n = [-this.u[1], this.u[0]];
  }
  /** s along the wall, height above sea level, d out to the river → world. */
  at(s: number, y: number, d: number): V {
    const { a } = this.data;
    return [a[0]! + this.u[0] * s + this.n[0] * d, y, a[1]! + this.u[1] * s + this.n[1] * d];
  }
  find(x: number, z: number): { s: number; d: number } {
    const [dx, dz] = [x - this.data.a[0]!, z - this.data.a[1]!];
    return { s: dx * this.u[0] + dz * this.u[1], d: dx * this.n[0] + dz * this.n[1] };
  }
  ground(s: number): number {
    const [p, q] = this.data.ground as [number, number];
    return p + ((q - p) * s) / this.long;
  }
}

/** Parts that hang on a wall but do not break it. */
const THIN = new Set(['stain', 'surround']);

/** What the detailed houses have on a wall; `parts` = their instanced meshes near it. */
export function openingsOf(wall: Wall, parts: Iterable<THREE.InstancedMesh>): Opening[] {
  const out: Opening[] = [];
  for (const mesh of parts) {
    if (THIN.has(mesh.name)) continue;
    const [m, size] = [mesh.instanceMatrix.array, mesh.geometry.getAttribute('iSize')];
    if (!size) continue;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16;
      const { s, d } = wall.find(m[o + 12]!, m[o + 14]!);
      if (s < -0.3 || s > wall.long + 0.3 || Math.abs(d) > 0.6) continue;
      // it looks out of this wall, not out of the next one round the corner
      if (m[o + 8]! * wall.n[0] + m[o + 10]! * wall.n[1] < 0.8) continue;
      out.push({ kind: mesh.name, s, w: size.getX(i), y0: m[o + 13]!, y1: m[o + 13]! + size.getY(i), d });
    }
  }
  return out;
}

// Draws the dressing of the house fronts at the river: one mesh for each group of neighbours, made once their tiles are there.
import * as THREE from 'three';
import type { Houses } from '../../houses';
import { dressWall } from './dress';
import { openingsOf, SECTIONS, Wall, type WallData } from './plan';
import { Shape, type V } from '../shape';

/** Metres of the bank that go into one mesh. */
const GROUP = 70;

export interface Row {
  id: string;
  walls: readonly Wall[];
  /** Middle of its walls, and how far they reach from there. */
  x: number;
  y: number;
  z: number;
  reach: number;
}

const seedOf = (o: WallData): number => [...o.house].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7);

/** The walls of all sections in groups of neighbours. */
export function rows(): Row[] {
  const out: Row[] = [];
  for (const [section, list] of Object.entries(SECTIONS)) {
    let group: Wall[] = [];
    const close = (): void => {
      if (!group.length) return;
      const pts = group.flatMap((w) => [w.data.a, w.data.b]);
      const mid = (k: 0 | 1): number => (Math.min(...pts.map((p) => p[k]!)) + Math.max(...pts.map((p) => p[k]!))) / 2;
      const [x, z] = [mid(0), mid(1)];
      out.push({ id: `${section} ${out.length}`, walls: group, x, y: group[0]!.data.ground[0]!, z, reach: Math.max(...pts.map((p) => Math.hypot(p[0]! - x, p[1]! - z))) });
      group = [];
    };
    for (const o of list) {
      const first = group[0]?.data.a;
      if (first && Math.hypot(o.b[0]! - first[0]!, o.b[1]! - first[1]!) > GROUP) close();
      group.push(new Wall(o, seedOf(o)));
    }
    close();
  }
  return out;
}

/** The parts of the detailed houses that lie near a group. */
function* partsNear(houses: Houses, row: Row): Generator<THREE.InstancedMesh> {
  for (const c of houses.chunks) {
    const { min, max } = c.box;
    if (row.x < min.x - row.reach - 2 || row.x > max.x + row.reach + 2 || row.z < min.z - row.reach - 2 || row.z > max.z + row.reach + 2) continue;
    for (const o of c.near.children) if ((o as THREE.InstancedMesh).isInstancedMesh) yield o as THREE.InstancedMesh;
  }
}

/** Everything of one group as one shape; `halos` = lamps, in the frame `back` leads to. */
export function dressRow(row: Row, houses: Houses, back: (v: V) => V, halos: number[]): Shape {
  const m = new Shape();
  const parts = [...partsNear(houses, row)];
  for (const w of row.walls) dressWall(m, w, openingsOf(w, parts), halos, back);
  return m;
}

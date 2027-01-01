// Small bridges over brooks that show the water going through (switch `brookCrossings`, docs/dev/brook-crossings.md): what they change in a
// tile as it is read, and their meshes. The files of the world stay as they are.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import type { RoadLine, WaterShape, BarrierLine } from '../../core/types';
import { Form } from '../boulevard/form';
import { looks } from '../boulevard/look';
import { geometryOf, still } from '../meshes';
import { join } from '../riverside/bank';
import type { NearFiles } from '../tiles/near';
import type { Triangles } from '../tiles/solids';
import { buildCrossing } from './build';
import { type Crossing, openCrossings, placeOf, toWall } from './plan';

interface Made { crossings: Crossing[]; deck: Triangles }
const made = new Map<string, Made>();
/** No bush within this many metres of a wall or its railing. */
const FREE = 3;
/** Railings where the map has none: how high, and how far they go on along the top of the bank. */
const RAIL = { t: 'rails2', h: 1 };
const ON = 1.5;

/** All crossings of the tiles that are near; for the tests and the debug hook. */
export const crossingsNow = (): Crossing[] => [...made.values()].flatMap((m) => m.crossings);

export function openTile(tile: string, f: NearFiles, d: { roads?: RoadLine[]; water?: WaterShape[]; barriers?: BarrierLine[] } | null | undefined): void {
  made.delete(tile);
  if (!isOn('brookCrossings') || !d?.water?.length || !d.roads?.some((r) => r.bridge) || !f.road) return;
  const { x0, z0, size } = f.heights;
  const n = f.classes ? Math.sqrt(f.classes.length) : 0;
  const paved = (x: number, z: number): boolean => {
    const c = f.classes?.[Math.floor(((z - z0) / size) * n) * n + Math.floor(((x - x0) / size) * n)];
    return c === 1 || c === 2;
  };
  const heights = f.heights.heights.slice();
  const { crossings, deck } = openCrossings(f.heights, heights, d.roads, d.water, d.barriers ?? [], paved);
  if (!deck) return;
  f.heights = { ...f.heights, heights };
  f.road.solid = join(f.road.solid, deck);
  f.shrubs = f.shrubs.filter((s) => s.hedge || crossings.every((c) => toWall(c, s.x, s.z) > FREE));
  const bare = crossings.filter((c) => !c.railed);
  if (bare.length && f.fences) {
    const runs = bare.flatMap((c) => c.sides.map((w) => ({ ...RAIL, id: `crossing ${c.id}`, line: [...placeOf(c, w.from - ON, w.o * (1 - 0.15 / Math.abs(w.o))), ...placeOf(c, w.to + ON, w.o * (1 - 0.15 / Math.abs(w.o)))] })));
    f.fences = { ...f.fences, runs: [...f.fences.runs, ...runs] as typeof f.fences.runs };
  }
  made.set(tile, { crossings, deck });
}

/** No bush or bank plant here? */
export const atCrossing = (x: number, z: number): boolean => {
  for (const m of made.values()) if (m.crossings.some((c) => toWall(c, x, z) < FREE)) return true;
  return false;
};

/** Deck and walls of a tile: the deck wears the ground's own material, so the paving goes on over it. */
export function crossingMeshes(tile: string, t: { x0: number; z0: number; size: number }, ground: THREE.Material, night: { value: number }): THREE.Mesh[] {
  const m = made.get(tile);
  if (!m) return [];
  const uv: number[] = [];
  const position = Array.from(m.deck.vertices);
  for (let i = 0; i < position.length; i += 3) uv.push((position[i]! - t.x0) / t.size, 1 - (position[i + 2]! - t.z0) / t.size);
  const g = geometryOf({ position: [position, 3], uv: [uv, 2] }, Array.from(m.deck.indices));
  g.computeVertexNormals();
  const o = placeOf(m.crossings[0]!, 0, 0);
  const f = new Form([o[0], 0, o[1]]);
  for (const c of m.crossings) buildCrossing(f, c);
  const walls = new THREE.Mesh(f.geometry(), looks(night).still);
  walls.position.set(o[0], 0, o[1]);
  walls.updateMatrix();
  return [still(new THREE.Mesh(g, ground), 'brook crossing deck', 'both'), still(walls, 'brook crossing walls', 'both')];
}

export const forgetCrossings = (tile: string): void => void made.delete(tile);

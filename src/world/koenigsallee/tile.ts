// What the avenue changes in a tile as it is read (tiles/stream.ts). The files of the world stay as they are.
import { isOn } from '../../core/switches';
import { join } from '../riverside/bank';
import type { NearFiles } from '../tiles/near';
import type { Triangles } from '../tiles/solids';
import { crest, inAvenue, plainGone, promenade, slabs, TILES } from './plan';

const mine = (tile: string): boolean => isOn('koenigsallee') && TILES.includes(tile);

/** Only the mapped rows of trees stay: the rest are humps of their crowns that the survey took for trees of their own, on the banks and in the water. */
export function editTile(tile: string, f: NearFiles, entry: { treeSpecies?: { name: string }[] } = {}): void {
  if (!mine(tile)) return;
  const plane = (entry.treeSpecies ?? []).findIndex((s) => s.name.startsWith('Platanus')) + 1;
  f.trees = f.trees.filter((t) => t.species !== 0 || !inAvenue(t.x, t.z)).map((t) => (plane && t.species === plane && t.h > 15 && inAvenue(t.x, t.z) ? { ...t, r: Math.min(9, Math.max(6.4, t.r * 1.35)) } : t));
  // the railing by rule, where ours stands
  if (f.fences) f.fences = { ...f.fences, runs: f.fences.runs.filter((r) => !alongCrest(r.line)) };
  if (tile === '-13_-16' && f.road) f.road.solid = join(f.road.solid, floors());
}

function alongCrest(line: readonly number[]): boolean {
  for (let i = 0; i < line.length; i += 2) {
    const [x, z] = [line[i]!, line[i + 1]!];
    if (z < -8232 || z > -7640 || x > crest('east', z) + 2.5 || x < crest('west', z) - 2.5) return false;
  }
  return true;
}

/** Where the verges and pavements of a tile's streets become one paved promenade. */
export const promenadeIn = (tile: string): (readonly (readonly [number, number])[])[] => (mine(tile) ? promenade() : []);

/** The floors of the bridges as solid ground one can also be asked about. */
export function floors(): Triangles {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const { ring, y } of slabs()) {
    const n = vertices.length / 3;
    for (const [x, z] of ring) vertices.push(x, y, z);
    // seen from above, anticlockwise
    indices.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) };
}

/** What of a tile's bridges is not drawn, by the kind of its surface. */
export const fabricGone = (tile: string, kind: string): (readonly (readonly [number, number])[])[] => (mine(tile) ? plainGone(kind) : []);

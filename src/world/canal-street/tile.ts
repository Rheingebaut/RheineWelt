// What the canal street changes in a tile as it is read (tiles/stream.ts). The files of the world stay as they are.
import { isOn } from '../../core/switches';
import { join } from '../riverside/bank';
import type { NearFiles } from '../tiles/near';
import type { Triangles } from '../tiles/solids';
import { crest, inStreet, plainGone, promenade, ROAD, slabs, STREET } from './plan';

const mine = (tile: string): boolean => isOn('canalStreet') && STREET.tiles.includes(tile);

/** Crown radius to height: from 0.3 on the tree part takes a tree for a broad old one (vegetation/pick-tree.ts). */
const SLIM = 0.29;

/** The survey finds the crown, which leans out over the water; the foot stands no farther down than `bank` metres from the crest. */
function upTheBank(x: number, z: number): { x: number } {
  const [e, w, down] = [crest('east', z), crest('west', z), STREET.trees.bank];
  return { x: x > (e + w) / 2 ? Math.max(x, e - down) : Math.min(x, w + down) };
}

/** Only the mapped rows of trees stay: the rest are humps of their crowns that the survey took for trees of their own, on the banks and in the water. */
export function editTile(tile: string, f: NearFiles, entry: { treeSpecies?: { name: string }[] } = {}): void {
  if (!mine(tile)) return;
  const { species, tall, crown, r: [least, most] } = STREET.trees;
  const plane = (entry.treeSpecies ?? []).findIndex((s) => s.name.startsWith(species)) + 1;
  f.trees = f.trees.filter((t) => t.species !== 0 || !inStreet(t.x, t.z)).map((t) => (plane && t.species === plane && t.h > tall && inStreet(t.x, t.z) ? { ...t, ...upTheBank(t.x, t.z), r: Math.min(most, SLIM * t.h, Math.max(least, t.r * crown)), flags: t.flags | 1 } : t));
  // the railing by rule, where ours stands
  if (f.fences) f.fences = { ...f.fences, runs: f.fences.runs.filter((r) => !alongCrest(r.line)) };
  if (tile === tileOf(...ROAD.middle) && f.road) f.road.solid = join(f.road.solid, floors());
}

/** Both bridges lie in one tile; their floors go into its streets. */
const tileOf = (x: number, z: number): string => `${Math.floor(x / 500)}_${Math.floor(z / 500)}`;

function alongCrest(line: readonly number[]): boolean {
  for (let i = 0; i < line.length; i += 2) {
    const [x, z] = [line[i]!, line[i + 1]!];
    if (z < STREET.railing[0] || z > STREET.railing[1] || x > crest('east', z) + 2.5 || x < crest('west', z) - 2.5) return false;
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

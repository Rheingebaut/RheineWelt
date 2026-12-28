// The river bank stands over the road tunnel: nothing of it, drawn or solid, and no raised ground may hang into the tube.
// The whole length, with the real content and the tunnel as measured in the world (tunnel-under-bank.json).
import { describe, expect, it } from 'vitest';
import { setSwitch } from '../../../../src/core/switches';
import { sampleTile, type HeightTile } from '../../../../src/world/heightgrid';
import { Bank, PLACES } from '../../../../src/world/riverside/bank';
import { buildBank } from '../../../../src/world/riverside/build';
import { Shape } from '../../../../src/world/riverside/shape';
import { buildSolids } from '../../../../src/world/riverside/solids';
import { Area, areas } from '../../../../src/world/riverside/square';
import { NO_LID } from '../../../../src/world/riverside/tube';
import type { NearFiles } from '../../../../src/world/tiles/near';
import type { Triangles } from '../../../../src/world/tiles/solids';
import measured from './tunnel-under-bank.json';

const cuts = measured.cuts as [z: number, west: number, east: number, floor: number, ceiling: number][];
/** Do two cuts belong to one piece of tube? */
const near = (k: number): boolean => k + 1 < cuts.length && cuts[k + 1]![0] - cuts[k]![0] < 14;
/** Sides, floor and ceiling of the tube at a place along it; null beyond the measured length. */
function tube(z: number): { west: number; east: number; floor: number; ceiling: number } | null {
  const k = cuts.findIndex((c, i) => near(i) && z >= c[0] && z <= cuts[i + 1]![0]);
  if (k < 0) return null;
  const [a, b] = [cuts[k]!, cuts[k + 1]!];
  const t = (z - a[0]) / (b[0] - a[0]);
  const [west, east, floor, ceiling] = [1, 2, 3, 4].map((i) => a[i]! + (b[i]! - a[i]!) * t) as [number, number, number, number];
  return { west, east, floor, ceiling };
}

/** Floor and ceiling of the tube with the paving over it, as the solids of a tile. */
function solids(): Triangles {
  const [v, i]: [number[], number[]] = [[], []];
  for (let k = 0; k + 1 < cuts.length; k++) if (near(k)) for (const y of [3, 4, 0]) {
    const n = v.length / 3;
    for (const c of [cuts[k]!, cuts[k + 1]!]) v.push(c[1], y ? c[y]! : 35.8, c[0], c[2], y ? c[y]! : 35.8, c[0]);
    i.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  return { vertices: Float32Array.from(v), indices: Uint32Array.from(i) };
}

/** Points of the triangles that hang into the tube, by more than the cut leaves over. */
function hanging({ vertices: v, indices }: { vertices: ArrayLike<number>; indices: ArrayLike<number> }): string[] {
  const out: string[] = [];
  const N = 8;
  for (let k = 0; k < indices.length; k += 3) for (let a = 0; a <= N; a++) for (let b = 0; a + b <= N; b++) {
    const [x, y, z] = [0, 1, 2].map((e) => [a, b, N - a - b].reduce((s, w, j) => s + (w / N) * v[indices[k + j]! * 3 + e]!, 0)) as [number, number, number];
    const t = tube(z);
    if (t && x > t.west + 0.05 && x < t.east - 0.05 && y > t.floor - 1 && y < t.ceiling - 0.05) out.push(`${x.toFixed(1)}, ${z.toFixed(1)} at ${y.toFixed(1)}`);
  }
  return out;
}

const drawn = (b: Bank): { vertices: ArrayLike<number>; indices: ArrayLike<number> } => {
  const m = new Shape();
  m.warp = ([s, y, d]) => { const p = b.at(s, d); return [p.x, y, p.z]; };
  m.lid = b.lid;
  buildBank(m, b);
  const { array } = m.geometry().getAttribute('position');
  return { vertices: array, indices: Uint32Array.from({ length: array.length / 3 }, (_, i) => i) };
};

describe.each(PLACES)('$id over the road tunnel', (place) => {
  const b = new Bank(place);
  const [i, j] = place.tile.split('_').map(Number) as [number, number];
  const before: HeightTile = { x0: i * 500, z0: j * 500, size: 500, samples: 251, heights: new Float32Array(251 * 251) };
  // the world's ground is dug out where the tube lies
  for (let k = 0; k < before.heights.length; k++) {
    const [x, z] = [before.x0 + (k % 251) * 2, before.z0 + Math.floor(k / 251) * 2];
    const [t, q] = [tube(z), b.find(x, z)];
    before.heights[k] = t && x > t.west - 2.5 && x < t.east + 2.5 ? t.floor - 0.3 : !q || q.d < 0 ? 35.8 : Math.max(32.7, 35.8 - q.d * 0.4);
  }
  const now = { ...before, heights: before.heights.slice() };
  const files = { heights: now, walls: solids(), road: null, ways: null, trees: [], shrubs: [], invented: [], fences: null, kerbs: [], classes: null, whole: true } as NearFiles;
  b.edit(files, before);
  const { floors, walls } = buildSolids(b);

  it('has no solid in the tube', () => {
    expect(hanging(floors)).toEqual([]);
    expect(hanging(walls)).toEqual([]);
  });
  it('draws nothing in the tube', () => expect(hanging(drawn(b))).toEqual([]));
  it('raises no ground in the tube', () => {
    const up: string[] = [];
    for (let s = -4; s < b.length + 4; s += 0.5) for (let d = -14; d < 6; d += 0.5) {
      const { x, z } = b.at(s, d);
      const t = tube(z);
      if (!t || x < t.west || x > t.east) continue;
      const [was, is] = [sampleTile(before, x, z), sampleTile(now, x, z)];
      if (was !== null && is !== null && is > was + 0.02) up.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${is.toFixed(1)}`);
    }
    expect(up).toEqual([]);
  });
});

setSwitch('riverside', true);
it.each(areas().map((a) => [a.data.id, a] as const))('the paving of the area %s does not reach into the tube', (_, { data }) => {
  for (const tile of data.tiles) {
    const a = new Area(data);
    const [i, j] = tile.split('_').map(Number) as [number, number];
    const before: HeightTile = { x0: i * 500, z0: j * 500, size: 500, samples: 251, heights: new Float32Array(251 * 251).fill(35.8) };
    const files = { heights: { ...before, heights: before.heights.slice() }, walls: solids(), road: null, ways: null, trees: [], shrubs: [], invented: [], fences: null, kerbs: [], classes: null, whole: true } as NearFiles;
    a.edit(tile, files, before);
    expect(hanging(a.solid(tile))).toEqual([]);
  }
});

it('would find the wall that stood in the lane at the wide steps', () => {
  const b = new Bank(PLACES.find((p) => p.id === 'castle-steps')!);
  b.lid = NO_LID;
  const found = hanging(buildSolids(b).walls);
  expect(found.some((p) => /-8500/.test(p))).toBe(true);
  expect(found.some((p) => /-8458/.test(p))).toBe(true);
});

// The map data of the website from the baked world of a region: read by the game's own `fromTiles`, so that kinds,
// names and looks are those of the game, then thinned. Pure apart from what it is given (tests/unit/website-map.test.ts).
import type { Bounds, TileData } from '../../src/core/types';
import { Districts, shapeOf, type DistrictData } from '../../src/ui/district/lookup';
import { fromTiles, type MapData, type MapMark, type MapPlace } from '../../src/ui/map/data';
import { extent, housesFor, simplify, thin, type Detail } from '../../src/ui/map/levels';
import { encode, type Head } from './format';

export interface Manifest {
  tileSize: number;
  bounds: Bounds;
  tiles: { id: string; x0: number; z0: number }[];
}

/** What a page can carry: the game shows more from close by (houses, footpaths, every corner). */
export const DETAIL: Detail = { upTo: Infinity, off: 1.5, least: 14, tiers: ['major', 'minor', 'small'], cell: 1500 };
/** Houses with a longer side than this, metres. Of the others there are hundreds of thousands. */
export const HOUSE = 22;
/**
 * The whole city in one view, up to this zoom: main roads and large shapes. A part of the data of its own, so that the
 * first picture comes at once. No railways: their thousands of dashes take a second and cannot be seen.
 */
export const FAR: Detail = { upTo: 0.06, off: 12, least: 90, tiers: ['major'], cell: 4000 };
const FAR_STREAM = 15;
/** Metres of the grid the corners lie on. */
export const STEP = 0.5;

/** The tiles there are, as few rectangles as rows allow; they do not overlap. */
export function rectangles(m: Pick<Manifest, 'tiles' | 'tileSize'>): Bounds[] {
  const s = m.tileSize;
  const rows = new Map<number, number[]>();
  for (const t of m.tiles) rows.set(t.z0, [...(rows.get(t.z0) ?? []), t.x0]);
  const out: Bounds[] = [];
  let open: Bounds[] = [];
  for (const [z0, xs] of [...rows].sort((a, b) => a[0] - b[0])) {
    const row: Bounds[] = [];
    for (const x0 of xs.sort((a, b) => a - b)) {
      const last = row.at(-1);
      if (last?.x1 === x0) last.x1 = x0 + s;
      else row.push({ x0, x1: x0 + s, z0, z1: z0 + s });
    }
    open = row.map((r) => {
      const above = open.find((o) => o.z1 === r.z0 && o.x0 === r.x0 && o.x1 === r.x1);
      if (above) return (above.z1 = r.z1), above;
      out.push(r);
      return r;
    });
  }
  return out;
}

const middle = (rings: Float64Array[]): { x: number; z: number } => {
  // of the largest outline
  let best = { x: 0, z: 0, area: 0 };
  for (const r of rings) {
    let [a, x, z] = [0, 0, 0];
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const f = r[j]! * r[i + 1]! - r[i]! * r[j + 1]!;
      a += f;
      x += (r[j]! + r[i]!) * f;
      z += (r[j + 1]! + r[i + 1]!) * f;
    }
    if (Math.abs(a) > best.area) best = { x: x / (3 * a), z: z / (3 * a), area: Math.abs(a) };
  }
  return { x: Math.round(best.x), z: Math.round(best.z) };
};

export interface Collected {
  head: Head;
  data: MapData;
  body: Uint8Array;
  far: Uint8Array;
}

/** `marks` = the places of the free-roam game, from the game's content. */
export function collect(manifest: Manifest, tiles: readonly TileData[], districts: DistrictData, marks: readonly MapMark[] = []): Collected {
  const all = fromTiles(tiles, manifest.bounds);
  const named: MapPlace[] = districts.districts.map((d) => ({ name: d.name, ...middle(shapeOf(d).rings), zoom: 0, look: 'building' })); // the letters of a district are larger than the room layoutLabels keeps for them
  const thinnedAll = thin(all, DETAIL);
  // the river goes on where the world is not built yet; it lies under the hatching there, as in cover.ts
  const river = districts.waters.flatMap((w) => shapeOf(w).rings).map((r) => ({ rings: [simplify(r, 4)] }));
  // where there is no room for all names, those of the liveliest districts stay
  const where = new Districts(districts);
  const lively = new Map<string, number>();
  for (const m of all.marks) {
    const at = where.at(m.x, m.z)?.area ?? '';
    lively.set(at, (lively.get(at) ?? 0) + 1);
  }
  named.sort((a, b) => (lively.get(b.name) ?? 0) - (lively.get(a.name) ?? 0) || (a.name < b.name ? -1 : 1));
  const blocks = [...housesFor([...all.blocks, ...all.later.flatMap((l) => l.blocks())].filter((b) => extent(b) >= HOUSE), DETAIL)];
  const data: MapData = { ...thinnedAll, water: [...river, ...thinnedAll.water], blocks, later: [], explored: rectangles(manifest), places: [...named, ...all.places.filter((p) => p.look !== 'district')] };
  const thinned = thin({ ...data, blocks: [] }, FAR);
  const far: MapData = { ...thinned, rails: [], water: thinned.water.filter((w) => w.rings || (w.width ?? 0) >= FAR_STREAM), places: named };
  const shapes = districts.districts.map(shapeOf);
  const start: Bounds = {
    x0: Math.min(...shapes.map((s) => s.x0)),
    x1: Math.max(...shapes.map((s) => s.x1)),
    z0: Math.min(...shapes.map((s) => s.z0)),
    z1: Math.max(...shapes.map((s) => s.z1)),
  };
  const labels = new Map<string, number>();
  const kinds = new Map<MapMark['kind'], number[]>();
  const stars: string[] = [];
  for (const m of [...marks, ...all.marks]) {
    if (!labels.has(m.label)) labels.set(m.label, labels.size);
    if (!kinds.has(m.kind)) kinds.set(m.kind, []);
    kinds.get(m.kind)!.push(Math.round(m.x), Math.round(m.z), labels.get(m.label)!);
    if (m.star) stars.push(`${m.kind} ${Math.round(m.x)} ${Math.round(m.z)}`);
  }
  // the search: a street is found at the point of it that lies nearest to the middle of all its points
  const lines = new Map<string, number[]>();
  for (const st of data.streets) {
    if (!st.name) continue;
    const at = lines.get(st.name) ?? [];
    for (let i = 0; i < st.line.length; i++) at.push(st.line[i]!);
    lines.set(st.name, at);
  }
  const streets = [...lines.keys()].sort((a, b) => a.localeCompare(b, 'de'));
  const streetAt = streets.flatMap((name) => {
    const at = lines.get(name)!;
    let [mx, mz] = [0, 0];
    for (let i = 0; i < at.length; i += 2) [mx, mz] = [mx + at[i]!, mz + at[i + 1]!];
    [mx, mz] = [mx / (at.length / 2), mz / (at.length / 2)];
    let [best, d] = [0, Infinity];
    for (let i = 0; i < at.length; i += 2) {
      const e = Math.hypot(at[i]! - mx, at[i + 1]! - mz);
      if (e < d) [best, d] = [i, e];
    }
    return [Math.round(at[best]!), Math.round(at[best + 1]!)];
  });
  const head: Head = { bounds: data.bounds, explored: data.explored, start, labels: [...labels.keys()], marks: [...kinds].map(([kind, at]) => ({ kind, at })), stars, farTo: FAR.upTo, streets, streetAt };
  return { head, data, body: encode(data, STEP), far: encode(far, 4) };
}


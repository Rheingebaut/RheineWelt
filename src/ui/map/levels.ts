// The big map as squares painted ahead: which zoom steps there are, which squares a view needs, and what of the city
// is painted at which step. Pure (tests/unit/map-levels.test.ts). Painting: drawing.ts, in a worker; keeping and
// showing: pictures.ts.
import { CELL, type Explored } from '../../core/explored';
import type { Bounds } from '../../core/types';
import type { Line, MapData, MapStreet, Tier } from './data';

export const START_ZOOM = 1.6;
export const MAX_ZOOM = 8;
/** Side of a square, picture pixels. */
export const SIDE = 512;
/** Two steps double the scale; step 0 is the one the map opens with, so that it is shown pixel by pixel. */
const LOWEST = -13;
const HIGHEST = 5;

/** CSS pixels per metre a step is painted for. */
export const zoomOf = (level: number): number => START_ZOOM * 2 ** (level / 2);

/** The step nearest to a zoom: its pictures are drawn at 84 to 119 % of their size. */
export function levelFor(zoom: number): number {
  const level = Math.round(2 * Math.log2(zoom / START_ZOOM));
  return Number.isFinite(level) ? Math.min(HIGHEST, Math.max(LOWEST, level)) : level === Infinity ? HIGHEST : LOWEST;
}

export interface Square {
  key: string;
  level: number;
  /** Canvas pixels per CSS pixel it is painted for. */
  dpr: number;
  i: number;
  j: number;
  box: Bounds;
}

/** Metres along a side. */
export const sideOf = (level: number, dpr: number): number => SIDE / (zoomOf(level) * dpr);

/** The squares of a step that `view` touches within the world, those in its middle first; `ring` = so many more on each side. */
export function squaresIn(view: Bounds, world: Bounds, level: number, dpr: number, ring = 0): Square[] {
  const side = sideOf(level, dpr);
  const [x0, x1] = [Math.max(view.x0 - ring * side, world.x0), Math.min(view.x1 + ring * side, world.x1)];
  const [z0, z1] = [Math.max(view.z0 - ring * side, world.z0), Math.min(view.z1 + ring * side, world.z1)];
  if (!(x1 > x0 && z1 > z0 && side > 0) || ![x0, x1, z0, z1, side].every(Number.isFinite)) return [];
  const out: { square: Square; far: number }[] = [];
  const [mx, mz] = [(view.x0 + view.x1) / 2, (view.z0 + view.z1) / 2];
  for (let j = Math.floor(z0 / side); j * side < z1; j++) {
    for (let i = Math.floor(x0 / side); i * side < x1; i++) {
      const box = { x0: i * side, z0: j * side, x1: (i + 1) * side, z1: (j + 1) * side };
      out.push({ square: { key: `${dpr} ${level} ${i} ${j}`, level, dpr, i, j, box }, far: Math.hypot((box.x0 + box.x1) / 2 - mx, (box.z0 + box.z1) / 2 - mz) });
    }
  }
  return out.sort((a, b) => a.far - b.far).map((o) => o.square);
}

export const touch = (a: Bounds, b: Bounds, margin = 0): boolean => a.x1 > b.x0 - margin && a.x0 < b.x1 + margin && a.z1 > b.z0 - margin && a.z0 < b.z1 + margin;

/** Cells beyond the last uncovered one that still shimmer through the soft edge of the cover (cover.ts). */
const SOFT = 2;

/** Does anything of `b` show through the cover? Without a grid there is no cover. */
export function inTheOpen(grid: Explored | null, b: Bounds): boolean {
  if (!grid || grid.all) return true;
  const [i0, j0] = [Math.max(0, Math.floor(b.x0 / CELL) - grid.x - SOFT), Math.max(0, Math.floor(b.z0 / CELL) - grid.z - SOFT)];
  const [i1, j1] = [Math.min(grid.w, Math.ceil(b.x1 / CELL) - grid.x + SOFT), Math.min(grid.h, Math.ceil(b.z1 / CELL) - grid.z + SOFT)];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (grid.cell(i, j)) return true;
  return false;
}

// ---------------------------------------------------------------- how much of the city

/** What is left out seen from far: it would be smaller than a pixel, and a whole city of it takes seconds. */
export interface Detail {
  /** For steps up to this zoom. */
  upTo: number;
  /** Metres a corner may be off. */
  off: number;
  /** Houses and areas smaller than this are left out, metres. */
  least: number;
  tiers: readonly Tier[];
  /** Side of the squares the painter sorts by, metres. */
  cell: number;
}
export const DETAILS: readonly Detail[] = [
  { upTo: 0.12, off: 4, least: 16, tiers: ['major', 'minor'], cell: 4000 },
  { upTo: 0.5, off: 1, least: 5, tiers: ['major', 'minor', 'small'], cell: 1500 },
  { upTo: Infinity, off: 0, least: 0, tiers: ['major', 'minor', 'small', 'path'], cell: 500 },
];
export const detailFor = (zoom: number): number => DETAILS.findIndex((d) => zoom <= d.upTo);

/** The longer side of the box round a line, metres. */
export function extent(l: Line): number {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i + 1 < l.length; i += 2) {
    x0 = Math.min(x0, l[i]!);
    x1 = Math.max(x1, l[i]!);
    z0 = Math.min(z0, l[i + 1]!);
    z1 = Math.max(z1, l[i + 1]!);
  }
  return l.length < 2 ? 0 : Math.max(x1 - x0, z1 - z0);
}

/** The line with as few corners as possible, none of the dropped ones further than `off` metres from it. The ends stay. */
export function simplify(l: Line, off: number): Line {
  const n = l.length >> 1;
  if (off <= 0 || n < 3) return l;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const open: [number, number][] = [[0, n - 1]];
  for (let part = open.pop(); part; part = open.pop()) {
    const [a, b] = part;
    const [ax, az] = [l[2 * a]!, l[2 * a + 1]!];
    const [dx, dz] = [l[2 * b]! - ax, l[2 * b + 1]! - az];
    const long = dx * dx + dz * dz;
    let far = off;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = [l[2 * i]! - ax, l[2 * i + 1]! - az];
      const t = long > 0 ? Math.min(1, Math.max(0, (px * dx + pz * dz) / long)) : 0;
      const d = Math.hypot(px - t * dx, pz - t * dz);
      if (d > far) [far, at] = [d, i];
    }
    if (at < 0) continue;
    keep[at] = 1;
    open.push([a, at], [at, b]);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(l[2 * i]!, l[2 * i + 1]!);
  return out;
}

/** What is painted of `data` with a detail. Houses come square by square, see `housesFor`. */
export function thin(data: MapData, d: Detail): MapData {
  if (!d.off) return data;
  const street = (s: MapStreet): MapStreet => ({ ...s, line: simplify(s.line, d.off), width: Math.max(1, Math.round(s.width)) });
  const rings = (list: readonly Line[]): Line[] => list.filter((r) => extent(r) >= d.least).map((r) => simplify(r, d.off));
  const big = (list: readonly Line[] | undefined): boolean => !!list?.[0] && extent(list[0]) >= d.least;
  return {
    ...data,
    streets: data.streets.filter((s) => d.tiers.includes(s.tier)).map(street),
    tunnels: data.tunnels.map(street),
    rails: data.rails.map((r) => simplify(r, d.off)),
    water: data.water.filter((w) => w.line || big(w.rings)).map((w) => ({ ...w, ...(w.line && { line: simplify(w.line, d.off) }), ...(w.rings && { rings: rings(w.rings) }) })),
    areas: data.areas.filter((a) => big(a.rings)).map((a) => ({ ...a, rings: rings(a.rings) })),
  };
}

export const housesFor = (houses: readonly Line[], d: Detail): readonly Line[] => (d.least ? houses.filter((h) => extent(h) >= d.least).map((h) => simplify(h, d.off)) : houses);

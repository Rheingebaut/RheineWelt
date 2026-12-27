// Which colours the houses of a row wear: one roof family for the row, at most two families of plaster, and brick where
// the walls are brick. Inside a family houses differ in lightness first and only a little in hue.
// Pure. A row inside one tile votes by the colours its houses were baked with. Of a row that crosses the border of two tiles
// each tile knows only its own houses' colours, but both know all outlines: there the row's name decides, so both agree.
import { RoadIndex, Squares, addTo, type Segment } from '../lines';
import type { RoadLine } from '../../core/types';

export type Rgb = readonly [number, number, number];
export type Plaster = 'white' | 'grey' | 'cream' | 'sand';
export type Wall = Plaster | 'brick';
export type Roof = 'brown' | 'slate';

/** A building of the map; several outlines may share an id. */
export interface House {
  id: string;
  fn: string;
  h: number;
  ring: readonly number[];
  /** Colour of its plaster and of its pitched roof in the baked world, sRGB; none = brick, flat or not known. */
  wall?: Rgb;
  roof?: Rgb;
  /** It stands in another tile. */
  beside?: boolean;
}

/** What a house wears, sRGB. Brick walls take `brick`, all others `plaster`. */
export interface Dress {
  /** Name of the row: the first id in it. */
  row: string;
  family: Plaster;
  plaster: Rgb;
  brick: Rgb;
  roofFamily: Roof;
  roof: Rgb;
  /** Flat roofs: the same family, nearly grey. */
  flat: Rgb;
}

/** Hue in degrees, strength (saturation) and lightness (the largest of the three) that a family allows, in the values of the source, before light. */
export interface Range {
  h: readonly [number, number];
  s: readonly [number, number];
  v: readonly [number, number];
}
export const PLASTER: Readonly<Record<Plaster, Range>> = {
  white: { h: [38, 46], s: [0.05, 0.09], v: [0.82, 0.9] },
  grey: { h: [34, 46], s: [0.04, 0.08], v: [0.62, 0.76] },
  cream: { h: [38, 44], s: [0.14, 0.2], v: [0.8, 0.88] },
  sand: { h: [32, 38], s: [0.15, 0.21], v: [0.68, 0.78] },
};
export const BRICK: Range = { h: [16, 22], s: [0.35, 0.42], v: [0.47, 0.6] };
export const ROOF: Readonly<Record<Roof, Range>> = {
  brown: { h: [12, 20], s: [0.17, 0.25], v: [0.32, 0.42] },
  slate: { h: [195, 215], s: [0.01, 0.04], v: [0.26, 0.35] },
};
export const FLAT: Readonly<Record<Roof, Range>> = {
  brown: { h: [16, 30], s: [0.06, 0.12], v: [0.38, 0.48] },
  slate: { h: [195, 215], s: [0.02, 0.05], v: [0.36, 0.46] },
};

/** Metres between two houses of a street up to which they belong to one row, unless a street runs between them. */
const GAP = 14;
/** Metres up to which it is the house next door, whose lightness must differ. */
const NEXT = 8;
/** Lower or smaller than this it is a garage, a shed or an annex: it follows its house and has no vote. */
const LOW = 4;
const SMALL = 40;
/** Share of a row's walls from which a second plaster is kept. */
const SECOND = 0.2;
/** Of the rows that cross a tile's border: share with brown roofs, and which plasters they may have. As in the rest of the town. */
const BROWN = 0.35;
const PAIRS: readonly (readonly Plaster[])[] = [['white', 'grey'], ['white', 'cream'], ['white', 'grey'], ['grey', 'white'], ['cream', 'white'], ['white', 'sand']];
/** Two neighbours are told apart by this much lightness. */
const STEP = 0.03;
/** Ways that do not part a row. */
const WALKS = /^(footway|path|cycleway|steps|service|track|bridleway|corridor|platform|pedestrian)/;

/** A number from 0 to 1 that belongs to a text for good. */
export function dice(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Hue in degrees, strength, lightness. */
export function hsv(c: Rgb): [number, number, number] {
  const [r, g, b] = c;
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  if (d <= 0) return [0, 0, v];
  const h = v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / v, v];
}
export function rgb(h: number, s: number, v: number): Rgb {
  const part = (n: number): number => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [part(5), part(3), part(1)];
}
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const within = (r: readonly [number, number], t: number): number => r[0] + (r[1] - r[0]) * clamp(t, 0, 1);

/** The colour itself where a family allows it, else the nearest one that it does. */
export function pull(c: Rgb, r: Range): Rgb {
  const [h, s, v] = hsv(c);
  const middle = (r.h[0] + r.h[1]) / 2;
  const off = ((h - middle + 540) % 360) - 180;
  return rgb(middle + clamp(off, r.h[0] - middle, r.h[1] - middle), clamp(s, r.s[0], r.s[1]), clamp(v, r.v[0], r.v[1]));
}

/** The plaster a measured wall comes closest to. Blue, green, lilac and pink are haze and shade in the picture from the air: grey or white. */
export function plasterOf(wall: Rgb | undefined): Plaster {
  if (!wall) return 'white';
  const [h, s, v] = hsv(wall);
  if (h > 12 && h < 65 && s > 0.12) return v > 0.8 ? 'cream' : 'sand';
  return v > 0.79 ? 'white' : 'grey';
}
/** Tiles of clay, however they have aged, against slate and concrete tiles. */
export function roofOf(roof: Rgb | undefined): Roof | null {
  return roof ? (roof[0] - roof[2] > 0.05 ? 'brown' : 'slate') : null;
}

function areaOf(ring: readonly number[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) a += ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!;
  return Math.abs(a) / 2;
}

/** Metres between two outlines, by their corners and edges. */
function between(a: readonly number[], b: readonly number[]): number {
  let least = Infinity;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    for (let i = 0; i < p.length; i += 2) {
      for (let k = 0, j = q.length - 2; k < q.length; j = k, k += 2) {
        const [dx, dz] = [q[k]! - q[j]!, q[k + 1]! - q[j + 1]!];
        const t = clamp(((p[i]! - q[j]!) * dx + (p[i + 1]! - q[j + 1]!) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        least = Math.min(least, Math.hypot(p[i]! - q[j]! - dx * t, p[i + 1]! - q[j + 1]! - dz * t));
      }
    }
  }
  return least;
}

const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number): number => (bx - ax) * (z - az) - (bz - az) * (x - ax);
const cross = (a: Spot, b: Spot, s: Segment): boolean =>
  side(a.x, a.z, b.x, b.z, s.ax, s.az) > 0 !== side(a.x, a.z, b.x, b.z, s.bx, s.bz) > 0 && side(s.ax, s.az, s.bx, s.bz, a.x, a.z) > 0 !== side(s.ax, s.az, s.bx, s.bz, b.x, b.z) > 0;

interface Spot {
  house: House;
  x: number;
  z: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  size: number;
  main: boolean;
  street: string | null;
  n: number;
}

/**
 * What each house wears. `pause` is awaited between houses, so that a loader can spread the work over several pictures.
 * Give the houses and streets of the neighbouring tiles too.
 */
export async function dressRows(houses: readonly House[], roads: readonly RoadLine[], pause: () => Promise<void> | undefined = () => undefined): Promise<Map<string, Dress>> {
  const streets = roads.filter((r) => !WALKS.test(r.class) && !r.tunnel);
  const named = new RoadIndex(streets.filter((r) => r.name));
  const lines = new Squares<Segment>(24);
  for (const r of streets) for (let i = 0; i + 3 < r.line.length; i += 2) addTo(lines, { ax: r.line[i]!, az: r.line[i + 1]!, bx: r.line[i + 2]!, bz: r.line[i + 3]! });
  const parted = (a: Spot, b: Spot): boolean => {
    for (let i = lines.of(Math.min(a.x, b.x)); i <= lines.of(Math.max(a.x, b.x)); i++) {
      for (let j = lines.of(Math.min(a.z, b.z)); j <= lines.of(Math.max(a.z, b.z)); j++) if (lines.in(i, j).some((s) => cross(a, b, s))) return true;
    }
    return false;
  };

  // ---- the houses, in an order that does not depend on which tile was read first
  const spots: Spot[] = [];
  const near = new Squares<Spot>(40);
  for (const house of [...houses].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : areaOf(b.ring) - areaOf(a.ring) || a.ring[0]! - b.ring[0]!))) {
    if (house.ring.length < 6) continue;
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < house.ring.length; i += 2) [x0, x1, z0, z1] = [Math.min(x0, house.ring[i]!), Math.max(x1, house.ring[i]!), Math.min(z0, house.ring[i + 1]!), Math.max(z1, house.ring[i + 1]!)];
    const size = areaOf(house.ring);
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const main = house.h >= LOW && size >= SMALL;
    const spot: Spot = { house, x, z, x0, x1, z0, z1, size, main, street: main ? (named.nearest(x, z, 70)?.road.name ?? null) : null, n: spots.length };
    spots.push(spot);
    near.add(x0, x1, z0, z1, spot);
    const rest = pause();
    if (rest) await rest;
  }
  /** Everything whose box lies within `reach` metres. */
  const around = (a: Spot, reach: number): Set<Spot> => {
    const out = new Set<Spot>();
    for (let i = near.of(a.x0 - reach); i <= near.of(a.x1 + reach); i++) {
      for (let j = near.of(a.z0 - reach); j <= near.of(a.z1 + reach); j++) {
        for (const b of near.in(i, j)) if (b !== a && Math.max(b.x0 - a.x1, a.x0 - b.x1, b.z0 - a.z1, a.z0 - b.z1) <= reach) out.add(b);
      }
    }
    return out;
  };

  // ---- rows: houses that touch, or that stand beside each other on one side of one street
  const parent = spots.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const beside = new Map<Spot, Spot[]>();
  // outlines of one id are one house: the largest speaks for it
  const alone = new Map<string, Spot>();
  for (const a of spots) {
    const first = alone.get(a.house.id);
    if (!first) alone.set(a.house.id, a);
    else [parent[a.n], a.main] = [first.n, false];
  }
  for (const a of spots) {
    if (!a.main) continue;
    for (const b of around(a, GAP)) {
      if (!b.main || b.n < a.n) continue;
      const gap = between(a.house.ring, b.house.ring);
      if (gap > 0.4 && (gap > GAP || a.street !== b.street || parted(a, b))) continue;
      const [p, q] = [root(a.n), root(b.n)];
      parent[Math.max(p, q)] = Math.min(p, q);
      if (gap > NEXT) continue;
      (beside.get(a) ?? beside.set(a, []).get(a)!).push(b);
      (beside.get(b) ?? beside.set(b, []).get(b)!).push(a);
    }
    const rest = pause();
    if (rest) await rest;
  }
  // a garage or an annex goes with the house it stands at
  for (const a of spots) {
    if (a.main || alone.get(a.house.id) !== a) continue;
    let [best, least] = [null as Spot | null, 25];
    for (const b of around(a, least)) {
      if (!b.main) continue;
      const gap = between(a.house.ring, b.house.ring);
      if (gap < least) [best, least] = [b, gap];
    }
    if (best) {
      parent[a.n] = best.n; // never the other way round: an annex between two rows does not join them
      beside.set(a, [best]);
    }
    const rest = pause();
    if (rest) await rest;
  }
  const rows = new Map<number, Spot[]>();
  for (const a of spots) (rows.get(root(a.n)) ?? rows.set(root(a.n), []).get(root(a.n))!).push(a);

  // ---- the row votes by size
  const out = new Map<string, Dress>();
  for (const list of rows.values()) {
    const voters = list.some((a) => a.main) ? list.filter((a) => a.main) : list;
    const walls: Record<Plaster, number> = { white: 0, grey: 0, cream: 0, sand: 0 };
    const roofs: Record<Roof, number> = { brown: 0, slate: 0 };
    for (const a of voters) {
      if (a.house.wall) walls[plasterOf(a.house.wall)] += a.size;
      const roof = roofOf(a.house.roof);
      if (roof) roofs[roof] += a.size;
    }
    const total = Object.values(walls).reduce((n, w) => n + w, 0);
    const order = (Object.keys(walls) as Plaster[]).sort((a, b) => walls[b] - walls[a]);
    const row = list[0]!.house.id;
    const crosses = list.some((a) => a.house.beside);
    const unknown = !total || crosses;
    const kept = unknown ? PAIRS[Math.floor(dice(`${row}walls`) * PAIRS.length)]! : order.filter((f, i) => i === 0 || (i === 1 && walls[f] >= total * SECOND));
    const roofFamily: Roof = crosses || roofs.brown === roofs.slate ? (dice(`${row}roof`) < BROWN ? 'brown' : 'slate') : roofs.brown > roofs.slate ? 'brown' : 'slate';
    /** Lightness that is given away already, by house. */
    const taken = new Map<Spot, number>();
    for (const a of list.filter((o) => alone.get(o.house.id) === o).sort((p, q) => Number(q.main) - Number(p.main) || p.n - q.n)) {
      const roll = (what: string): number => dice(`${a.house.id}${what}`);
      const first = beside.get(a)?.[0];
      const lead = !a.main && first ? out.get(first.house.id)?.family : undefined;
      const own = plasterOf(a.house.wall);
      const family = lead ?? (kept.includes(own) ? own : kept[0]!);
      const r = PLASTER[family];
      const base = within(r.v, a.house.wall ? (hsv(a.house.wall)[2] - 0.6) / 0.34 : roll('light'));
      const next = (beside.get(a) ?? []).flatMap((b) => taken.get(b) ?? []);
      const room = (v: number): number => Math.min(STEP, ...next.map((o) => Math.abs(o - v)));
      // its own lightness, or the nearest one that has room beside the neighbours'
      const others = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) => within(r.v, t)).sort((p, q) => Math.abs(p - base) - Math.abs(q - base));
      const v = [base, ...others].reduce((x, y) => (room(y) > room(x) + 1e-6 ? y : x));
      taken.set(a, v);
      const wear = (f: Range, what: string, light: number): Rgb => rgb(within(f.h, roll(`${what}h`)), within(f.s, roll(`${what}s`)), within(f.v, light));
      const seenRoof = a.house.roof ? (hsv(a.house.roof)[2] - 0.25) / 0.3 : roll('rl');
      out.set(a.house.id, {
        row,
        family,
        plaster: rgb(within(r.h, roll('h')), within(r.s, roll('s')), v),
        brick: wear(BRICK, 'b', 0.6 * roll('bl') + 0.4 * ((v - r.v[0]) / (r.v[1] - r.v[0]))),
        roofFamily,
        roof: wear(ROOF[roofFamily], 'r', 0.6 * clamp(seenRoof, 0, 1) + 0.4 * roll('rl')),
        flat: wear(FLAT[roofFamily], 'f', roll('fl')),
      });
    }
    const rest = pause();
    if (rest) await rest;
  }
  return out;
}

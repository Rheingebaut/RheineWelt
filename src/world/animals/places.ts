// Which animals live where: herds on meadows, farm animals on farmyards, horses at riding grounds, deer in the woods, rabbits
// and dogs in parks, and the enclosures the region names. Worked out from the map of a tile, always the same for the same map
// and month. No three.js here.
import type { AreaShape, TileData } from '../../core/types';
import { hash, insideRing, seeded, toRings } from '../../vendor/ruhrside/animals/sums';
import type { Pen } from '../../vendor/ruhrside/animals/types';
import { RoadIndex, placeOn } from '../lines';

export type Species = string;

/** Most animals of a kind at once; so many copies are made ready for drawing. */
export const MOST: Readonly<Record<Species, number>> = {
  cow: 30, sheep: 44, horse: 12, heath: 16, blacknose: 6, goat: 12, billy: 4, pygmy: 10, doe: 16, buck: 6, rabbit: 14, goose: 12, duck: 10, hen: 14, rooster: 4, turkey: 6,
  labrador: 5, shepherd: 4, dachshund: 4, russell: 4, frenchie: 4, golden: 4, collie: 4, doodle: 4,
};

/** First and last month outdoors; who is not named here is out all year. */
export const MONTHS: Readonly<Record<Species, readonly [number, number]>> = { cow: [4, 11], sheep: [3, 11] };
/** Swans lead their young in these months. */
export const CYGNETS = [5, 9] as const;

export const PLACES = {
  /** Metres from the middle of a carriageway's edge, of a path, and from rails. */
  road: 5,
  path: 1.6,
  rail: 6,
  /** Smallest meadow (m²) with a herd, with horses; share of the meadows that have one. */
  herd: 9000,
  horses: 4000,
  cattle: 0.16,
  sheep: 0.36,
  mares: 0.44,
  /** Woods. */
  wood: 25000,
  deer: 0.5,
  /** Parks and cemeteries. */
  park: 6000,
  rabbits: 0.45,
  dogs: 0.7,
};

const HORSES = /\b(reit|pferde|gestüt|ponyhof|fohlen)/i;
const DOGS = /\b(hunde|boxerklub)/i;
const CARRIAGEWAY = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|busway)(_link)?$/;

/** An enclosure somebody set by hand (`content/animals.json` of the region). */
export interface Site {
  id: string;
  name: string;
  herd: Readonly<Record<Species, number>>;
  ring: number[];
}

export const outdoors = (s: Species, month: number): boolean => {
  const m = MONTHS[s];
  return !m || (month >= m[0] && month <= m[1]);
};
const several = (herd: Readonly<Record<Species, number>>, month: number): Species[] => Object.entries(herd).flatMap(([s, n]) => (outdoors(s, month) ? Array<Species>(n).fill(s) : []));

type Shape = AreaShape & { sport?: string };
type Away = (x: number, z: number) => boolean;

/** Is a point clear of roads, paths and rails? `paths` false: dogs may walk on them. */
export function clearOf(tile: Pick<TileData, 'roads' | 'rails'>): (x: number, z: number, paths: boolean) => boolean {
  const roads = new RoadIndex(tile.roads.filter((r) => CARRIAGEWAY.test(r.class)));
  const paths = new RoadIndex(tile.roads.filter((r) => !CARRIAGEWAY.test(r.class)));
  const rails = (tile.rails ?? []).filter((r) => !(r as { tunnel?: true }).tunnel);
  const byRail: Away = (x, z) => rails.some(({ line }) => {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const s = { ax: line[i]!, az: line[i + 1]!, bx: line[i + 2]!, bz: line[i + 3]! };
      const t = placeOn(s, x, z);
      if (Math.hypot(s.ax + (s.bx - s.ax) * t - x, s.az + (s.bz - s.az) * t - z) < PLACES.rail) return true;
    }
    return false;
  });
  return (x, z, avoid) => roads.clearance(x, z, 24) > PLACES.road && !(avoid && paths.clearance(x, z, 12) <= PLACES.path) && !byRail(x, z);
}

const boxOf = (ring: readonly number[]): Pen['box'] => {
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let i = 0; i < ring.length; i += 2) {
    b.x0 = Math.min(b.x0, ring[i]!);
    b.x1 = Math.max(b.x1, ring[i]!);
    b.z0 = Math.min(b.z0, ring[i + 1]!);
    b.z1 = Math.max(b.z1, ring[i + 1]!);
  }
  return b;
};
const sizeOf = (ring: readonly number[]): number => {
  let n = 0;
  for (let i = 0, a = ring.length - 2; i < ring.length; a = i, i += 2) n += ring[a]! * ring[i + 1]! - ring[i]! * ring[a + 1]!;
  return Math.abs(n / 2);
};

interface Wish {
  herd: Species[];
  /** Metres round the middle in which they stay. */
  range: number;
  /** Metres to the edge of the area. */
  edge: number;
  /** They keep together and graze (a meadow); else each goes its own way. */
  pasture?: boolean;
  /** Sand and paving will do as well: riding grounds, farmyards. */
  yard?: boolean;
  dogs?: boolean;
}

/** What an area is good for; null = nobody lives there. */
export function wishFor(a: Shape, luck: () => number, month: number): Wish | null {
  const size = a.area ?? sizeOf(a.rings[0]!);
  const name = a.name ?? '';
  const l = luck();
  const m = luck();
  const some = (from: number, to: number): number => from + Math.floor(m * (to - from + 1));
  const wish = (herd: Readonly<Record<Species, number>>, o: Omit<Wish, 'herd'>): Wish | null => {
    const all = several(herd, month);
    return all.length ? { herd: all, ...o } : null;
  };
  if (DOGS.test(name) && size > 400) return wish({ shepherd: 1, labrador: 1, collie: 1, russell: 1 }, { range: 26, edge: 1, dogs: true });
  if (a.sport === 'equestrian' || (HORSES.test(name) && /^(farmyard|meadow|farmland|park)$/.test(a.kind))) {
    if (size < 300) return null;
    return wish({ horse: Math.min(5, Math.max(1, Math.floor(size / (a.kind === 'pitch' ? 450 : 900)))) }, { range: 45, edge: 1, yard: a.kind === 'pitch' || a.kind === 'farmyard' });
  }
  switch (a.kind) {
    case 'farmyard': {
      if (size < 600) return null;
      const more: Record<Species, number> = l < 0.2 ? { goose: some(3, 5) } : l < 0.35 ? { duck: some(3, 5) } : l < 0.47 ? { goat: 3, billy: 1 } : l < 0.57 ? { pygmy: some(3, 5) } : l < 0.66 ? { turkey: 2 } : l < 0.75 ? { heath: some(4, 6) } : l < 0.8 ? { blacknose: 3 } : {};
      return wish({ hen: some(4, 6), rooster: 1, ...more }, { range: 22, edge: 0.6, yard: true });
    }
    case 'meadow':
      if (size >= PLACES.herd && l < PLACES.cattle) return wish({ cow: some(6, 11) }, { range: 45, edge: 2.2, pasture: true });
      if (size >= PLACES.herd && l < PLACES.sheep) return wish({ sheep: some(10, 18) }, { range: 34, edge: 1.4, pasture: true });
      if (size >= PLACES.horses && l > PLACES.sheep && l < PLACES.mares) return wish({ horse: some(2, 4) }, { range: 40, edge: 2, pasture: true });
      return size >= 3000 && l > 0.9 ? wish({ rabbit: some(3, 5) }, { range: 22, edge: 1 }) : null;
    case 'forest':
      return size >= PLACES.wood && l < PLACES.deer ? wish({ doe: some(2, 4), buck: 1 }, { range: 40, edge: 2, pasture: true }) : null;
    case 'park':
    case 'cemetery':
      if (size < PLACES.park) return null;
      if (l < PLACES.rabbits) return wish({ rabbit: some(3, 5) }, { range: 22, edge: 1 });
      return a.kind === 'park' && l < PLACES.dogs ? { herd: Array.from({ length: some(1, 2) }, () => 'dog'), range: 24, edge: 1, dogs: true } : null;
    default:
      return null;
  }
}

/** A point of the area with room round it, or null. */
function middle(rings: number[][], box: Pen['box'], luck: () => number, edge: number, free: Away): [number, number] | null {
  let best: { at: [number, number]; room: number } | null = null;
  for (let i = 0; i < 40; i++) {
    const [x, z] = [box.x0 + luck() * (box.x1 - box.x0), box.z0 + luck() * (box.z1 - box.z0)];
    if (!insideRing(rings[0]!, x, z) || rings.slice(1).some((r) => insideRing(r, x, z)) || !free(x, z)) continue;
    const room = Math.min(12, toRings(rings, x, z));
    if (room > edge && (!best || room > best.room)) best = { at: [x, z], room };
  }
  return best?.at ?? null;
}

/** Everybody who lives in a tile this month. `breed`: which dog for a number 0 … 1. */
export function pensOf(tile: Pick<TileData, 'roads' | 'rails' | 'areas'> & Partial<Pick<TileData, 'water' | 'buildings'>>, month: number, sites: readonly Site[], breed: (luck: number) => Species): Pen[] {
  const pens: Pen[] = [];
  let clear: ReturnType<typeof clearOf> | null = null;
  // the middle of a place is neither in a pond nor in a house
  const taken = [...(tile.water ?? []).flatMap((w) => (w.rings?.[0] ? [w.rings[0]] : [])), ...(tile.buildings ?? []).map((b) => b.ring)].map((ring) => ({ ring, box: boxOf(ring) }));
  const inTheWay = (x: number, z: number): boolean => taken.some(({ ring, box: b }) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && insideRing(ring, x, z));
  const add = (key: string, rings: number[][], w: Wish, luck: () => number): void => {
    const away = (clear ??= clearOf(tile));
    const whole = boxOf(rings[0]!);
    const at = middle(rings, whole, luck, w.edge, (x, z) => away(x, z, !w.dogs) && !inTheWay(x, z));
    if (!at) return;
    const [x, z] = at;
    const box = { x0: Math.max(whole.x0, x - w.range), x1: Math.min(whole.x1, x + w.range), z0: Math.max(whole.z0, z - w.range), z1: Math.min(whole.z1, z + w.range) };
    // an area cut at the edge of a tile ends exactly on it, and the next tile may not exist: its corner would never be ready
    if (box.x0 % 500 === 0) box.x0 += 0.5;
    if (box.x1 % 500 === 0) box.x1 -= 0.5;
    if (box.z0 % 500 === 0) box.z0 += 0.5;
    if (box.z1 % 500 === 0) box.z1 -= 0.5;
    pens.push({
      key, kind: w.yard ? 'riding' : 'field', rings, box, x, z, grass: true, caged: null, mapped: null,
      herd: w.herd.map((s) => (s === 'dog' ? breed(luck()) : s)),
      free: (px, pz) => Math.hypot(px - x, pz - z) < w.range && away(px, pz, !w.dogs),
      ...(w.pasture ? { pasture: { species: w.herd[0]!, range: w.range, spread: w.herd[0] === 'cow' ? 15 : 9, near: 190, edge: w.edge, many: w.herd.length } } : {}),
    });
  };
  const named = sites.map((s) => s.ring);
  for (const a of tile.areas ?? []) {
    if (!a.rings[0] || a.rings[0].length < 6) continue;
    const luck = seeded(hash(`animals ${a.id} ${Math.round(a.rings[0][0]!)} ${Math.round(a.rings[0][1]!)}`));
    const w = wishFor(a, luck, month);
    if (!w) continue;
    const inSite = named.some((r) => insideRing(r, a.rings[0]![0]!, a.rings[0]![1]!));
    if (!inSite) add(`${a.id} ${Math.round(a.rings[0][0]!)},${Math.round(a.rings[0][1]!)}`, a.rings, w, luck);
  }
  for (const s of sites) {
    const herd = several(s.herd, month);
    if (herd.length) add(`site ${s.id}`, [s.ring], { herd, range: 60, edge: 1.5, pasture: true }, seeded(hash(s.id)));
  }
  return pens;
}

/** Water that birds live on: no swimming pools, sewage works or fountains. */
export function birdWater(w: { water?: string; tunnel?: true; rings?: number[][] }): 'river' | 'harbour' | 'lake' | 'pond' | null {
  if (!w.rings?.[0] || w.tunnel) return null;
  if (w.water === 'river' || w.water === 'canal') return 'river';
  if (w.water === 'harbour') return 'harbour';
  if (w.water === 'lake' || w.water === 'reservoir' || w.water === 'oxbow') return 'lake';
  if (w.water === 'pond' || w.water === 'moat') return 'pond';
  return w.water === undefined && sizeOf(w.rings[0]) > 1500 ? 'pond' : null; // small ones without a name for their kind are mostly swimming pools
}

export interface Sky { day: number; dusk: boolean }
/** How light it is for animals (0 night … 1 day), and whether it is dawn or dusk. */
export function skyAt(hour: number, month: number): Sky {
  const s = Math.cos(((month - 6.7) / 12) * 2 * Math.PI); // 1 in summer, -1 in winter
  const rise = 6.9 - 1.6 * s;
  const set = 19 + 2.8 * s;
  const ramp = (h: number): number => Math.min(1, Math.max(0, h));
  return { day: Math.min(ramp((hour - rise + 0.7) / 1.4), ramp((set + 0.7 - hour) / 1.4)), dusk: Math.abs(hour - rise) < 1.6 || Math.abs(hour - set) < 1.8 };
}

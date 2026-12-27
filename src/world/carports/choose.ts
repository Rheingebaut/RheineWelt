// Which roofs on posts of the building data are carports, which way a car drives in, and which kind stands there. Pure.
// Everything is decided from the map data round the place, never from what was placed before: the same carport on every
// visit, whichever tile is planned first.
import { CAR_ROAD, type SiteTile } from '../dressing/site';
import { hash } from '../dressing/geometry';
import { RingIndex, RoadIndex } from '../lines';

export const KINDS = ['timber', 'gable', 'steel', 'arch', 'concrete', 'green'] as const;
export type CarportKind = (typeof KINDS)[number];

/** One carport. Its own axes: x across the way in, −z out of the opening (as for every model), y up. */
export interface Carport {
  id: string;
  /** The tile whose list of buildings it is in: that one draws it. */
  tile: string;
  ring: number[];
  x: number;
  z: number;
  /** Heading, as for models. */
  rotation: number;
  /** Metres across the opening and from the opening to the back, outer edges of the roof. */
  width: number;
  depth: number;
  kind: CarportKind;
  /** Another building stands against this side: no roof edge beyond it, no wall of its own. */
  left: boolean;
  right: boolean;
  back: boolean;
  /** Against a house with no way in for a car: the roof over a terrace. Light forms only, and no car. */
  terrace: boolean;
  /** 0 … 1, for everything in it that is left to chance. */
  seed: number;
  /** 0 = new, 1 = neglected. A parameter of its own, so that a story can change it. */
  wear: number;
}

/** Functions of the state's building data that are roofs on posts. */
const CANOPY = /^51009_161[01]$/;
/** Metres. Narrower or shorter: a porch, a bin shelter; larger, higher or not a rectangle: a petrol station, a loading bay. */
export const LIMITS = { width: [2.3, 7.6], depth: [3.9, 11.5], height: [1.8, 4.3], fill: 0.84 } as const;
/** Metres within which two carports are seen together and are of different kinds. */
export const NEIGHBOURS = 30;

type Building = { id?: string; fn?: string; h?: number; ring: number[]; wall?: number[] };
interface Spot {
  b: Building;
  tile: string;
  x: number;
  z: number;
  /** Unit vector along the first side, and the lengths of both. */
  ux: number;
  uz: number;
  a: number;
  c: number;
}

/** The smallest rectangle round an outline, and how much of it the outline fills. */
export function rectangle(ring: readonly number[]): { x: number; z: number; ux: number; uz: number; a: number; c: number; fill: number } | null {
  let best: { x: number; z: number; ux: number; uz: number; a: number; c: number; area: number } | null = null;
  let twice = 0;
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[(i + 2) % n]!, ring[(i + 3) % n]!];
    twice += ax * bz - bx * az;
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.3) continue;
    const [ux, uz] = [(bx - ax) / l, (bz - az) / l];
    let [s0, s1, t0, t1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let j = 0; j < n; j += 2) {
      const [s, t] = [ring[j]! * ux + ring[j + 1]! * uz, -ring[j]! * uz + ring[j + 1]! * ux];
      [s0, s1, t0, t1] = [Math.min(s0, s), Math.max(s1, s), Math.min(t0, t), Math.max(t1, t)];
    }
    const [a, c, s, t] = [s1 - s0, t1 - t0, (s0 + s1) / 2, (t0 + t1) / 2];
    if (!best || a * c < best.area - 1e-6) best = { x: s * ux - t * uz, z: s * uz + t * ux, ux, uz, a, c, area: a * c };
  }
  return best && best.area > 0 ? { ...best, fill: Math.abs(twice) / 2 / best.area } : null;
}

const within = (v: number, [low, high]: readonly [number, number]): boolean => v >= low && v <= high;

/** Is this outline a carport? */
export function isCarport(b: Building): boolean {
  if (!CANOPY.test(b.fn ?? '') || !within(b.h ?? 0, LIMITS.height)) return false;
  const q = rectangle(b.ring);
  return !!q && q.fill >= LIMITS.fill && within(Math.min(q.a, q.c), LIMITS.width) && within(Math.max(q.a, q.c), LIMITS.depth);
}

/** What the house beside it says about its age and taste. */
type Taste = 'brick' | 'render' | 'flats';
/** How often a kind stands beside such a house. */
const LIKELY: Record<Taste, Record<CarportKind, number>> = {
  brick: { timber: 4, gable: 4, steel: 1, arch: 4, concrete: 1.5, green: 2 },
  render: { timber: 4, gable: 3.5, steel: 2.5, arch: 1.5, concrete: 2, green: 3 },
  flats: { timber: 2, gable: 0.5, steel: 4, arch: 1, concrete: 5, green: 1.5 },
};

/** Can this kind stand here without being stretched, and without a wall where it needs an open side? */
export function fits(kind: CarportKind, c: Pick<Carport, 'width' | 'depth' | 'left' | 'right'>): boolean {
  switch (kind) {
    case 'arch': return c.width <= 3.9 && c.depth <= 8;
    case 'gable': return c.width >= 3 && c.depth >= 4.4 && !(c.left && c.right);
    case 'concrete': return c.width >= 2.7 && c.width <= 6.6;
    case 'green': return c.width >= 2.7;
    default: return true;
  }
}

/** All carports in the tiles; `not` = outlines that are something else (bus shelters). */
export function chooseCarports(tiles: readonly Pick<SiteTile, 'id' | 'buildings' | 'roads'>[], not: ReadonlySet<readonly number[]> = new Set()): Carport[] {
  const all = tiles.flatMap((t) => (t.buildings as Building[]).map((b) => ({ b, tile: t.id })));
  const spots: Spot[] = [];
  for (const { b, tile } of all) {
    if (not.has(b.ring) || !isCarport(b)) continue;
    spots.push({ b, tile, ...rectangle(b.ring)! });
  }
  if (!spots.length) return [];
  const solid = all.filter(({ b }) => !CANOPY.test(b.fn ?? ''));
  const houses = new RingIndex(solid.map(({ b }) => b.ring));
  const roads = new RoadIndex(tiles.flatMap((t) => t.roads).filter((r) => CAR_ROAD.test(r.class) && !r.bridge));
  const tall = new RingIndex(solid.filter(({ b }) => (b.h ?? 0) > 4).map(({ b }) => b.ring));
  const homes = solid.filter(({ b }) => (b.h ?? 0) > 4).map(({ b }) => ({ b, x: mean(b.ring, 0), z: mean(b.ring, 1) }));

  const rough = spots.map((s) => {
    const p = place(s, houses, roads);
    const [mx, mz] = [Math.round(s.x * 2), Math.round(s.z * 2)];
    return { ...p, id: `carport:${mx}_${mz}`, tile: s.tile, ring: s.b.ring, x: s.x, z: s.z, seed: hash(mx, mz), wear: hash(mz + 0.5, mx) ** 1.4, taste: tasteAt(s, homes), terrace: atHouse(p, s, tall) && !driveIn(p, s, houses, roads) };
  });
  // the one with the higher number chooses first; the others look at those round them that chose before
  const kinds = new Map<string, CarportKind>();
  for (const c of [...rough].sort((a, b) => b.seed - a.seed || (a.id < b.id ? -1 : 1))) {
    const taken = new Set(rough.filter((o) => o !== c && kinds.has(o.id) && Math.hypot(o.x - c.x, o.z - c.z) < NEIGHBOURS).map((o) => kinds.get(o.id)!));
    // weighted draw: the smallest of −ln(r) / weight wins, so taking one away does not mix up the rest
    const order = KINDS.filter((k) => fits(k, c) && (!c.terrace || k === 'timber' || k === 'steel'))
      .map((k) => ({ k, at: -Math.log(1e-6 + hash(c.seed * 97 + KINDS.indexOf(k) * 13.7, 3)) / LIKELY[c.taste][k] }))
      .sort((a, b) => a.at - b.at);
    kinds.set(c.id, (order.find((o) => !taken.has(o.k)) ?? order[0]!).k);
  }
  return rough.map(({ taste: _, ...c }) => ({ ...c, kind: kinds.get(c.id)! }));
}

type Laid = Pick<Carport, 'rotation' | 'width' | 'depth'>;

/** Metres of a way in that is still a drive, and the width of the squares it is looked for in. */
const DRIVE = 30;
const STEP = 1.5;

/** A way from the opening to a street or yard road, round the buildings. */
function driveIn(c: Laid, s: Spot, houses: RingIndex, ways: RoadIndex): boolean {
  const out = c.depth / 2 + 1.2;
  const [x0, z0] = [s.x - Math.sin(c.rotation) * out, s.z - Math.cos(c.rotation) * out];
  if (!ways.nearest(x0, z0, DRIVE)) return false;
  const n = Math.ceil(DRIVE / STEP);
  const seen = new Set<number>([0]);
  let edge: [number, number][] = [[0, 0]];
  for (let way = 0; way < n && edge.length; way++) {
    const next: [number, number][] = [];
    for (const [i, j] of edge) {
      const [x, z] = [x0 + i * STEP, z0 + j * STEP];
      if (ways.nearest(x, z, 4)) return true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const key = (i + di) * 1000 + j + dj;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!houses.has(x + di * STEP, z + dj * STEP)) next.push([i + di, j + dj]);
      }
    }
    edge = next;
  }
  return false;
}

/** A house, not only a garage, stands against one of its sides. */
function atHouse(c: Laid, s: Spot, tall: RingIndex): boolean {
  const [cos, sin] = [Math.cos(c.rotation), Math.sin(c.rotation)];
  const [w, d] = [c.width / 2 + 0.6, c.depth / 2 + 0.6];
  return ([[w, 0], [-w, 0], [0, d]] as const).some(([a, b]) => tall.has(s.x + cos * a + sin * b, s.z - sin * a + cos * b));
}

/** Outlines of the roofs on posts that are not among `rings`: they stay as the houses drew them. */
export function otherCanopies(buildings: readonly { fn?: string; ring: number[] }[], rings: readonly number[][]): number[][] {
  const name = (r: readonly number[]): string => r.slice(0, 6).join();
  const mine = new Set(rings.map(name));
  return buildings.filter((b) => CANOPY.test(b.fn ?? '') && !mine.has(name(b.ring))).map((b) => b.ring);
}

const mean = (ring: readonly number[], k: 0 | 1): number => ring.reduce((s, v, i) => (i % 2 === k ? s + v : s), 0) / (ring.length / 2);

function tasteAt(s: Spot, homes: { b: Building; x: number; z: number }[]): Taste {
  let [best, least] = [null as Building | null, 40];
  for (const h of homes) {
    const d = Math.hypot(h.x - s.x, h.z - s.z);
    if (d < least) [best, least] = [h.b, d];
  }
  if (!best) return 'render';
  if ((best.h ?? 0) > 11.5) return 'flats';
  const [r, , b] = best.wall ?? [1, 1, 1];
  return r! - b! > 0.13 && r! < 0.72 ? 'brick' : 'render';
}

/** Which side a car comes in by: open, long enough, and with the shortest way to a road. */
function place(s: Spot, houses: RingIndex, roads: RoadIndex): Pick<Carport, 'rotation' | 'width' | 'depth' | 'left' | 'right' | 'back'> {
  const sides = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).map(([i, j]) => {
    const [nx, nz] = [s.ux * i - s.uz * j, s.uz * i + s.ux * j];
    const [half, width, depth] = i ? [s.a / 2, s.c, s.a] : [s.c / 2, s.a, s.c];
    /** Share of the side that has a building `out` metres outside it. */
    const behind = (out: number): number => {
      let n = 0;
      for (let k = 0; k < 9; k++) {
        const t = ((k + 0.5) / 9 - 0.5) * (width - 0.3);
        if (houses.has(s.x + nx * (half + out) - nz * t, s.z + nz * (half + out) + nx * t)) n++;
      }
      return n / 9;
    };
    const blocked = behind(0.45);
    let cost = roads.nearest(s.x + nx * (half + 3), s.z + nz * (half + 3), 60)?.distance ?? 60;
    cost += 60 * blocked + 40 * Math.max(behind(1.5), behind(3), behind(4.5));
    if (!within(width, LIMITS.width) || width < 2.3) cost += 200;
    if (!within(depth, LIMITS.depth)) cost += 200;
    // a car stands along the longer side, when there is a clear one
    cost += 7 * Math.max(0, width / depth - 1);
    return { nx, nz, width, depth, blocked, cost };
  });
  const open = sides.reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a));
  const i = sides.indexOf(open);
  const shut = (k: number): boolean => sides[(i + k) % 4]!.blocked > 0.5;
  // front looks along (nx, nz); of the model's +x that is the left hand side turned
  const rotation = Math.atan2(-open.nx, -open.nz);
  const [rx, rz] = [Math.cos(rotation), -Math.sin(rotation)];
  const right = sides.findIndex((q) => q.nx * rx + q.nz * rz > 0.9);
  return { rotation, width: open.width, depth: open.depth, back: shut(2), right: sides[right]!.blocked > 0.5, left: sides[(right + 2) % 4]!.blocked > 0.5 };
}

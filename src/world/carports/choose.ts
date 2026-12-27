// Which roofs on posts of the building data are carports, which way a car drives in, and which kind stands there. Pure.
// Everything is decided from the map data round the place, never from what was placed before: the same carport on every
// visit, whichever tile is planned first.
import { hash } from '../dressing/geometry';
import type { Area } from '../dressing/site';
import type { SurfaceMap } from '../dressing/surface-map';
import { Surroundings, type GroundTile } from './ground';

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
  /** Against a house with no way in for a car: the roof over a terrace. The house is at its left (−x), the garden at its right. */
  terrace: boolean;
  /** A house, not a garage, at the left or right: no roof may shed its rain that way. */
  wet: boolean;
  /** A car gets here. */
  reached: boolean;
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
/** Metres round the tile that is asked for in which others are looked at: what a neighbour has, and his neighbour. */
const ROUND = 3 * NEIGHBOURS;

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
  brick: { timber: 4, gable: 6, steel: 1, arch: 6, concrete: 1.5, green: 3 },
  render: { timber: 4, gable: 8, steel: 2.5, arch: 5, concrete: 2.5, green: 4 },
  flats: { timber: 2, gable: 0.5, steel: 4, arch: 1, concrete: 5, green: 1.5 },
};

/** Can this kind stand here without being stretched, and without a wall where it needs an open side? */
export function fits(kind: CarportKind, c: Pick<Carport, 'width' | 'depth' | 'left' | 'right' | 'wet'>): boolean {
  switch (kind) {
    // both shed their rain to the left and the right
    case 'arch': return c.width <= 3.9 && c.depth <= 8 && !c.wet;
    case 'gable': return c.width >= 3 && c.depth >= 4.4 && !c.wet && !(c.left && c.right);
    case 'concrete': return c.width >= 2.7 && c.width <= 6.6;
    case 'green': return c.width >= 2.7;
    default: return true;
  }
}

/** All carports in the tiles; `not` = outlines that are something else (bus shelters). */
export function chooseCarports(tiles: readonly (GroundTile & { id: string })[], not: ReadonlySet<readonly number[]> = new Set(), hedges: readonly { line: number[] }[] = [], surface: SurfaceMap | null = null, own: Area | null = null): Carport[] {
  const all = tiles.flatMap((t) => (t.buildings as readonly Building[]).map((b) => ({ b, tile: t.id })));
  const spots: Spot[] = [];
  for (const { b, tile } of all) {
    if (not.has(b.ring) || !isCarport(b)) continue;
    const [x, z] = [mean(b.ring, 0), mean(b.ring, 1)];
    if (own && (x < own.x0 - ROUND || x > own.x1 + ROUND || z < own.z0 - ROUND || z > own.z1 + ROUND)) continue;
    spots.push({ b, tile, ...rectangle(b.ring)! });
  }
  if (!spots.length) return [];
  const solid = all.filter(({ b }) => !CANOPY.test(b.fn ?? ''));
  const round = new Surroundings(tiles, CANOPY, hedges, surface);
  const homes = solid.filter(({ b }) => (b.h ?? 0) > 4).map(({ b }) => ({ b, x: mean(b.ring, 0), z: mean(b.ring, 1) }));

  const rough = spots.map((s) => {
    const [mx, mz] = [Math.round(s.x * 2), Math.round(s.z * 2)];
    return { ...set(toWall(s, round), round), id: `carport:${mx}_${mz}`, tile: s.tile, ring: s.b.ring, seed: hash(mx, mz), wear: hash(mz + 0.5, mx) ** 1.4, taste: tasteAt(s, homes) };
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

type Laid = Omit<Spot, 'b' | 'tile'>;

/** Metres from a wall within which a carport was meant to stand against it. */
const AT_WALL = 0.9;

/**
 * As a builder sets it: parallel to the longest wall beside it, whatever the map's outline says, and up against the
 * walls round it, neither short of them nor inside.
 */
function toWall(s: Spot, round: Surroundings): Laid {
  let [most, turn] = [1.2, 0];
  const axis = Math.atan2(s.uz, s.ux);
  for (const w of round.walls) {
    const l = Math.hypot(w.bx - w.ax, w.bz - w.az);
    if (l < 1 || Math.hypot((w.ax + w.bx) / 2 - s.x, (w.az + w.bz) / 2 - s.z) > l / 2 + 10) continue;
    let beside = 0;
    const n = Math.ceil(l * 4);
    for (let k = 0; k < n; k++) {
      const [x, z] = [w.ax + ((w.bx - w.ax) * (k + 0.5)) / n - s.x, w.az + ((w.bz - w.az) * (k + 0.5)) / n - s.z];
      const out = Math.max(Math.abs(x * s.ux + z * s.uz) - s.a / 2, Math.abs(-x * s.uz + z * s.ux) - s.c / 2);
      if (Math.abs(out) < AT_WALL) beside += l / n;
    }
    if (beside <= most) continue;
    const off = Math.atan2(w.bz - w.az, w.bx - w.ax) - axis;
    most = beside;
    turn = off - Math.round(off / (Math.PI / 2)) * (Math.PI / 2);
  }
  const [ux, uz] = [Math.cos(axis + turn), Math.sin(axis + turn)];
  // each side goes out or in to the wall it is meant to stand against
  const reach: [number, number, number, number] = [s.a / 2, s.c / 2, s.a / 2, s.c / 2];
  for (const [k, [i, j]] of SIDES.entries()) {
    const [nx, nz] = [ux * i - uz * j, uz * i + ux * j];
    const [half, across] = i ? [s.a / 2, s.c] : [s.c / 2, s.a];
    const gaps: number[] = [];
    for (let q = 0; q < 9; q++) {
      const t = ((q + 0.5) / 9 - 0.5) * across * 0.8;
      let out = -AT_WALL;
      while (out < AT_WALL && !round.houses.has(s.x + nx * (half + out) - nz * t, s.z + nz * (half + out) + nx * t)) out += 0.03;
      gaps.push(out);
    }
    gaps.sort((p, q) => p - q);
    if (gaps[4]! < AT_WALL) reach[k] = Math.max(0.8, half + Math.min(gaps[1]! + 0.1, gaps[4]!) - 0.02);
  }
  const [p, q] = [(reach[0] - reach[2]) / 2, (reach[1] - reach[3]) / 2];
  return { x: s.x + ux * p - uz * q, z: s.z + uz * p + ux * q, ux, uz, a: reach[0] + reach[2], c: reach[1] + reach[3] };
}

/** The four sides in the rectangle's own axes, one after the other round it. */
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
/** A longer way than this (a metre over grass counts more, ground.ts) is no drive. */
const DRIVE = 36;

/** Which side is open: the one a car comes to by the shortest way; over a terrace the one that looks at the garden. */
function set(s: Laid, round: Surroundings): Pick<Carport, 'x' | 'z' | 'rotation' | 'width' | 'depth' | 'left' | 'right' | 'back' | 'terrace' | 'wet' | 'reached'> {
  const [cos, sin] = [s.ux, s.uz];
  const drive = round.drives(s.x, s.z, (x, z) => Math.abs((x - s.x) * cos + (z - s.z) * sin) < s.a / 2 && Math.abs(-(x - s.x) * sin + (z - s.z) * cos) < s.c / 2);
  const sides = SIDES.map(([i, j]) => {
    const [nx, nz] = [s.ux * i - s.uz * j, s.uz * i + s.ux * j];
    const [half, width, depth] = i ? [s.a / 2, s.c, s.a] : [s.c / 2, s.a, s.c];
    /** Share of the side that has something `out` metres outside it. */
    const share = (out: number, what: (x: number, z: number) => boolean): number => {
      let n = 0;
      for (let k = 0; k < 9; k++) {
        const t = ((k + 0.5) / 9 - 0.5) * (width - 0.3);
        if (what(s.x + nx * (half + out) - nz * t, s.z + nz * (half + out) + nx * t)) n++;
      }
      return n / 9;
    };
    const house = (x: number, z: number): boolean => round.houses.has(x, z);
    const fence = (x: number, z: number): boolean => round.fenced(x, z, 0.35);
    const wall = Math.max(share(0.45, house), share(1.5, house), share(3, house));
    const shut = Math.max(wall, ...[0.4, 1, 1.7, 2.4, 3].map((o) => share(o, fence)));
    const way = (out: number): number => drive(s.x + nx * (half + out), s.z + nz * (half + out));
    // straight in is better than round a corner
    const metres = Math.min(way(1.5), way(2.5));
    let cost = Math.min(metres, 80) + (way(5) < metres ? 0 : 4) + 90 * shut;
    if (!within(width, LIMITS.width)) cost += 200;
    if (!within(depth, LIMITS.depth)) cost += 200;
    // a car stands along the longer side, and all of it under the roof
    cost += 7 * Math.max(0, width / depth - 1) + 25 * Math.max(0, 4.6 - depth);
    return { nx, nz, width, depth, touch: share(0.45, house), tall: share(0.6, (x, z) => round.tall.has(x, z)), shut, metres, cost };
  });
  const at = { x: s.x, z: s.z };
  const best = sides.reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a));
  const reached = best.metres <= DRIVE && best.shut < 0.5;
  const home = sides.reduce((a, b) => (b.tall * b.width > a.tall * a.width + 1e-9 ? b : a));
  if (!reached && home.tall > 0.3) {
    // the garden is opposite the house; beside another wall it is the next free side
    const h = sides.indexOf(home);
    const garden = [2, 1, 3].map((k) => sides[(h + k) % 4]!).find((o) => o.touch < 0.5) ?? sides[(h + 2) % 4]!;
    const g = sides.indexOf(garden);
    // the model's +x looks at the garden: the roof falls that way
    const rotation = Math.atan2(-garden.nz, garden.nx);
    const [bx, bz] = [Math.sin(rotation), Math.cos(rotation)];
    const back = sides.find((o) => o.nx * bx + o.nz * bz > 0.9)!;
    return { ...at, rotation, width: garden.depth, depth: garden.width, left: sides[(g + 2) % 4]!.touch > 0.5, right: false, back: back.touch > 0.5, terrace: true, wet: true, reached: false };
  }
  // front looks along (nx, nz); of the model's +x that is the left hand side turned
  const rotation = Math.atan2(-best.nx, -best.nz);
  const [rx, rz] = [Math.cos(rotation), -Math.sin(rotation)];
  const right = sides.findIndex((q) => q.nx * rx + q.nz * rz > 0.9);
  return { ...at, rotation, width: best.width, depth: best.depth, back: sides[(sides.indexOf(best) + 2) % 4]!.touch > 0.5, right: sides[right]!.touch > 0.5, left: sides[(right + 2) % 4]!.touch > 0.5, terrace: false, wet: Math.max(sides[right]!.tall, sides[(right + 2) % 4]!.tall) > 0.3, reached };
}

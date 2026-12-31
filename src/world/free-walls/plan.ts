// Which "buildings" of the survey are walls, and how each is built (switch `freeWalls`). The survey has free-standing walls among
// the buildings, with a function of their own; the world's files draw them as blank grey slabs. By rule: a wall takes plaster and
// colour of the house it joins, else what was measured of it; a height that is only the survey's default is taken for a garden
// wall's; what rings a fountain is the rim of its basin. Pure maths, no three.js.
import type { GroundAt } from '../../core/types';

export interface WallBuilding { id: string; fn?: string; h?: number; ring: readonly number[]; wall?: readonly number[]; wallFrom?: string; roof?: readonly number[]; source?: string }
type Rgb = readonly [number, number, number];
export interface GateLook { plaster: Rgb; stone: Rgb; foot: Rgb; gate: boolean }
export interface FreeWall {
  id: string;
  /** Outline, with the clock seen from above (x east, z south); metres. */
  ring: number[];
  sort: 'rim' | 'garden' | 'gate';
  look: 'render' | 'brick' | 'concrete';
  /** sRGB */
  colour: Rgb;
  stone: Rgb;
  foot: Rgb;
  /** Lowest ground at it, and the top of all. */
  low: number;
  top: number;
  /** Its end away from the house it joins: there the piers of a gate stand. */
  free?: readonly [number, number];
}

/** The survey's function "wall" (as against roof on posts, steps ...). */
const WALL = '51009_1700';
/** What the survey writes when nothing was measured. */
const DEFAULT = 3;
const GARDEN = 1.9;
const RIM = 0.45;
/** No thicker than this: what is thicker is something one can be in. */
const THICK = 1.2;
/** A house no farther from a wall than this is the one it joins. */
const JOIN = 0.8;
const STONE: Rgb = [0.62, 0.6, 0.55];

const area = (r: readonly number[]): number => {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j]! * r[i + 1]! - r[i]! * r[j + 1]!;
  return a / 2;
};
const around = (r: readonly number[]): number => {
  let l = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) l += Math.hypot(r[i]! - r[j]!, r[i + 1]! - r[j + 1]!);
  return l;
};
/** Mean thickness of a long thin outline. */
export const thickness = (r: readonly number[]): number => (2 * Math.abs(area(r))) / Math.max(1e-6, around(r));

const toLine = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
/** Metres from a point to an outline, 0 inside. */
export function toRing(r: readonly number[], x: number, z: number): number {
  let d = Infinity;
  let within = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const [ax, az, bx, bz] = [r[j]!, r[j + 1]!, r[i]!, r[i + 1]!];
    d = Math.min(d, toLine(x, z, ax, az, bx, bz));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
  }
  return within ? 0 : d;
}
/** The same as `toRing(r, x, z) < by`, without measuring the sides that are clearly farther. */
export function atRing(r: readonly number[], x: number, z: number, by: number): boolean {
  const m = by + 0.01; // rounding must not decide
  let within = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ax = r[j]!;
    const az = r[j + 1]!;
    const bx = r[i]!;
    const bz = r[i + 1]!;
    if (!((ax > x + m && bx > x + m) || (ax < x - m && bx < x - m) || (az > z + m && bz > z + m) || (az < z - m && bz < z - m)) && toLine(x, z, ax, az, bx, bz) < by) return true;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
  }
  return within && by > 0;
}
/** Are two outlines nearer to each other than `by`, corner to side? */
const beside = (a: readonly number[], b: readonly number[], by: number): boolean => {
  for (let i = 0; i < a.length; i += 2) if (atRing(b, a[i]!, a[i + 1]!, by)) return true;
  for (let i = 0; i < b.length; i += 2) if (atRing(a, b[i]!, b[i + 1]!, by)) return true;
  return false;
};

type Box = readonly [x0: number, x1: number, z0: number, z1: number];
const boxOf = (r: readonly number[]): Box => {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < r.length; i += 2) {
    const x = r[i]!;
    const z = r[i + 1]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return [x0, x1, z0, z1];
};
/** Outlines whose boxes are farther from each other than `by` are so themselves: saves going round them corner by corner. */
const close = (a: Box, b: Box, by: number): boolean => a[0] < b[1] + by && a[1] > b[0] - by && a[2] < b[3] + by && a[3] > b[2] - by;

/** By its function alone: all that the short records in `far/` (far.ts, `slimMap`) can tell. */
export const maybeWall = (b: { fn?: string }): boolean => b.fn === WALL;
/** Needs the full record of data.json: only that one says what a landmark's model stands for. */
export const isWall = (b: WallBuilding): boolean => maybeWall(b) && b.source !== 'landmark' && b.wallFrom !== 'landmark';

/** Of the full records of a tile those that the walls are planned from: the walls, and the houses beside them. */
export function wallRecords(buildings: readonly WallBuilding[]): WallBuilding[] {
  const walls = buildings.filter(maybeWall).map((b) => boxOf(b.ring));
  return buildings.filter((b) => {
    if (maybeWall(b)) return true;
    const box = boxOf(b.ring);
    return walls.some((w) => close(box, w, JOIN));
  });
}

/** `buildings`: also those of the neighbouring tiles; `basins`: outlines of mapped fountains; `gone`: walls that something else stands for. */
export function planWalls(own: readonly WallBuilding[], buildings: readonly WallBuilding[], basins: readonly (readonly number[])[], looks: Readonly<Record<string, GateLook>>, gone: ReadonlySet<string>, groundAt: GroundAt): FreeWall[] {
  const out: FreeWall[] = [];
  const rims = basins.map((ring) => ({ ring, box: boxOf(ring) }));
  // thousands of houses, and few of them beside a wall: their boxes once, for the first wall that asks
  let houses: { h: WallBuilding; box: Box }[] | null = null;
  for (const b of own) {
    if (!isWall(b) || gone.has(b.id) || b.ring.length < 6) continue;
    const box = boxOf(b.ring);
    const rim = rims.some((r) => close(box, r.box, 1) && beside(b.ring, r.ring, 0.6));
    if (!rim && thickness(b.ring) > THICK) continue;
    let ring = [...b.ring];
    if (area(ring) < 0) ring = Array.from({ length: ring.length / 2 }, (_, i) => ring.slice(ring.length - 2 * i - 2, ring.length - 2 * i)).flat();
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < ring.length; i += 2) {
      const g = groundAt(ring[i]!, ring[i + 1]!);
      if (g === null) continue;
      [low, high] = [Math.min(low, g), Math.max(high, g)];
    }
    if (low === Infinity) continue;
    const base = { id: b.id, ring, low, stone: STONE, foot: STONE };
    if (rim) {
      out.push({ ...base, sort: 'rim', look: 'concrete', colour: STONE, top: high + RIM });
      continue;
    }
    houses ??= buildings.filter((h) => h.fn?.startsWith('31001') && (h.h ?? 0) > 3.2).map((h) => ({ h, box: boxOf(h.ring) }));
    // a metre, a little more than JOIN: rounding must not decide
    const house = houses.filter((o) => close(box, o.box, 1) && thickness(o.h.ring) > THICK && beside(ring, o.h.ring, JOIN)).map((o) => o.h).sort((p, q) => (q.h ?? 0) - (p.h ?? 0));
    const gate = house.map((h) => looks[h.id]).find(Boolean);
    const measured = b.h !== undefined && Math.abs(b.h - DEFAULT) > 0.05;
    // never as high as the eaves of the house it runs up to
    const limit = house.length ? low + 0.62 * house[0]!.h! : Infinity;
    const top = Math.max(high + 0.6, Math.min(limit, measured ? low + b.h! : high + GARDEN));
    if (gate) {
      const by = house.find((h) => looks[h.id])!.ring;
      let far = -1;
      let free: readonly [number, number] = [ring[0]!, ring[1]!];
      for (let i = 0; i < ring.length; i += 2) {
        const d = toRing(by, ring[i]!, ring[i + 1]!);
        if (d > far) [far, free] = [d, [ring[i]!, ring[i + 1]!]];
      }
      out.push({ ...base, sort: 'gate', look: 'render', colour: gate.plaster, stone: gate.stone, foot: gate.foot, top, free });
      continue;
    }
    const plain = house.find((h) => h.wall && h.wallFrom !== 'landmark');
    const colour = (plain?.wall ?? (b.wallFrom === 'measured' ? b.wall : undefined) ?? [0.66, 0.63, 0.57]) as Rgb;
    const red = colour[0] > colour[2] * 1.45 && colour[0] < 0.72;
    out.push({ ...base, sort: 'garden', look: red ? 'brick' : 'render', colour, top });
  }
  return out;
}

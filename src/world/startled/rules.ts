// Birds in the bushes: who frightens which bush, how many fly up, and of which kind. How they fly is in
// src/vendor/ruhrside/birds/flock.ts. No three.js here.
import type { KeepOut } from '../../core/types';
import type { BirdKind, Spot } from '../../vendor/ruhrside/birds/flock';

export type BirdSort = 'sparrow' | 'blackbird' | 'pigeon';

export const STARTLE = {
  /** Most birds at once, all flocks together. */
  most: 24,
  /** Bushes and hedge pieces within one square of this size (metres) have the same birds. */
  cell: 6,
  /** Share of the squares with birds in them: passed closely, and walked right through. */
  beside: 0.45,
  inside: 0.8,
  /** Metres from the leaves at which they fly up: before somebody walking, running, and before a car. */
  walk: 1.1,
  run: 2.2,
  car: 3.5,
  /** Slower than this (m/s) nobody frightens them. */
  slowest: 0.5,
  slowestCar: 3,
  /** Seconds between two flocks, and until birds are back in the same bush. */
  gap: 4,
  back: 200,
  /** Metres from the player at which a flock is given up. */
  far: 160,
};

/** Somebody or something that moves past. */
export interface Threat {
  x: number;
  /** Height of the feet or wheels. */
  y: number;
  z: number;
  /** m/s over ground. */
  speed: number;
  car: boolean;
}

/** Low enough and with leaves down to the ground: a shrub or a piece of hedge, not the crown of a tree. */
export function isBush(k: KeepOut): boolean {
  const foot = k.shape === 'cylinder' ? k.foot : k.y0;
  const high = k.y1 - foot;
  return high > 0.5 && high < 4 && k.y0 - foot < 0.8 && Number.isFinite(k.x + k.z + foot);
}

/** Metres to the outside of its leaves, seen from above; 0 inside. */
export function toLeaves(k: KeepOut, x: number, z: number): number {
  const [dx, dz] = [x - k.x, z - k.z];
  if (k.shape === 'cylinder') return Math.max(0, Math.hypot(dx, dz) - k.radius);
  const [c, s] = [Math.cos(k.rotation), Math.sin(k.rotation)];
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - k.hx), Math.max(0, Math.abs(dx * s + dz * c) - k.hz));
}

export const reachOf = (t: Threat): number => (t.car ? STARTLE.car : t.speed > 4.6 ? STARTLE.run : STARTLE.walk);

/** Always the same number 0..1 for the same square and question. */
function chance(cx: number, cz: number, salt: number): number {
  let h = Math.imul(cx, 374761393) ^ Math.imul(cz, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Flock {
  sort: BirdSort;
  count: number;
  bush: KeepOut;
}

export class Startle {
  private time = 0;
  private last = -Infinity;
  /** Squares whose birds are away, and since when. */
  private gone = new Map<string, number>();

  /** Time goes on. */
  step(dt: number): void {
    this.time += dt;
  }

  /** The flock this one frightens now, or null. `bushes`: the leaves near him. */
  frightens(t: Threat, bushes: readonly KeepOut[]): Flock | null {
    if (this.time - this.last < STARTLE.gap || !(t.speed > (t.car ? STARTLE.slowestCar : STARTLE.slowest))) return null;
    const reach = reachOf(t);
    let best: { bush: KeepOut; d: number } | null = null;
    for (const bush of bushes) {
      if (!isBush(bush)) continue;
      const foot = bush.shape === 'cylinder' ? bush.foot : bush.y0;
      if (Math.abs(foot - t.y) > 3) continue; // under a bridge, up on a roof
      const d = toLeaves(bush, t.x, t.z);
      if (d <= reach && (!best || d < best.d)) best = { bush, d };
    }
    if (!best) return null;
    const { bush, d } = best;
    const [cx, cz] = [Math.floor(bush.x / STARTLE.cell), Math.floor(bush.z / STARTLE.cell)];
    if (chance(cx, cz, 1) > (d === 0 ? STARTLE.inside : STARTLE.beside)) return null;
    const key = `${cx}_${cz}`;
    const since = this.gone.get(key);
    if (since !== undefined && this.time - since < STARTLE.back) return null;
    if (this.gone.size > 200) for (const [k, at] of this.gone) if (this.time - at >= STARTLE.back) this.gone.delete(k);
    this.gone.set(key, this.time);
    this.last = this.time;
    const kind = chance(cx, cz, 2);
    const sort: BirdSort = kind < 0.62 ? 'sparrow' : kind < 0.87 ? 'blackbird' : 'pigeon';
    const some = chance(cx, cz, 3);
    return { sort, bush, count: sort === 'sparrow' ? 4 + Math.floor(some * 6) : sort === 'blackbird' ? 1 + Math.floor(some * 2) : 2 + Math.floor(some * 3) };
  }
}

/** The pigeon is that of ruhrside.com; the two small ones are made after it, their looks are 7 and 8 there. */
export const KINDS: Readonly<Record<BirdSort, BirdKind>> = {
  sparrow: { size: 0.46, speed: 8.5, flap: 13, glide: 0.2, fear: 2.2, walk: 0.3, looks: [7] },
  blackbird: { size: 0.74, speed: 9, flap: 8.5, glide: 0.15, fear: 3, walk: 0.45, looks: [8] },
  pigeon: { size: 1, speed: 10, flap: 6.5, glide: 0.12, fear: 2.6, walk: 0.35, looks: [0, 0, 1, 1, 2, 3, 4] },
};

/** Where the birds of a flock sit in the leaves. */
export function placesIn(f: Flock, random: () => number = Math.random): Spot[] {
  const { bush } = f;
  const wide = bush.shape === 'cylinder' ? bush.radius : Math.min(bush.hx, 1);
  const low = bush.shape === 'cylinder' ? bush.foot : bush.y0;
  return Array.from({ length: f.count }, () => {
    const [a, r] = [random() * 2 * Math.PI, wide * 0.7 * Math.sqrt(random())];
    return { x: bush.x + Math.cos(a) * r, y: low + (bush.y1 - low) * (0.6 + 0.4 * random()), z: bush.z + Math.sin(a) * r };
  });
}

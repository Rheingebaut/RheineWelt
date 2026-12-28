// Crows on fields and gulls on the river: they stand or float there, peck, now and then take a turn in the air, and fly up from
// whoever comes. Where they are is always the same for the same map; how they fly is src/vendor/ruhrside/birds/flock.ts.
import { hash, seeded } from '../../vendor/ruhrside/animals/sums';
import { Flock, type Around, type BirdKind, type Comes, type FlyingBird } from '../../vendor/ruhrside/birds/flock';

export type FlockSort = 'crow' | 'gull';
export const FLOCKS: Readonly<Record<FlockSort, BirdKind>> = {
  crow: { size: 1.42, speed: 9, flap: 3.6, glide: 0.2, fear: 7, walk: 0.38, looks: [5] },
  gull: { size: 1.2, speed: 8.5, flap: 2.8, glide: 0.6, fear: 6, walk: 0.3, looks: [6] },
};
export const FLOCK = {
  /** Squares of this side have one flock at most. */
  cell: 64,
  /** Metres at which they are there, at which they are given up. */
  near: 170,
  far: 215,
  most: 40,
  share: { crow: 0.3, gull: 0.4 },
  /** Seconds until birds are back that flew off. */
  back: 90,
};

export interface Flocking {
  /** `field`, `river` (also a harbour) or null. */
  kind(x: number, z: number): 'field' | 'river' | null;
  height(x: number, z: number): number | null;
  free(x: number, z: number): boolean;
}

/** The birds of a square: which, how many and where; null = none. */
export function flockIn(cx: number, cz: number, w: Flocking): { sort: FlockSort; spots: { x: number; y: number; z: number }[] } | null {
  const luck = seeded(hash(`flock ${cx},${cz}`));
  const chance = luck();
  const [x, z] = [(cx + 0.2 + luck() * 0.6) * FLOCK.cell, (cz + 0.2 + luck() * 0.6) * FLOCK.cell];
  const kind = w.kind(x, z);
  const sort: FlockSort | null = kind === 'field' ? 'crow' : kind === 'river' ? 'gull' : null;
  if (!sort || chance > FLOCK.share[sort]) return null;
  const n = 2 + Math.floor(luck() * 4);
  const spots: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < n * 5 && spots.length < n; i++) {
    const [a, r] = [luck() * 2 * Math.PI, Math.sqrt(luck()) * (3 + n)];
    const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
    if (w.kind(px, pz) !== kind || !w.free(px, pz) || spots.some((s) => Math.hypot(s.x - px, s.z - pz) < 0.9)) continue;
    const y = w.height(px, pz);
    if (y !== null) spots.push({ x: px, y, z: pz });
  }
  return spots.length ? { sort, spots } : null;
}

interface Group { key: string; sort: FlockSort; flock: Flock; x: number; z: number; turn: number; rests: boolean }

export class Flocks {
  private groups: Group[] = [];
  private empty = new Map<string, number>();
  private t = 0;
  private at = 0;

  constructor(private w: Flocking & { ready(x: number, z: number): boolean }, private around: Around) {}

  get birds(): FlyingBird[] {
    return this.groups.flatMap((g) => g.flock.birds);
  }
  get list(): readonly { sort: FlockSort; x: number; z: number; mode: string; birds: number }[] {
    return this.groups.map((g) => ({ sort: g.sort, x: g.x, z: g.z, mode: g.flock.mode, birds: g.flock.birds.length }));
  }

  /** Looks at one square in each call. */
  update(dt: number, eye: { x: number; z: number }, comes: readonly Comes[], day: number): void {
    this.t += dt;
    const reach = Math.ceil(FLOCK.near / FLOCK.cell);
    const wide = 2 * reach + 1;
    this.at = (this.at + 1) % (wide * wide);
    const [cx, cz] = [Math.floor(eye.x / FLOCK.cell) - reach + (this.at % wide), Math.floor(eye.z / FLOCK.cell) - reach + Math.floor(this.at / wide)];
    if (day > 0.3) this.settle(cx, cz, eye);
    for (const g of this.groups) {
      g.turn -= dt;
      // now and then they take a turn by themselves
      if (g.turn < 0 && g.flock.mode === 'down') {
        g.turn = 60 + Math.random() * 90;
        g.flock.scare(g.x + 1, g.z);
      }
      g.flock.update(dt, comes);
      if (g.flock.mode !== 'down') g.rests = false;
      else if (!g.rests) {
        g.flock.rest();
        g.rests = true;
      }
    }
    this.groups = this.groups.filter((g) => {
      const far = Math.hypot(g.x - eye.x, g.z - eye.z) > FLOCK.far;
      if (!far && !g.flock.gone) return true;
      if (!far) this.empty.set(g.key, this.t + FLOCK.back);
      return false;
    });
  }

  private settle(cx: number, cz: number, eye: { x: number; z: number }): void {
    const key = `${cx}_${cz}`;
    const [mx, mz] = [(cx + 0.5) * FLOCK.cell, (cz + 0.5) * FLOCK.cell];
    if ((this.empty.get(key) ?? 0) > this.t || this.groups.some((g) => g.key === key) || Math.hypot(mx - eye.x, mz - eye.z) > FLOCK.near || !this.w.ready(mx, mz)) return;
    const f = flockIn(cx, cz, this.w);
    if (!f || this.birds.length + f.spots.length > FLOCK.most) return void this.empty.set(key, this.t + (f ? 10 : 1e9));
    const [x, z] = [f.spots.reduce((n, s) => n + s.x, 0) / f.spots.length, f.spots.reduce((n, s) => n + s.z, 0) / f.spots.length];
    const y = f.spots[0]!.y;
    const flock = new Flock(FLOCKS[f.sort], x, y, z, y + 9, f.spots, { x: x + 1, z }, this.around);
    flock.rest();
    this.groups.push({ key, sort: f.sort, flock, x, z, turn: 15 + Math.random() * 60, rests: true });
  }
}

// The world as the animals see it: which ground, how high, what stands in the way, how far the shore is.
import { SURFACE_CLASSES } from '../surfaces';
import type { Physics } from '../../player/physics';
import { G_BUILDING, G_OBJECT, G_WALL } from '../../player/physics';
import type { TileData } from '../../core/types';
import { GROUND as J } from '../../vendor/ruhrside/animals/sums';
import type { Pen } from '../../vendor/ruhrside/animals/types';
import { birdWater } from './places';

const KIND: Readonly<Record<string, number>> = { asphalt: J.ROAD, ballast: J.ROAD, paved: J.PAVING, gravel: J.PAVING, sports: J.PAVING, lawn: J.GRASS, meadow: J.GRASS, forest_floor: J.GRASS, soil: J.DIRT, water: J.WATER, building: J.BUILDING };
const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
/** Farthest shore that matters, metres. */
const SHORE = 12;

export interface WorldNear {
  surfaceAt(x: number, z: number, y?: number): number;
  standAt(x: number, z: number, from?: number): number | null;
  streetAt(x: number, z: number): number | null;
  isLoaded(x: number, z: number): boolean;
  isSolid(x: number, z: number): boolean;
}

/** One tile, as the taken-over code asks for it. */
export interface Square {
  pens: Pen[];
  groundsData: readonly never[];
  waters: { kind: string; outer: number[][] }[];
  water: { any: boolean; shore(x: number, z: number): number };
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Birds that leave fly over them: middle, outline, height of the foot and of the house. */
  buildings: { c: [number, number]; fp: number[][]; base: number; h: number }[];
  contains(x: number, z: number): boolean;
  surfaceAt(x: number, z: number): number;
  groundAt(x: number, z: number): number;
  addCircle(): number;
}

export class AnimalGround {
  areas: Square[] = [];
  /** Swans have young now. */
  cygnets = false;
  private squares = new Map<string, Square>();

  constructor(private world: WorldNear, private physics: Physics) {}

  square(key: string, tile: TileData, pens: Pen[]): Square {
    const waters = tile.water.flatMap((w) => {
      const kind = birdWater(w);
      return kind ? [{ kind, outer: [w.rings![0]!] }] : [];
    });
    const [ix, iz] = key.split('_').map(Number) as [number, number];
    const high = (x: number, z: number): number => this.groundAt(x, z);
    const buildings = (tile.buildings ?? []).filter((b) => b.ring.length >= 6 && Number.isFinite(b.h)).map((b) => {
      const c: [number, number] = [b.ring[0]!, b.ring[1]!];
      return { c, fp: [b.ring], h: b.h, get base() { return high(...c); } };
    });
    const s: Square = {
      bounds: { x0: ix * 500, x1: ix * 500 + 500, z0: iz * 500, z1: iz * 500 + 500 }, buildings,
      pens, groundsData: [], waters, water: { any: waters.length > 0, shore: (x, z) => this.shore(x, z) },
      contains: (x, z) => this.contains(x, z), surfaceAt: (x, z) => this.surfaceAt(x, z), groundAt: (x, z) => this.groundAt(x, z), addCircle: () => 0,
    };
    this.squares.set(key, s);
    this.areas = [...this.squares.values()];
    return s;
  }
  has(key: string): boolean {
    return this.squares.has(key);
  }
  keep(test: (key: string) => boolean): void {
    for (const k of this.squares.keys()) if (!test(k)) this.squares.delete(k);
    this.areas = [...this.squares.values()];
  }

  readonly at = (x: number, z: number): Square | undefined => this.squares.get(`${Math.floor(x / 500)}_${Math.floor(z / 500)}`);
  readonly contains = (x: number, z: number): boolean => this.world.isLoaded(x, z);
  readonly ready = (x: number, z: number): boolean => this.world.isLoaded(x, z) && this.world.isSolid(x, z);
  readonly surfaceAt = (x: number, z: number): number => KIND[SURFACE_CLASSES[this.world.surfaceAt(x, z)] ?? 'unknown'] ?? J.NONE;
  readonly groundAt = (x: number, z: number, y?: number): number => {
    const g = this.surfaceAt(x, z) === J.WATER ? this.world.standAt(x, z) : (this.world.streetAt(x, z) ?? this.world.standAt(x, z));
    return g ?? y ?? 0;
  };

  /** Metres to the shore for a point on water, up to 12. */
  shore(x: number, z: number): number {
    for (let r = 0.5; r <= SHORE; r += r < 3 ? 0.5 : 1.5) {
      for (let i = 0; i < 12; i++) if (this.surfaceAt(x + Math.sin(i * 0.5236) * r, z + Math.cos(i * 0.5236) * r) !== J.WATER) return r;
    }
    return SHORE;
  }

  /** Something solid within so many metres: wall, fence, trunk, bench. */
  readonly touches = (x: number, z: number, r: number): boolean => !this.physics.standsFree(x, this.groundAt(x, z) + 0.65, z, { x: r, y: 0.3, z: r }, LEVEL);
  readonly resolveCircle = (x: number, z: number, r: number, out: { hit?: boolean }): { hit: boolean } => Object.assign(out, { hit: this.touches(x, z, r) });
  /** Height of a deck or roof over the ground there. */
  readonly soffitAt = (x: number, z: number): number => {
    const y = this.groundAt(x, z);
    const d = this.physics.castRay(x, y + 0.7, z, 0, 1, 0, 30, G_BUILDING);
    return d === null ? Infinity : y + 0.7 + d;
  };
  readonly soffitUnder = (): number => Infinity;
  /** Part of the straight way that is free, 1 = all of it. */
  readonly raycast = (x: number, z: number, tx: number, tz: number): number => {
    const far = Math.hypot(tx - x, tz - z);
    if (far < 0.01) return 1;
    const d = this.physics.castRay(x, this.groundAt(x, z) + 0.5, z, (tx - x) / far, 0, (tz - z) / far, far, G_BUILDING | G_OBJECT | G_WALL);
    return d === null ? 1 : d / far;
  };
  readonly setRadius = (): number => 0;
  readonly moveCircle = (): void => undefined;
}

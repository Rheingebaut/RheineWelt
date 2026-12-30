// Railway and tram tracks with their real shape (switch `trackBed`), made out of the bare strips in roads.glb while a
// tile loads. Where the tracks run stays as the file has it; what they are made of and what they lie in is new.
import * as THREE from 'three';
import { nearestTrack, type Line } from './lines';
import { Grid, now, without, type Floor, type Near, type P2, type Steps, type Surface } from './mesh';
import { railway } from './railway';
import { tram, type TramResult } from './tram';

export { Fittings } from './fittings';
export type { Near, Surface } from './mesh';
export { TRACK_KINDS, trackGlsl } from './look';

export interface TrackTile {
  /** The mapped tracks; without them trams stay as they are. */
  rails: readonly Line[];
  /** The bare ground. */
  groundAt: (x: number, z: number) => number | null;
  /** True on the border of the tile: the next one goes on there. */
  isBorder: (x: number, z: number) => boolean;
  /** The square of the tile; without it nothing is cut at its edge. */
  area?: { x0: number; z0: number; size: number };
}
const NOTHING = new THREE.BufferGeometry().setIndex([]).setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)).setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2), 2));
const BARE: TrackTile = { rails: [], groundAt: () => null, isBorder: () => false };

export interface Dressed {
  surfaces: Surface[];
  near: Near[];
  grass: TramResult['grass'];
  /** Lowers the corners of the bare ground that would stick out of a bed. */
  floors: Floor[];
}

/** The street surfaces of a tile with its tracks in their new shape, in steps: whoever loads can pause between them. */
export function* dressing(items: readonly Surface[], t: TrackTile = BARE): Steps<Dressed> {
  const surfaces: Surface[] = [];
  const near: Near[] = [];
  let grass: TramResult['grass'] = [];
  const floors: Floor[] = [];
  const has = (kind: string): boolean => items.some((i) => i.kind === kind);
  const train = has('rail') && has('sleeper');
  const trams = has('tram_rail') && t.rails.length > 0;
  for (const i of items) if (!((train && /^(rail|sleeper|ballast)$/.test(i.kind)) || (trams && /^tram_(rail|bed)$/.test(i.kind)))) surfaces.push(i);
  const given = surfaces.length;
  if (train || trams) {
    const open = t.rails.filter((r) => !r.tunnel);
    const track = nearestTrack(open);
    yield;
    if (train) floors.push(yield* railway(items, surfaces, near, open, track, t.isBorder));
    if (trams) {
      const laid = yield* tram(items, surfaces, near, open, track, t.groundAt, t.isBorder, t.area);
      grass = laid.grass;
      floors.push(laid.floor);
      for (let i = 0; i < given; i++) {
        const kind = surfaces[i]!.kind;
        const left = yield* without(surfaces[i]!.geometry, kind.startsWith('mark') ? laid.bare : laid.patches);
        surfaces[i] = { kind, geometry: left[0] ?? NOTHING };
        for (const geometry of left.slice(1)) surfaces.push({ kind, geometry });
      }
    }
  }
  return { surfaces, near, grass, floors };
}

/** Puts the bare ground below the beds; what stands on it still asks the ground as it was. */
export function* sinkGround(P: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number; setY(i: number, y: number): unknown }, floors: readonly Floor[]): Steps<void> {
  for (let i = 0; i < P.count; i++) {
    if (i % 2000 === 1999) yield;
    for (const floor of floors) {
      const f = floor(P.getX(i), P.getZ(i));
      const y = P.getY(i);
      if (f && f.part > 0 && y > f.y) P.setY(i, y + (f.y - y) * f.part);
    }
  }
}

/** The same at once, without what is made near by. */
export function dressTracks(items: readonly Surface[], t?: TrackTile): Surface[] {
  return now(dressing(items, t)).surfaces;
}

/** Where trams run in grass, by tile: the blades of the lawn grow there too (src/world/vegetation/). */
type Green = TramResult['grass'][number];
const greens = new Map<string, Grid<Green>>();
export function growOn(tile: string, grass: TramResult['grass']): void {
  if (grass.length) greens.set(tile, new Grid(2, grass));
  else greens.delete(tile);
}
/** True on the lawn of a tram track, a hand's breadth away from its rails. */
export function greenTrack(x: number, z: number): boolean {
  for (const grid of greens.values()) {
    let hit = false;
    grid.each(x, z, (s) => {
      const [ex, ez]: P2 = [x - s.x, z - s.z];
      const [t, u] = [ex * s.n[0] + ez * s.n[1], ex * s.n[1] - ez * s.n[0]];
      if (Math.abs(u) < 0.8 && t > 0.1 - s.room[0] && t < s.room[1] - 0.1 && Math.abs(Math.abs(t) - 0.72) > 0.11) hit = true;
    });
    if (hit) return true;
  }
  return false;
}

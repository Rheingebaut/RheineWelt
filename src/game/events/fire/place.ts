// Where a church fire happens, as the region's file says it (content/fire/<id>.json): the church's frame, its measures
// and the spots round it. Everything here works in the church's own frame: +x east, −z towards the tower, y metres above the ground.
import data from '@region/content/fire/kirchplatz.json';

export interface FireSpot {
  x: number;
  z: number;
  /** Compass degrees. */
  facing: number;
}

export interface FirePlace {
  id: string;
  /** The middle of the church in the world, `y` the ground there, and by how many degrees its tower points east of north. */
  church: { x: number; y: number; z: number; tilt: number };
  /** Outline [x, z, …] of the plain block of the baked world that this model stands for. */
  instead: number[];
  /** The fire station: `stand` is the mark at its kerb where the job is offered, `engine` where the pump engine waits, ahead of it. */
  station: { id: string; name: string; x: number; z: number; street: string; stand: [x: number, z: number, compass: number]; engine: FireSpot };
  /** Where the engines stand: the turntable ladder, and the pump engine that feeds it. */
  ladder: FireSpot;
  pump: FireSpot;
  /** Beside the turntable: here one climbs into the basket. */
  foot: { x: number; z: number };
  /** Hydrants under the pavement: a post stands on them. */
  hydrants: { x: number; z: number }[];
  /** Neighbouring houses in danger: a point on the front that looks at the church, and how high. */
  neighbours: { x: number; y: number; z: number; name: string }[];
  /** Lines of tape [x, z, …] that hold the onlookers back; they stand on the far side from the church. */
  tape: number[][];
  /** Patrol cars and officers who keep the street free for the engines. */
  police: { cars: FireSpot[]; officers: FireSpot[] };
}

export const firePlace = data as unknown as FirePlace;

export interface Frame {
  x: number;
  y: number;
  z: number;
  /** rotation.y of the church. */
  turn: number;
}

export const frameOf = (p: FirePlace['church']): Frame => ({ x: p.x, y: p.y, z: p.z, turn: (-p.tilt * Math.PI) / 180 });

/** From the church's frame into the world. */
export function out(f: Frame, x: number, y: number, z: number): [number, number, number] {
  const [c, s] = [Math.cos(f.turn), Math.sin(f.turn)];
  return [f.x + x * c + z * s, f.y + y, f.z - x * s + z * c];
}

/** From the world into the church's frame. */
export function into(f: Frame, x: number, y: number, z: number): [number, number, number] {
  const [c, s] = [Math.cos(f.turn), Math.sin(f.turn)];
  const [dx, dz] = [x - f.x, z - f.z];
  return [dx * c - dz * s, y - f.y, dx * s + dz * c];
}

/** The roof burns in ten sectors: five bays from the tower to the choir, each with a west and an east side. */
export const BAYS = 5;
export const SECTORS = BAYS * 2;
/** Where the bays begin, along z; the last number is the end of the choir. */
export const BAY_AT = [-23.4, -15.7, -8, 3.4, 16.8, 33] as const;
export const EAVES = 17.8;
export const RIDGE = 30;
/** Ridge of the transept and the choir. */
export const LOW_RIDGE = 27.5;
export const HALF = 11.9;

export const sectorOf = (bay: number, east: boolean): number => bay * 2 + (east ? 1 : 0);

/** A point of the roof: `t` along the bay 0 … 1, `s` from the eaves 0 to the ridge 1. */
export function roofPoint(sector: number, t: number, s: number): [number, number, number] {
  const bay = sector >> 1;
  const side = sector % 2 ? 1 : -1;
  const z = BAY_AT[bay]! + (BAY_AT[bay + 1]! - BAY_AT[bay]!) * t;
  if (bay < 3) return [side * HALF * (1 - s), EAVES + (RIDGE - EAVES) * s, z];
  if (bay === 3) {
    // the transept: its ridge runs across, both its slopes belong to this side
    const x = side * (2 + 12.5 * Math.abs(t * 2 - 1) * (1 - 0.25 * s));
    const slope = t < 0.5 ? -1 : 1;
    return [x, EAVES + (LOW_RIDGE - EAVES) * s, 10 + slope * 6 * (1 - s)];
  }
  const narrow = z > 27.5 ? Math.max(0.25, 1 - (z - 27.5) / 7.5) : 1;
  return [side * 6.1 * (1 - s) * narrow, EAVES + (LOW_RIDGE - EAVES) * s * (z > 28 ? narrow : 1), z];
}

/** Which part of the church stands under or at a point of its frame. */
export type Struck = { sector: number } | { tower: true } | { wall: true };

/** Height of the roof's skin over a place, 0 = no roof there. */
export function roofAt(x: number, z: number): number {
  const a = Math.abs(x);
  let y = 0;
  if (a < HALF && z > -23.4 && z < 16.5) y = RIDGE - (RIDGE - EAVES) * (a / HALF);
  const across = Math.abs(z - 10) / 6.7;
  if (across < 1 && a < 17.3) y = Math.max(y, LOW_RIDGE - (LOW_RIDGE - EAVES) * Math.max(across, (a - 12) / 5.3));
  if (a < 6.15 && z > 12 && z < 33) y = Math.max(y, LOW_RIDGE - (LOW_RIDGE - EAVES) * Math.max(a / 6.15, (z - 27.2) / 5.9));
  return y;
}

/** Whether a drop at this point of the church's frame has hit something, and what. */
export function strikes(x: number, y: number, z: number): Struck | null {
  const half = y < 50 ? 5.4 : y < 77 ? 4.4 * (1 - (y - 50) / 27.5) : 0;
  if (Math.abs(x) < half && Math.abs(z + 29) < half) return { tower: true };
  const top = roofAt(x, z);
  if (!top || y > top) return null;
  if (y < top - 4 && y < EAVES) return { wall: true };
  let bay = 0;
  while (bay < BAYS - 1 && z > BAY_AT[bay + 1]!) bay++;
  return { sector: sectorOf(bay, x > 0) };
}

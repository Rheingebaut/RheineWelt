// Where everything stands at the fair, from the region's content/funfair/fair.json: along a lane, on its two sides. Pure: no three.js.
// Frame of a stand, as at the fish market: u along its front to the right of whoever stands before it, y up, w out to the lane.
import def from '@region/content/funfair/fair.json';
import type { BoxCollision } from '../../../core/types';

/** What the game knows to build. */
export const BOOTHS = ['sausage', 'nuts', 'lottery', 'darts', 'crepes', 'sweets', 'fish', 'shooting', 'cans', 'ice', 'drinks'] as const;
export const RIDES = ['scooter', 'tower', 'ship', 'tent', 'wheel', 'chains'] as const;
export type BoothKind = (typeof BOOTHS)[number];
export type RideKind = (typeof RIDES)[number];
export type StandKind = BoothKind | RideKind;

export interface Stand {
  id: string;
  kind: StandKind;
  name: string;
  /** Place on the lane, and across it: west is below 0. */
  s: number;
  t: number;
  x: number;
  z: number;
  /** Visitors stand where this looks to; radians, 0 = −z, positive to the left. */
  heading: number;
}

const [A, B] = def.lane as [[number, number], [number, number]];
const LONG = Math.hypot(B[0] - A[0], B[1] - A[1]);
/** Along the lane, and across it to the left of whoever walks along it: with the lane of this region that is east. */
const D = [(B[0] - A[0]) / LONG, (B[1] - A[1]) / LONG] as const;
const E = [D[1], -D[0]] as const;
export const LANE = { long: LONG, half: 5.2 };
/** Height of the fairground above sea level. It is flat to a hand's breadth, so that all can be put up before its ground is read. */
export const GROUND = def.ground;
export const TEXT = def.text;

export const onLane = (s: number, t: number): { x: number; z: number } => ({ x: A[0] + D[0] * s + E[0] * t, z: A[1] + D[1] * s + E[1] * t });
/** The other way round. */
export const fromWorld = (x: number, z: number): { s: number; t: number } => ({ s: (x - A[0]) * D[0] + (z - A[1]) * D[1], t: (x - A[0]) * E[0] + (z - A[1]) * E[1] });
const towards = (dx: number, dz: number): number => Math.atan2(-dx, -dz);
/** Looking along the lane, and across it to the east. */
export const ALONG = towards(D[0], D[1]);
export const EAST = towards(E[0], E[1]);

export const isBooth = (kind: StandKind): kind is BoothKind => (BOOTHS as readonly string[]).includes(kind);

export const STANDS: readonly Stand[] = def.stands.map((q) => {
  const t = q.side === 'east' ? q.off : -q.off;
  return { id: q.id, kind: q.kind as StandKind, name: q.name, s: q.s, t, ...onLane(q.s, t), heading: q.side === 'east' ? towards(-E[0], -E[1]) : EAST };
});
export const standOf = (id: string): Stand => STANDS.find((q) => q.id === id)!;

/** A point of a stand's frame in the world. */
export function at(q: { x: number; z: number; heading: number }, u: number, w: number): { x: number; z: number } {
  const [k, s] = [Math.cos(q.heading), Math.sin(q.heading)];
  return { x: q.x - u * k - w * s, z: q.z + u * s - w * k };
}

/** The middle of the fair, and metres from there within which all of it stands. */
export const MIDDLE = { ...onLane(LONG / 2, 0), r: LONG / 2 + 30 };
/** Metres from the nearest point of the fair's lots; 0 = on them. */
export function away(x: number, z: number): number {
  const { s, t } = fromWorld(x, z);
  return Math.hypot(Math.max(0, -s, s - LONG), Math.max(0, Math.abs(t) - 30));
}

/** Half the length of a booth. */
export const HALF = 3.5;
/** The big wheel: its axle above the ground, how far out the gondolas hang, and how many. Its middle lies behind its front. */
export const WHEEL = { axle: 27.5, r: 24, cars: 24, back: 9 };
/** Where the chain carousel, the ship and the tower have their middle behind the front. */
export const CHAINS = { back: 11.5, fence: 10.8 };
export const SHIP = { back: 4.5, axle: 9.4 };
export const TOWER = { back: 7, high: 38 };
export const SCOOTER = { half: 12, deep: 13 };
export const TENT = { half: 13, deep: 17, eaves: 3.4, ridge: 7 };
/** The arch over the way in: metres along the lane. */
export const ARCH = { s: 3, half: 6.3, high: 5.4 };

/** What of a stand is solid: u0, u1, w0, w1, height. */
type Block = readonly [number, number, number, number, number];
const BOOTH: readonly Block[] = [[-HALF, HALF, -2.7, 0.05, 3.2]];
const SOLID: Record<RideKind, readonly Block[]> = {
  wheel: [[-12.5, 12.5, -WHEEL.back - 5, -WHEEL.back + 5, 1.6], [5.5, 9, -2.2, 0, 2.8]],
  chains: [[-7.6, 7.6, -CHAINS.back - 7.6, -CHAINS.back + 7.6, 1.5], [-CHAINS.fence, CHAINS.fence, -CHAINS.back - 3, -CHAINS.back + 3, 1.2], [-3, 3, -CHAINS.back - CHAINS.fence, -CHAINS.back + CHAINS.fence, 1.2]],
  ship: [[-8.5, 8.5, -SHIP.back - 3, -SHIP.back + 3, 1.7]],
  tower: [[-3.2, 3.2, -TOWER.back - 3.2, -TOWER.back + 3.2, 3]],
  scooter: [[-SCOOTER.half, SCOOTER.half, -SCOOTER.deep, 0, 1]],
  // open in front: back, sides and the bar stop
  tent: [[-TENT.half, TENT.half, -TENT.deep - 0.2, -TENT.deep + 1.6, 3], [-TENT.half - 0.1, -TENT.half + 0.1, -TENT.deep, 0, 3], [TENT.half - 0.1, TENT.half + 0.1, -TENT.deep, 0, 3]],
};

/** Places of the tables in the beer tent, in its frame. */
export const TABLES: readonly (readonly [number, number])[] = [-9.6, -4.8, 0, 4.8, 9.6].flatMap((u) => [-3, -6.5, -10, -13].map((w) => [u, w] as const));

const solid = (q: { x: number; z: number; heading: number }, [u0, u1, w0, w1, high]: Block): BoxCollision => ({
  ...at(q, (u0 + u1) / 2, (w0 + w1) / 2), y0: GROUND - 1, y1: GROUND + high, hx: (u1 - u0) / 2, hz: (w1 - w0) / 2, rotation: q.heading,
});

/** Booths and rides do not give way: they weigh tons. Between them a car has the whole lane and a way out at both ends. */
export function solids(): BoxCollision[] {
  const arch = { ...onLane(ARCH.s, 0), heading: ALONG };
  return [
    ...STANDS.flatMap((q) => (isBooth(q.kind) ? BOOTH : SOLID[q.kind]).map((b) => solid(q, b))),
    ...STANDS.filter((q) => q.kind === 'tent').flatMap((q) => TABLES.map(([u, w]) => solid(q, [u - 0.95, u + 0.95, w - 0.8, w + 0.8, 0.8]))),
    ...[-1, 1].map((e) => solid(arch, [e * ARCH.half - 0.3, e * ARCH.half + 0.3, -0.3, 0.3, ARCH.high])),
  ];
}

/** The day in the saved game on which the large prize was won; saves from before the fair have none. */
export function wonOn(raw: unknown): string | null {
  const won = raw && typeof raw === 'object' ? (raw as { won?: unknown }).won : null;
  return typeof won === 'string' ? won : null;
}

// ---------------------------------------------------------------- what moves, by the seconds the fair has run

const TAU = 2 * Math.PI;
/** Seconds for one round of the big wheel. */
export const ROUND = 96;
export const wheelTurn = (time: number): number => ((time / ROUND) % 1) * TAU;
/** Angle of a gondola from the top, clockwise for whoever stands before the wheel. */
export const gondola = (i: number, time: number): number => wheelTurn(time) + (i / WHEEL.cars) * TAU;
/** The gondola that is lowest. */
export const lowest = (time: number): number => {
  const k = Math.round(((Math.PI - wheelTurn(time)) / TAU) * WHEEL.cars);
  return ((k % WHEEL.cars) + WHEEL.cars) % WHEEL.cars;
};

/** The falling seats: seconds of a climb, a wait at the top, the fall with its braking, a wait below. */
const LIFT = { climb: 14, top: 2.5, fall: 2.6, rest: 9 };
/** 0 = below, 1 = at the top. */
export function liftAt(time: number): number {
  let t = time % (LIFT.climb + LIFT.top + LIFT.fall + LIFT.rest);
  if (t < LIFT.climb) return t / LIFT.climb;
  if ((t -= LIFT.climb) < LIFT.top) return 1;
  if ((t -= LIFT.top) >= LIFT.fall) return 0;
  const k = t / LIFT.fall;
  // freely for two thirds of the way, then the brakes
  return k < 0.6 ? 1 - 0.68 * (k / 0.6) ** 2 : 0.32 * ((1 - k) / 0.4) ** 1.9;
}
/** Swing of the ship, radians: it rests between two rides. */
export function swingAt(time: number): number {
  const t = time % 70;
  const wide = Math.max(0, Math.min(1, t / 18, (56 - t) / 14));
  return 0.98 * wide * Math.sin(time * 1.35);
}
/** Share of full speed of the chain carousel; it comes to a stand now and then. */
export const chainPace = (time: number): number => {
  const t = time % 80;
  return Math.max(0, Math.min(1, t / 8, (66 - t) / 8));
};

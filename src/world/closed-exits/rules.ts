// Exits and entries of the motorways that lead nowhere, shut by a works closure. Which ones and where: the region's
// content/traffic/closed-exits.json, made by tools/traffic/closed_exits.mjs. Without three.js.
import type { BoxCollision, ObjectCollision } from '../../core/types';
import type { ClosedStreets } from '../../traffic/closure';

/** [x, y of the road, z, direction of who comes towards it: atan2(dx, dz)]. */
export type Spot = [x: number, y: number, z: number, turn: number];

export interface ClosedExit {
  id: string;
  /** `carriageway` = all lanes, behind the last junction from which one gets back; its beacons lead into that exit. */
  kind: 'exit' | 'entry' | 'carriageway';
  road: string;
  /** Middle of the barrier on the road; `turn`: the way he drives who comes to it. A face with this turn looks at him. */
  at: [x: number, y: number, z: number];
  turn: number;
  /** Metres from the middle to the ends of the barrier, as he sees it. */
  left: number;
  right: number;
  /** Metres before the fork at which the beacons begin to close the exit's own lane on the carriageway; 0 = they stand behind the fork. */
  before: number;
  beacons: Spot[];
  /** Boards that point into it: x, y of the middle, z, turn, width, height, metres from the foot's line to the face. */
  boards: [x: number, y: number, z: number, turn: number, width: number, height: number, front: number][];
  /** Where a closed carriageway's exit leaves: 1 = to the right, -1 = to the left. One passes the beacons on that side. */
  leaves?: 1 | -1;
  /** Boards beside a carriageway that ends, before the first beacon: x, y of the ground, z, turn, how many metres it says. */
  notices?: [x: number, y: number, z: number, turn: number, metres: number][];
  /** An exit without such a board has a sign "exit closed" before it; the last number: 1 = it branches off to the right, -1 = to the left. */
  notice?: [x: number, y: number, z: number, turn: number, side: 1 | -1];
  /** Where it leaves the carriageway or runs into it. */
  fork: [x: number, z: number];
  /** Map ways behind it on which nobody drives. */
  ways: string[];
}

/** The distances for which there is a board (tools/traffic/exits/across.mjs). */
export const NOTICES = [800, 400, 200] as const;

/** One piece of the barrier is so wide, about. */
const PIECE = 2;
export const BARRIER = { height: 1.05, deep: 0.35 } as const;
/** The sign "exit closed": half its width, height of its face, its upper edge over the road. */
export const NOTICE = { half: 0.8, face: 1.1, top: 2.1 } as const;
export const BEACON = { height: 1.25, half: 0.125 } as const;

/** x and z of a place `side` metres to the right and `on` metres further on than the middle of the barrier. */
export function beside(c: Pick<ClosedExit, 'at' | 'turn'>, side: number, on = 0): { x: number; z: number } {
  const [dx, dz] = [Math.sin(c.turn), Math.cos(c.turn)];
  return { x: c.at[0] - dz * side + dx * on, z: c.at[2] + dx * side + dz * on };
}

/** The pieces of the barrier: middle to the right, and how wide each is. */
export function pieces(c: Pick<ClosedExit, 'left' | 'right'>): { side: number; width: number }[] {
  const n = Math.max(1, Math.round((c.left + c.right) / PIECE));
  const width = (c.left + c.right) / n;
  return Array.from({ length: n }, (_, k) => ({ side: -c.left + (k + 0.5) * width, width }));
}

/** What stops a car: one box from end to end, higher than it looks, so that nobody flies over it. */
export function solidOf(c: ClosedExit): BoxCollision {
  const { x, z } = beside(c, (c.right - c.left) / 2);
  return { x, z, y0: c.at[1] - 0.5, y1: c.at[1] + BARRIER.height + 0.5, hx: (c.left + c.right) / 2, hz: BARRIER.deep, rotation: c.turn };
}

export const beaconId = (c: ClosedExit, k: number): string => `closed ${c.id} ${k}`;

export const noticeId = (c: ClosedExit): string => `closed ${c.id} notice`;

/** The beacons and the sign as light things that a car knocks over. */
export const looseThings = (c: ClosedExit): ObjectCollision[] => {
  const out: ObjectCollision[] = c.beacons.map(([x, y, z, rotation], k) => loose(beaconId(c, k), x, y, z, rotation, BEACON.half, BEACON.height, 9));
  if (c.notice) out.push(loose(noticeId(c), c.notice[0], c.notice[1], c.notice[2], c.notice[3], NOTICE.half, NOTICE.top, 30));
  return out;
};
const loose = (id: string, x: number, y: number, z: number, rotation: number, half: number, height: number, mass: number): ObjectCollision => ({
  id, x, y, z, rotation, shape: { kind: 'box', half: [half, height / 2, 0.05], centre: [0, height / 2, 0] }, knock: 'loose', breakSpeed: 2, model: 'road-board', mass, light: true,
});

/** What traffic and route finder are told: the ways behind the closures, and the ground across each barrier. */
export function closedStreets(list: readonly ClosedExit[]): ClosedStreets {
  return {
    ways: list.flatMap((c) => c.ways),
    areas: list.map((c) => [[-c.left, -1], [c.right, -1], [c.right, 3], [-c.left, 3]].flatMap(([side, on]) => { const p = beside(c, side!, on); return [p.x, p.z]; })),
    parked: true,
    forGood: true,
  };
}

/** What is wrong with the list; empty = all is well. */
export function problemsOf(list: readonly ClosedExit[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const c of list) {
    if (ids.has(c.id)) out.push(`${c.id}: twice`);
    ids.add(c.id);
    if (![...c.at, c.turn, c.left, c.right, c.before, ...c.fork, ...c.beacons.flat(), ...c.boards.flat(), ...(c.notices ?? []).flat(), ...(c.notice ?? [])].every(Number.isFinite)) out.push(`${c.id}: a number is missing`);
    if (!(c.left + c.right >= 3 && c.left + c.right < 24)) out.push(`${c.id}: the barrier is ${(c.left + c.right).toFixed(1)} m wide`);
    if (c.kind === 'exit' && !c.boards.length && !c.notice) out.push(`${c.id}: nothing announces it`);
    if (c.kind === 'carriageway' && c.beacons.length < 2) out.push(`${c.id}: nothing leads the lanes into the exit`);
    for (const n of c.notices ?? []) if (!NOTICES.includes(n[4] as (typeof NOTICES)[number])) out.push(`${c.id}: no board says ${n[4]} m`);
    for (const b of c.boards) if (!(b[4] > 0.5 && b[5] > 0.3)) out.push(`${c.id}: a board without size`);
  }
  return out;
}

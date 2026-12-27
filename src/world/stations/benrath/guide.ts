// The paving for the blind at Benrath station (switch `stationBenrath`): one route of ribbed strips from the forecourt through the
// hall and from the green entrance through the tunnel to every stair and lift; floor.ts carries it on over the platforms. Studs lie
// wherever something begins, branches or ends. Drawn as kinds of the street shader (floor-look.ts): dark on the pale floors below,
// pale on the dark platforms, so that who sees a little finds it too.
import { geometryOf } from '../../meshes';
import type { Way } from '../ways';
import type { FloorPiece } from './floor';
import { ticketMachines } from './machines';

/** A strip from a to b, or a field with studs: middle, direction, size along it and across. Heights above the sea. */
export type Strip = { a: Spot; b: Spot; y: number; outside?: boolean };
export type Field = { at: Spot; d: Spot; long: number; wide: number; y: number; outside?: boolean };
type Spot = readonly [x: number, z: number];

export const STRIP = 0.3;
export const FIELD = 0.9;
/** At a stair: metres from the step to the field, and how deep it is. */
export const CLEAR = 0.3;
export const DEEP = 0.6;
const UP = 0.013;
/** The paving of the streets lies so far above the ground that `ground` tells. */
const PAVED = 0.045;

/** Middle of the tunnel as in entrance.py: s along it, n to its north side, where the lifts are. */
const AXIS: Spot = [669.0, -1004.7];
const T: Spot = [0.8675, -0.4975];
const MIDDLE = (s: number, n: number): Spot => [AXIS[0] + T[0] * s + T[1] * n, AXIS[1] + T[1] * s - T[0] * n];
const along = ([x, z]: Spot): number => (x - AXIS[0]) * T[0] + (z - AXIS[1]) * T[1];
const NORTH: Spot = [T[1], -T[0]];
/** The hall: its two doors, the line behind them, the line through the passage. */
const DOORS = [-1001.85, -994.65] as const;
const [BEHIND, PASSAGE, HALL] = [652.4, -1004.1, 43.42];
/** Metres that the strips begin before the doors and before the green stair. */
const BEFORE = 3.6;

const plus = (p: Spot, d: Spot, k: number): Spot => [p[0] + d[0] * k, p[1] + d[1] * k];

/** All of it below and in the building, in the world's frame. */
export function guides(way: Way): { strips: Strip[]; fields: Field[] } {
  const strips: Strip[] = [];
  const fields: Field[] = [];
  const node = (at: Spot, d: Spot, y: number, more = {}): number => fields.push({ at, d, long: FIELD, wide: FIELD, y, ...more });
  // before the first and behind the last step, as wide as the stair
  const ends = way.stairs.map(([x0, z0, x1, z1, wide, y0, y1]) => {
    const l = Math.hypot(x1! - x0!, z1! - z0!);
    const d: Spot = [(x1! - x0!) / l, (z1! - z0!) / l];
    const field = (p: Spot, k: number, y: number): Field => ({ at: plus(p, d, k * (CLEAR + DEEP / 2)), d, long: DEEP, wide: wide! - 0.5, y });
    return { d, foot: field([x0!, z0!], -1, y0!), head: field([x1!, z1!], 1, y1!) };
  });
  // the order of benrath-ways.json: two flights of the green stair with a channel for bicycles each, down to the tunnel, up to the hall, two flights to each platform
  const [green, , lower, , second, rise, to12, , to34] = ends as [End, End, End, End, End, End, End, End, End];

  // green entrance: from the street to the stair, and below from stair to stair
  const street = plus(green.head.at, green.d, DEEP / 2 + BEFORE);
  fields.push({ ...green.head, y: green.head.y + PAVED }, lower.foot, second.foot, second.head, rise.foot, rise.head, to12.foot, to34.foot);
  strips.push({ a: plus(green.head.at, green.d, DEEP / 2), b: street, y: green.head.y, outside: true });
  node(plus(street, green.d, FIELD / 2), green.d, green.head.y, { outside: true });
  const back: Spot = [-lower.d[0], -lower.d[1]];
  const far = (second.foot.at[0] - lower.foot.at[0]) * back[0] + (second.foot.at[1] - lower.foot.at[1]) * back[1];
  strips.push({ a: plus(lower.foot.at, back, DEEP / 2), b: plus(lower.foot.at, back, far - DEEP / 2), y: lower.foot.y });

  // tunnel: along its middle, with a branch to stair and lift of each platform
  const y = rise.foot.y;
  let s = (rise.foot.at[0] + DEEP / 2 - AXIS[0]) / T[0];
  for (const stair of [to34, to12]) {
    const at = along(stair.foot.at);
    strips.push({ a: MIDDLE(s, 0), b: MIDDLE(at - FIELD / 2, 0), y });
    node(MIDDLE(at, 0), T, y);
    const n = (stair.foot.at[0] - AXIS[0]) * NORTH[0] + (stair.foot.at[1] - AXIS[1]) * NORTH[1];
    strips.push({ a: MIDDLE(at, -FIELD / 2), b: MIDDLE(at, n + DEEP / 2), y }, { a: MIDDLE(at, FIELD / 2), b: MIDDLE(at, 2.35), y });
    node(MIDDLE(at, 2.35 + FIELD / 2), NORTH, y);
    s = at + FIELD / 2;
  }
  strips.push({ a: MIDDLE(s, 0), b: MIDDLE(along(second.head.at) - DEEP / 2, 0), y });

  // hall: in at both doors, to the machines for tickets, out through the passage
  const EAST: Spot = [1, 0];
  const machines = ticketMachines();
  const till = machines.reduce((sum, m) => sum + m.z, 0) / machines.length;
  const front = Math.min(...machines.map((m) => m.stand.x)) + 0.2;
  const line = [PASSAGE, DOORS[0], till, DOORS[1]];
  line.forEach((z, i) => {
    node([BEHIND, z], EAST, HALL);
    if (i) strips.push({ a: [BEHIND, line[i - 1]! + FIELD / 2], b: [BEHIND, z - FIELD / 2], y: HALL });
  });
  for (const z of DOORS) {
    node([649.72 + FIELD / 2, z], EAST, HALL);
    strips.push({ a: [649.72 + FIELD, z], b: [BEHIND - FIELD / 2, z], y: HALL });
    node([648.5 - FIELD / 2, z], EAST, HALL, { outside: true });
  }
  strips.push({ a: [648.5 - FIELD, DOORS[0]], b: [648.5 - FIELD - BEFORE, DOORS[0]], y: HALL, outside: true });
  node([648.5 - BEFORE - FIELD * 1.5, DOORS[0]], EAST, HALL, { outside: true });
  strips.push({ a: [BEHIND + FIELD / 2, till], b: [front - FIELD, till], y: HALL }, { a: [BEHIND + FIELD / 2, PASSAGE], b: [rise.head.at[0] + DEEP / 2, PASSAGE], y: HALL });
  fields.push({ at: [front - FIELD / 2, till], d: EAST, long: FIELD, wide: 1.8, y: HALL });
  return { strips, fields };
}
type End = { d: Spot; foot: Field; head: Field };

/** As pieces of floor in the frame of the way; `ground` = height of the street, for what lies in the open. */
export function guideFloor(way: Way, ground: (x: number, z: number) => number | null): FloorPiece[] {
  const base = way.parts[0]!.f[0]!;
  const lists = { guide_ribs_dark: sheet(), guide_studs_dark: sheet() };
  const put = (to: Sheet, at: Spot, d: Spot, long: number, wide: number, y: number, outside = false): void => {
    // in the open it follows the ground, metre by metre
    const n = outside ? Math.ceil(long) : 1;
    for (let k = 0; k < n; k++) {
      const first = to.p.length / 3;
      for (const [e, f] of [[k / n - 0.5, -0.5], [k / n - 0.5, 0.5], [(k + 1) / n - 0.5, 0.5], [(k + 1) / n - 0.5, -0.5]] as const) {
        const [x, z] = [at[0] + d[0] * e * long - d[1] * f * wide, at[1] + d[1] * e * long + d[0] * f * wide];
        to.p.push(x - way.x, (outside ? (ground(x, z) ?? y) + PAVED : y) + UP - base, z - way.z);
        to.uv.push((f + 0.5) * wide, (e + 0.5) * long);
      }
      to.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  };
  const { strips, fields } = guides(way);
  for (const { a, b, y, outside } of strips) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    put(lists.guide_ribs_dark, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] - a[0]) / long, (b[1] - a[1]) / long], long, STRIP, y, outside);
  }
  for (const { at, d, long, wide, y, outside } of fields) put(lists.guide_studs_dark, at, d, long, wide, y, outside);
  return Object.entries(lists).map(([kind, { p, uv, index }]) => ({
    kind,
    geometry: geometryOf({ position: [p, 3], normal: [p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3], uv: [uv, 2], uv1: [uv.map((_, i) => i % 2), 2] }, index),
  }));
}
type Sheet = { p: number[]; uv: number[]; index: number[] };
const sheet = (): Sheet => ({ p: [], uv: [], index: [] });

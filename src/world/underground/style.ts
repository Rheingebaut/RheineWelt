// How a station is clad and what stands on its platforms (content/underground/looks.json of the region). Pure, no pictures in here.
import looks from '@region/content/underground/looks.json';
import { EDGE, middle, trackAt, type Level, type Platform, type Station } from './plan';

export interface Style {
  kind: 'panels' | 'stone';
  /** Colours of the plates on the walls and of the columns. */
  panel: number;
  column: number;
  /** The upper halls have a floor of dark stone and a ceiling of slats. */
  dark?: boolean;
  /** Colours of walls and floor of the upper halls, where they are not those of the platforms. */
  upper?: { wall: number; floor: number };
}
const hex = (c: string): number => parseInt(c.slice(1), 16);
export function styleOf(st: Station): Style {
  const l = (looks.stations as Record<string, { kind: string; panel: string; column: string; dark?: boolean; upper?: { wall: string; floor: string } }>)[st.name];
  return l ? { kind: l.kind as Style['kind'], panel: hex(l.panel), column: hex(l.column), dark: l.dark, ...(l.upper && { upper: { wall: hex(l.upper.wall), floor: hex(l.upper.floor) } }) } : { kind: 'panels', panel: st.colour, column: 0xb4b8ba };
}

/** Places on a platform where nothing stands: stairs and lifts with the way round them. */
export function freeOn(st: Station, l: Level, t: number, u: number, half: number): boolean {
  const y = l.rail + EDGE;
  return st.stairs.every((f) => {
    if (Math.abs(f.low - y) > 0.1 && Math.abs(f.high - y) > 0.1) return true;
    const [a, b] = [Math.min(f.a, f.b) - 2.5, Math.max(f.a, f.b) + 2.5];
    const [t0, t1, u0, u1] = f.axis === 't' ? [a, b, f.m0 - 0.4, f.m1 + 0.4] : [f.m0 - 0.4, f.m1 + 0.4, a, b];
    return t < t0 - half || t > t1 + half || u < u0 - half || u > u1 + half;
  }) && st.lifts.every((o) => o.low > y + 1 || Math.hypot(t - o.t, u - o.u) > half + 2);
}

export type Thing = 'column' | 'bench' | 'info' | 'bin' | 'help';
/** Half sizes along and across, and height. */
export const SIZES: Record<Thing, [number, number, number]> = { column: [0.33, 0.33, 9], bench: [1.25, 0.32, 0.9], info: [0.65, 0.1, 2.15], bin: [0.24, 0.24, 0.95], help: [0.2, 0.2, 2.1] };
export interface Standing {
  kind: Thing;
  t: number;
  u: number;
}
const TURNS: Thing[] = ['bench', 'info', 'bench', 'bin', 'bench', 'help'];
/** Metres from one thing to the next: every other one is a column. */
const STEP = 4.2;
/** A platform wider than this has two rows, so far from its middle. */
const WIDE = 9;
const ROWS = 2;
const kept = new Map<Platform, Standing[]>();
/** Columns, benches, cases, bins, pillars for help: in rows along the middle, where no stair is in the way. */
export function standing(st: Station, l: Level, p: Platform): Standing[] {
  let list = kept.get(p);
  if (list) return list;
  list = [];
  const [t0, t1] = l.t as [number, number];
  const rows = p.u[1]! - p.u[0]! > WIDE ? [-ROWS, ROWS] : [0];
  rows.forEach((off, r) => {
    for (let i = 0, k = r * 3; t0 + 5 + i * STEP < t1 - 4; i++) {
      const [t, u] = [t0 + 5 + i * STEP, middle(p) + off];
      const kind = i % 2 ? TURNS[k++ % TURNS.length]! : 'column';
      if (freeOn(st, l, t, u, SIZES[kind][0] + 0.2)) list!.push({ kind, t, u });
    }
  });
  kept.set(p, list);
  return list;
}

const dice = (a: number, b: number): number => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Who waits: t, u, which way he looks across (1 = greater u; 0 = along, he sits), and a number of his own. */
export interface Waiting {
  t: number;
  u: number;
  way: number;
  sits: boolean;
  roll: number;
}
/** Metres of platform edge for each of them. */
const EACH = 9;
export function waiting(st: Station, l: Level, p: Platform): Waiting[] {
  const [t0, t1] = l.t as [number, number];
  const things = standing(st, l, p);
  const out: Waiting[] = [];
  for (const k of [0, 1] as const) {
    if (!p.tracks[k]) continue;
    const way = k ? 1 : -1;
    for (let i = 0; i < (t1 - t0) / EACH; i++) {
      const roll = dice(i + 1, t0 + k * 31 + l.rail);
      if (roll < 0.25) continue;
      const t = t0 + 4 + ((i + dice(i + 7, k + l.rail)) / ((t1 - t0) / EACH)) * (t1 - t0 - 8);
      const n = p.edges.length;
      const edge = p.edges[Math.min(n - 1, Math.floor(((t - t0) / (t1 - t0)) * n))]![k]!;
      const u = edge - way * (1.35 + 0.9 * dice(i + 3, k + 5));
      if (Math.abs(trackAt(p.tracks[k]!, t) - u) < 2.6 || !freeOn(st, l, t, u, -0.1) || things.some((o) => Math.abs(o.t - t) < SIZES[o.kind][0] + 0.45 && Math.abs(o.u - u) < SIZES[o.kind][1] + 0.45) || out.some((o) => Math.hypot(o.t - t, o.u - u) < 0.8)) continue;
      out.push({ t, u, way, sits: false, roll: dice(i + 11, t0 + k) });
    }
  }
  // and on the benches: four seats, looking to one side
  things.filter((o) => o.kind === 'bench').forEach((o, i) => [-0.9, -0.3, 0.3, 0.9].forEach((dt, j) => {
    if (dice(i * 4 + j, t0 + 2) < 0.22) out.push({ t: o.t + dt, u: o.u, way: sideOf(o, p), sits: true, roll: dice(i, j + 3) });
  }));
  return out;
}
/** The side a bench looks to: the track it is nearer to. */
export const sideOf = (o: Standing, p: Platform): number => (o.u > middle(p) + 0.1 ? 1 : o.u < middle(p) - 0.1 || !p.tracks[1] ? -1 : 1);

/** Boards with the next trains, over the middle of a platform: t. */
export function boardsOf(st: Station, l: Level, p: Platform): number[] {
  const [t0, t1] = l.t as [number, number];
  return [0.22, 0.5, 0.78].flatMap((f) => {
    for (let d = 0; d < 14; d += 1) for (const s of [1, -1]) {
      const t = t0 + (t1 - t0) * f + d * s;
      if (freeOn(st, l, t, middle(p), -1.2)) return [t];
    }
    return [];
  });
}

/** Escalators beside the stairs inside a station: the sides of the moving steps and which way they go; the rest is stairs. */
export interface Escalator {
  stair: Station['stairs'][number];
  m0: number;
  m1: number;
  /** 1 = up. */
  way: 1 | -1;
}
/** Steps, and with both balustrades. */
const STEPS = 1.0;
export const ESCALATOR = 1.4;
export const escalatorsOf = (st: Station): Escalator[] => st.stairs.filter((f) => !f.street && !f.half).flatMap((stair): Escalator[] => {
  const wide = stair.m1 - stair.m0;
  const side = (ESCALATOR - STEPS) / 2;
  if (wide < 3.2) return [];
  const right: Escalator = { stair, m0: stair.m1 - side - STEPS, m1: stair.m1 - side, way: 1 };
  return wide < 4.5 ? [right] : [right, { stair, m0: stair.m0 + side, m1: stair.m0 + side + STEPS, way: -1 }];
});
/** What is left of a stair for the steps that stand still. */
export function restOf(f: Station['stairs'][number]): [number, number] {
  const wide = f.m1 - f.m0;
  if (f.street || f.half || wide < 3.2) return [f.m0, f.m1];
  return [f.m0 + (wide < 4.5 ? 0 : ESCALATOR), f.m1 - ESCALATOR];
}

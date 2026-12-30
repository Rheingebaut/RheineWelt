// The underground: which rooms the stations have and where their walls stand (content/underground/ of the region, made by
// tools/traffic/underground.py). The picture and the solids are made from the same faces. Pure, no pictures in here.
import shut from '@region/content/underground/entrances.json';
import data from '@region/content/underground/stations.json';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { inside } from '../openings';
import { filled, type Pit } from '../levels';
import type { Solid } from '../stations/plan';

/** A height that changes evenly: at the origin, per metre along the platforms, per metre across. */
export type Plane = [number, number, number];
/** What a room is; `cap` = top of a parapet, nobody walks there; `open` = a stair under the sky, its top is where its wall ends. */
export type Look = 'hall' | 'bed' | 'tube' | 'foyer' | 'stair' | 'open' | 'cap';
/** One step of digging: in this rectangle (t from, to, u from, to) the air between two heights goes, other air comes. */
export interface Op {
  r: number[];
  lo: number;
  hi: number;
  air: [Plane, Plane, Look][];
}
export interface Stair {
  /** Runs along the platforms or across them. */
  axis: 't' | 'u';
  /** Foot and head on that axis, and the sides on the other one. */
  a: number;
  b: number;
  m0: number;
  m1: number;
  low: number;
  high: number;
  n: number;
  street?: boolean;
  /** … or to a platform of the railway. */
  trains?: boolean;
  /** One of two flights with a landing between them. */
  half?: boolean;
}
/** The platforms of one floor. */
export interface Level {
  rail: number;
  /** Ceiling over the platforms. */
  lid: number;
  t: number[];
  u: number[];
  /**
   * Across: the two edges where it is narrowest, and in short pieces all along, for it bends with its tracks; the tracks beside
   * it as t, u in turn, null = a wall; the names of the tracks.
   */
  platforms: { u: number[]; edges: number[][]; tracks: (number[] | null)[]; names: string[] }[];
}
export type Platform = Level['platforms'][number];
export interface Lift {
  t: number;
  u: number;
  low: number;
  top: number;
  /** Heights of the floors where it has doors. */
  doors: number[];
  /** Height of the street, if it goes up there. */
  street?: number;
}
export interface Station {
  name: string;
  colour: number;
  /** Middle of the platforms, and their direction. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** From the upper one down. */
  levels: Level[];
  /** Floor and ceiling of the halls above, and where they are: t from, to, u from, to, and the ceiling if it is another one. */
  floor: number;
  lid: number;
  foyers: number[][];
  ops: Op[];
  stairs: Stair[];
  lifts: Lift[];
  /** Round each stair to the street: from where its parapet stands, the ground along both sides and the end (t, u, height), the post with the sign. */
  entrances: { base: number; /** Where its outer side ends: the ground of the world sinks there. */ deep: number; rims: number[][]; post: number[]; way: number; axis: 't' | 'u'; /** It leads to trains: no sign of the underground at its head. */ trains?: boolean }[];
  /** Mouths of the tubes: t, which end, u from, to, floor, top. */
  gates: number[][];
  /** Openings in the ground, and roofs of the map that the stairs stand for: x, z in turn. */
  holes: number[][];
  gone: number[][];
  columns: number[][];
  posts: number[][];
  /** Of a station below a railway station, whose stairs lead into its passage. What goes of the houses there: middle x, z, direction, half its length and width, heights from, to; the last one is the front door. */
  carves?: number[][];
  /** Outlines in which decks of the world's bridges are left out: x, z in turn. */
  clear?: number[][];
  /** Where one walks out on the level: as `gates`. */
  open?: number[][];
  /** How one walks in: t, u and height outside, t, u inside. */
  ways?: number[][];
  /** Posts with the sign that stand by themselves: t, u, height, which way they are wide. */
  marks?: [number, number, number, 't' | 'u'][];
  boards?: [number, number, string][];
  /** Shop windows: t from, to, u of the wall, which way it looks, what is sold. */
  shops?: [number, number, number, number, string][];
}
export const STATIONS = (data as unknown as { stations: Station[] }).stations;
/** Stairs to stops whose hall the game does not have: one flight down to a landing with a closed shutter. No levels, one stair each. */
export const ENTRANCES = (shut as unknown as { entrances: (Station & { id: string })[] }).entrances;
/** What the survey has of the real pits round all stairs to the street (levels.ts fills them). */
export const PITS = (shut as unknown as { pits: Pit[] }).pits;
let all: readonly Station[] | null = null;
/** All there is to walk down into; without the switch `stairHeads` only the stations. Asked once. */
export const places = (): readonly Station[] => (all ??= isOn('stairHeads') ? [...STATIONS, ...ENTRANCES] : STATIONS);

/** t, height, u */
export type P3 = [number, number, number];
export interface Face {
  look: Look;
  p: P3[];
}
export interface Rooms {
  /** Seen from above. */
  floors: Face[];
  /** Seen from below. */
  ceilings: Face[];
  /** Lower left, lower right, upper right, upper left, seen from inside. */
  walls: Face[];
}

export const worldOf = (s: Pick<Station, 'x' | 'z' | 'dx' | 'dz'>, t: number, u: number): { x: number; z: number } => ({ x: s.x + s.dx * t - s.dz * u, z: s.z + s.dz * t + s.dx * u });
export const localOf = (s: Pick<Station, 'x' | 'z' | 'dx' | 'dz'>, x: number, z: number): [number, number] => [(x - s.x) * s.dx + (z - s.z) * s.dz, (z - s.z) * s.dx - (x - s.x) * s.dz];

interface Air {
  f: Plane;
  c: Plane;
  k: Look;
}
const TINY = 1e-4;
const at = (p: Plane, t: number, u: number): number => p[0] + p[1] * t + p[2] * u;
const same = (a: Plane, b: Plane): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const sorted = (v: number[]): number[] => [...v].sort((a, b) => a - b).filter((q, i, l) => !i || q - l[i - 1]! > 1e-3);

/** Digs the station: every step cuts the rectangles into cells, each cell knows its air from floor to ceiling. Closed all round by its making. */
export function digStation(s: Pick<Station, 'ops'>): Rooms {
  const [ts, us] = [0, 2].map((k) => sorted(s.ops.flatMap((o) => [o.r[k]!, o.r[k + 1]!]))) as [number[], number[]];
  const [n, m] = [ts.length - 1, us.length - 1];
  const cells: Air[][] = Array.from({ length: n * m }, () => []);
  const first = (list: number[], v: number): number => list.findIndex((q) => Math.abs(q - v) < 2e-3);
  for (const { r, lo, hi, air } of s.ops) {
    const [i0, i1, j0, j1] = [first(ts, r[0]!), first(ts, r[1]!), first(us, r[2]!), first(us, r[3]!)];
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const [t, u] = [(ts[i]! + ts[i + 1]!) / 2, (us[j]! + us[j + 1]!) / 2];
      const rest = cells[i * m + j]!.flatMap((a): Air[] => {
        const [f, c] = [at(a.f, t, u), at(a.c, t, u)];
        if (c <= lo + TINY || f >= hi - TINY) return [a];
        const out: Air[] = [];
        if (f < lo - TINY) out.push({ ...a, c: [lo, 0, 0] });
        if (c > hi + TINY) out.push({ ...a, f: [hi, 0, 0] });
        return out;
      });
      for (const [f, c, k] of air) rest.push({ f, c, k });
      cells[i * m + j] = rest;
    }
  }
  const out: Rooms = { floors: [], ceilings: [], walls: [] };
  // floors and ceilings, neighbours along the platforms as one
  const flat = (of: 'f' | 'c', to: Face[]): void => {
    for (let j = 0; j < m; j++) {
      let open: { i: number; p: Plane; k: Look }[] = [];
      for (let i = 0; i <= n; i++) {
        const here = i < n ? cells[i * m + j]!.filter((a) => !(of === 'c' && a.k === 'open')) : [];
        const next: typeof open = [];
        for (const a of here) next.push(open.find((o) => o.k === a.k && same(o.p, a[of])) ?? { i, p: a[of], k: a.k });
        for (const o of open) if (!next.includes(o)) {
          const [t0, t1, u0, u1] = [ts[o.i]!, ts[i]!, us[j]!, us[j + 1]!];
          const q = (t: number, u: number): P3 => [t, at(o.p, t, u), u];
          to.push({ look: o.k, p: of === 'f' ? [q(t0, u0), q(t0, u1), q(t1, u1), q(t1, u0)] : [q(t0, u0), q(t1, u0), q(t1, u1), q(t0, u1)] });
        }
        open = next;
      }
    }
  };
  flat('f', out.floors);
  flat('c', out.ceilings);
  // and those beside each other as one
  const joinAcross = (list: Face[]): Face[] => {
    const done: Face[] = [];
    const ends = new Map<string, Face>();
    // every ring has its corners at the least and at the greatest u
    const side = (f: Face, u: number): string => f.look + f.p.filter((q) => q[2] === u).map((q) => `${q[0].toFixed(3)} ${q[1].toFixed(4)}`).sort().join(' ');
    for (const f of list) {
      const [u0, u1] = [Math.min(...f.p.map((q) => q[2])), Math.max(...f.p.map((q) => q[2]))];
      const level = f.p.every((q) => q[1] === f.p[0]![1]);
      const before = level ? ends.get(`${u0} ${side(f, u0)}`) : undefined;
      if (before) {
        ends.delete(`${u0} ${side(f, u0)}`);
        before.p = before.p.map((q): P3 => (q[2] === u0 ? [q[0], q[1], u1] : q));
      } else done.push(f);
      if (level) ends.set(`${u1} ${side(f, u1)}`, before ?? f);
    }
    return done;
  };
  out.floors = joinAcross(out.floors);
  out.ceilings = joinAcross(out.ceilings);
  // walls: where there is air here and none beside it
  type Piece = { a: number; b: number; y: [number, number, number, number]; k: Look };
  const edge = (mine: Air[], theirs: Air[], a: number, b: number, y: (p: Plane, v: number) => number): Piece[] => {
    const pieces: Piece[] = [];
    for (const o of mine) {
      const cuts = [0, 1];
      const lines = [o.f, o.c, ...theirs.flatMap((q) => [q.f, q.c])].map((p) => [y(p, a), y(p, b)] as const);
      for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
        const [d0, d1] = [lines[i]![0] - lines[j]![0], lines[i]![1] - lines[j]![1]];
        if (d0 * d1 < 0) cuts.push(d0 / (d0 - d1));
      }
      const parts = sorted(cuts);
      for (let q = 0; q + 1 < parts.length; q++) {
        const [f0, f1] = [parts[q]!, parts[q + 1]!];
        const mid = a + ((b - a) * (f0 + f1)) / 2;
        // from the floor up: what the other side leaves closed
        let low = o.f;
        const beside = theirs.filter((v) => y(v.c, mid) > y(o.f, mid) + TINY && y(v.f, mid) < y(o.c, mid) - TINY).sort((v, w) => y(v.f, mid) - y(w.f, mid));
        const put = (p: Plane, r: Plane): void => {
          if (y(r, mid) - y(p, mid) < 2e-3) return;
          const [v0, v1] = [a + (b - a) * f0, a + (b - a) * f1];
          pieces.push({ a: v0, b: v1, y: [y(p, v0), y(p, v1), Math.max(y(p, v1), y(r, v1)), Math.max(y(p, v0), y(r, v0))], k: o.k });
        };
        for (const v of beside) {
          if (y(v.f, mid) > y(low, mid)) put(low, v.f);
          if (y(v.c, mid) > y(low, mid)) low = v.c;
        }
        if (y(o.c, mid) > y(low, mid)) put(low, o.c);
      }
    }
    return pieces;
  };
  const NONE: Air[] = [];
  const gather = (count: number, long: number[], get: (i: number) => [Air[], Air[]], y: (p: Plane, v: number) => number, put: (q: Piece) => void): void => {
    let open: Piece[] = [];
    for (let i = 0; i <= count; i++) {
      const here = i < count ? edge(...get(i), long[i]!, long[i + 1]!, y) : [];
      for (const q of here) {
        const [y0, y1, y2, y3] = q.y;
        const before = Math.abs(y0 - y1) < TINY && Math.abs(y2 - y3) < TINY ? open.find((o) => o.k === q.k && Math.abs(o.b - q.a) < TINY && o.y.every((v, k) => Math.abs(v - q.y[k]!) < TINY)) : undefined;
        if (before) q.a = before.a;
        if (before) open = open.filter((o) => o !== before);
      }
      for (const o of open) put(o);
      open = here;
    }
  };
  for (let i = 0; i <= n; i++) for (const side of [-1, 1]) {
    // across the platforms, at t = ts[i]; the air lies on this side of it
    const [mine, other] = side < 0 ? [i - 1, i] : [i, i - 1];
    if (mine < 0 || mine >= n) continue;
    const t = ts[i]!;
    gather(m, us, (j) => [cells[mine * m + j]!, other < 0 || other >= n ? NONE : cells[other * m + j]!], (p, u) => at(p, t, u), ({ a, b, y, k }) => {
      const p: P3[] = [[t, y[0], a], [t, y[1], b], [t, y[2], b], [t, y[3], a]];
      out.walls.push({ look: k, p: side < 0 ? p : [p[1]!, p[0]!, p[3]!, p[2]!] });
    });
  }
  for (let j = 0; j <= m; j++) for (const side of [-1, 1]) {
    const [mine, other] = side < 0 ? [j - 1, j] : [j, j - 1];
    if (mine < 0 || mine >= m) continue;
    const u = us[j]!;
    gather(n, ts, (i) => [cells[i * m + mine]!, other < 0 || other >= m ? NONE : cells[i * m + other]!], (p, t) => at(p, t, u), ({ a, b, y, k }) => {
      const p: P3[] = [[a, y[0], u], [b, y[1], u], [b, y[2], u], [a, y[3], u]];
      out.walls.push({ look: k, p: side < 0 ? [p[1]!, p[0]!, p[3]!, p[2]!] : p });
    });
  }
  // where a tube goes on there is no wall
  const gates = [...((s as Station).gates ?? []), ...((s as Station).open ?? [])];
  out.walls = out.walls.filter(({ p }) => !gates.some(([t, , u0, u1, y0, y1]) => p.every((q) => Math.abs(q[0] - t!) < 0.01 && q[2] > u0! - 0.01 && q[2] < u1! + 0.01 && q[1] > y0! - 0.05 && q[1] < y1! + 0.05)));
  return out;
}

const dug = new Map<Station, Rooms>();
export function rooms(s: Station): Rooms {
  let r = dug.get(s);
  if (!r) dug.set(s, (r = digStation(s)));
  return r;
}

/** Metres over the rail. */
export const EDGE = 0.95;
export const middle = (p: Platform): number => (p.u[0]! + p.u[1]!) / 2;
/** Where a track lies across, by a place along it. */
export function trackAt(line: readonly number[], t: number): number {
  let i = 0;
  while (i + 4 < line.length && line[i + 2]! < t) i += 2;
  const [t0, u0, t1, u1] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
  return u0 + (u1 - u0) * Math.max(0, Math.min(1, (t - t0) / (t1 - t0 || 1)));
}
/** The platforms whose floor a stair begins or ends on. */
export const levelAt = (s: Station, y: number): Level | undefined => s.levels.find((l) => Math.abs(l.rail + EDGE - y) < 0.05);

const wells = new Map<number, Box[]>();
interface Box {
  s: Station;
  r: [number, number, number, number];
}
const WELL = 16;
/** Is that in the opening of a stair to the street, on its parapet, or where a lift stands? Nobody of the town walks or drives there. */
export function atWell(x: number, z: number, margin = 0): boolean {
  if (!wells.size) for (const s of places()) {
    const street = s.stairs.filter((f) => f.street);
    for (const r of [...street.map((f): Box['r'] => {
      const [a, b] = [Math.min(f.a, f.b) - THICK, Math.max(f.a, f.b)];
      const [m0, m1] = [f.m0 - THICK, f.m1 + THICK];
      return f.axis === 't' ? [a, b, m0, m1] : [m0, m1, a, b];
    }), ...s.lifts.filter((l) => l.street !== undefined).map((l): Box['r'] => [l.t - 1.05, l.t + 1.05, l.u - 1.05, l.u + 1.05])]) {
      const c = worldOf(s, (r[0] + r[1]) / 2, (r[2] + r[3]) / 2);
      const reach = Math.hypot(r[1] - r[0], r[3] - r[2]) / 2 + 2;
      for (let i = Math.floor((c.x - reach) / WELL); i <= Math.floor((c.x + reach) / WELL); i++) for (let j = Math.floor((c.z - reach) / WELL); j <= Math.floor((c.z + reach) / WELL); j++) {
        const k = i * 100003 + j;
        wells.set(k, [...(wells.get(k) ?? []), { s, r }]);
      }
    }
  }
  return (wells.get(Math.floor(x / WELL) * 100003 + Math.floor(z / WELL)) ?? []).some(({ s, r }) => {
    const [t, u] = localOf(s, x, z);
    return t > r[0] - margin && t < r[1] + margin && u > r[2] - margin && u < r[3] + margin;
  });
}

/** Metres of the way in before the head of a stair, and how far it is wider than the stair on each side. */
const FORE = { long: 2.5, more: 0.45 };
/** Before the heads of the stairs to the street: corners x, z in turn. Nothing of the map stands there. */
export const forecourts = (s: Station): [number, number][][] => s.stairs.filter((f) => f.street && !f.trains).map((f) => {
  const [a, b] = [f.b, f.b + Math.sign(f.b - f.a) * FORE.long];
  const [m0, m1] = [f.m0 - FORE.more, f.m1 + FORE.more];
  return ([[a, m0], [b, m0], [b, m1], [a, m1]] as const).map(([v, m]) => {
    const { x, z } = f.axis === 't' ? worldOf(s, v, m) : worldOf(s, m, v);
    return [x, z];
  });
});
let courts: [number, number][][] | null = null;
/** Would a wall or a fence of the map stand on the parapet of a stair, or in the way to it? The parapets stand for those. */
export function inStairsWay(x: number, z: number): boolean {
  if (!isOn('stairHeads') || !isOn('underground')) return false;
  if (atWell(x, z, 0.6)) return true;
  courts ??= places().flatMap(forecourts);
  return courts.some((o) => Math.abs(o[0]![0] - x) < 15 && Math.abs(o[0]![1] - z) < 15 && inside(o, x, z));
}
/** Across the head of every stair to the street, two points each: a car stops there, somebody on foot does not. */
export const carStops = (s: Station): [number, number][][] => s.stairs.filter((f) => f.street && !f.trains).map((f) => {
  const v = f.b - Math.sign(f.b - f.a) * 0.3;
  return [f.m0, f.m1].map((m) => {
    const { x, z } = f.axis === 't' ? worldOf(s, v, m) : worldOf(s, m, v);
    return [x, z];
  });
});

/** The street at the heads of its stairs, by the nearest: what stands there needs no ground that is loaded. */
export const headAt = (s: Station) => (x: number, z: number): number | null => {
  const heads = carStops(s).map(([a, b]) => Math.hypot((a![0] + b![0]) / 2 - x, (a![1] + b![1]) / 2 - z));
  return s.stairs.filter((f) => f.street && !f.trains)[heads.indexOf(Math.min(...heads))]?.high ?? null;
};

/** Height of a parapet over the ground beside it, and its thickness. */
export const PARAPET = 1.05;
export const THICK = 0.25;

const fan = (s: Station, list: readonly P3[][]): Solid => {
  const v: number[] = [];
  const indices: number[] = [];
  for (const ring of list) {
    const first = v.length / 3;
    for (const [t, y, u] of ring) {
      const { x, z } = worldOf(s, t, u);
      v.push(x, y, z);
    }
    for (let i = 1; i + 1 < ring.length; i++) indices.push(first, first + i, first + i + 1);
  }
  return { vertices: Float32Array.from(v), indices: Uint32Array.from(indices) };
};

/** What carries him: all floors but the tops of parapets. */
export const floorsOf = (s: Station): Solid => fan(s, rooms(s).floors.filter((f) => f.look !== 'cap').map((f) => f.p));

/** What stops him, and the camera behind him. */
export function wallsOf(s: Station): Solid {
  const { floors, ceilings, walls } = rooms(s);
  // an edge as high as the floor would catch his foot
  const low = walls.map(({ p }) => p.map((q, i): P3 => (i > 1 ? [q[0], q[1] - 0.03, q[2]] : q))).filter((p) => p[2]![1] >= p[1]![1] && p[3]![1] >= p[0]![1]);
  return fan(s, [...low, ...ceilings.map((f) => f.p), ...floors.filter((f) => f.look === 'cap').map((f) => f.p), ...parapets(s).map((q) => q.p), ...housings(s)]);
}

/** The four sides of every lift that stands in the street. */
const housings = (s: Station): P3[][] => s.lifts.flatMap(({ t, u, top, street }) => street === undefined ? [] : [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]].map(([a, b, c, d]): P3[] => {
  const [p, q] = [[t + a!, u + b!], [t + c!, u + d!]] as [number, number][] as [[number, number], [number, number]];
  return [[p[0], street, p[1]], [q[0], street, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]];
}));

/** The parapets round the stairs to the street: inner side, top, outer side. */
export function parapets(s: Station): { p: P3[]; top: boolean }[] {
  const out: { p: P3[]; top: boolean }[] = [];
  for (const e of s.entrances) {
    // a platform of the railway lies over the head of this one, with walls of its own
    if (e.trains && isOn('stations')) continue;
    // the middle of the opening tells which side is the inner one
    const all = e.rims.flatMap((r) => Array.from({ length: r.length / 3 }, (_, i) => [r[i * 3]!, r[i * 3 + 1]!] as const));
    const [ct, cu] = [0, 1].map((k) => (Math.min(...all.map((q) => q[k]!)) + Math.max(...all.map((q) => q[k]!))) / 2) as [number, number];
    // where the pit of the survey is filled the outer side ends in the street; deeper it would hang into the room at the foot
    const { x, z } = worldOf(s, ct, cu);
    const deep = isOn('stairHeads') && PITS.some((q) => filled(q, x, z, -1e3) > 0) ? e.base : e.deep;
    for (const r of e.rims) for (let i = 0; i + 5 < r.length; i += 3) {
      const [t0, u0, g0, t1, u1, g1] = r.slice(i, i + 6) as [number, number, number, number, number, number];
      const long = Math.hypot(t1 - t0, u1 - u0);
      if (long < 0.01) continue;
      let [nt, nu] = [-(u1 - u0) / long, (t1 - t0) / long];
      if ((ct - t0) * nt + (cu - u0) * nu < 0) [nt, nu] = [-nt, -nu];
      const h = THICK / 2;
      const inner = (t: number, u: number, y: number): P3 => [t + nt * h, y, u + nu * h];
      const outer = (t: number, u: number, y: number): P3 => [t - nt * h, y, u - nu * h];
      const [y0, y1] = [g0 + PARAPET, g1 + PARAPET];
      const [lt, lu] = [(t1 - t0) / long, (u1 - u0) / long];
      const quad = (p: P3[], to: P3): void => {
        const n = normalOf(p);
        out.push({ p: n[0] * to[0] + n[1] * to[1] + n[2] * to[2] < 0 ? [...p].reverse() : p, top: to[1] > 0 });
      };
      quad([inner(t0, u0, e.base), inner(t1, u1, e.base), inner(t1, u1, y1), inner(t0, u0, y0)], [nt, 0, nu]);
      quad([outer(t0, u0, Math.min(deep, g0 - 0.4)), outer(t1, u1, Math.min(deep, g1 - 0.4)), outer(t1, u1, y1), outer(t0, u0, y0)], [-nt, 0, -nu]);
      quad([inner(t0, u0, y0), inner(t1, u1, y1), outer(t1, u1, y1), outer(t0, u0, y0)], [0, 1, 0]);
      if (i === 0) quad([outer(t0, u0, e.base), inner(t0, u0, e.base), inner(t0, u0, y0), outer(t0, u0, y0)], [-lt, 0, -lu]);
      if (i + 8 >= r.length) quad([inner(t1, u1, e.base), outer(t1, u1, e.base), outer(t1, u1, y1), inner(t1, u1, y1)], [lt, 0, lu]);
    }
  }
  return out;
}

/** The first triangle's normal in (t, height, u), which is turned like (x, y, z). */
export function normalOf([a, b, c]: readonly P3[]): P3 {
  const [p, q] = [[b![0] - a![0], b![1] - a![1], b![2] - a![2]], [c![0] - a![0], c![1] - a![1], c![2] - a![2]]] as [P3, P3];
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
}
/** Lifts: housings that stop him; the shaft in the rooms is closed already, this is what stands in the street. */
export const liftBoxes = (s: Station): BoxCollision[] => s.lifts.map(({ t, u, low, top }) => ({ ...worldOf(s, t, u), y0: low - 0.1, y1: top, hx: 1.05, hz: 1.05, rotation: Math.atan2(-s.dx, -s.dz) }));

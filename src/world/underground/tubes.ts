// The tubes between the stations: one for each track, swept along the middle of the track (content/underground/tubes.json).
// Where two tubes run into each other the walls between them are left out. Three shapes of tube: a box (near stations, junctions
// and mouths, and where two tracks lie side by side; with a row of columns where there is room between them), a round one for a
// track by itself, and a large round one for both tracks where the town was bored through with a shield. Pure, no pictures in here.
import data from '@region/content/underground/tubes.json';
import { boundsOf } from '../lines';
import type { Solid } from '../stations/plan';
import { localOf, STATIONS } from './plan';

interface Tubes {
  /** Half the width; the floor under the rail; the clear height over it. */
  half: number;
  bed: number;
  clear: number;
  /** The concrete frame at a mouth reaches from, to, metres along the track. */
  portal: number[];
  /** x, height of the rail, z, … */
  tubes: number[][];
  /** Where a tube comes out: the direction out of it, height of the rail, top of the frame. */
  mouths: { x: number; z: number; dx: number; dz: number; y: number; top: number; /** Height of the rail at the outer end of the frame. */ lid: number }[];
  /** Walls of the map across a mouth, which the frame stands for: x, z in turn. */
  gone: number[][];
  /** Where a shield was used, with a lining of segments: x from, to, z from, to. */
  shield: number[];
}
export const TUBES = data as unknown as Tubes;

/** x, height, z */
export type Point = [number, number, number];
export type Part = 'floor' | 'wall' | 'ceiling';
/** What the picture shows: concrete with the joints of its boards, rings of segments, the underside of a lid, the bed of the track. */
export type Skin = 'cast' | 'rings' | 'lid' | 'bed';
export interface Panel {
  part: Part;
  /** Three or four corners, anticlockwise seen from inside. */
  p: Point[];
  /** Of each corner: metres along the tube, and up the wall or across the floor. */
  at: [number, number][];
  skin: Skin;
}
/** A piece of tube with a wall as high as itself on this side: things hang on it. */
export interface Run {
  a: Spot;
  b: Spot;
  side: -1 | 1;
}
/** A square of the town with what of the tubes lies in it. */
export interface Chunk {
  id: string;
  x: number;
  z: number;
  panels: Panel[];
  runs: Run[];
  /** The middle of a track, and metres along. */
  rails: { a: Spot; b: Spot }[];
  /** … place, and direction off the wall; none = under the ceiling. */
  lamps: { at: Point; ux: number; uz: number; along: [number, number] }[];
  /** Signals on the right wall: the same, how far the wall is behind it, and the way the trains go. */
  signals: { at: Point; ux: number; uz: number; dx: number; dz: number; back: number }[];
}

/** Metres of a square. */
export const SQUARE = 64;
/** Walls are looked at in pieces of this length where another tube is near. */
const FINE = 1;
/** One lamp every so many metres. */
export const LAMPS = 12;
/** … and before a station, so many metres before it: the driver sees it come. */
const NEAR = 4;
const APPROACH = 48;
/** A signal so far behind a station, or behind the beginning of a tube, and then one every so many metres. */
const LEAVES = 3;
const SIGNALS = 220;

export interface Spot {
  x: number;
  y: number;
  z: number;
  /** Direction across, to the right. */
  rx: number;
  rz: number;
  s: number;
  /** So much higher is the ceiling here. */
  up: number;
  /** In a round tube: its radius, how far to the right its middle is, whether segments line it, and which piece of round tube it is. */
  arch?: Arch;
  /** Another track beside this one in the same room: how far to the right of it, metres. */
  mate?: number;
}
interface Arch {
  r: number;
  u: number;
  rings: boolean;
  run: number;
  /** The other track of the two draws it. */
  mute: boolean;
}
/** Middle of a round tube over the rail; radius for one track and for two. */
const ARCH_Y = 1.95;
const ONE = 2.75;
const BOTH = 4.4;
/** A round tube is at least so long. */
const ARCH_LEAST = 24;
/** Metres between two tracks between which there is room for columns; from one opening to the next, and how long it is. */
const APART = [4.05, 6.3] as const;
const COLUMNS = 5.6;
const OPENING = 4.6;

/** How far to the right the wall is, so high over the rail; `side` -1 = the left one. */
export function wallAt(q: Spot, side: number, up: number, half = TUBES.half): number {
  if (!q.arch) return side * half;
  const { r, u } = q.arch;
  return u + side * Math.sqrt(Math.max(0, r * r - (up - ARCH_Y) ** 2));
}
/** The height of the ceiling over the rail, so far to the right. */
export function topAt(q: Spot, u: number, clear = TUBES.clear): number {
  if (!q.arch) return clear + q.up;
  return ARCH_Y + Math.sqrt(Math.max(0, q.arch.r ** 2 - (u - q.arch.u) ** 2));
}
export const placeOf = (q: Spot, u: number, up: number): Point => [q.x + q.rx * u, q.y + up, q.z + q.rz * u];
/** A place between two spots; on the straight line between their walls, too. */
export function between(a: Spot, b: Spot, f: number): Spot {
  const m = (v: number, w: number): number => v + (w - v) * f;
  const arch = a.arch && b.arch && a.arch.run === b.arch.run ? { ...a.arch, u: m(a.arch.u, b.arch.u) } : undefined;
  return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), rx: m(a.rx, b.rx), rz: m(a.rz, b.rz), s: m(a.s, b.s), up: m(a.up, b.up), ...(arch && { arch }), ...(a.mate !== undefined && b.mate !== undefined && { mate: m(a.mate, b.mate) }) };
}

/** At a mouth the track bends upwards: the ceiling is higher there, for the collector, and comes down over so many metres. */
const HIGHER = 0.2;
const EASES = 25;
/** Metres of a car's body. */
const CAR = 14;
const raised = (x: number, z: number): number => HIGHER * Math.max(0, ...TUBES.mouths.map((m) => 1 - Math.max(0, Math.hypot(m.x - x, m.z - z) - 3) / EASES));

/** The middle line with a direction across at every point, so that neighbouring pieces meet. */
function spots(line: readonly number[]): Spot[] {
  const n = line.length / 3;
  let s = 0;
  const out = Array.from({ length: n }, (_, i): Spot => {
    const [x, y, z] = [line[i * 3]!, line[i * 3 + 1]!, line[i * 3 + 2]!];
    const [p, q] = [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
    const [dx, dz] = [line[q * 3]! - line[p * 3]!, line[q * 3 + 2]! - line[p * 3 + 2]!];
    const long = Math.hypot(dx, dz) || 1;
    if (i) s += Math.hypot(x - line[i * 3 - 3]!, z - line[i * 3 - 1]!);
    return { x, y, z, rx: -dz / long, rz: dx / long, s, up: raised(x, z) };
  });
  // where the track begins to climb, a car lies as a straight bar over the hollow, and its collector comes nearer to the ceiling
  const yAt = (v: number): number => {
    let i = 0;
    while (i + 2 < n && out[i + 1]!.s < v) i++;
    const [a, b] = [out[i]!, out[i + 1]!];
    return a.y + (b.y - a.y) * Math.max(0, Math.min(1, (v - a.s) / (b.s - a.s || 1)));
  };
  const over = out.map((o) => (n > 1 ? (yAt(o.s - CAR / 2) + yAt(o.s + CAR / 2)) / 2 - o.y : 0));
  out.forEach((o) => out.forEach((q, i) => { if (Math.abs(q.s - o.s) < CAR && over[i]! > 0.01) o.up = Math.max(o.up, over[i]! + 0.08); }));
  return out;
}

interface Bit {
  tube: number;
  a: Spot;
  b: Spot;
}
const CELL = 8;
const keyOf = (x: number, z: number): number => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);

/** Is this place in the hall of a station? The tube ends there. */
export function inHall(x: number, y: number, z: number): boolean {
  return STATIONS.some((s) => {
    if (Math.abs(s.x - x) > 200 || Math.abs(s.z - z) > 200) return false;
    const [t, u] = localOf(s, x, z);
    return s.levels.some((l) => t > l.t[0]! - 1 && t < l.t[1]! + 1 && u > l.u[0]! && u < l.u[1]! && y > l.rail - 1 && y < l.lid);
  });
}

/** Shortly before a station, or behind it. */
const nearHall = (x: number, y: number, z: number): boolean => STATIONS.some((s) => {
  if (Math.abs(s.x - x) > 200 || Math.abs(s.z - z) > 200) return false;
  const [t, u] = localOf(s, x, z);
  return s.levels.some((l) => t > l.t[0]! - APPROACH && t < l.t[1]! + APPROACH && Math.abs(y - l.rail) < 2 && u > l.u[0]! - 6 && u < l.u[1]! + 6);
});

interface Beside {
  tube: number;
  /** Place along the other one, how far to the right of this one it is, how much higher. */
  s: number;
  u: number;
  dy: number;
  d: number;
}
/** The nearest place of every other tube beside this one. */
function besideOf(lines: readonly Spot[][]): (tube: number, q: Spot, reach?: number) => Beside[] {
  const box = lines.map((l) => [Math.min(...l.map((q) => q.x)), Math.max(...l.map((q) => q.x)), Math.min(...l.map((q) => q.z)), Math.max(...l.map((q) => q.z))] as const);
  return (tube, q, reach = 8) => lines.flatMap((l, k): Beside[] => {
    const [x0, x1, z0, z1] = box[k]!;
    if (k === tube || q.x < x0 - reach || q.x > x1 + reach || q.z < z0 - reach || q.z > z1 + reach) return [];
    let best: Beside | null = null;
    for (let i = 0; i + 1 < l.length; i++) {
      const [a, b] = [l[i]!, l[i + 1]!];
      if (Math.abs(a.x - q.x) > reach + 12 || Math.abs(a.z - q.z) > reach + 12) continue;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const f = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const [ox, oz] = [a.x + dx * f - q.x, a.z + dz * f - q.z];
      const d = Math.hypot(ox, oz);
      if (d < reach && d < (best?.d ?? Infinity)) best = { tube: k, s: a.s + (b.s - a.s) * f, u: ox * q.rx + oz * q.rz, dy: a.y + (b.y - a.y) * f - q.y, d };
    }
    return best ? [best] : [];
  });
}

/** Is a room of a station so near, between these heights over the rail? */
function roomNear(q: Spot, u: number, reach: number, low: number, high: number): boolean {
  const [x, z] = [q.x + q.rx * u, q.z + q.rz * u];
  return STATIONS.some((s) => {
    if (Math.abs(s.x - x) > 260 || Math.abs(s.z - z) > 260) return false;
    const [t, v] = localOf(s, x, z);
    return s.ops.some(({ r, lo, hi }) => hi > q.y + low && lo < q.y + high && Math.hypot(Math.max(0, r[0]! - t, t - r[1]!), Math.max(0, r[2]! - v, v - r[3]!)) < reach);
  });
}
const mouthNear = (q: Spot): number => Math.min(...TUBES.mouths.map((m) => Math.hypot(m.x - q.x, m.z - q.z)));

const spotAt = (l: readonly Spot[], s: number): Spot => {
  let i = 0;
  while (i + 2 < l.length && l[i + 1]!.s <= s) i++;
  const [a, b] = [l[i]!, l[i + 1]!];
  return between(a, b, Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1))));
};
/** A corner of the tube exactly there. */
function corner(l: Spot[], s: number): Spot {
  const near = l.find((q) => Math.abs(q.s - s) < 0.02);
  if (near) return near;
  const q = spotAt(l, s);
  l.splice(l.findIndex((o) => o.s > s), 0, q);
  return q;
}

/** An opening between two tubes: from, to along each, and on which side of it. */
interface Opening {
  tube: number;
  from: number;
  to: number;
  side: -1 | 1;
  other: { tube: number; from: number; to: number; side: -1 | 1 };
}

/** Decides the shape of the tubes; adds corners where it changes. */
function shape(lines: Spot[][], { half, shield }: Tubes): Opening[] {
  const beside = besideOf(lines);
  const [x0, x1, z0, z1] = shield as [number, number, number, number];
  const near = lines.map((l, tube) => l.map((q) => beside(tube, q)));
  const inShield = (q: Spot): boolean => q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1;
  let run = 0;
  /** Pieces in which every corner is fit, long enough. */
  const pieces = (l: readonly Spot[], fit: (q: Spot, i: number) => boolean): [number, number][] => {
    const out: [number, number][] = [];
    let from = -1;
    for (let i = 0; i <= l.length; i++) {
      const ok = i < l.length && fit(l[i]!, i);
      if (ok && from < 0) from = i;
      if (ok || from < 0) continue;
      if (l[i - 1]!.s - l[from]!.s >= ARCH_LEAST) out.push([from, i - 1]);
      from = -1;
    }
    return out;
  };
  // one round tube for both tracks
  const twin: { tube: number; from: number; to: number; mate: number; back: number; until: number }[] = [];
  lines.forEach((l, tube) => {
    const mate = (i: number): Beside | undefined => near[tube]![i]!.find((o) => Math.abs(o.u) > 2.9 && o.d < 3.8 && Math.abs(o.dy) < 0.3 && o.tube > tube);
    let who = -1;
    for (const [i, j] of pieces(l, (q, i) => {
      const m = mate(i);
      if (!m || !inShield(q) || (who >= 0 && i > 0 && mate(i - 1) && mate(i - 1)!.tube !== m.tube)) return false;
      who = m.tube;
      return near[tube]![i]!.every((o) => o === m || Math.abs(o.dy) > 7) && mouthNear(q) > 60 && !roomNear(q, m.u / 2, BOTH + 0.4, -0.4, ARCH_Y + BOTH + 0.4);
    })) {
      const [a, b] = [mate(i)!, mate(j)!];
      if (a.tube === b.tube) twin.push({ tube, from: l[i]!.s, to: l[j]!.s, mate: a.tube, back: Math.min(a.s, b.s), until: Math.max(a.s, b.s) });
    }
  });
  // and one for a track by itself
  lines.forEach((l, tube) => {
    for (const [i, j] of pieces(l, (q, i) => q.up < 0.1 && near[tube]![i]!.every((o) => o.d > 6.2 || Math.abs(o.dy) > 5.1) && mouthNear(q) > 45 && !roomNear(q, 0, ONE + 0.4, -0.4, ARCH_Y + ONE + 0.3))) {
      run++;
      for (let k = i; k <= j; k++) l[k]!.arch = { r: ONE, u: 0, rings: inShield(l[k]!), run, mute: false };
    }
  });
  // columns between two tracks
  const openings: Opening[] = [];
  lines.forEach((l, tube) => {
    const end = l[l.length - 1]!.s;
    const mate = new Map<number, Beside | null>();
    const at = (s: number): Beside | null => {
      const k = Math.round(s);
      if (!mate.has(k)) mate.set(k, ((): Beside | null => {
        const q = spotAt(l, k);
        const all = beside(tube, q, 13).filter((o) => Math.abs(o.dy) < 5.1);
        const m = all.find((o) => Math.abs(o.u) > APART[0] && o.d < APART[1] && Math.abs(o.dy) < 0.25);
        if (!m || q.arch || spotAt(lines[m.tube]!, m.s).arch || mouthNear(q) < 45 || roomNear(q, m.u / 2, m.d / 2 + half + 0.5, -0.5, 5.2)) return null;
        // nobody else in the room or in the way
        return all.every((o) => o === m || Math.abs(o.u - m.u / 2) > m.d / 2 + 2 * half + 0.3) ? m : null;
      })());
      return mate.get(k)!;
    };
    for (let s = COLUMNS; s + OPENING + 1 < end; s += COLUMNS) {
      const here = l.findIndex((q) => q.s > s);
      if (!near[tube]![here]!.some((o) => o.d > APART[0] - 0.5 && o.d < APART[1] + 0.5)) continue;
      const all = Array.from({ length: Math.ceil(OPENING) + 2 }, (_, i) => at(s - 0.7 + i));
      const m = all[0];
      if (!m || m.tube < tube || all.some((o) => o?.tube !== m.tube || Math.sign(o.u) !== Math.sign(m.u))) continue;
      const [a, b] = [spotAt(l, s), spotAt(l, s + OPENING)].map((q) => beside(tube, q, 13).find((o) => o.tube === m.tube)!) as [Beside, Beside];
      const other = lines[m.tube]!;
      const q = spotAt(other, a.s);
      const side = (Math.sign((spotAt(l, s).x - q.x) * q.rx + (spotAt(l, s).z - q.z) * q.rz) || 1) as -1 | 1;
      openings.push({ tube, from: s, to: s + OPENING, side: Math.sign(m.u) as -1 | 1, other: { tube: m.tube, from: a.s, to: b.s, side } });
    }
  });
  for (const o of twin) {
    run++;
    for (const [tube, from, to, mute] of [[o.tube, o.from, o.to, false], [o.mate, o.back, o.until, true]] as const) {
      corner(lines[tube]!, from);
      corner(lines[tube]!, to);
      for (const q of lines[tube]!) if (q.s > from - 0.02 && q.s < to + 0.02) {
        const m = beside(tube, q, 8).find((v) => v.tube === (mute ? o.tube : o.mate));
        q.arch = { r: BOTH, u: (m?.u ?? 0) / 2, rings: true, run, mute };
      }
    }
  }
  for (const o of openings) for (const k of [o, o.other]) for (const s of [k.from, k.to]) corner(lines[k.tube]!, s);
  // tracks side by side in one room share its floor
  lines.forEach((l, tube) => l.forEach((q) => {
    const m = beside(tube, q, 4).find((o) => Math.abs(o.u) > 2.5 && o.d < 2 * half && Math.abs(o.dy) < 0.03);
    if (m) q.mate = m.u;
  }));
  return openings;
}

/** Metres to the right, over the rail; round a tube, from the right foot over the crown to the left one. */
type Flat = readonly [number, number];
const FACETS = 14;
function archLine(a: Arch, bed: number): Flat[] {
  const n = a.r > ONE + 0.1 ? FACETS + 6 : FACETS;
  const low = Math.acos((ARCH_Y + bed) / a.r);
  return Array.from({ length: n + 1 }, (_, i): Flat => {
    const w = low + ((2 * Math.PI - 2 * low) * i) / n;
    return [a.u + a.r * Math.sin(w), ARCH_Y - a.r * Math.cos(w)];
  });
}

/** The wall across the tube where a box goes over into a round tube: what one of the two is larger than the other. */
function change(q: Spot, box: readonly Flat[], round: readonly Flat[], ahead: 1 | -1): Panel[] {
  const c: Flat = [q.arch!.u, 2];
  const angle = ([u, y]: Flat): number => Math.atan2(u - c[0], c[1] - y); // 0 = straight down, to the right first
  const full = (w: number): number => (w < 0 ? w + 2 * Math.PI : w);
  const turns = [...new Set([...box, ...round].map((p) => full(angle(p))))].sort((a, b) => a - b);
  const reach = (line: readonly Flat[], w: number): number => {
    const [du, dy] = [Math.sin(w), -Math.cos(w)];
    let far = 0;
    for (let i = 0; i < line.length; i++) {
      const [a, b] = [line[i]!, line[(i + 1) % line.length]!];
      const [eu, ey] = [b[0] - a[0], b[1] - a[1]];
      const det = du * ey - dy * eu;
      if (Math.abs(det) < 1e-9) continue;
      const [au, ay] = [a[0] - c[0], a[1] - c[1]];
      const t = (au * ey - ay * eu) / det;
      const k = (au * dy - ay * du) / det;
      if (t > 0 && k > -1e-6 && k < 1 + 1e-6) far = Math.max(far, t);
    }
    return far;
  };
  const out: Panel[] = [];
  const put = (list: Flat[], larger: boolean): void => {
    const p = list.map(([u, y]) => placeOf(q, u, y));
    const at = list.map(([u, y]): [number, number] => [u + 10, y + 0.17]);
    // seen from the larger one of the two
    const [a, b, d] = p as [Point, Point, Point];
    const n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])] as const;
    const forward = n[0] * q.rz - n[1] * q.rx;
    const want = larger ? ahead : -ahead;
    if (forward * want < 0) p.reverse(), at.reverse();
    out.push({ part: 'wall', p, at, skin: 'cast' });
  };
  const point = (w: number, r: number): Flat => [c[0] + Math.sin(w) * r, c[1] - Math.cos(w) * r];
  for (let i = 0; i + 1 < turns.length; i++) {
    const [v, w] = [turns[i]!, turns[i + 1]!];
    if (w - v < 1e-5) continue;
    const e = 1e-7; // a corner belongs to both sides
    const [b0, b1, r0, r1] = [reach(box, v + e), reach(box, w - e), reach(round, v + e), reach(round, w - e)];
    const [d0, d1] = [r0 - b0, r1 - b1];
    if (Math.abs(d0) < 1e-3 && Math.abs(d1) < 1e-3) continue;
    const [B0, B1, R0, R1] = [point(v, b0), point(w, b1), point(v, r0), point(w, r1)];
    if (Math.abs(d0) < 1e-3) put([B0, B1, R1], d1 > 0);
    else if (Math.abs(d1) < 1e-3) put([B0, B1, R0], d0 > 0);
    else if (d0 * d1 > 0) put([B0, B1, R1, R0], d0 > 0);
    else {
      // they cross in between
      const [eu, ey, fu, fy] = [B1[0] - B0[0], B1[1] - B0[1], R1[0] - R0[0], R1[1] - R0[1]];
      const t = ((R0[0] - B0[0]) * fy - (R0[1] - B0[1]) * fu) / (eu * fy - ey * fu);
      const X: Flat = [B0[0] + eu * t, B0[1] + ey * t];
      put([B0, X, R0], d0 > 0);
      put([X, B1, R1], d1 > 0);
    }
  }
  return out;
}

/** All tubes as panels, in squares. */
export function sweep(own: Tubes = TUBES): Map<string, Chunk> {
  const { tubes, half, bed, clear } = own;
  const lines = tubes.map(spots);
  const openings = shape(lines, own);
  const bits: Bit[] = [];
  const cells = new Map<number, Bit[]>();
  lines.forEach((l, tube) => {
    for (let i = 0; i + 1 < l.length; i++) {
      const bit = { tube, a: l[i]!, b: l[i + 1]! };
      bits.push(bit);
      const keys = new Set<number>();
      for (const x of [Math.min(bit.a.x, bit.b.x) - 3, (bit.a.x + bit.b.x) / 2, Math.max(bit.a.x, bit.b.x) + 3]) for (const z of [Math.min(bit.a.z, bit.b.z) - 3, (bit.a.z + bit.b.z) / 2, Math.max(bit.a.z, bit.b.z) + 3]) keys.add(keyOf(x, z));
      for (const k of keys) cells.set(k, [...(cells.get(k) ?? []), bit]);
    }
  });
  /** Floors and ceilings of the other tubes this place lies in; a bit of its own line counts too where the line comes back. */
  const others = (x: number, z: number, y: number, me: Bit): [number, number][] => {
    const out: [number, number][] = [];
    for (const o of cells.get(keyOf(x, z)) ?? []) {
      if (o.tube === me.tube && Math.abs(o.a.s - me.a.s) < 12) continue;
      const [dx, dz] = [o.b.x - o.a.x, o.b.z - o.a.z];
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const f = ((x - o.a.x) * dx + (z - o.a.z) * dz) / l2;
      if (f < -0.02 || f > 1.02) continue;
      if (Math.abs((x - o.a.x) * dz - (z - o.a.z) * dx) / Math.sqrt(l2) > half - 0.01) continue;
      const h = o.a.y + (o.b.y - o.a.y) * f;
      if (Math.abs(h - y) < clear) out.push([h - bed, h + clear]);
    }
    return out;
  };
  // where two tubes are one room its ceiling is the higher one of the two
  const ups = lines.map((l) => l.map((o) => o.up));
  for (const { tube, a, b } of bits) {
    const mine = lines[tube]!;
    for (const q of [a, b]) for (const side of [-1, -0.5, 0, 0.5, 1]) {
      const [x, z] = [q.x + q.rx * side * half, q.z + q.rz * side * half];
      for (const o of cells.get(keyOf(x, z)) ?? []) {
        if (o.tube === tube) continue;
        const [dx, dz] = [o.b.x - o.a.x, o.b.z - o.a.z];
        const l2 = dx * dx + dz * dz;
        const f = ((x - o.a.x) * dx + (z - o.a.z) * dz) / (l2 || 1);
        if (l2 < 1e-6 || f < 0 || f > 1 || Math.abs((x - o.a.x) * dz - (z - o.a.z) * dx) / Math.sqrt(l2) > half) continue;
        const [u0, u1] = [ups[o.tube]![lines[o.tube]!.indexOf(o.a)]!, ups[o.tube]![lines[o.tube]!.indexOf(o.b)]!];
        const more = o.a.y + u0 + (o.b.y + u1 - o.a.y - u0) * f - q.y;
        if (more < 1 && more > q.up) mine[mine.indexOf(q)]!.up = more;
      }
    }
  }
  const chunks = new Map<string, Chunk>();
  const chunkAt = (x: number, z: number): Chunk => {
    const [i, j] = [Math.floor(x / SQUARE), Math.floor(z / SQUARE)];
    const id = `${i}_${j}`;
    let c = chunks.get(id);
    if (!c) chunks.set(id, (c = { id, x: (i + 0.5) * SQUARE, z: (j + 0.5) * SQUARE, panels: [], runs: [], rails: [], lamps: [], signals: [] }));
    return c;
  };
  const done = new Set<string>();
  const next = lines.map((l) => {
    const out = l.find((q) => !inHall(q.x, q.y, q.z));
    return out && inHall(l[0]!.x, l[0]!.y, l[0]!.z) ? out.s + LEAVES : SIGNALS - 60;
  });
  /** The opening in this wall, if there is one. */
  const open = lines.map((_, tube) => openings.flatMap((o) => [o, o.other].filter((k) => k.tube === tube).map((k) => ({ side: k.side, from: Math.min(k.from, k.to), to: Math.max(k.from, k.to) }))));
  for (const bit of bits) {
    const { a, b } = bit;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (long < 0.02) continue;
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2] as const;
    if ([a, b].every((q) => inHall(q.x, q.y, q.z))) continue;
    const c = chunkAt(mid[0], mid[2]);
    const p = (q: Spot, side: number, up: number): Point => placeOf(q, side * half, up);
    const round = a.arch && b.arch && a.arch.run === b.arch.run ? a.arch : null;
    // the floor: from wall to wall, or to the middle between two tracks and a little over it
    const [box0, box1] = round ? [a, b] : [{ ...a, arch: undefined }, { ...b, arch: undefined }];
    const foot = (q: Spot, side: number): number => {
      const mate = a.mate !== undefined && b.mate !== undefined ? q.mate! : 0;
      return Math.sign(mate) === side ? mate / 2 + side * 0.02 : wallAt(q, side, -bed, half);
    };
    const [l0, r0, l1, r1] = [foot(box0 as Spot, -1), foot(box0 as Spot, 1), foot(box1 as Spot, -1), foot(box1 as Spot, 1)];
    c.panels.push({ part: 'floor', p: [placeOf(a, l0, -bed), placeOf(a, r0, -bed), placeOf(b, r1, -bed), placeOf(b, l1, -bed)], at: [[a.s, l0 + half], [a.s, r0 + half], [b.s, r1 + half], [b.s, l1 + half]], skin: 'bed' });
    c.rails.push({ a, b });
    if (round) {
      if (!round.mute) {
        const [v, w] = [archLine(a.arch!, bed), archLine(b.arch!, bed)];
        const n = v.length - 1;
        const step = Math.hypot(v[1]![0] - v[0]![0], v[1]![1] - v[0]![1]);
        for (let i = 0; i < n; i++) {
          // both sides counted from the foot up
          const [g0, g1] = [Math.min(i, n - i) * step, Math.min(i + 1, n - i - 1) * step];
          const steep = Math.abs(v[i + 1]![1] - v[i]![1]) > 0.5 * step;
          c.panels.push({ part: steep ? 'wall' : 'ceiling', p: [placeOf(b, ...w[i]!), placeOf(a, ...v[i]!), placeOf(a, ...v[i + 1]!), placeOf(b, ...w[i + 1]!)], at: [[b.s, g0], [a.s, g0], [a.s, g1], [b.s, g1]], skin: round.rings ? 'rings' : 'cast' });
        }
      }
      for (const side of [-1, 1] as const) if (Math.sign(round.u) !== side) c.runs.push({ a, b, side });
    } else c.panels.push({ part: 'ceiling', p: [p(a, 1, clear + a.up), p(a, -1, clear + a.up), p(b, -1, clear + b.up), p(b, 1, clear + b.up)], at: [[a.s, 2 * half], [a.s, 0], [b.s, 0], [b.s, 2 * half]], skin: 'lid' });
    if (!round) for (const side of [-1, 1] as const) {
      if (open[bit.tube]!.some((o) => o.side === side && (a.s + b.s) / 2 > o.from && (a.s + b.s) / 2 < o.to)) continue;
      const at = (f: number): Point => {
        const [q, r] = [p(a, side, 0), p(b, side, 0)];
        return [q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f, q[2] + (r[2] - q[2]) * f];
      };
      const n = [0, 0.25, 0.5, 0.75, 1].some((f) => others(at(f)[0], at(f)[2], at(f)[1], bit).length) ? Math.max(1, Math.ceil(long / FINE)) : 1;
      const put = (f0: number, f1: number, y0: number, y1: number): void => {
        if (y1 - y0 < 1e-3) return;
        const [q, r] = [at(f0), at(f1)];
        const over = (f: number): number => (y1 === clear ? a.up + (b.up - a.up) * f : 0);
        const w: Point[] = [[q[0], q[1] + y0, q[2]], [r[0], r[1] + y0, r[2]], [r[0], r[1] + y1 + over(f1), r[2]], [q[0], q[1] + y1 + over(f0), q[2]]];
        const [s0, s1] = [a.s + (b.s - a.s) * f0, a.s + (b.s - a.s) * f1];
        const to: [number, number][] = [[s0, y0 + bed], [s1, y0 + bed], [s1, y1 + bed + over(f1)], [s0, y1 + bed + over(f0)]];
        c.panels.push({ part: 'wall', p: side < 0 ? w : [w[1]!, w[0]!, w[3]!, w[2]!], at: side < 0 ? to : [to[1]!, to[0]!, to[3]!, to[2]!], skin: 'cast' });
        if (y1 - y0 > bed + clear - 0.01) c.runs.push({ a: between(box0 as Spot, box1 as Spot, f0), b: between(box0 as Spot, box1 as Spot, f1), side });
      };
      // whole pieces beside each other are one
      let whole = -1;
      const close = (f: number): void => {
        if (whole >= 0) put(whole, f, -bed, clear);
        whole = -1;
      };
      for (let i = 0; i < n; i++) {
        const [q, r] = [at(i / n), at((i + 1) / n)];
        if (n > 1 && inHall(...q) && inHall(...r)) { // beside another track, where the hall has begun already
          close(i / n);
          continue;
        }
        // open only where both ends lie in the other tube
        const [o0, o1] = [others(q[0], q[2], q[1], bit), others(r[0], r[2], r[1], bit)];
        const free = o0.length && o1.length ? o0.map(([f, h], k): [number, number] => {
          const w = o1[k] ?? o1[0]!;
          return [Math.max(f - q[1], w[0] - r[1]), Math.min(h - q[1], w[1] - r[1])];
        }) : [];
        if (!free.length) {
          if (whole < 0) whole = i / n;
          continue;
        }
        close(i / n);
        free.sort((v, w) => v[0] - w[0]);
        let low = -bed;
        for (const [f, h] of free) {
          if (f > low) put(i / n, (i + 1) / n, low, f);
          low = Math.max(low, h);
        }
        if (low < clear) put(i / n, (i + 1) / n, low, clear);
      }
      close(1);
    }
    const near = nearHall(a.x, a.y, a.z);
    const every = near ? NEAR : LAMPS;
    const wall = p(a, 1, 2.2);
    // where the wall is open it comes behind that
    if (b.s >= next[bit.tube]! && !inHall(wall[0], a.y, wall[2]) && !others(wall[0], wall[2], a.y, bit).length && !open[bit.tube]!.some((o) => o.side > 0 && a.s > o.from - 1 && a.s < o.to + 1)) {
      next[bit.tube] = a.s + SIGNALS;
      c.signals.push({ at: wall, ux: -a.rx, uz: -a.rz, dx: (b.x - a.x) / long, dz: (b.z - a.z) / long, back: wallAt(box0 as Spot, 1, 2.2, half) - half });
    }
    // a lamp on the right wall; where there is none, under the ceiling
    for (let k = Math.floor(a.s / every) + 1; k * every <= b.s; k++) {
      const q = between(box0 as Spot, box1 as Spot, (k * every - a.s) / (b.s - a.s || 1));
      const w = placeOf(q, wallAt(q, 1, 3.1, half), 3.1);
      if (inHall(q.x, q.y, q.z)) continue;
      const free = open[bit.tube]!.some((o) => o.side > 0 && q.s > o.from - 0.6 && q.s < o.to + 0.6) || others(w[0], w[2], a.y, bit).length > 0;
      const at = free ? placeOf(q, 0.75, topAt(q, 0.75, clear) - 0.05) : w;
      const id = `${Math.round(at[0] / 1.5)} ${Math.round(at[1] / 2)} ${Math.round(at[2] / 1.5)}`;
      if (!done.has(id)) c.lamps.push({ at, ux: free ? 0 : -a.rx, uz: free ? 0 : -a.rz, along: [(b.x - a.x) / long, (b.z - a.z) / long] });
      done.add(id);
    }
  }
  // where the shape changes
  const outline = (q: Spot): Flat[] => {
    const [u0, u1] = [Math.min(0, 2 * q.arch!.u) - half, Math.max(0, 2 * q.arch!.u) + half];
    return [[u1, -bed], [u1, clear + q.up], [u0, clear + q.up], [u0, -bed]];
  };
  for (const l of lines) l.forEach((q, i) => {
    if (!q.arch || q.arch.mute) return;
    for (const ahead of [1, -1] as const) if (l[i - ahead]?.arch?.run !== q.arch.run) chunkAt(q.x, q.z).panels.push(...change(q, outline(q), archLine(q.arch, bed), ahead));
  });
  // floor, ceiling and both ends of the openings between two tracks
  for (const o of openings) {
    const [mine, theirs] = [o, o.other].map((k) => {
      const [from, to] = [Math.min(k.from, k.to), Math.max(k.from, k.to)];
      const list = lines[k.tube]!.filter((q) => q.s > from - 0.03 && q.s < to + 0.03).map((q) => ({ q, u: k.side * half }));
      return k.from > k.to ? list.reverse() : list;
    }) as [{ q: Spot; u: number }[], { q: Spot; u: number }[]];
    const c = chunkAt(mine[0]!.q.x, mine[0]!.q.z);
    type Corner = { q: Spot; u: number };
    const [first, last] = [mine[0]!.q.s, mine[mine.length - 1]!.q.s];
    const wide = Math.hypot(...([0, 2] as const).map((k) => placeOf(mine[0]!.q, mine[0]!.u, 0)[k] - placeOf(theirs[0]!.q, theirs[0]!.u, 0)[k])) || 1;
    const along = (k: Corner, own: boolean): [number, number] => {
      const n = own ? (k.q.s - first) / (last - first) : (k.q.s - theirs[0]!.q.s) / (theirs[theirs.length - 1]!.q.s - theirs[0]!.q.s);
      return [first + n * (last - first), own ? 0 : wide];
    };
    const put = (part: Part, list: [Corner, boolean][], up: (q: Spot) => number, skin: Skin): void => {
      const p = list.map(([k]) => placeOf(k.q, k.u, up(k.q)));
      const at = list.map(([k, own]) => along(k, own));
      const n = (p[1]![2] - p[0]![2]) * (p[2]![0] - p[0]![0]) - (p[1]![0] - p[0]![0]) * (p[2]![2] - p[0]![2]);
      if (Math.abs(n) < 1e-9) return;
      if (n > 0 !== (part === 'floor')) p.reverse(), at.reverse();
      c.panels.push({ part, p, at, skin });
    };
    for (let i = 0, j = 0; i + 1 < mine.length || j + 1 < theirs.length; ) {
      const step = i + 1 < mine.length && (j + 1 >= theirs.length || along(mine[i + 1]!, true)[0] <= along(theirs[j + 1]!, false)[0]);
      const list: [Corner, boolean][] = [[mine[i]!, true], [theirs[j]!, false], step ? [mine[i + 1]!, true] : [theirs[j + 1]!, false]];
      put('floor', list, () => -bed, 'cast');
      put('ceiling', list, (q) => clear + q.up, 'lid');
      if (step) i++;
      else j++;
    }
    for (const [m, t, into] of [[mine[0]!, theirs[0]!, 1], [mine[mine.length - 1]!, theirs[theirs.length - 1]!, -1]] as const) {
      const p = [placeOf(m.q, m.u, -bed), placeOf(t.q, t.u, -bed), placeOf(t.q, t.u, clear + t.q.up), placeOf(m.q, m.u, clear + m.q.up)];
      const at: [number, number][] = [[2, 0], [2 + wide, 0], [2 + wide, clear + bed], [2, clear + bed]];
      const [ex, ez] = [p[1]![0] - p[0]![0], p[1]![2] - p[0]![2]];
      const forward = [m.q.rz, -m.q.rx] as const;
      if ((-ez * forward[0] + ex * forward[1]) * into < 0) p.reverse(), at.reverse();
      c.panels.push({ part: 'wall', p, at, skin: 'cast' });
    }
  }
  return chunks;
}

/** The end of a tube in a hall leaves a gap as wide as a finger round it: this closes it, seen from the tube. */
const COLLAR = 0.5;

/** Concrete frames where the track comes out: front, sides and top, and the parapet over the front; the ground inside is cut. */
export function frames(m: Tubes['mouths'][number], { half, bed, clear, portal, mouths }: Tubes = TUBES): Point[][] {
  const [d0, d1] = portal as [number, number];
  const wall = 0.3;
  const at = (d: number, side: number, y: number): Point => [m.x + m.dx * d - m.dz * side, y, m.z + m.dz * d + m.dx * side];
  const [w, low, lid, top] = [half + wall, m.y - bed - 0.5, m.lid + clear + HIGHER, Math.max(m.top, m.lid + clear + HIGHER + 0.3)];
  // two tracks side by side come out of one mouth: no wall between them
  const beside = (side: number): boolean => mouths.some((o) => {
    const off = (-(o.x - m.x) * m.dz + (o.z - m.z) * m.dx) * side;
    return o !== m && off > 2 && off < half + w && Math.abs((o.x - m.x) * m.dx + (o.z - m.z) * m.dz) < 3 && o.dx * m.dx + o.dz * m.dz > 0.98 && Math.abs(o.y - m.y) < 0.5;
  });
  const rim = top + 0.95;
  const box = (e0: number, e1: number, s0: number, s1: number, y0: number, y1: number, without = 0): Point[][] => [
    [at(e1, s1, y0), at(e1, s0, y0), at(e1, s0, y1), at(e1, s1, y1)], [at(e0, s0, y0), at(e0, s1, y0), at(e0, s1, y1), at(e0, s0, y1)],
    // the inner side is the tube's own wall
    ...(without > 0 ? [] : [[at(e0, s1, y0), at(e1, s1, y0), at(e1, s1, y1), at(e0, s1, y1)]]), ...(without < 0 ? [] : [[at(e1, s0, y0), at(e0, s0, y0), at(e0, s0, y1), at(e1, s0, y1)]]),
    [at(e0, s0, y1), at(e0, s1, y1), at(e1, s1, y1), at(e1, s0, y1)],
  ];
  return [...(beside(-1) ? [] : box(d0, d1, -w, -half, low, top, 1)), ...(beside(1) ? [] : box(d0, d1, half, w, low, top, -1)), ...box(d0, d1, -half, half, lid, top), ...box(d1 - 0.3, d1, -w, w, top, rim)];
}

/** Where the ground is open for a mouth: x, z in turn. */
export const cutOf = (m: Tubes['mouths'][number], { half, portal }: Tubes = TUBES): number[] => ([[0, -1], [0, 1], [1, 1], [1, -1]] as const).flatMap(([e, side]) => {
  const [d, w] = [portal[e]!, side * (half + 0.15)];
  return [m.x + m.dx * d - m.dz * w, m.z + m.dz * d + m.dx * w];
});

/** The rings round the ends of the tubes, seen from the tubes. */
export function collars(): Point[][] {
  return STATIONS.flatMap((s) => s.gates.flatMap(([t, end, u0, u1, y0, y1]): Point[][] => {
    const at = (u: number, y: number): Point => [s.x + s.dx * t! - s.dz * u, y, s.z + s.dz * t! + s.dx * u];
    const [a, b, c, d] = [u0! - COLLAR, u1! + COLLAR, y0! - COLLAR, y1! + COLLAR];
    const quad = (p: number, q: number, v: number, w: number): Point[] => (end! > 0 ? [at(q, v), at(p, v), at(p, w), at(q, w)] : [at(p, v), at(q, v), at(q, w), at(p, w)]);
    return [quad(a, u0!, c, d), quad(u1!, b, c, d), quad(u0!, u1!, c, y0!), quad(u0!, u1!, y1!, d)];
  }));
}

export function solidOf(list: readonly Point[][]): Solid {
  const v: number[] = [];
  const indices: number[] = [];
  for (const ring of list) {
    const first = v.length / 3;
    for (const q of ring) v.push(...q);
    for (let i = 1; i + 1 < ring.length; i++) indices.push(first, first + i, first + i + 1);
  }
  return { vertices: Float32Array.from(v), indices: Uint32Array.from(indices) };
}

export const reachOf = (t: Solid): ReturnType<typeof boundsOf> => boundsOf(t.vertices, 3);

let swept: Map<string, Chunk> | null = null;
export const chunks = (): Map<string, Chunk> => (swept ??= sweep());

/** All signals of the tubes as the trains know them (src/traffic/rails/blocks.ts). */
export const masts = (): [number, number, number, number, 'main'][] => [...chunks().values()].flatMap((c) => c.signals.map(({ at, dx, dz }): [number, number, number, number, 'main'] => [at[0], at[2], dx, dz, 'main']));

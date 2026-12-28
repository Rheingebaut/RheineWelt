// The marina in the old trade harbour: floating piers with fingers between which motor boats lie, each with a gangway and a shut
// gate on the quay. All of it floats: it goes up and down with the river as one piece, the gangways turn at the quay.
import DATA from '@region/content/riverside/marina-pontoons.json';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { banks } from './bank';
import { plain, wood } from './build';
import type { Shape, V } from './shape';

export const DECK = 0.55;
const PIER = 1.15; // half the breadth of a pier
const PLANKS = wood('#9a8b74');
const FLOAT = plain('#8f9391');
const STEEL = plain('#767d80');
const DARK = plain('#22282b');
const GLASS = plain('#26333a');
const HULLS = ['#eceae2', '#f2f1ec', '#e6e8ea', '#23344f', '#ece6d6', '#7d2a26'].map((c) => plain(c));

export interface Boat { s: number; side: 1 | -1; length: number; n: number }
export interface Pier {
  /** Where its beam leaves the edge of the quay, and the unit vector out over the water. */
  x: number; z: number; ux: number; uz: number;
  quay: number;
  /** Metres from the edge of the quay at which it begins and ends; its gangway comes down at `foot`. */
  from: number; foot: number; to: number;
  fingers: { s: number; side: 1 | -1; length: number }[];
  boats: Boat[];
  /** The berth left for a boat one can take: middle, and compass degrees of its bow. */
  berth: { x: number; z: number; bow: number } | null;
}

type Way = Pick<Pier, 'x' | 'z' | 'ux' | 'uz' | 'quay' | 'foot'>;
/** The three kinds of gangway: from the upper quay, from the lower one, and the one at the point to its pontoon. */
export type Quay = 'high' | 'low' | 'point';
export const QUAYS: readonly Quay[] = ['high', 'low', 'point'];

/** The gangway at the point, from the edge of the slope to the pontoon. The map has one there that stays put; it goes. */
export const LANDING: Way = (() => {
  const [x, z, x1, z1] = DATA.gangway.line as [number, number, number, number];
  const foot = Math.hypot(x1 - x, z1 - z);
  return { x, z, ux: (x1 - x) / foot, uz: (z1 - z) / foot, quay: DATA.gangway.top, foot };
})();
const ways = (quay: Quay): Way[] => (quay === 'point' ? [LANDING] : piers().filter((p) => p.quay > DATA.level + 5 === (quay === 'high')));

const pseudo = (n: number): number => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5) % 1;

let made: Pier[] | null = null;
/** The piers as laid out; none while the bank is off. */
export const piers = (): readonly Pier[] => (isOn('riverside') ? (made ??= layOut()) : []);

function layOut(): Pier[] {
  const out: Pier[] = [];
  DATA.piers.forEach(({ from: a, to: b, free }, i) => {
    const long = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
    const [ux, uz] = [(b[0]! - a[0]!) / long, (b[1]! - a[1]!) / long];
    const at = (s: number): [number, number] => [a[0]! + ux * s, a[1]! + uz * s];
    // the edge of the quay behind its beginning
    let edge: { s: number; quay: number; toe: number } | null = null;
    for (let s = -25; s < 15 && !edge; s += 0.25) for (const q of banks()) {
      const f = q.data.keeps && q.data.quayWall ? q.find(...at(s)) : null;
      if (f && f.s > 0 && f.s < q.length && f.d > q.wide(f.s) && f.d < q.wide(f.s) + 1.5) edge = { s, quay: q.data.foot, toe: q.data.toe ?? 5.5 };
    }
    if (!edge) return;
    const [x, z] = at(edge.s);
    // clear of the stones, which come up under it when the river falls
    const from = edge.toe > 4 ? 8.6 : 6;
    const foot = edge.toe + 0.8 + (edge.quay > DATA.level + 5 ? 13 : 6);
    const p: Pier = { x, z, ux, uz, quay: edge.quay, from, foot, to: long - edge.s, fingers: [], boats: [], berth: null };
    for (let s = foot + 1.5, k = 0; s < p.to - 0.4; s += 4.6, k++) for (const side of [1, -1] as const) {
      const long = 6.6;
      const spot = (d: number): [number, number] => [p.x + ux * s - uz * side * d, p.z + uz * s + ux * side * d];
      const clear = [2, 6, 10].every((d) => DATA.houses.every(([hx, hz, r]) => Math.hypot(spot(d)[0] - hx!, spot(d)[1] - hz!) > r! + 1.5));
      if (!clear) continue;
      if (k % 2 === 0) p.fingers.push({ s, side, length: long });
      const n = i * 40 + k * 2 + (side > 0 ? 1 : 0);
      // one boat on each side of a finger; some berths are empty, one is left for a boat to take
      const own = free && free[0] === k && free[1] === side;
      if (own) {
        const d = side * (PIER + 0.6 + 3.2);
        p.berth = { x: x + ux * (s + 2.3) - uz * d, z: z + uz * (s + 2.3) + ux * d, bow: ((Math.atan2(-uz * side, -ux * side) * 180) / Math.PI + 360) % 360 };
      } else if (s + 2.3 < p.to + 1 && pseudo(n) > 0.22) p.boats.push({ s: s + 2.3, side, length: 6.4 + pseudo(n + 0.5) * 4.6, n });
    }
    out.push(p);
  });
  return out;
}

export const MARINA = { level: DATA.level, id: DATA.id };

/** From the frame of a pier (s out over the water, h above it, d to its left) into the world. */
const frame = (p: Way, back: (v: V) => V) => ([s, h, d]: V): V => back([p.x + p.ux * s - p.uz * d, DATA.level + h, p.z + p.uz * s + p.ux * d]);

/** All that floats, at the level of the survey. */
export function drawFloats(m: Shape, back: (v: V) => V, halos: number[]): void {
  for (const p of piers()) {
    m.warp = frame(p, back);
    deck(m, p.from, p.to, -PIER, PIER);
    for (const f of p.fingers) {
      const [a, b] = f.side > 0 ? [PIER, PIER + f.length] : [-PIER - f.length, -PIER];
      deck(m, f.s - 0.35, f.s + 0.35, a, b);
    }
    for (let s = p.from + 4; s < p.to; s += 9.2) {
      // posts with water, current and a light
      m.block(s - 0.11, s + 0.11, PIER - 0.3, PIER - 0.08, [DECK, DECK], [DECK + 0.95, DECK + 0.95], plain('#e4e7e6'), 'u');
      m.block(s - 0.12, s + 0.12, PIER - 0.31, PIER - 0.07, [DECK + 0.95, DECK + 0.95], [DECK + 1.08, DECK + 1.08], plain('#ffe7b4'), 'u', 3);
      halos.push(...m.warp([s, DECK + 1.02, PIER - 0.19]));
    }
    const pier = m.warp;
    for (const b of p.boats) {
      // the bow looks away from the pier: x of the boat goes out along the finger
      const mid = PIER + 0.5 + b.length / 2;
      m.warp = ([x, h, z]) => pier([b.s - b.side * z, h, b.side * (mid + x)]);
      boat(m, b);
    }
  }
  const [x0, z0, x1, z1] = DATA.stage as [number, number, number, number];
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [ux, uz] = [(x1 - x0) / long, (z1 - z0) / long];
  m.warp = ([s, h, d]) => back([x0 + ux * s - uz * d, DATA.level + h, z0 + uz * s + ux * d]);
  deck(m, 0, long, -2.2, 2.2);
  for (const d of [-2.05, 2.05]) for (let s = 0.2; s < long - 2; s += 2.2) {
    m.rod([s, DECK, d], [s, DECK + 1, d], 0.022, STEEL, 4);
    if (s + 2.2 < long - 2) for (const h of [0.5, 1]) m.rod([s, DECK + h, d], [s + 2.2, DECK + h, d], 0.02, STEEL, 4);
  }
  m.warp = (v) => v;
}

function deck(m: Shape, s0: number, s1: number, d0: number, d1: number): void {
  m.block(s0, s1, d0 + 0.08, d1 - 0.08, [-0.5, -0.5], [DECK - 0.12, DECK - 0.12], FLOAT, 'tu');
  m.block(s0 - 0.04, s1 + 0.04, d0, d1, [DECK - 0.12, DECK - 0.12], [DECK, DECK], PLANKS, 'u');
}

/** A motor boat, x to the bow: hull with a sheer line, cabin with windows, screen, rail at the bow. */
function boat(m: Shape, { length, n }: Boat): void {
  const [L, W] = [length / 2, 1.05 + length * 0.055];
  const hull = HULLS[n % HULLS.length]!;
  const white = plain('#f0efe9');
  const wide = (t: number): number => W * (t > 0.1 ? Math.sqrt(Math.max(0, 1 - ((t - 0.1) / 0.9) ** 2.4)) : 1 - 0.1 * ((0.1 - t) / 1.1) ** 2);
  const sheer = (t: number): number => 0.72 + 0.045 * length * Math.max(0, t) ** 1.6;
  const N = 10;
  for (let i = 0; i < N; i++) {
    const [a, c] = [-1 + (2 * i) / N, -1 + (2 * (i + 1)) / N];
    for (const e of [1, -1]) {
      const at = (t: number, y: number, k: number): V => [t * L, y, e * wide(t) * k];
      const q = [at(a, -0.4, 0.72), at(c, -0.4, 0.72), at(c, sheer(c), 1), at(a, sheer(a), 1)] as const;
      if (e > 0) m.quad(...q, hull);
      else m.quad(q[1], q[0], q[3], q[2], hull);
      const s = [at(a, sheer(a) - 0.16, 1.015), at(c, sheer(c) - 0.16, 1.015), at(c, sheer(c) - 0.06, 1.02), at(a, sheer(a) - 0.06, 1.02)] as const;
      if (e > 0) m.quad(...s, DARK);
      else m.quad(s[1], s[0], s[3], s[2], DARK);
    }
    m.quad([a * L, sheer(a) - 0.05, wide(a)], [c * L, sheer(c) - 0.05, wide(c)], [c * L, sheer(c) - 0.05, -wide(c)], [a * L, sheer(a) - 0.05, -wide(a)], i < 3 ? PLANKS : white);
  }
  m.quad([-L, -0.4, -W * 0.65], [-L, -0.4, W * 0.65], [-L, 0.72, wide(-1)], [-L, 0.72, -wide(-1)], hull);
  const [x0, x1, y0, y1, w] = [-L * 0.3, L * 0.42, 0.66, 0.72 + 0.115 * length ** 0.9, W * 0.72];
  // the cabin leans back at its front
  for (const [lo, hi, paint, out] of [[0, 0.42, white, 0], [0.42, 0.82, GLASS, -0.02], [0.82, 1, white, 0]] as const) {
    const [p, q] = [y0 + (y1 - y0) * lo, y0 + (y1 - y0) * hi];
    const [f0, f1] = [x1 - 1.1 * lo, x1 - 1.1 * hi];
    const k = w + out;
    m.quad([x0, p, k], [f0, p, k], [f1, q, k], [x0, q, k], paint);
    m.quad([f0, p, -k], [x0, p, -k], [x0, q, -k], [f1, q, -k], paint);
    m.quad([f0, p, k], [f0, p, -k], [f1, q, -k], [f1, q, k], paint);
    m.quad([x0, p, -k], [x0, p, k], [x0, q, k], [x0, q, -k], paint);
  }
  m.block(x0 - (n % 2 ? 1.2 : 0.2), x1 - 0.95, -w - 0.06, w + 0.06, [y1, y1], [y1 + 0.07, y1 + 0.07], n % 3 ? white : plain('#2d4668'), '');
  for (const e of [1, -1]) {
    if (n % 2) m.rod([x0 - 1.1, 0.7, e * w], [x0 - 1.1, y1, e * w], 0.02, STEEL, 4);
    const top = (t: number): V => [t * L, sheer(t) + 0.5, e * wide(t) * 0.93];
    for (const [a, c] of [[0.45, 0.65], [0.65, 0.82], [0.82, 0.96]] as const) m.rod(top(a), top(c), 0.014, STEEL, 4), m.rod([c * L, sheer(c), e * wide(c) * 0.93], top(c), 0.012, STEEL, 3);
    // fenders
    for (const x of [-0.45, 0.2]) m.turned(x * L, e * (wide(x) + 0.1), [[0, 0.05], [0.09, 0.12], [0.09, 0.5], [0, 0.58]], 5, plain('#dfe3e4'));
  }
}

/** Gangways of one kind with their gates. They are drawn for the level of the survey. */
export function drawGangways(m: Shape, back: (v: V) => V, quay: Quay): void {
  for (const p of ways(quay)) {
    m.warp = frame(p, back);
    const top = p.quay - DATA.level + 0.04;
    const y = (s: number): number => top + ((DECK + 0.06 - top) * s) / p.foot;
    m.block(0, p.foot, -0.75, 0.75, [y(0) - 0.14, y(p.foot) - 0.14], [y(0), y(p.foot)], plain('#9aa0a1'), '');
    const n = Math.round(p.foot / 1.6);
    for (const d of [-0.75, 0.75]) {
      for (const h of [0.5, 1.02]) m.rod([0, y(0) + h, d], [p.foot, y(p.foot) + h, d], 0.026, STEEL, 5);
      for (let k = 0; k <= n; k++) m.rod([(k / n) * p.foot, y((k / n) * p.foot) - 0.1, d], [(k / n) * p.foot, y((k / n) * p.foot) + 1.02, d], 0.022, STEEL, 4);
      m.rod([0.25, y(0) - 0.1, d], [0.25, y(0) + 2.1, d], 0.05, DARK, 6);
    }
    for (let k = 0; k <= 8; k++) m.rod([0.25, y(0) + 0.1, -0.72 + k * 0.18], [0.25, y(0) + 2, -0.72 + k * 0.18], 0.014, DARK, 4);
    for (const h of [0.12, 1.05, 2]) m.rod([0.25, y(0) + h, -0.75], [0.25, y(0) + h, 0.75], 0.022, DARK, 4);
  }
  m.warp = (v) => v;
}

/**
 * How far a gangway point goes along when the river rises by one metre: 0 at the edge of the quay, 1 at the foot. All piers of one quay
 * stand at nearly the same angle to it, so one linear rule [a, b, c] with a·x + b·z + c does for all of them.
 */
export function tilt(quay: Quay): [number, number, number] | null {
  const own = ways(quay);
  if (!own.length) return null;
  if (own.length === 1) {
    const { x, z, ux, uz, foot } = own[0]!;
    return [ux / foot, uz / foot, -(ux * x + uz * z) / foot];
  }
  // least squares over both ends of each
  const pts = own.flatMap((p) => [[p.x, p.z, 0], [p.x + p.ux * p.foot, p.z + p.uz * p.foot, 1]] as const);
  const mid = [0, 1, 2].map((k) => pts.reduce((sum, q) => sum + q[k]! / pts.length, 0));
  let [xx, xz, zz, xt, zt] = [0, 0, 0, 0, 0];
  for (const [x, z, t] of pts) {
    const [u, v, w] = [x - mid[0]!, z - mid[1]!, t - mid[2]!];
    (xx += u * u), (xz += u * v), (zz += v * v), (xt += u * w), (zt += v * w);
  }
  const det = xx * zz - xz * xz;
  if (!(Math.abs(det) > 1e-6)) return null;
  const [a, b] = [(xt * zz - zt * xz) / det, (zt * xx - xt * xz) / det];
  return [a, b, mid[2]! - a * mid[0]! - b * mid[1]!];
}

/** What is solid, with the river `rise` metres above the survey: piers, boats, gates. */
export function floatSolids(rise: number): BoxCollision[] {
  const y = DATA.level + rise;
  const [x0, z0, x1, z1] = DATA.stage as [number, number, number, number];
  const out: BoxCollision[] = [{ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y0: y - 0.8, y1: y + DECK, hx: Math.hypot(x1 - x0, z1 - z0) / 2, hz: 2.2, rotation: Math.atan2(z0 - z1, x1 - x0) }];
  const gate = (p: Way): void => void out.push({ x: p.x + p.ux * 0.25, z: p.z + p.uz * 0.25, y0: p.quay - 0.2, y1: p.quay + 2.1, hx: 0.08, hz: 0.8, rotation: Math.atan2(-p.uz, p.ux) });
  gate(LANDING);
  for (const p of piers()) {
    const rotation = Math.atan2(-p.uz, p.ux);
    const box = (s: number, d: number, hs: number, hd: number, lo: number, hi: number): void =>
      void out.push({ x: p.x + p.ux * s - p.uz * d, z: p.z + p.uz * s + p.ux * d, y0: lo, y1: hi, hx: hs, hz: hd, rotation });
    box((p.from + p.to) / 2, 0, (p.to - p.from) / 2, PIER, y - 0.8, y + DECK);
    for (const f of p.fingers) box(f.s, f.side * (PIER + f.length / 2), 0.35, f.length / 2, y - 0.8, y + DECK);
    for (const b of p.boats) box(b.s, b.side * (PIER + 0.5 + b.length / 2), 0.95 + b.length * 0.05, b.length / 2, y - 0.8, y + 1.3);
    gate(p);
  }
  return out;
}

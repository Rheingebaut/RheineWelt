// Kerbs without random jags (switch `realPavements`). The baked kerb follows the widths on the map: where two pieces of road
// differ by a hand or by a metre the line springs sideways, and small bulges stay beside the mouths of side roads. A pavement
// keeps its width unless something real changes it. So every spring is judged: a corner, a mapped parking bay, a crossing or a
// house that stands at the kerb keeps it; anything else becomes a straight line (a bulge), a clean bend or a long easy taper (two widths). Carriageway, gutter, kerb and
// paving move together; the back edge of the pavement stays where it is, so that no gap opens in front of gardens and houses.
// A kerb is baked in pieces, a new one wherever what lies behind it changes (pavement, bank): pieces that touch are judged as one line.
// Works on one tile: near its border the line stays, because the neighbour must meet it there. Pure.
import type { KerbLine, ParkingRow } from '../core/types';
import { RingIndex, pushTo } from './lines';
import { atOnce, type Steps } from './tiles/pace';

const STEP = 0.25;
const DEG = 180 / Math.PI;
/** A line that turns by so many degrees within a metre is looked at. */
const SHARP = 11;
/** Turning by so many degrees over the six metres round it, one way, it is a corner. */
const CORNER = 38;
/** Springs at most so far apart are one, metres. */
const TOGETHER = 5;
/** Most that a kerb moves sideways, metres; wider changes are real ones. */
const MOST = 2;
/** A corner with a jag in it becomes one clean bend if it stays so close to the old one, metres, and turns by less, degrees. */
const ROUND = { off: 0.6, bend: 100 };
/** Two widths meet in a taper: so many metres long for each metre of difference, and at least. */
const TAPER = { per: 5, least: 3 };
/** Untouched at the border of the tile, metres. */
const RIM = 3;
/** So wide a pavement stays at least. */
const NARROW = 1.1;
/** A house stands at least so far behind the new line, metres. */
const CLEAR = 0.45;
/** How far beside the kerb carriageway and paving move with it, metres. */
const FADE = 2.6;
const CELL = 4;
/** The baked line bends in straight pieces of some seven metres, as the map does. It is drawn round with a bell curve of at most so
 * many metres; a wider one leaves waves. */
const BELL = 5;
/** Metres to both sides that a bell of one metre reaches. */
const REACH = 2.5;
const GAUSS = Float64Array.from({ length: 256 }, (_, i) => Math.exp(-(((i / 255) * REACH) ** 2) / 2));
/** Most that this moves the line, metres. */
const SOFTLY = 0.35;
/** From one place to the next the bell grows by so much per metre, or its change would be a kink itself. */
const GROWS = 0.4;

export interface KerbTile {
  x0: number;
  z0: number;
  size: number;
  /** Lines beside which a kerb is not drawn round, and how near: see `fixedBy`. */
  fixed?: readonly { line: readonly number[]; by: number }[];
}

/** Tracks run on lines of their own, and bridges and tunnels are models of their own: the kerb must meet them as before. */
export const fixedBy = (map: { rails?: readonly { line: readonly number[] }[]; roads?: readonly { line: readonly number[]; bridge?: unknown; tunnel?: unknown }[] } | null | undefined): NonNullable<KerbTile['fixed']> => [
  ...(map?.rails ?? []).map(({ line }) => ({ line, by: 3 })),
  ...(map?.roads ?? []).filter((r) => r.bridge || r.tunnel).map(({ line }) => ({ line, by: 5 })),
];

export interface Judged {
  x: number;
  z: number;
  /** Most that the line moved or would have moved, metres. */
  by: number;
  what: 'bulge straightened' | 'widths eased' | 'corner rounded' | 'parking bay kept' | 'crossing kept' | 'house at the kerb' | 'corner kept' | 'large change kept' | 'narrow pavement kept';
}

interface Move {
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** How far it reaches to the pavement's side, metres; and that side. */
  deep: number;
  nx: number;
  nz: number;
  /** The way to the pavement's side across the new line. */
  ax: number;
  az: number;
}

const lengths = (line: readonly number[]): number[] => {
  const at = [0];
  for (let i = 2; i + 1 < line.length; i += 2) at.push(at[at.length - 1]! + Math.hypot(line[i]! - line[i - 2]!, line[i + 1]! - line[i - 1]!));
  return at;
};
/** Value of a run of numbers at `s`, given where each stands. */
function between(at: readonly number[], values: readonly number[], s: number): number {
  let [a, b] = [0, at.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (at[m]! <= s) a = m;
    else b = m;
  }
  const f = Math.min(1, Math.max(0, (s - at[a]!) / (at[b]! - at[a]! || 1)));
  return values[a]! + (values[b]! - values[a]!) * f;
}
const toLine = (x: number, z: number, line: readonly number[]): number => {
  let best = Infinity;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az, dx, dz] = [line[i]!, line[i + 1]!, line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
};

export class EvenKerbs {
  kerbs: KerbLine[] = [];
  readonly judged: Judged[] = [];
  /** Kerbs with bends that were drawn round. */
  rounded = 0;
  private cells = new Map<number, Move[]>();

  private houses: RingIndex;
  private held = new Map<number, { line: readonly number[]; by: number }[]>();

  constructor(kerbs: readonly KerbLine[], parking: readonly ParkingRow[], buildings: readonly { ring: number[] }[], tile: KerbTile);
  /** Only for `making`. */
  constructor(kerbs: null, parking: readonly ParkingRow[], buildings: readonly { ring: number[] }[], tile: KerbTile);
  constructor(kerbs: readonly KerbLine[] | null, parking: readonly ParkingRow[], buildings: readonly { ring: number[] }[], private tile: KerbTile) {
    this.houses = new RingIndex(buildings.map((b) => b.ring));
    const bays = parking.filter((p) => p.kind === 'bay');
    // pieces of the lines that hold a kerb, by the cells they reach into
    for (const { line, by } of [...bays.map((b) => ({ line: b.line, by: 2.6 })), ...(tile.fixed ?? [])]) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const piece = { line: line.slice(i, i + 4), by };
        const [ax, az, bx, bz] = piece.line as [number, number, number, number];
        for (let p = Math.floor((Math.min(ax, bx) - by) / CELL); p <= Math.floor((Math.max(ax, bx) + by) / CELL); p++) {
          for (let q = Math.floor((Math.min(az, bz) - by) / CELL); q <= Math.floor((Math.max(az, bz) + by) / CELL); q++) pushTo(this.held, p * 100003 + q, piece);
        }
      }
    }
    if (kerbs) atOnce(this.evening(kerbs, bays));
  }

  /** The same as the constructor, in steps. */
  static *making(kerbs: readonly KerbLine[], parking: readonly ParkingRow[], buildings: readonly { ring: number[] }[], tile: KerbTile): Steps<EvenKerbs> {
    const e = new EvenKerbs(null, parking, buildings, tile);
    yield;
    yield* e.evening(kerbs, parking.filter((p) => p.kind === 'bay'));
    return e;
  }

  private *evening(kerbs: readonly KerbLine[], bays: readonly ParkingRow[]): Steps<void> {
    const made = new Map<KerbLine, KerbLine>();
    const chains = this.chains(kerbs);
    for (const c of chains) {
      yield;
      (yield* this.whole(c, bays)).forEach((k, i) => made.set(c[i]!, k));
    }
    this.kerbs = kerbs.map((k) => made.get(k)!);
  }

  /** How much a point of the street moves. */
  readonly shift = (x: number, z: number): [number, number] => {
    let [sum, dx, dz, best, reach] = [0, 0, 0, Infinity, FADE];
    const moves = this.cells.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
    if (!moves) return [0, 0];
    let behind = false;
    for (const m of moves) {
      const [ex, ez] = [x - m.x, z - m.z];
      const d2 = ex * ex + ez * ez;
      if (d2 > FADE * FADE) continue;
      const w = 1 / (d2 + 0.01) ** 2;
      [sum, dx, dz] = [sum + w, dx + w * m.dx, dz + w * m.dz];
      if (d2 < best) {
        const side = ex * m.nx + ez * m.nz;
        [best, reach, behind] = [d2, side > 0.05 ? Math.min(FADE, m.deep) : FADE, side > -0.02];
      }
    }
    if (!sum) return [0, 0];
    const t = Math.min(1, Math.sqrt(best) / reach);
    const f = (1 - t) / sum;
    [dx, dz] = [dx * f, dz * f];
    if (!behind) return [dx, dz];
    // what lay behind the kerb never comes to lie in front of it
    let [near, off, ax, az] = [Infinity, 0, 0, 0];
    for (const m of moves) {
      const [ex, ez] = [x + dx - m.x - m.dx, z + dz - m.z - m.dz];
      const d2 = ex * ex + ez * ez;
      if (d2 < near) [near, off, ax, az] = [d2, ex * m.ax + ez * m.az, m.ax, m.az];
    }
    return off < 0 ? [dx - ax * off, dz - az * off] : [dx, dz];
  };

  /** Whether anything moves near a stretch. */
  readonly near = (ax: number, az: number, bx: number, bz: number): boolean => {
    for (let p = Math.floor(Math.min(ax, bx) / CELL); p <= Math.floor(Math.max(ax, bx) / CELL); p++) for (let q = Math.floor(Math.min(az, bz) / CELL); q <= Math.floor(Math.max(az, bz) / CELL); q++) if (this.cells.has(p * 100003 + q)) return true;
    return false;
  };

  /** Moves corners [x, y, z, …]. */
  move(vertices: Float32Array): Float32Array {
    if (!this.cells.size) return vertices;
    const out = vertices.slice();
    for (let k = 0; k < out.length; k += 3) {
      const [dx, dz] = this.shift(out[k]!, out[k + 2]!);
      [out[k], out[k + 2]] = [out[k]! + dx, out[k + 2]! + dz];
    }
    return out;
  }

  /** Kerbs that go on in each other, in order; the others alone. */
  private chains(kerbs: readonly KerbLine[]): KerbLine[][] {
    const key = (x: number, z: number): string => `${Math.round(x * 20)},${Math.round(z * 20)}`;
    const from = new Map<string, KerbLine[]>();
    for (const k of kerbs) pushTo(from, key(k.line[0]!, k.line[1]!), k);
    const next = (k: KerbLine): KerbLine | undefined => {
      const there = from.get(key(k.line[k.line.length - 2]!, k.line[k.line.length - 1]!));
      return there?.length === 1 && there[0] !== k ? there[0] : undefined;
    };
    const follows = new Map<KerbLine, KerbLine>();
    const taken = new Set<KerbLine>();
    for (const k of kerbs) {
      const n = next(k);
      if (!n || taken.has(n)) continue;
      follows.set(k, n);
      taken.add(n);
    }
    const seen = new Set<KerbLine>();
    const run = (k: KerbLine): KerbLine[] => {
      const out: KerbLine[] = [];
      for (let q: KerbLine | undefined = k; q && !seen.has(q); q = follows.get(q)) {
        seen.add(q);
        out.push(q);
      }
      return out;
    };
    // first those with a beginning, then what goes round in a ring
    return [...kerbs.filter((k) => !taken.has(k)).map(run), ...kerbs.map(run)].filter((c) => c.length);
  }

  /** A chain evened as one line, and cut again where its pieces met. */
  private *whole(chain: readonly KerbLine[], bays: readonly ParkingRow[]): Steps<KerbLine[]> {
    if (chain.length === 1) return [yield* this.even(chain[0]!, bays)];
    const all: KerbLine = { ...chain[0]!, line: [], top: [], depth: [], drops: [] };
    const [joints, banks]: [number[], [number, number][]] = [[0], []];
    for (const k of chain) {
      const start = joints[joints.length - 1]!;
      const skip = all.line.length ? 1 : 0;
      all.line.push(...k.line.slice(skip * 2));
      all.top.push(...k.top.slice(skip));
      all.depth.push(...k.depth.slice(skip));
      all.drops.push(...k.drops.map(([a, b, why]): KerbLine['drops'][number] => [a + start, b + start, why]));
      const end = lengths(all.line).pop()!;
      if (k.behind !== 'pavement') banks.push([start, end]);
      joints.push(end);
    }
    const marks = joints.slice(1, -1);
    const why = all.drops.length;
    // the places of the joints go along as lowered stretches without a length
    const made = yield* this.even({ ...all, behind: 'pavement', drops: [...all.drops, ...marks.map((s): KerbLine['drops'][number] => [s, s, 'corner'])] }, bays, banks);
    yield;
    const at = lengths(made.line);
    const cuts = [0, ...made.drops.slice(why).map((d) => d[0]), at[at.length - 1]!];
    const drops = made.drops.slice(0, why);
    const [xs, zs] = [made.line.filter((_, q) => q % 2 === 0), made.line.filter((_, q) => q % 2 === 1)];
    let done = 0;
    return chain.map((k, i) => {
      const [a, b] = [cuts[i]!, cuts[i + 1]!];
      const s = [a, ...at.filter((v) => v > a + 0.02 && v < b - 0.02), b];
      const [X, Z] = [s.map((v) => between(at, xs, v)), s.map((v) => between(at, zs, v))];
      const own = drops.slice(done, (done += k.drops.length));
      return { ...k, line: s.flatMap((_, q) => [X[q]!, Z[q]!]), top: s.map((v) => between(at, made.top, v)), depth: s.map((v) => between(at, made.depth, v)), drops: own.map(([p, q, w]): KerbLine['drops'][number] => [p - a, q - a, w]) };
    });
  }

  /** `banks`: stretches with no pavement behind them. */
  private *even(k: KerbLine, bays: readonly ParkingRow[], banks: readonly (readonly [number, number])[] = []): Steps<KerbLine> {
    const at = lengths(k.line);
    const length = at[at.length - 1]!;
    const n = Math.round(length / STEP) + 1;
    if (n < 24) return k;
    const [X, Z] = [k.line.filter((_, i) => i % 2 === 0), k.line.filter((_, i) => i % 2 === 1)];
    const s = Array.from({ length: n }, (_, i) => (length * i) / (n - 1));
    const [x, z] = [s.map((v) => between(at, X, v)), s.map((v) => between(at, Z, v))];
    const turn = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
      const [ax, az, bx, bz] = [x[i]! - x[i - 1]!, z[i]! - z[i - 1]!, x[i + 1]! - x[i]!, z[i + 1]! - z[i]!];
      turn[i] = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) * DEG;
    }
    const sum = (a: number, b: number): number => {
      let v = 0;
      for (let i = Math.max(1, a); i <= Math.min(n - 2, b); i++) v += turn[i]!;
      return v;
    };
    // places where the line springs: it turns sharply, and not as part of a corner
    const spots: [number, number][] = [];
    for (let i = 2; i < n - 2; i++) {
      const here = sum(i - 2, i + 1);
      if (Math.abs(here) < SHARP) continue;
      const round = sum(i - 12, i + 12);
      if (Math.abs(round) > CORNER && round * here > 0) continue;
      const last = spots[spots.length - 1];
      if (last && (i - last[1]) * STEP < TOGETHER) last[1] = i;
      else spots.push([i, i]);
    }
    const [nx, nz] = [x.slice(), z.slice()];
    let moved = false;
    for (const [a0, b0] of spots) {
      yield;
      // on both sides to where the line is steady
      const steady = (i: number, by: number): number => {
        let q = i;
        while (q > 8 && q < n - 9 && Math.abs(q - i) < 12 && Math.max(Math.abs(turn[q]!), Math.abs(turn[q + by]!), Math.abs(turn[q + 2 * by]!), Math.abs(turn[q + 3 * by]!)) > 2.5) q += by;
        return q;
      };
      let [a, b] = [Math.max(4, steady(Math.max(4, a0 - 3), -1)), Math.min(n - 5, steady(Math.min(n - 5, b0 + 3), 1))];
      if (b - a < 4) continue;
      const way = (i: number, by: number): [number, number] => {
        const q = Math.min(n - 1, Math.max(0, i + by * 6));
        const l = Math.hypot(x[q]! - x[i]!, z[q]! - z[i]!) || 1;
        return [((x[q]! - x[i]!) / l) * by, ((z[q]! - z[i]!) / l) * by];
      };
      // two widths: how far the line behind lies beside the line before
      const [ta, tb] = [way(a, -1), way(b, 1)];
      const aside = (x[b]! - x[a]!) * -(ta[1] + tb[1]) / 2 + (z[b]! - z[a]!) * (ta[0] + tb[0]) / 2;
      const want = Math.max(TAPER.least, Math.abs(aside) * TAPER.per) / STEP;
      while (b - a < want && (a > 4 || b < n - 5)) {
        // not into a corner
        const [left, right] = [a > 4 && Math.abs(turn[a - 1]!) < 6, b < n - 5 && Math.abs(turn[b + 1]!) < 6];
        if (!left && !right) break;
        if (left) a--;
        if (right) b++;
      }
      const [ua, ub] = [way(a, -1), way(b, 1)];
      const bend = Math.abs(Math.atan2(ua[0] * ub[1] - ua[1] * ub[0], ua[0] * ub[0] + ua[1] * ub[1])) * DEG;
      const long = Math.hypot(x[b]! - x[a]!, z[b]! - z[a]!);
      let [most, narrow, house] = [0, false, false];
      const to: [number, number][] = [];
      for (let i = a; i <= b; i++) {
        const t = (i - a) / (b - a);
        const [h0, h1, h2, h3] = [(1 + 2 * t) * (1 - t) ** 2, t * (1 - t) ** 2, t * t * (3 - 2 * t), t * t * (t - 1)];
        const [px, pz] = [h0 * x[a]! + h1 * long * ua[0] + h2 * x[b]! + h3 * long * ub[0], h0 * z[a]! + h1 * long * ua[1] + h2 * z[b]! + h3 * long * ub[1]];
        to.push([px, pz]);
        most = Math.max(most, Math.hypot(px - x[i]!, pz - z[i]!));
        const l = Math.hypot(x[i + 1]! - x[i - 1]!, z[i + 1]! - z[i - 1]!) || 1;
        const [ox, oz] = [(-(z[i + 1]! - z[i - 1]!) / l) * CLEAR, ((x[i + 1]! - x[i - 1]!) / l) * CLEAR];
        house ||= this.houses.has(px, pz) || this.houses.has(px + ox, pz + oz);
        const deep = between(at, k.depth, s[i]!);
        const into = (px - x[i]!) * -(z[i + 1]! - z[i - 1]!) + (pz - z[i]!) * (x[i + 1]! - x[i - 1]!);
        const by = into / l;
        if (k.behind === 'pavement' && !banks.some(([p, q]) => s[i]! > p - 1 && s[i]! < q + 1) && by > 0.15 && deep - by < Math.min(NARROW, deep * 0.6)) narrow = true;
      }
      // the new course has to be calmer than the old one
      const sharpest = (at2: (i: number) => [number, number]): number => {
        let worst = 0;
        for (let i = a; i <= b; i++) {
          const [p, q, w] = [at2(i - 3), at2(i), at2(i + 3)];
          const [ax, az, bx, bz] = [q[0] - p[0], q[1] - p[1], w[0] - q[0], w[1] - q[1]];
          worst = Math.max(worst, Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) * DEG);
        }
        return worst;
      };
      const old = (i: number): [number, number] => [x[Math.min(n - 1, Math.max(0, i))]!, z[Math.min(n - 1, Math.max(0, i))]!];
      const calmer = sharpest((i) => (i < a || i > b ? old(i) : to[i - a]!)) < sharpest(old) * 0.9;
      const m = (a + b) >> 1;
      const { x0, z0, size } = this.tile;
      if ([a, m, b].some((i) => Math.min(x[i]! - x0, z[i]! - z0, x0 + size - x[i]!, z0 + size - z[i]!) < RIM)) continue;
      const crossing = k.drops.some(([from, till, why]) => why === 'tram' && from < s[b]! && till > s[a]!);
      const bay = most > 0.6 && bays.some((p) => toLine(x[m]!, z[m]!, p.line) < 2.6);
      if (bend <= CORNER && !calmer) continue;
      const what: Judged['what'] = bay ? 'parking bay kept' : crossing ? 'crossing kept' : house ? 'house at the kerb' : bend > CORNER && (!calmer || most > ROUND.off || bend > ROUND.bend) ? 'corner kept' : most > MOST ? 'large change kept' : narrow ? 'narrow pavement kept' : bend > CORNER ? 'corner rounded' : Math.abs(aside) > 0.25 ? 'widths eased' : 'bulge straightened';
      this.judged.push({ x: x[m]!, z: z[m]!, by: most, what });
      if (/kept|house/.test(what)) continue;
      moved = true;
      for (let i = a; i <= b; i++) [nx[i], nz[i]] = to[i - a]!;
    }
    yield;
    if (yield* this.round(k, s, nx, nz)) moved = true;
    if (!moved) return k;
    yield;
    return yield* this.redraw(k, at, s, x, z, nx, nz);
  }

  /** Bends in straight pieces become curves. Corners, bays, tracks, bridge ends, houses and the border of the tile stay. */
  private *round(k: KerbLine, s: readonly number[], x: number[], z: number[]): Steps<boolean> {
    const n = s.length;
    const { x0, z0, size } = this.tile;
    const step = s[1]! - s[0]!;
    const turn = new Float64Array(n + 1);
    for (let i = 1; i < n - 1; i++) {
      const [ax, az, bx, bz] = [x[i]! - x[i - 1]!, z[i]! - z[i - 1]!, x[i + 1]! - x[i]!, z[i + 1]! - z[i]!];
      turn[i + 1] = turn[i]! + Math.atan2(ax * bz - az * bx, ax * bx + az * bz) * DEG;
    }
    turn[n] = turn[n - 1]!;
    // the widest bell at each point: none where the line must stay, and it may not reach there
    const bell = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const [px, pz] = [x[i]!, z[i]!];
      const stays =
        Math.abs(turn[Math.min(n, i + 13)]! - turn[Math.max(0, i - 12)]!) > CORNER ||
        Math.min(px - x0, pz - z0, x0 + size - px, z0 + size - pz) < RIM ||
        (this.held.get(Math.floor(px / CELL) * 100003 + Math.floor(pz / CELL)) ?? []).some((f) => toLine(px, pz, f.line) < f.by) ||
        k.drops.some(([from, till, why]) => why === 'tram' && from < s[i]! + 1 && till > s[i]! - 1);
      bell[i] = stays ? 0 : Math.min(BELL, Math.min(i, n - 1 - i) * step * (1 / REACH));
    }
    const ease = (): void => {
      for (let i = 1; i < n; i++) bell[i] = Math.min(bell[i]!, bell[i - 1]! + GROWS * step);
      for (let i = n - 2; i >= 0; i--) bell[i] = Math.min(bell[i]!, bell[i + 1]! + GROWS * step);
    };
    yield;
    ease();
    // on straight stretches there is nothing to do: no bend within twice the widest reach
    const bends = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) bends[i + 1] = bends[i]! + Math.abs(turn[i + 1]! - turn[i]!);
    const wide = Math.ceil((2 * BELL * REACH) / step);
    const still = Uint8Array.from({ length: n }, (_, i) => (bends[Math.min(n, i + wide)]! - bends[Math.max(0, i - wide)]! < 0.05 ? 1 : 0));
    const soft = (v: ArrayLike<number>, i: number): number => {
      if (still[i]) return v[i]!;
      const r = Math.min(i, n - 1 - i, Math.floor((bell[i]! * REACH) / step));
      if (r < 1) return v[i]!;
      let [sum, all] = [1, v[i]!];
      for (let q = 1; q <= r; q++) {
        const w = GAUSS[Math.round(((q * step) / (bell[i]! * REACH)) * 255)]!;
        [sum, all] = [sum + 2 * w, all + w * (v[i - q]! + v[i + q]!)];
      }
      return all / sum;
    };
    // what the bell took away is softened too and given back once: a wide curve then keeps its radius
    const course = (v: readonly number[]): Float64Array => {
      const once = Float64Array.from(v, (_, i) => soft(v, i));
      const lost = Float64Array.from(v, (w, i) => w - once[i]!);
      return once.map((w, i) => (still[i] ? w : w + soft(lost, i)));
    };
    let [X, Z] = [course(x), course(z)];
    for (let pass = 0; pass < 6; pass++) {
      yield;
      let far = false;
      for (let i = 0; i < n; i++) {
        if (!bell[i]) continue;
        const l = Math.hypot(X[i]! - x[i]!, Z[i]! - z[i]!);
        const [q, r] = [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
        const [ux, uz] = [x[r]! - x[q]!, z[r]! - z[q]!];
        const u = Math.hypot(ux, uz) || 1;
        const house = l > 0.01 && (this.houses.has(X[i]!, Z[i]!) || this.houses.has(X[i]! - (uz / u) * CLEAR, Z[i]! + (ux / u) * CLEAR));
        if (!house && l <= SOFTLY) continue;
        bell[i] = house ? 0 : bell[i]! * Math.sqrt(SOFTLY / l) * 0.95;
        far = true;
      }
      if (!far) break;
      ease();
      [X, Z] = [course(x), course(z)];
    }
    let most = 0;
    for (let i = 0; i < n; i++) most = Math.max(most, Math.hypot(X[i]! - x[i]!, Z[i]! - z[i]!));
    if (most < 0.02) return false;
    for (let i = 0; i < n; i++) [x[i], z[i]] = [X[i]!, Z[i]!];
    this.rounded += 1;
    return true;
  }

  /** The line with its new course; what is told by metres along it goes with it. */
  private *redraw(k: KerbLine, at: readonly number[], s: readonly number[], x: readonly number[], z: readonly number[], nx: readonly number[], nz: readonly number[]): Steps<KerbLine> {
    const off = (i: number): number => Math.hypot(nx[i]! - x[i]!, nz[i]! - z[i]!);
    const n = s.length;
    // the old corners where nothing moved, close points where it did
    const places = new Set<number>(at);
    const [dx, dz] = [nx.map((v, i) => v - x[i]!), nz.map((v, i) => v - z[i]!)];
    const by = (v: number): number => Math.hypot(between(s, dx, v), between(s, dz, v));
    for (const v of at) if (by(v) > 0.005 && v > 0 && v < at[at.length - 1]!) places.delete(v);
    for (let i = 0; i < n; i += 2) if (off(i) > 0.002 || (i && off(i - 1) > 0.002) || (i < n - 1 && off(i + 1) > 0.002)) places.add(s[i]!);
    const sorted = [...places].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1]! > 0.02);
    const [X, Z] = [k.line.filter((_, i) => i % 2 === 0), k.line.filter((_, i) => i % 2 === 1)];
    const out: KerbLine = { ...k, line: [], top: [], depth: [], drops: [] };
    for (const v of sorted) {
      const [px, pz, mx, mz] = [between(at, X, v), between(at, Z, v), between(s, dx, v), between(s, dz, v)];
      const [q, r] = [Math.max(0, v - 0.3), Math.min(at[at.length - 1]!, v + 0.3)];
      const [ux, uz] = [between(at, X, r) - between(at, X, q), between(at, Z, r) - between(at, Z, q)];
      const l = Math.hypot(ux, uz) || 1;
      const deep = between(at, k.depth, v);
      out.line.push(px + mx, pz + mz);
      out.top.push(between(at, k.top, v));
      out.depth.push(Math.max(0, deep - (mx * -uz + mz * ux) / l));
    }
    yield;
    const now = lengths(out.line);
    out.drops = k.drops.map(([a, b, why]) => [between(sorted, now, a), between(sorted, now, b), why]);
    // What lies beside goes the shortest way to the new line. A bulge is longer than the line that takes its place: going along
    // with it point by point, the ground would slide along the kerb and fold.
    const reach = 24;
    const shortest = (i: number): [number, number] => {
      let [best, fx, fz] = [Infinity, 0, 0];
      for (let q = Math.max(0, i - reach); q < Math.min(n - 1, i + reach); q++) {
        const [ax, az, ux, uz] = [nx[q]!, nz[q]!, nx[q + 1]! - nx[q]!, nz[q + 1]! - nz[q]!];
        const t = Math.min(1, Math.max(0, ((x[i]! - ax) * ux + (z[i]! - az) * uz) / (ux * ux + uz * uz || 1)));
        const [px, pz] = [ax + ux * t - x[i]!, az + uz * t - z[i]!];
        if (px * px + pz * pz < best) [best, fx, fz] = [px * px + pz * pz, px, pz];
      }
      return [fx, fz];
    };
    // every half metre is enough to say how far it moves in between
    for (let i = 0; i < n; i += 2) {
      if (i % 200 === 198) yield;
      if (!off(i) && !(i && off(i - 1)) && !(i < n - 1 && off(i + 1)) && !(i > 9 && off(i - 10)) && !(i < n - 10 && off(i + 10))) continue;
      const [a, b] = [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
      const l = Math.hypot(x[b]! - x[a]!, z[b]! - z[a]!) || 1;
      const [mx, mz] = shortest(i);
      const wide = Math.hypot(nx[b]! - nx[a]!, nz[b]! - nz[a]!) || 1;
      const [ox, oz] = [-(z[b]! - z[a]!) / l, (x[b]! - x[a]!) / l];
      // the ground behind makes room for a kerb that comes its way: it never lands in front of it, on the carriageway
      const room = Math.max(0.4, between(at, k.depth, s[i]!) - 0.1, (mx * ox + mz * oz) * 1.3);
      const m: Move = { x: x[i]!, z: z[i]!, dx: mx, dz: mz, deep: room, nx: ox, nz: oz, ax: -(nz[b]! - nz[a]!) / wide, az: (nx[b]! - nx[a]!) / wide };
      for (let p = Math.floor((m.x - FADE) / CELL); p <= Math.floor((m.x + FADE) / CELL); p++) {
        for (let q = Math.floor((m.z - FADE) / CELL); q <= Math.floor((m.z + FADE) / CELL); q++) {
          const key = p * 100003 + q;
          const list = this.cells.get(key);
          if (list) list.push(m);
          else this.cells.set(key, [m]);
        }
      }
    }
    return out;
  }
}

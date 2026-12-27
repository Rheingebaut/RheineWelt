// Kerbs without random jags (switch `realPavements`). The baked kerb follows the widths on the map: where two pieces of road
// differ by a hand or by a metre the line springs sideways, and small bulges stay beside the mouths of side roads. A pavement
// keeps its width unless something real changes it. So every spring is judged: a corner, a mapped parking bay, a crossing or a
// house that stands at the kerb keeps it; anything else becomes a straight line (a bulge), a clean bend or a long easy taper (two widths). Carriageway, gutter, kerb and
// paving move together; the back edge of the pavement stays where it is, so that no gap opens in front of gardens and houses.
// Works on one tile: near its border the line stays, because the neighbour must meet it there. Pure.
import type { KerbLine, ParkingRow } from '../core/types';
import { RingIndex } from './lines';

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
  readonly kerbs: KerbLine[];
  readonly judged: Judged[] = [];
  private cells = new Map<number, Move[]>();

  private houses: RingIndex;

  constructor(kerbs: readonly KerbLine[], parking: readonly ParkingRow[], buildings: readonly { ring: number[] }[], private tile: { x0: number; z0: number; size: number }) {
    this.houses = new RingIndex(buildings.map((b) => b.ring));
    const bays = parking.filter((p) => p.kind === 'bay');
    this.kerbs = kerbs.map((k) => this.even(k, bays));
  }

  /** How much a point of the street moves. */
  readonly shift = (x: number, z: number): [number, number] => {
    let [sum, dx, dz, best, reach] = [0, 0, 0, Infinity, FADE];
    for (const m of this.cells.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) ?? []) {
      const [ex, ez] = [x - m.x, z - m.z];
      const d2 = ex * ex + ez * ez;
      if (d2 > FADE * FADE) continue;
      const w = 1 / (d2 + 0.01) ** 2;
      [sum, dx, dz] = [sum + w, dx + w * m.dx, dz + w * m.dz];
      if (d2 < best) [best, reach] = [d2, ex * m.nx + ez * m.nz > 0.05 ? Math.min(FADE, m.deep) : FADE];
    }
    if (!sum) return [0, 0];
    const t = Math.min(1, Math.sqrt(best) / reach);
    const f = (1 - t) / sum;
    return [dx * f, dz * f];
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

  private even(k: KerbLine, bays: readonly ParkingRow[]): KerbLine {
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
        if (k.behind === 'pavement' && by > 0.15 && deep - by < Math.min(NARROW, deep * 0.6)) narrow = true;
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
    if (!moved) return k;
    return this.redraw(k, at, s, x, z, nx, nz);
  }

  /** The line with its new course; what is told by metres along it goes with it. */
  private redraw(k: KerbLine, at: readonly number[], s: readonly number[], x: readonly number[], z: readonly number[], nx: readonly number[], nz: readonly number[]): KerbLine {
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
    const now = lengths(out.line);
    out.drops = k.drops.map(([a, b, why]) => [between(sorted, now, a), between(sorted, now, b), why]);
    for (let i = 0; i < n; i++) {
      if (!off(i) && !(i && off(i - 1)) && !(i < n - 1 && off(i + 1)) && !(i > 9 && off(i - 10)) && !(i < n - 10 && off(i + 10))) continue;
      const [a, b] = [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
      const l = Math.hypot(x[b]! - x[a]!, z[b]! - z[a]!) || 1;
      const m: Move = { x: x[i]!, z: z[i]!, dx: dx[i]!, dz: dz[i]!, deep: Math.max(0.4, between(at, k.depth, s[i]!) - 0.1), nx: -(z[b]! - z[a]!) / l, nz: (x[b]! - x[a]!) / l };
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

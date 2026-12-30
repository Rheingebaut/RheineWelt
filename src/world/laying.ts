// How the slabs of a pavement lie (switch `realPavements`). The baked streets turn every triangle to the road next to it, so the
// pattern broke up along the triangles. A paver starts at the kerb: whole slabs in rows beside it, as far as the pavement is deep.
// Round a corner the rows of both streets go on until they meet, and are cut there along one straight line; a kerb too short for
// a field of its own gets the rows of its longer neighbour. Triangles on such a line are split, so the cut is straight. Pure maths.
import * as THREE from 'three';
import type { KerbLine } from '../core/types';
import { STONE } from './kerbstones';
import { pushTo } from './lines';
import { atOnce, type Steps } from './tiles/pace';

/** A straight stretch of kerb; the paving lies to its right, rows are counted from the back of the kerbstones. */
export interface Course {
  x: number;
  z: number;
  ux: number;
  uz: number;
  long: number;
  /** Metres of paving behind it. */
  deep: number;
}

/** Where the counting along a kerb starts: the wear drawn by these numbers (paving.ts) shall differ from street to street. Whole slabs of 30 and of 50 cm, in pairs because of the bond. */
const startOf = (c: Course): number => 3 * Math.floor(Math.abs(Math.sin(c.x * 0.37 + c.z * 0.73)) * 400);

/** Laid along the kerb; all other paving keeps its baked direction. */
export const ALONG_KERBS = /^(pave_|bank_paved)/;
/** The kerb may bend so far away from its straight stretch, metres. */
const BEND = 0.35;
/** Shorter stretches get no rows of their own: the rows of the long kerb next to them go on. */
const SHORT = 9;
/** Rows go on so far beyond the end of their kerb. */
const ON = 14;
/** Every metre of kerb wins its rows so many metres of paving, up to the longest that counts. */
const WINS = 0.2;
const COUNTS = 30;
const CELL = 8;
const DEEP = 16;

function straight(line: readonly number[], a: number, b: number, out: number[]): void {
  const [ax, az, bx, bz] = [line[a * 2]!, line[a * 2 + 1]!, line[b * 2]!, line[b * 2 + 1]!];
  const l = Math.hypot(bx - ax, bz - az);
  let [far, at] = [BEND, -1];
  for (let i = a + 1; i < b; i++) {
    const [x, z] = [line[i * 2]! - ax, line[i * 2 + 1]! - az];
    const d = l < 0.01 ? Math.hypot(x, z) : Math.abs(x * (bz - az) - z * (bx - ax)) / l;
    if (d > far) [far, at] = [d, i];
  }
  if (at < 0) return void out.push(b);
  straight(line, a, at, out);
  straight(line, at, b, out);
}

/** The straight stretches of all kerbs with paving behind them, the longest first. */
export function coursesOf(kerbs: readonly KerbLine[]): Course[] {
  const all: Course[] = [];
  for (const k of kerbs) {
    const n = k.line.length / 2;
    if (n < 2 || Math.max(...k.depth) < 0.3) continue;
    const ends = [0];
    straight(k.line, 0, n - 1, ends);
    const own = ends.slice(1).flatMap((b, i): Course[] => {
      const a = ends[i]!;
      const [x, z] = [k.line[a * 2]!, k.line[a * 2 + 1]!];
      const [dx, dz] = [k.line[b * 2]! - x, k.line[b * 2 + 1]! - z];
      const long = Math.hypot(dx, dz);
      return long > 0.5 ? [{ x, z, ux: dx / long, uz: dz / long, long, deep: Math.max(...k.depth.slice(a, b + 1)) }] : [];
    });
    const long = own.filter((c) => c.long >= SHORT);
    // an island or a corner with short kerbs only is laid in one piece, along the longest of them
    all.push(...(long.length ? long : own.sort((a, b) => b.long - a.long).slice(0, 1).filter((c) => c.long > 2.5)));
  }
  all.sort((a, b) => b.long - a.long);
  const out: Course[] = [];
  for (const c of all) {
    const [mx, mz] = [c.x + (c.ux * c.long) / 2, c.z + (c.uz * c.long) / 2];
    let taken = false;
    for (const o of out) {
      const [dx, dz] = [mx - o.x, mz - o.z];
      const [s, d] = [dx * o.ux + dz * o.uz, dz * o.ux - dx * o.uz];
      const turn = c.ux * o.ux + c.uz * o.uz;
      const gap = Math.max(-s, s - o.long) - c.long / 2;
      // the same kerb in two pieces: one row of slabs runs through
      if (turn > 0.9994 && Math.abs(d) < 0.12 && gap < 4) {
        const s0 = Math.min(0, s - c.long / 2);
        const s1 = Math.max(o.long, s + c.long / 2);
        Object.assign(o, { x: o.x + o.ux * s0, z: o.z + o.uz * s0, long: s1 - s0, deep: Math.max(o.deep, c.deep) });
        taken = true;
        break;
      }
      // the other side of a narrow island: one field from kerb to kerb
      if (turn < -0.9 && d > 0 && d < 4 && gap < -c.long * 0.5) {
        taken = true;
        break;
      }
    }
    if (!taken) out.push({ ...c });
  }
  return out;
}

const across = (c: Course, x: number, z: number): number => (z - c.z) * c.ux - (x - c.x) * c.uz;
const along = (c: Course, x: number, z: number): number => (x - c.x) * c.ux + (z - c.z) * c.uz;
const cost = (c: Course, x: number, z: number): number => {
  const [s, d] = [along(c, x, z), across(c, x, z)];
  // what lies deeper than its pavement belongs to another street; beyond the end of its kerb a row counts less and less; in front of its own kerb there is only another street's pavement
  return (d < 0 ? -4 * d : d) + 0.8 * Math.max(0, -s, s - c.long) + 3 * Math.max(0, d - c.deep - 1) - WINS * Math.min(COUNTS, c.long);
};

const cell = (x: number, z: number): number => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

export class Courses {
  private cells = new Map<number, number[]>();

  constructor(readonly list: readonly Course[]) {
    list.forEach((c, n) => {
      const seen = new Set<number>();
      for (let s = -ON; s <= c.long + ON; s += CELL / 2) {
        for (let d = -4; d <= DEEP + CELL / 2; d += CELL / 2) {
          const name = cell(c.x + c.ux * s - c.uz * d, c.z + c.uz * s + c.ux * d);
          if (!seen.has(name)) pushTo(this.cells, name, n);
          seen.add(name);
        }
      }
    });
  }

  /** Number of the stretch whose rows lie here, or −1. */
  at(x: number, z: number): number {
    let [best, least] = [-1, Infinity];
    for (const n of this.cells.get(cell(x, z)) ?? []) {
      const c = this.list[n]!;
      const [s, d] = [along(c, x, z), across(c, x, z)];
      if (s < -ON || s > c.long + ON || d < -3 || d > DEEP) continue;
      const v = cost(c, x, z);
      if (v < least) [best, least] = [n, v];
    }
    return best;
  }

  /** New directions for one surface; triangles between two fields are split. The geometry is changed in place. */
  lay(g: THREE.BufferGeometry): void {
    atOnce(this.laying(g));
  }

  *laying(g: THREE.BufferGeometry): Steps<void> {
    const [P, N, U, M, I] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv'), g.getAttribute('uv1'), g.index!];
    const field = new Int32Array(P.count);
    for (let v = 0; v < P.count; v++) {
      if (v % 2000 === 1999) yield;
      field[v] = this.at(P.getX(v), P.getZ(v));
    }
    /** Fields that begin between two corners; the same for both triangles at that side, so their cuts meet. */
    const sides = new Map<number, number[]>();
    const between = (a: number, b: number): number[] => {
      const name = Math.min(a, b) * P.count + Math.max(a, b);
      let there = sides.get(name);
      if (!there) {
        const n = Math.min(16, Math.ceil(Math.hypot(P.getX(a) - P.getX(b), P.getZ(a) - P.getZ(b)) / 1.5));
        there = Array.from({ length: Math.max(0, n - 1) }, (_, i) => this.at(P.getX(a) + ((P.getX(b) - P.getX(a)) * (i + 1)) / n, P.getZ(a) + ((P.getZ(b) - P.getZ(a)) * (i + 1)) / n));
        sides.set(name, there);
      }
      return there;
    };
    const [pos, nrm, uv, uv1, idx]: number[][] = [[], [], [], [], []];
    const there = new Map<number, number>();
    /** A corner that stays: once per field. */
    const keep = (k: number, n: number): number => {
      const name = k * (this.list.length + 1) + n + 1;
      let at = there.get(name);
      if (at === undefined) {
        at = pos.length / 3;
        const [x, z, c] = [P.getX(k), P.getZ(k), this.list[n]];
        pos.push(x, P.getY(k), z);
        nrm.push(N.getX(k), N.getY(k), N.getZ(k));
        if (c) uv.push(across(c, x, z) - STONE.back, startOf(c) + along(c, x, z));
        else uv.push(U.getX(k), U.getY(k));
        uv1.push(M.getX(k), M.getY(k));
        there.set(name, at);
      }
      return at;
    };
    /** A corner as shares of the three corners of its triangle. */
    type Spot = [number, number, number];
    for (let t = 0; t < I.count; t += 3) {
      if (t % 1500 === 1497) yield;
      const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)] as const;
      const fields = [...new Set([...v.map((k) => field[k]!), ...between(v[0], v[1]), ...between(v[1], v[2]), ...between(v[2], v[0])])].filter((n) => n >= 0);
      if (fields.length < 2) {
        const n = fields[0] ?? -1;
        idx.push(keep(v[0], n), keep(v[1], n), keep(v[2], n));
        continue;
      }
      const mix = (f: (k: number) => number, s: Spot): number => f(v[0]) * s[0] + f(v[1]) * s[1] + f(v[2]) * s[2];
      for (const n of fields) {
        let ring: Spot[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        for (const o of fields) {
          if (o === n) continue;
          // what lies nearer to this stretch than to the other; of two alike the first takes it
          const over = ([a, b, c]: Spot): number => {
            const [x, z] = [mix((k) => P.getX(k), [a, b, c]), mix((k) => P.getZ(k), [a, b, c])];
            return cost(this.list[o]!, x, z) - cost(this.list[n]!, x, z) + (n < o ? 1e-7 : -1e-7);
          };
          const next: Spot[] = [];
          ring.forEach((p, i) => {
            const q = ring[(i + 1) % ring.length]!;
            const [a, b] = [over(p), over(q)];
            if (a >= 0) next.push(p);
            if (a >= 0 !== b >= 0) {
              const f = a / (a - b);
              next.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]);
            }
          });
          ring = next;
        }
        if (ring.length < 3) continue;
        const c = this.list[n]!;
        const corner = ring.map((s) => {
          const whole = s.indexOf(1);
          if (whole >= 0) return keep(v[whole]!, n);
          const k = pos.length / 3;
          const [x, z] = [mix((i) => P.getX(i), s), mix((i) => P.getZ(i), s)];
          pos.push(x, mix((i) => P.getY(i), s), z);
          nrm.push(mix((i) => N.getX(i), s), mix((i) => N.getY(i), s), mix((i) => N.getZ(i), s));
          uv.push(across(c, x, z) - STONE.back, startOf(c) + along(c, x, z));
          uv1.push(mix((i) => M.getX(i), s), mix((i) => M.getY(i), s));
          return k;
        });
        for (let i = 1; i + 1 < corner.length; i++) idx.push(corner[0]!, corner[i]!, corner[i + 1]!);
      }
    }
    for (const [name, list, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uv, 2], ['uv1', uv1, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list!, size));
    g.setIndex(idx!);
  }
}

// Where a road tunnel runs under the bank, and how low its ceiling hangs: nothing of ours may reach down into it.
// Read from the solids of the world's tile, so it holds wherever a world puts its tunnels. Pure.
import type { Triangles } from '../tiles/solids';

type P = readonly [number, number, number];
type Weights = readonly [P, P, P];

export interface Lid {
  /** Underside of the tunnel's ceiling; null where there is no tunnel below. */
  at(x: number, z: number): number | null;
  /** The highest ceiling that may be in this rectangle, -Infinity when there is none. */
  most(x0: number, x1: number, z0: number, z1: number): number;
}
export const NO_LID: Lid = { at: () => null, most: () => -Infinity };

const CELL = 4;
/** Where there may be a ceiling is known by the metre. */
const SPOT = 1;
/** Height of a hollow one can drive through, metres. */
const [LOW, HIGH] = [3.5, 7];
/** Pieces of a triangle that is cut at a tunnel are no longer than this. */
const FINE = 0.3;

/** `foot` = height of the quay: a tunnel's floor lies well below it. */
export function lidOf(t: Triangles | null, foot: number, tile: { x0: number; z0: number; size: number }): Lid {
  if (!t) return NO_LID;
  const { vertices: v, indices } = t;
  const cells = new Map<number, number[]>();
  const key = (i: number, j: number): number => i * 65536 + j;
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3];
    // upright: no floor and no ceiling
    if (Math.abs((v[b]! - v[a]!) * (v[c + 2]! - v[a + 2]!) - (v[c]! - v[a]!) * (v[b + 2]! - v[a + 2]!)) < 1e-4) continue;
    const [x0, x1] = [Math.min(v[a]!, v[b]!, v[c]!), Math.max(v[a]!, v[b]!, v[c]!)];
    const [z0, z1] = [Math.min(v[a + 2]!, v[b + 2]!, v[c + 2]!), Math.max(v[a + 2]!, v[b + 2]!, v[c + 2]!)];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const list = cells.get(key(i, j));
      if (list) list.push(k);
      else cells.set(key(i, j), [k]);
    }
  }
  // what leans over the border of its tile is judged by the last of the tile
  const into = (q: number, from: number): number => Math.min(from + tile.size - 0.05, Math.max(from + 0.05, q));
  const at = (x: number, z: number): number | null => {
    [x, z] = [into(x, tile.x0), into(z, tile.z0)];
    const ys: number[] = [];
    for (const k of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const [a, b, c] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3];
      const d = (v[b + 2]! - v[c + 2]!) * (v[a]! - v[c]!) + (v[c]! - v[b]!) * (v[a + 2]! - v[c + 2]!);
      const p = ((v[b + 2]! - v[c + 2]!) * (x - v[c]!) + (v[c]! - v[b]!) * (z - v[c + 2]!)) / d;
      const q = ((v[c + 2]! - v[a + 2]!) * (x - v[c]!) + (v[a]! - v[c]!) * (z - v[c + 2]!)) / d;
      if (p >= -1e-6 && q >= -1e-6 && p + q <= 1 + 1e-6) ys.push(p * v[a + 1]! + q * v[b + 1]! + (1 - p - q) * v[c + 1]!);
    }
    ys.sort((a, b) => a - b);
    let lid: number | null = null;
    // the topmost of two tubes one above the other; a ceiling has the ground on it, else it is the paving itself
    for (let i = 0; i + 2 < ys.length; i++) if (ys[i]! < foot - 1 && ys[i + 1]! - ys[i]! > LOW && ys[i + 1]! - ys[i]! < HIGH) lid = ys[i + 1]!;
    return lid;
  };
  const known = new Map<number, number>();
  const cell = (i: number, j: number): number => {
    let y = known.get(key(i, j));
    if (y === undefined) {
      y = -Infinity;
      for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) y = Math.max(y, at((i + a / 2) * SPOT, (j + b / 2) * SPOT) ?? y);
      known.set(key(i, j), y);
    }
    return y;
  };
  return {
    at,
    most: (x0, x1, z0, z1) => {
      let y = -Infinity;
      for (let i = Math.floor(x0 / SPOT); i <= Math.floor(x1 / SPOT); i++) for (let j = Math.floor(z0 / SPOT); j <= Math.floor(z1 / SPOT); j++) y = Math.max(y, cell(i, j));
      return y;
    },
  };
}

/** The same seen from a frame whose origin lies at (x, y, z). */
export const lidFrom = (lid: Lid, x: number, y: number, z: number): Lid => ({
  at: (u, w) => {
    const h = lid.at(u + x, w + z);
    return h === null ? null : h - y;
  },
  most: (u0, u1, w0, w1) => lid.most(u0 + x, u1 + x, w0 + z, w1 + z) - y,
});

const WHOLE: Weights = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** What is left of a triangle that must not reach into a tunnel, each piece as the weights of the three corners; null = all of it. */
export function outside(lid: Lid, a: P, b: P, c: P): Weights[] | null {
  const above = (p: P, q: P, r: P): boolean =>
    Math.min(p[1], q[1], r[1]) >= lid.most(Math.min(p[0], q[0], r[0]), Math.max(p[0], q[0], r[0]), Math.min(p[2], q[2], r[2]), Math.max(p[2], q[2], r[2]));
  if (above(a, b, c)) return null;
  const at = (w: P): P => [0, 1, 2].map((i) => w[0] * a[i]! + w[1] * b[i]! + w[2] * c[i]!) as unknown as P;
  const inside = (w: P): boolean => {
    const p = at(w);
    const y = lid.at(p[0], p[2]);
    return y !== null && p[1] < y;
  };
  const mid = (p: P, q: P): P => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const far = (p: P, q: P): number => {
    const [s, t] = [at(p), at(q)];
    return Math.hypot(s[0] - t[0], s[1] - t[1], s[2] - t[2]);
  };
  /** Null when nothing has to go. */
  const cut = (w: Weights): Weights[] | null => {
    const [p, q, r] = w;
    if (above(at(p), at(q), at(r))) return null;
    if (Math.max(far(p, q), far(q, r), far(r, p)) < FINE) return inside(p) || inside(q) || inside(r) ? [] : null;
    const [pq, qr, rp] = [mid(p, q), mid(q, r), mid(r, p)];
    const parts = ([[p, pq, rp], [pq, q, qr], [rp, qr, r], [pq, qr, rp]] as Weights[]).map((o) => [o, cut(o)] as const);
    return parts.every(([, left]) => left === null) ? null : parts.flatMap(([o, left]) => left ?? [o]);
  };
  return cut(WHOLE);
}

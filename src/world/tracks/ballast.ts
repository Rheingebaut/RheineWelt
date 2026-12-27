// Track in ballast: sleepers with raised seats and clips, rails with foot, web and head, a bed that is full at the
// sleepers' ends and runs out beyond them, loose stones. Used by the railway and by trams on a way of their own.
import type * as THREE from 'three';
import { keyOf, mitres, type Along } from './lines';
import { Grid, Mesh, noise, smooth, type Near, type P2, type Steps, type Surface } from './mesh';

export interface Sleeper {
  x: number;
  z: number;
  /** The ground's line below it. */
  y: number;
  /** Along the track. */
  dx: number;
  dz: number;
  /** From where to where it reaches across the track, metres from the middle. */
  lo: number;
  hi: number;
  wood: boolean;
  /** So much lower than its neighbours: the track dips into a street. */
  dip: number;
}
export const HALF = 1.3;
export const sleeper = (x: number, z: number, y: number, dx: number, dz: number, wood = false): Sleeper => ({ x, z, y, dx, dz, lo: -HALF, hi: HALF, wood, dip: 0 });

/** Heights over the ground's line: top of a sleeper, foot and top of a rail. */
export interface Form {
  sleeper: number;
  foot: number;
  head: number;
}
/** As the file has it (tools/bake/roads_geom.py): trains run on it. */
export const RAILWAY: Form = { sleeper: 0.055, foot: 0.062, head: 0.2 };
/** Filled up to the sleepers' tops; the trams run almost level with the ground, so the rail stands low. */
export const TRAMWAY: Form = { sleeper: 0.046, foot: 0.05, head: 0.115 };

/** Half the profile of a rail from the foot to the middle of the head: across, share of its height, normal across, normal up, how polished. */
const PROFILE: readonly (readonly [number, number, number, number, number])[] = [
  [0.072, 0.03, 0.5, 0.85, 0], [0.013, 0.24, 0.9, 0.4, 0],
  [0.036, 0.74, 0.9, -0.45, 0.05], [0.0365, 0.92, 1, 0.12, 0.12], [0.029, 1, 0.3, 0.95, 0.9],
];
const ACROSS = [...PROFILE, ...[...PROFILE].reverse().map(([t, up, nt, ny, p]) => [-t, up, -nt, ny, p] as const)];

/** Half the width of a sleeper's top and foot. */
const TOP = 0.11;
const FOOT = 0.14;
/** The seat under a rail stands so far over the middle of the sleeper; half its length. */
const SEAT = 0.014;
const SEAT_HALF = 0.2;
export const RAILS: readonly number[] = [-0.7525, 0.7525];

/** Their tops for every distance, `near` = all that stands out of them for near by. */
export function* sleepers(all: readonly Sleeper[], form: Form, out: Surface[], near = false): Steps<void> {
  const m = new Mesh();
  const [plain, fine] = [m, m];
  for (const [n, s] of all.entries()) {
    if (n % 400 === 399) yield;
    const id = Math.round(noise(Math.round(s.x * 10), Math.round(s.z * 10)) * 1999);
    const [cx, cz] = [s.dz, -s.dx]; // across the track
    // the shader gives every sleeper its own tone and sees by the half which are of wood
    const mark = id + 0.5;
    const top = s.y - s.dip + form.sleeper;
    const wood = s.wood ? 1 : 0;
    const at = (m: Mesh, u: number, y: number, w: number, nu: number, ny: number, nw: number, steel = 0): number =>
      m.corner(s.x + cx * u + s.dx * w, y, s.z + cz * u + s.dz * w, cx * nu + s.dx * nw, ny, cz * nu + s.dz * nw, u, mark + w, wood, steel);
    const cut = noise(id, 7) * 0.05; // no two of wood end in the same line
    const [lo, hi] = s.wood ? [s.lo + cut, s.hi - noise(id, 9) * 0.05] : [s.lo, s.hi];
    if (!near) {
      plain.quad(at(plain, lo, top, -TOP, 0, 1, 0), at(plain, hi, top, -TOP, 0, 1, 0), at(plain, lo, top, TOP, 0, 1, 0), at(plain, hi, top, TOP, 0, 1, 0));
      continue;
    }
    for (const w of [-1, 1]) plain.quad(at(plain, lo, top, w * TOP, 0, 0.3, w), at(plain, hi, top, w * TOP, 0, 0.3, w), at(plain, lo, top - 0.06, w * FOOT, 0, 0.3, w), at(plain, hi, top - 0.06, w * FOOT, 0, 0.3, w));
    if (s.dip > 0.03) continue;
    for (const [u, e] of [[lo, -1], [hi, 1]] as const) fine.quad(at(fine, u, top, -TOP, e, 0.3, 0), at(fine, u, top, TOP, e, 0.3, 0), at(fine, u + 0.03 * e, top - 0.06, -FOOT, e, 0.3, 0), at(fine, u + 0.03 * e, top - 0.06, FOOT, e, 0.3, 0));
    if (hi - lo > 2.7) continue; // under points: chairs there (points.ts)
    for (const rail of RAILS) {
      if (!s.wood) {
        // the raised seat, sloping down on both sides of the rail
        const line = ([[-SEAT_HALF - 0.12, 0], [-SEAT_HALF, SEAT], [SEAT_HALF, SEAT], [SEAT_HALF + 0.12, 0]] as const).map(([u, up]) => [rail + u, top + 0.001 + up] as const);
        for (let k = 0; k < 3; k++) {
          const [[u0, y0], [u1, y1]] = [line[k]!, line[k + 1]!];
          const lean = (y0 - y1) / (u1 - u0);
          fine.quad(at(fine, u0, y0, -TOP + 0.005, lean, 1, 0), at(fine, u1, y1, -TOP + 0.005, lean, 1, 0), at(fine, u0, y0, TOP - 0.005, lean, 1, 0), at(fine, u1, y1, TOP - 0.005, lean, 1, 0));
        }
        for (const w of [-1, 1]) fine.quad(at(fine, line[1]![0], line[1]![1], w * (TOP - 0.005), 0, 0.2, w), at(fine, line[2]![0], line[2]![1], w * (TOP - 0.005), 0, 0.2, w), at(fine, line[1]![0], top - 0.01, w * TOP, 0, 0.2, w), at(fine, line[2]![0], top - 0.01, w * TOP, 0, 0.2, w));
      }
      // clip and bolt on both sides of the foot
      const y = top + (s.wood ? 0.002 : SEAT);
      for (const side of [-1, 1]) {
        const [near, far] = [rail + 0.045 * side, rail + (s.wood ? 0.17 : 0.145) * side];
        const [h0, h1] = [y + 0.036, y + 0.014];
        const k = [at(fine, near, h0, -0.05, side * 0.3, 0.95, 0, 1), at(fine, near, h0, 0.05, side * 0.3, 0.95, 0, 1), at(fine, far, h1, -0.06, side * 0.3, 0.95, 0, 1), at(fine, far, h1, 0.06, side * 0.3, 0.95, 0, 1)] as const;
        fine.quad(...k);
        for (const w of [-1, 1]) fine.quad(at(fine, near, h0, w * 0.05, 0, 0.2, w, 1), at(fine, far, h1, w * 0.06, 0, 0.2, w, 1), at(fine, near, y, w * 0.05, 0, 0.2, w, 1), at(fine, far, y, w * 0.06, 0, 0.2, w, 1));
        fine.quad(at(fine, far, h1, -0.06, side, 0.2, 0, 1), at(fine, far, h1, 0.06, side, 0.2, 0, 1), at(fine, far, y, -0.06, side, 0.2, 0, 1), at(fine, far, y, 0.06, side, 0.2, 0, 1));
        // the bolt: a low pyramid
        const b = rail + 0.1 * side;
        const tip = at(fine, b, y + 0.062, 0, 0, 1, 0, 1);
        const ring = ([[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]] as const).map(([u, w]) => at(fine, b + u, y + 0.024, w, Math.sign(u), 0.5, Math.sign(w), 1));
        for (let n = 0; n < 4; n++) fine.tri(ring[n]!, ring[(n + 1) % 4]!, tip);
      }
    }
  }
  m.to(out, 'sleeper');
}

/**
 * Rails with their full profile along the pieces of an edge; `half` = from that edge to the middle of the rail.
 * `baseAt` = the ground's line there, `polish` = how bright the running band is.
 */
export function* rails(edges: readonly Along[], half: number, form: Form, baseAt: (x: number, z: number, e: Along) => number, polish: (e: Along) => number, out: Surface[]): Steps<void> {
  const m = new Mesh();
  const mitre = mitres(edges);
  const rings = new Map<string, number[]>();
  yield;
  for (const [i, e] of edges.entries()) {
    if (i % 150 === 149) yield;
    const ring = (p: P2, s: number): number[] => {
      const key = `${keyOf(p)} ${s.toFixed(2)} ${polish(e)}`;
      const had = rings.get(key);
      if (had) return had;
      const [nx, nz] = mitre(p, e);
      const [x, z] = [p[0] + nx * half, p[1] + nz * half];
      const base = baseAt(x, z, e);
      const made = ACROSS.map(([t, up, nt, ny, bright]) => m.corner(x + nx * t, base + form.foot + up * (form.head - form.foot), z + nz * t, nx * nt, ny, nz * nt, t, s, 0, bright * polish(e)));
      rings.set(key, made);
      return made;
    };
    const [a, b] = [ring(e.a, e.sa), ring(e.b, e.sb)];
    for (let k = 0; k + 1 < a.length; k++) m.quad(a[k]!, b[k]!, a[k + 1]!, b[k + 1]!);
  }
  m.to(out, 'rail');
}

/** Across the bed: metres from the middle of the track, height over the ground's line. Full at the sleepers' ends, a little lower at the rails. */
const BED: readonly (readonly [number, number])[] = [[-2.6, 0.015], [-2.2, 0.032], [-1.85, 0.066], [-1.5, 0.07], [-1.24, 0.05], [-0.9, 0.028], [-0.6, 0.022], [0, 0.034], [0.6, 0.022], [0.9, 0.028], [1.24, 0.05], [1.5, 0.07], [1.85, 0.066], [2.2, 0.032], [2.6, 0.015]];
/** The wide surface of the file is laid so high over the ground's line near a track. */
export const COARSE = 0.012;

/** The shape of the bed under the sleepers of `some`, from one to the next; `grid` = all of them. */
export function bed(some: readonly Sleeper[], grid: Grid<Sleeper>, form: Form, out: Surface[]): void {
  const m = new Mesh();
  const low = form.sleeper - RAILWAY.sleeper;
  type Ring = number[];
  // between two tracks the bed goes on: the coarse surface with its long triangles would show there
  const beside = (s: Sleeper, side: number): number => (grid.nearest(s.x + s.dz * side * 5.2, s.z - s.dx * side * 5.2, 1.9) ? 0.9 : 0);
  const reach = new Map<Sleeper, readonly [number, number]>();
  const wider = (s: Sleeper): readonly [number, number] => reach.get(s) ?? (reach.set(s, [beside(s, -1), beside(s, 1)]), reach.get(s)!);
  const ring = (s: Sleeper, x: number, z: number): Ring => BED.map(([t0, up], k) => {
    // beside a longer sleeper the shoulder moves out with it
    const more = k === 0 ? -wider(s)[0] : k === BED.length - 1 ? wider(s)[1] : 0;
    const t = (t0 < -1 ? t0 + s.lo + HALF : t0 > 1 ? t0 + s.hi - HALF : t0) + more;
    const [cx, cz] = [s.dz, -s.dx];
    const [before, after] = [BED[Math.max(0, k - 1)]!, BED[Math.min(BED.length - 1, k + 1)]!];
    const slope = (after[1] - before[1]) / (after[0] - before[0]);
    const [px, pz] = [x + cx * t, z + cz * t];
    const loose = (noise(Math.round(px * 10), Math.round(pz * 10)) - 0.5) * (Math.abs(t0) > 1 ? 0.024 : 0.014) * smooth(2.7, 2.2, Math.abs(t0));
    const tilt = (noise(Math.round(pz * 10), Math.round(px * 10)) - 0.5) * 0.12;
    return m.corner(px, s.y + up + loose + low * smooth(2.5, 1.8, Math.abs(t0)), pz, -cx * slope + tilt, 1, -cz * slope + tilt, px, pz, 0, 1);
  });
  const rings = new Map<Sleeper, Ring>();
  const own = (s: Sleeper): Ring => rings.get(s) ?? (rings.set(s, ring(s, s.x, s.z)), rings.get(s)!);
  const join = (a: Ring, b: Ring): void => {
    for (let k = 0; k + 1 < a.length; k++) m.quad(a[k]!, b[k]!, a[k + 1]!, b[k + 1]!);
  };
  for (const s of some) {
    if (s.dip >= 0.03) continue;
    const next = grid.nearest(s.x + s.dx * 0.6, s.z + s.dz * 0.6, 0.3, (o) => o !== s && o.dip < 0.03);
    if (next) {
      const to = own(next);
      join(own(s), next.dx * s.dx + next.dz * s.dz > 0 ? to : [...to].reverse());
    } else join(own(s), ring(s, s.x + s.dx * 0.35, s.z + s.dz * 0.35));
    if (!grid.nearest(s.x - s.dx * 0.6, s.z - s.dz * 0.6, 0.3, (o) => o !== s && o.dip < 0.03)) join(ring(s, s.x - s.dx * 0.35, s.z - s.dz * 0.35), own(s));
  }
  m.to(out, 'ballast');
}

/** Stones that lie loose on the bed: some on the sleepers' ends, most on the shoulders. */
export function stones(some: readonly Sleeper[], form: Form, out: Surface[]): void {
  const m = new Mesh();
  const low = form.sleeper - RAILWAY.sleeper;
  for (const s of some) {
    if (s.dip >= 0.03) continue;
    const [cx, cz] = [s.dz, -s.dx];
    for (let k = 0; k < 14; k++) {
      const [r1, r2, r3, r4] = [1, 2, 3, 4].map((q) => noise(s.x * 7 + k * 3.7, s.z * 5 + q * 11.3)) as [number, number, number, number];
      const side = r1 < 0.5 ? -1 : 1;
      const t = k < 9 ? side * (1.32 + r2 * 0.95) : (r2 - 0.5) * 2.4;
      const w = (r3 - 0.5) * 0.6;
      if (Math.abs(Math.abs(t) - 0.7525) < 0.13 || (Math.abs(t) < 1.3 && Math.abs(w) < 0.15)) continue;
      const up = k < 9 ? 0.074 - Math.max(0, Math.abs(t) - 1.85) * 0.09 : 0.03;
      stone(m, s.x + cx * (t + (t > 1 ? s.hi - HALF : t < -1 ? s.lo + HALF : 0)) + s.dx * w, s.y + low + up, s.z + cz * (t + (t > 1 ? s.hi - HALF : t < -1 ? s.lo + HALF : 0)) + s.dz * w, 0.022 + r4 * 0.02, r3 * 6.28);
    }
  }
  m.to(out, 'ballast');
}

/** A broken stone: five sides, a flat top, every one another. */
function stone(m: Mesh, x: number, y: number, z: number, size: number, turn: number): void {
  const tone = noise(x, z);
  const at = (a: number, r: number, h: number, ny: number): number => m.corner(x + Math.cos(turn + a) * r, y + h, z + Math.sin(turn + a) * r, Math.cos(turn + a) * (1 - ny), ny, Math.sin(turn + a) * (1 - ny), x * 3 + a, z * 3 + r, 1, 0.3 + 0.5 * tone);
  const [low, high]: [number[], number[]] = [[], []];
  for (let k = 0; k < 5; k++) {
    const a = k * 1.257 + (noise(x + k, z) - 0.5) * 0.7;
    low.push(at(a, size * (0.85 + noise(z, x + k) * 0.4), -size * 0.4, 0.15));
    high.push(at(a + 0.2, size * (0.45 + noise(z + k, x) * 0.3), size * (0.45 + noise(x, z + k) * 0.35), 0.8));
  }
  for (let k = 0; k < 5; k++) m.quad(low[k]!, low[(k + 1) % 5]!, high[k]!, high[(k + 1) % 5]!);
  for (let k = 1; k < 4; k++) m.tri(high[0]!, high[k]!, high[k + 1]!);
}

/** Side of a square of what is only made near the eye, metres. */
const SQUARE = 25;
/** The fittings and the shape of the bed, square by square: made when somebody comes near, for a tile full of sidings would hold a million triangles. */
export function nearby(all: readonly Sleeper[], form: Form, out: Near[]): void {
  const grid = new Grid(2, all);
  const squares = new Map<string, Sleeper[]>();
  for (const s of all) {
    const key = `${Math.floor(s.x / SQUARE)} ${Math.floor(s.z / SQUARE)}`;
    const list = squares.get(key);
    if (list) list.push(s);
    else squares.set(key, [s]);
  }
  for (const [key, list] of squares) {
    const [x0, z0] = key.split(' ').map((v) => Number(v) * SQUARE) as [number, number];
    const where = { x0, z0, x1: x0 + SQUARE, z1: z0 + SQUARE };
    out.push({
      ...where, tier: 1,
      *make() {
        const made: Surface[] = [];
        for (let k = 0; k < list.length; k += 8) {
          const some = list.slice(k, k + 8);
          yield* sleepers(some, form, made, true);
          yield;
          bed(some, grid, form, made);
          yield;
        }
        return made;
      },
    });
    out.push({
      ...where, tier: 2,
      *make() {
        const made: Surface[] = [];
        for (let k = 0; k < list.length; k += 16) {
          stones(list.slice(k, k + 16), form, made);
          yield;
        }
        return made;
      },
    });
  }
}

/** Stones that lie loose beyond the edge of the bed: a strip along its outline that fades out. */
export function* looseEdge(parts: readonly THREE.BufferGeometry[], out: Surface[], skip: (x: number, z: number) => boolean): Steps<void> {
  const m = new Mesh();
  const WIDE = 0.65;
  interface Rim {
    a: P2;
    b: P2;
    ka: number;
    kb: number;
    ya: number;
    yb: number;
    out: P2;
    n: number;
  }
  const edges = new Map<number, Rim>();
  const ids = new Map<string, number>();
  for (const g of parts) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    const id = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      if (i % 4000 === 3999) yield;
      const key = keyOf([P.getX(i), P.getZ(i)]);
      let had = ids.get(key);
      if (had === undefined) ids.set(key, (had = ids.size));
      id[i] = had;
    }
    for (let k = 0; k + 2 < I.count; k += 3) {
      if (k % 6000 === 5997) yield;
      for (let c = 0; c < 3; c++) {
        const [p, q, r] = [I.getX(k + c), I.getX(k + ((c + 1) % 3)), I.getX(k + ((c + 2) % 3))];
        const [ka, kb] = [id[p]!, id[q]!];
        if (ka === kb) continue;
        const key = Math.min(ka, kb) * 2 ** 26 + Math.max(ka, kb);
        const had = edges.get(key);
        if (had) {
          had.n++;
          continue;
        }
        const [a, b]: [P2, P2] = [[P.getX(p), P.getZ(p)], [P.getX(q), P.getZ(q)]];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (long < 1e-3) continue;
        let way: P2 = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
        if ((P.getX(r) - a[0]) * way[0] + (P.getZ(r) - a[1]) * way[1] > 0) way = [-way[0], -way[1]];
        edges.set(key, { a, b, ka, kb, ya: P.getY(p), yb: P.getY(q), out: way, n: 1 });
      }
    }
  }
  yield;
  const rim = [...edges.values()].filter((e) => e.n === 1 && !(skip(...e.a) && skip(...e.b)));
  yield;
  const outs = new Map<number, [number, number]>();
  for (const e of rim) {
    for (const k of [e.ka, e.kb]) {
      const o = outs.get(k) ?? [0, 0];
      outs.set(k, [o[0] + e.out[0], o[1] + e.out[1]]);
    }
  }
  for (const [i, e] of rim.entries()) {
    if (i % 600 === 599) yield;
    const pair = (p: P2, y: number, k: number): [number, number, number] => {
      const o = outs.get(k)!;
      const l = Math.hypot(...o) || 1;
      const [ox, oz] = [o[0] / l, o[1] / l];
      const at = (d: number, up: number, amount: number): number => m.corner(p[0] + ox * d, y + up, p[1] + oz * d, ox * 0.1, 0.99, oz * 0.1, p[0] + ox * d, p[1] + oz * d, 0, amount);
      return [at(-0.05, 0.004, 1), at(WIDE * 0.4, -0.004, 0.75), at(WIDE, -0.01, 0)];
    };
    const [a, b] = [pair(e.a, e.ya, e.ka), pair(e.b, e.yb, e.kb)];
    m.quad(a[0], b[0], a[1], b[1]);
    m.quad(a[1], b[1], a[2], b[2]);
  }
  m.to(out, 'ballast_edge');
}

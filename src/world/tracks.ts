// The look of railway and tram tracks (switch `trackBed`), made out of the bare strips in roads.glb while a tile loads.
// The place of the tracks stays as it is in the file; only their shape is new:
// - railway: rails with foot, web and head, concrete sleepers with a seat under each rail and clips, a bed of
//   ballast with shoulders that runs out softly into the ground. Heights are evened along the track, because the
//   terrain below has bumps that no train would survive.
// - tram: a grooved rail with the groove on the inner side of both rails, and one paved strip per track (setts, or
//   asphalt where the track lies in a carriageway) instead of the two halves the map leaves.
// Pure geometry, no material: src/world/streets.ts draws it. Every corner has uv (what the shader reads as place), uv1 = (dirt, amount).
import type * as THREE from 'three';
import type { RailLine } from '../core/types';
import { geometryOf } from './meshes';

export interface Surface {
  geometry: THREE.BufferGeometry;
  kind: string;
}
type P2 = readonly [number, number];

/** Metres over the ground's line in roads.glb (tools/bake/roads_geom.py). */
const SLEEPER_UP = 0.055;
const RAIL_AT = 0.7525;
/** Half the profile of a rail, from the foot to the middle of the head: across, up, normal across, normal up, how polished. */
const PROFILE: readonly (readonly [number, number, number, number, number])[] = [
  [0.074, 0.056, 1, 0, 0], [0.071, 0.069, 0.4, 0.92, 0], [0.013, 0.09, 0.9, 0.45, 0], [0.011, 0.146, 1, -0.1, 0],
  [0.036, 0.158, 0.95, -0.3, 0.1], [0.036, 0.186, 1, 0.1, 0.2], [0.03, 0.197, 0.5, 0.86, 0.75], [0.02, 0.2, 0.08, 1, 1],
];
/** Along half a sleeper: metres from its middle, height of its top. */
const SLEEPER: readonly (readonly [number, number])[] = [[-1.3, 0.046], [-0.7, SLEEPER_UP], [0, 0.037], [0.7, SLEEPER_UP], [1.3, 0.046]];
const SLEEPER_TOP = 0.105;
const SLEEPER_FOOT = 0.145;
/** Across the bed: metres from the middle of the track, height. Sleepers stand out of it by two to five centimetres. */
const BED: readonly (readonly [number, number])[] = [[-2.15, -0.06], [-1.75, 0.012], [-1.42, 0.034], [-0.8, -0.002], [0, 0.012], [0.8, -0.002], [1.42, 0.034], [1.75, 0.012], [2.15, -0.06]];
/** The old bed lies so far below the new one near a track. */
const OLD_BED = -0.025;
/** Half the width of the paved strip of a tram track; two tracks side by side share what lies between them, up to so much. */
const PAVED = 1.32;
const PAVED_MOST = 1.95;
/** From so many metres of own bed in ten on, the strip is setts. */
const SETTS_FROM = 0.4;

/** The strips of a mesh being made. */
class Mesh {
  readonly pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private more: number[] = [];
  private idx: number[] = [];

  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, dirt: number, amount: number): number {
    this.pos.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.more.push(dirt, amount);
    return this.pos.length / 3 - 1;
  }

  /** a → b along one edge, c → d along the other; turned so that it faces the way of its corners' normals. */
  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(c, b, d);
  }

  tri(a: number, b: number, c: number): void {
    const [p, n] = [this.pos, this.nrm];
    const e = (i: number, k: number): number => p[i * 3 + k]! - p[a * 3 + k]!;
    const s = (k: number): number => n[a * 3 + k]! + n[b * 3 + k]! + n[c * 3 + k]!;
    const facing = (e(b, 1) * e(c, 2) - e(b, 2) * e(c, 1)) * s(0) + (e(b, 2) * e(c, 0) - e(b, 0) * e(c, 2)) * s(1) + (e(b, 0) * e(c, 1) - e(b, 1) * e(c, 0)) * s(2);
    this.idx.push(a, ...(facing >= 0 ? [b, c] : [c, b]));
  }

  to(out: Surface[], kind: string): void {
    if (this.idx.length) out.push({ kind, geometry: geometryOf({ position: [this.pos, 3], normal: [this.nrm, 3], uv: [this.uv, 2], uv1: [this.more, 2] }, this.idx) });
  }
}

/** Things by place. */
class Grid<T extends { x: number; z: number }> {
  private cells = new Map<string, T[]>();
  constructor(private size: number, items: Iterable<T>) {
    for (const t of items) {
      const k = this.key(t.x, t.z);
      const list = this.cells.get(k);
      if (list) list.push(t);
      else this.cells.set(k, [t]);
    }
  }

  private key(x: number, z: number, i = 0, j = 0): string {
    return `${Math.floor(x / this.size) + i},${Math.floor(z / this.size) + j}`;
  }

  /** All within one cell's size, and some beyond. */
  *near(x: number, z: number): Iterable<T> {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) yield* this.cells.get(this.key(x, z, i, j)) ?? [];
  }

  nearest(x: number, z: number, most: number): T | null {
    let [best, d] = [null as T | null, most];
    for (const t of this.near(x, z)) {
      const e = Math.hypot(t.x - x, t.z - z);
      if (e < d) [best, d] = [t, e];
    }
    return best;
  }
}

interface Sleeper {
  x: number;
  z: number;
  /** The ground's line below it. */
  y: number;
  /** Along the track. */
  dx: number;
  dz: number;
}

/** The sleepers of the file: two triangles each, which share the long diagonal. */
export function readSleepers(parts: readonly THREE.BufferGeometry[]): Sleeper[] {
  const seen = new Map<string, Sleeper>();
  for (const g of parts) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k + 2 < I.count; k += 3) {
      const v = [I.getX(k), I.getX(k + 1), I.getX(k + 2)] as const;
      const sides = ([[0, 1], [1, 2], [2, 0]] as const).map(([a, b]) => ({ a: v[a], b: v[b], long: Math.hypot(P.getX(v[a]) - P.getX(v[b]), P.getZ(v[a]) - P.getZ(v[b])) })).sort((a, b) => b.long - a.long);
      const [far, side, short] = sides as [(typeof sides)[0], (typeof sides)[0], (typeof sides)[0]];
      if (Math.abs(side.long - 2.6) > 0.05 || Math.abs(short.long - 0.26) > 0.05) continue; // cut by an opening
      const [x, z] = [(P.getX(far.a) + P.getX(far.b)) / 2, (P.getZ(far.a) + P.getZ(far.b)) / 2];
      const [dx, dz] = [-(P.getZ(side.b) - P.getZ(side.a)) / side.long, (P.getX(side.b) - P.getX(side.a)) / side.long];
      seen.set(`${Math.min(far.a, far.b)},${Math.max(far.a, far.b)},${x.toFixed(1)}`, { x, z, y: (P.getY(far.a) + P.getY(far.b)) / 2 - SLEEPER_UP, dx, dz });
    }
  }
  return [...seen.values()];
}

interface Along {
  a: P2;
  b: P2;
  ya: number;
  yb: number;
  sa: number;
  sb: number;
  /** Across, towards the other edge of the strip. */
  nx: number;
  nz: number;
}

/** The pieces of one edge of the strips a line was baked as: corners whose uv.x is `from`, with the edge at `to` beside it. */
function edgesOf(parts: readonly THREE.BufferGeometry[], from: number, to: number): Along[] {
  const out: Along[] = [];
  const is = (a: number, b: number): boolean => Math.abs(a - b) < 0.003;
  for (const g of parts) {
    const [P, U, I] = [g.getAttribute('position'), g.getAttribute('uv'), g.index!];
    for (let k = 0; k + 2 < I.count; k += 3) {
      const v = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      const edge = v.filter((i) => is(U.getX(i), from)).sort((a, b) => U.getY(a) - U.getY(b));
      const other = v.find((i) => is(U.getX(i), to));
      if (edge.length !== 2 || other === undefined) continue;
      const [a, b] = edge as [number, number];
      const [ax, az, bx, bz] = [P.getX(a), P.getZ(a), P.getX(b), P.getZ(b)];
      const long = Math.hypot(bx - ax, bz - az);
      if (long < 1e-3) continue;
      let [nx, nz] = [-(bz - az) / long, (bx - ax) / long];
      if ((P.getX(other) - ax) * nx + (P.getZ(other) - az) * nz < 0) [nx, nz] = [-nx, -nz];
      out.push({ a: [ax, az], b: [bx, bz], ya: P.getY(a), yb: P.getY(b), sa: U.getY(a), sb: U.getY(b), nx, nz });
    }
  }
  return out;
}

const keyOf = (p: P2): string => `${Math.round(p[0] * 200)},${Math.round(p[1] * 200)}`;

/** At every corner the mean of the two pieces that meet there, so that neighbouring pieces close. */
function mitres(edges: readonly Along[]): (p: P2, e: Along) => P2 {
  const at = new Map<string, Along[]>();
  for (const e of edges) for (const p of [e.a, e.b]) at.set(keyOf(p), [...(at.get(keyOf(p)) ?? []), e]);
  return (p, e) => {
    let [x, z] = [0, 0];
    for (const o of at.get(keyOf(p)) ?? [e]) {
      if (o.nx * e.nx + o.nz * e.nz < 0.7) continue;
      x += o.nx;
      z += o.nz;
    }
    const l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  };
}

/** The height of the tracks, evened over some metres along each of them and between two that lie side by side. */
export function evenHeight(sleepers: readonly Sleeper[]): (x: number, z: number) => { y: number; away: number } | null {
  const grid = new Grid(9, sleepers);
  return (x, z) => {
    const first = grid.nearest(x, z, 9);
    if (!first) return null;
    let [w, wu, wy, wuu, wuy] = [0, 0, 0, 0, 0];
    let away = Infinity;
    for (const s of grid.near(x, z)) {
      const [ex, ez] = [s.x - x, s.z - z];
      const [u, v] = [ex * first.dx + ez * first.dz, ex * first.dz - ez * first.dx];
      if (Math.abs(u) > 9) continue;
      if (Math.abs(u) < 0.7) away = Math.min(away, Math.abs(v));
      const k = Math.exp(-(u * u) / 24 - (v * v) / 2);
      w += k;
      wu += k * u;
      wy += k * s.y;
      wuu += k * u * u;
      wuy += k * u * s.y;
    }
    if (w < 1e-9) return null;
    // a straight line through the neighbours: at the end of a tile there are some on one side only
    const spread = w * wuu - wu * wu;
    return { y: spread > w * w * 0.5 ? (wy * wuu - wu * wuy) / spread : wy / w, away };
  };
}

const noise = (x: number, z: number): number => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function sleeperMesh(all: readonly Sleeper[], height: (s: Sleeper) => number): Mesh {
  const m = new Mesh();
  all.forEach((s, id) => {
    const y = height(s);
    const [cx, cz] = [s.dz, -s.dx]; // across the track
    const mark = (id % 2000) + 0.5; // the shader gives every sleeper its own tone
    const at = (u: number, up: number, w: number, nu: number, ny: number, nw: number, steel = 0): number =>
      m.corner(s.x + cx * u + s.dx * w, y + up, s.z + cz * u + s.dz * w, cx * nu + s.dx * nw, ny, cz * nu + s.dz * nw, u, mark + w, 0, steel);
    for (const w of [-1, 1]) {
      const top = SLEEPER.map(([u, up]) => at(u, up, w * SLEEPER_TOP, 0, 1, 0));
      const upper = SLEEPER.map(([u, up]) => at(u, up, w * SLEEPER_TOP, 0, 0.35, w * 0.94));
      const foot = SLEEPER.map(([u]) => at(u, -0.05, w * SLEEPER_FOOT, 0, 0.35, w * 0.94));
      for (let k = 0; k + 1 < top.length; k++) m.quad(upper[k]!, upper[k + 1]!, foot[k]!, foot[k + 1]!);
      if (w > 0) for (let k = 0; k + 1 < top.length; k++) m.quad(top[k]!, top[k + 1]!, top[k]! - SLEEPER.length * 3, top[k + 1]! - SLEEPER.length * 3);
    }
    for (const e of [-1, 1]) {
      const [u, up] = [1.3 * e, SLEEPER[0]![1]];
      m.quad(at(u, up, -SLEEPER_TOP, e, 0.2, 0), at(u, up, SLEEPER_TOP, e, 0.2, 0), at(u + 0.03 * e, -0.05, -SLEEPER_FOOT, e, 0.2, 0), at(u + 0.03 * e, -0.05, SLEEPER_FOOT, e, 0.2, 0));
      // the clips on both sides of the rail: low, sloping up to its foot
      for (const side of [-1, 1]) {
        const c = RAIL_AT * e;
        const [near, far] = [c + 0.05 * side, c + 0.15 * side];
        const [n0, n1, f0, f1] = [at(near, 0.1, -0.045, side * 0.35, 0.93, 0, 1), at(near, 0.1, 0.045, side * 0.35, 0.93, 0, 1), at(far, 0.05, -0.06, side * 0.35, 0.93, 0, 1), at(far, 0.05, 0.06, side * 0.35, 0.93, 0, 1)];
        m.quad(n0, n1, f0, f1);
        for (const w of [-1, 1]) m.tri(at(near, 0.1, w * 0.045, 0, 0.2, w, 1), at(far, 0.05, w * 0.06, 0, 0.2, w, 1), at(near, 0.05, w * 0.045, 0, 0.2, w, 1));
      }
    }
  });
  return m;
}

function railMesh(edges: readonly Along[], heightAt: (x: number, z: number) => number | null): Mesh {
  const m = new Mesh();
  const mitre = mitres(edges);
  const across = [...PROFILE.map(([t, ...r]) => [t, ...r] as const), ...[...PROFILE].reverse().map(([t, up, nt, ny, p]) => [-t, up, -nt, ny, p] as const)];
  for (const e of edges) {
    const ring = (p: P2, y: number, s: number): number[] => {
      const [nx, nz] = mitre(p, e);
      const [x, z] = [p[0] + nx * 0.034, p[1] + nz * 0.034];
      const base = heightAt(x, z) ?? y - 0.2;
      return across.map(([t, up, nt, ny, polished]) => m.corner(x + nx * t, base + up, z + nz * t, nx * nt, ny, nz * nt, t, s, 0, polished));
    };
    const [a, b] = [ring(e.a, e.ya, e.sa), ring(e.b, e.yb, e.sb)];
    for (let k = 0; k + 1 < a.length; k++) m.quad(a[k]!, b[k]!, a[k + 1]!, b[k + 1]!);
  }
  return m;
}

/** The bed under each track, from sleeper to sleeper. */
function bedMesh(all: readonly Sleeper[], height: (s: Sleeper) => number): Mesh {
  const m = new Mesh();
  const grid = new Grid(2, all);
  const ring = (s: Sleeper, x: number, z: number, y: number): number[] => BED.map(([t, up], k) => {
    const [cx, cz] = [s.dz, -s.dx];
    const [before, after] = [BED[Math.max(0, k - 1)]!, BED[Math.min(BED.length - 1, k + 1)]!];
    const slope = (after[1] - before[1]) / (after[0] - before[0]);
    const [px, pz] = [x + cx * t, z + cz * t];
    const loose = (noise(Math.round(px * 10), Math.round(pz * 10)) - 0.5) * (Math.abs(t) > 1 ? 0.03 : 0.014);
    return m.corner(px, y + up + loose, pz, -cx * slope, 1, -cz * slope, px, pz, 0, 1);
  });
  for (const s of all) {
    const next = grid.nearest(s.x + s.dx * 0.6, s.z + s.dz * 0.6, 0.25);
    const y = height(s);
    const from = ring(s, s.x, s.z, y);
    const to = next && next !== s
      ? ring(next.dx * s.dx + next.dz * s.dz > 0 ? next : { ...next, dx: -next.dx, dz: -next.dz }, next.x, next.z, height(next))
      : ring(s, s.x + s.dx * 0.35, s.z + s.dz * 0.35, y);
    for (let k = 0; k + 1 < from.length; k++) m.quad(from[k]!, to[k]!, from[k + 1]!, to[k + 1]!);
    if (!grid.nearest(s.x - s.dx * 0.6, s.z - s.dz * 0.6, 0.25)) {
      const back = ring(s, s.x - s.dx * 0.35, s.z - s.dz * 0.35, y);
      for (let k = 0; k + 1 < from.length; k++) m.quad(back[k]!, from[k]!, back[k + 1]!, from[k + 1]!);
    }
  }
  return m;
}

/** Stones that lie loose beyond the edge of the bed: a strip along its outline that fades out. */
function looseEdge(parts: readonly THREE.BufferGeometry[], isBorder: (x: number, z: number) => boolean): Mesh {
  const m = new Mesh();
  const WIDE = 0.65;
  const edges = new Map<string, { a: P2; b: P2; ya: number; yb: number; out: P2; n: number }>();
  for (const g of parts) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k + 2 < I.count; k += 3) {
      const v = [I.getX(k), I.getX(k + 1), I.getX(k + 2)].map((i) => [P.getX(i), P.getY(i), P.getZ(i)] as const);
      for (let c = 0; c < 3; c++) {
        const [p, q, r] = [v[c]!, v[(c + 1) % 3]!, v[(c + 2) % 3]!];
        const [a, b]: P2[] = [[p[0], p[2]], [q[0], q[2]]];
        const key = [keyOf(a!), keyOf(b!)].sort().join(' ');
        const had = edges.get(key);
        if (had) {
          had.n++;
          continue;
        }
        const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
        if (long < 1e-3) continue;
        let out: P2 = [(q[2] - p[2]) / long, -(q[0] - p[0]) / long];
        if ((r[0] - p[0]) * out[0] + (r[2] - p[2]) * out[1] > 0) out = [-out[0], -out[1]];
        edges.set(key, { a: a!, b: b!, ya: p[1], yb: q[1], out, n: 1 });
      }
    }
  }
  const rim = [...edges.values()].filter((e) => e.n === 1 && !(isBorder(...e.a) && isBorder(...e.b)));
  const outs = new Map<string, [number, number]>();
  for (const e of rim) {
    for (const p of [e.a, e.b]) {
      const o = outs.get(keyOf(p)) ?? [0, 0];
      outs.set(keyOf(p), [o[0] + e.out[0], o[1] + e.out[1]]);
    }
  }
  for (const e of rim) {
    const pair = (p: P2, y: number): [number, number, number] => {
      const o = outs.get(keyOf(p))!;
      const l = Math.hypot(...o) || 1;
      const [ox, oz] = [o[0] / l, o[1] / l];
      const at = (d: number, up: number, amount: number): number => m.corner(p[0] + ox * d, y + up, p[1] + oz * d, ox * 0.1, 0.99, oz * 0.1, p[0] + ox * d, p[1] + oz * d, 0, amount);
      return [at(-0.05, 0.004, 1), at(WIDE * 0.4, -0.012, 0.75), at(WIDE, -0.024, 0)];
    };
    const [a, b] = [pair(e.a, e.ya), pair(e.b, e.yb)];
    m.quad(a[0], b[0], a[1], b[1]);
    m.quad(a[1], b[1], a[2], b[2]);
  }
  return m;
}

function railway(items: readonly Surface[], out: Surface[], isBorder: (x: number, z: number) => boolean): void {
  const of = (kind: string): THREE.BufferGeometry[] => items.filter((i) => i.kind === kind).map((i) => i.geometry);
  const sleepers = readSleepers(of('sleeper'));
  const even = evenHeight(sleepers);
  const heights = new Map(sleepers.map((s) => [s, even(s.x, s.z)?.y ?? s.y]));
  const height = (s: Sleeper): number => heights.get(s) ?? s.y;
  sleeperMesh(sleepers, height).to(out, 'sleeper');
  railMesh(edgesOf(of('rail'), 0.17, 0.238), (x, z) => even(x, z)?.y ?? null).to(out, 'rail');
  bedMesh(sleepers, height).to(out, 'ballast');
  const beds = of('ballast');
  looseEdge(beds, isBorder).to(out, 'ballast_edge');
  for (const g of beds) {
    const P = g.getAttribute('position');
    for (let i = 0; i < P.count; i++) {
      const h = even(P.getX(i), P.getZ(i));
      if (!h) continue;
      const own = smooth(1.7, 2.25, h.away);
      const y = P.getY(i);
      P.setY(i, Math.max((h.y + OLD_BED) * (1 - own) + y * own, h.away > 1.75 ? y - 0.03 : -Infinity));
    }
    out.push({ geometry: g, kind: 'ballast' });
  }
}

/** Nearest point of the mapped tracks. */
function nearestTrack(rails: readonly Pick<RailLine, 'line'>[]): (x: number, z: number) => P2 | null {
  const pieces: { x: number; z: number; ax: number; az: number; bx: number; bz: number }[] = [];
  for (const { line } of rails) {
    for (let k = 0; k + 3 < line.length; k += 2) {
      const [ax, az, bx, bz] = [line[k]!, line[k + 1]!, line[k + 2]!, line[k + 3]!];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
      for (let i = 0; i <= n; i++) pieces.push({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n, ax, az, bx, bz });
    }
  }
  const grid = new Grid(4, pieces);
  return (x, z) => {
    let [best, d] = [null as P2 | null, 1.4];
    for (const { ax, az, bx, bz } of grid.near(x, z)) {
      const [dx, dz] = [bx - ax, bz - az];
      const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const e = Math.hypot(ax + dx * f - x, az + dz * f - z);
      if (e < d) [best, d] = [[ax + dx * f, az + dz * f], e];
    }
    return best;
  };
}

/** The highest of the triangles at a point; null = none there. `wanted`: squares of 4 m that are asked for at all. */
function topOf(parts: readonly THREE.BufferGeometry[], wanted: ReadonlySet<string> | null = null): (x: number, z: number) => number | null {
  const cells = new Map<string, number[][]>();
  for (const g of parts) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k + 2 < I.count; k += 3) {
      const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      const [ax, az, bx, bz, cx, cz] = [P.getX(a), P.getZ(a), P.getX(b), P.getZ(b), P.getX(c), P.getZ(c)];
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-6) continue;
      let t: number[] | null = null;
      for (let i = Math.floor(Math.min(ax, bx, cx) / 4); i <= Math.floor(Math.max(ax, bx, cx) / 4); i++) {
        for (let j = Math.floor(Math.min(az, bz, cz) / 4); j <= Math.floor(Math.max(az, bz, cz) / 4); j++) {
          const key = `${i},${j}`;
          if (wanted && !wanted.has(key)) continue;
          t ??= [ax, az, P.getY(a), bx, bz, P.getY(b), cx, cz, P.getY(c), area];
          const list = cells.get(key);
          if (list) list.push(t);
          else cells.set(key, [t]);
        }
      }
    }
  }
  return (x, z) => {
    let top: number | null = null;
    for (const [ax, az, ay, bx, bz, by, cx, cz, cy, area] of (cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) as [number, number, number, number, number, number, number, number, number, number][]) {
      const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
      const w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue;
      const y = ay + (by - ay) * v + (cy - ay) * w;
      if (top === null || y > top) top = y;
    }
    return top;
  };
}

/** Across a grooved rail, metres from its outer edge towards the middle of the track: sealing, head, groove, lip, sealing. */
export const GROOVED = { from: -0.05, head: 0.056, groove: 0.096, lip: 0.115, to: 0.16 } as const;
/** From the middle of the track to the outer edge of the head: half the gauge and the head. */
const HEAD_OUT = 1.435 / 2 + GROOVED.head;

function tram(items: readonly Surface[], out: Surface[], rails: readonly Pick<RailLine, 'line'>[]): void {
  const of = (kind: string): THREE.BufferGeometry[] => items.filter((i) => i.kind === kind).map((i) => i.geometry);
  const track = nearestTrack(rails);
  const edges = edgesOf(of('tram_rail'), 0.038, 0.138);
  // the file has the left and the right rail of every track, both read across in the same direction
  const both = edges.flatMap((e) => {
    const mid: P2 = [(e.a[0] + e.b[0]) / 2 + e.nx * 0.05, (e.a[1] + e.b[1]) / 2 + e.nz * 0.05];
    const c = track(...mid);
    if (!c) return [];
    const t = (c[0] - mid[0]) * e.nx + (c[1] - mid[1]) * e.nz;
    return Math.abs(Math.abs(t) - RAIL_AT) < 0.35 ? [{ e, side: Math.sign(t) }] : [];
  });
  const mitre = mitres(edges);
  // whatever lies there already: carriageway, pavement or the track's own bed. The strip lies on top of it all
  const wanted = new Set<string>();
  for (const { e } of both) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) wanted.add(`${Math.floor(e.a[0] / 4) + i},${Math.floor(e.a[1] / 4) + j}`);
  const under = topOf(items.filter((i) => /^(road|pave|path|drive|tram_bed|gutter|bank|verge)/.test(i.kind) && !i.kind.endsWith('_edge')).map((i) => i.geometry), wanted);
  /** `line` = what the baked rails say; a surface far from it is something else (a kerb's wall, a bridge). */
  const lying = (x: number, z: number, line: number): number => {
    const y = under(x, z);
    return y !== null && Math.abs(y - line) < 0.12 ? Math.max(y, line - 0.02) : line;
  };
  const right = new Grid(1.6, both.filter((b) => b.side < 0).flatMap(({ e }) => [{ x: e.a[0] + e.nx * 0.05, z: e.a[1] + e.nz * 0.05, y: e.ya }, { x: e.b[0] + e.nx * 0.05, z: e.b[1] + e.nz * 0.05, y: e.yb }]));
  const grooved = new Mesh();
  for (const { e, side } of both) {
    const ring = (p: P2, y: number, s: number): number[] => {
      const [nx, nz] = mitre(p, e);
      const [x, z] = [p[0] + nx * (0.05 + side * RAIL_AT), p[1] + nz * (0.05 + side * RAIL_AT)]; // the middle of the track
      return ([[GROOVED.from, 0.014], [0, 0.02], [GROOVED.lip, 0.02], [GROOVED.to, 0.014]] as const).map(([t, up]) => {
        const off = -side * (HEAD_OUT - t);
        return grooved.corner(x + nx * off, lying(x + nx * off, z + nz * off, y - 0.008) + up, z + nz * off, 0, 1, 0, t, s, 0, 1);
      });
    };
    const [a, b] = [ring(e.a, e.ya, e.sa), ring(e.b, e.yb, e.sb)];
    for (let k = 0; k < 3; k++) grooved.quad(a[k]!, b[k]!, a[k + 1]!, b[k + 1]!);
  }
  grooved.to(out, 'track_groove');

  // one paved strip per track
  const lefts = both.filter((b) => b.side > 0).map(({ e }) => {
    const middle = (p: P2): P2 => {
      const [nx, nz] = mitre(p, e);
      return [p[0] + nx * (0.05 + RAIL_AT), p[1] + nz * (0.05 + RAIL_AT)];
    };
    return { e, a: middle(e.a), b: middle(e.b) };
  });
  const middles = new Grid(4.5, lefts.flatMap(({ a, b }) => [{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }]));
  const own = topOf(of('tram_bed'));
  const setts = new Grid(12, lefts.map(({ e, a, b }) => {
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return { x, z, share: [-1.1, -0.4, 0.4, 1.1].filter((t) => own(x + e.nx * t, z + e.nz * t) !== null).length / 4, long: e.sb - e.sa };
  }));
  const isSett = (x: number, z: number): boolean => {
    let [sum, all] = [0, 0];
    for (const s of setts.near(x, z)) {
      sum += s.share * s.long;
      all += s.long;
    }
    return sum > all * SETTS_FROM;
  };
  const strips = { sett: new Mesh(), asphalt: new Mesh() };
  for (const { e, a, b } of lefts) {
    const kind = isSett(Math.round((a[0] + b[0]) / 24) * 12, Math.round((a[1] + b[1]) / 24) * 12) ? 'sett' : 'asphalt';
    const m = strips[kind];
    const ring = (p: P2, y: number, s: number, c: P2): number[] => {
      const [nx, nz] = mitre(p, e);
      const other = right.nearest(c[0] + nx * RAIL_AT, c[1] + nz * RAIL_AT, 1.2)?.y ?? y;
      const tilt = Math.max(-0.06, Math.min(0.06, (other - y) / (2 * RAIL_AT)));
      // half the way to the track beside this one
      const reach = (way: number): number => {
        let d = Infinity;
        for (const q of middles.near(c[0], c[1])) {
          const [t, u] = [((q.x - c[0]) * nx + (q.z - c[1]) * nz) * way, (q.x - c[0]) * nz - (q.z - c[1]) * nx];
          if (t > 2 && Math.abs(u) < 1.2) d = Math.min(d, t);
        }
        return d / 2 <= PAVED_MOST ? d / 2 + 0.01 : PAVED;
      };
      const [l, r] = [reach(-1), reach(1)];
      const at = (t: number, up: number, edge: number): number => {
        const [x, z] = [c[0] + nx * t, c[1] + nz * t];
        return m.corner(x, lying(x, z, y - 0.008 + tilt * (t + RAIL_AT)) + up, z, 0, 1, 0, t, s, 0, edge);
      };
      const [el, er] = [l === PAVED ? 0 : 1, r === PAVED ? 0 : 1]; // 0 = the strip ends here, with an edging
      return [at(-l, 0.01, el), at(-l + 0.12, 0.01, 1), at(-RAIL_AT, 0.01, 1), at(0, 0.01, 1), at(RAIL_AT, 0.01, 1), at(r - 0.12, 0.01, 1), at(r, 0.01, er)];
    };
    const [p, q] = [ring(e.a, e.ya, e.sa, a), ring(e.b, e.yb, e.sb, b)];
    for (let k = 0; k + 1 < p.length; k++) m.quad(p[k]!, q[k]!, p[k + 1]!, q[k + 1]!);
  }
  strips.sett.to(out, 'track_sett');
  strips.asphalt.to(out, 'track_asphalt');
}

/** The street surfaces of a tile, its tracks in their new shape. `rails` = the mapped tracks; without them trams stay as they are. */
export function dressTracks(items: readonly Surface[], rails: readonly Pick<RailLine, 'line'>[] = [], isBorder: (x: number, z: number) => boolean = () => false): Surface[] {
  const out: Surface[] = [];
  const has = (kind: string): boolean => items.some((i) => i.kind === kind);
  const train = has('rail') && has('sleeper');
  const trams = has('tram_rail') && rails.length > 0;
  for (const i of items) if (!((train && /^(rail|sleeper|ballast)$/.test(i.kind)) || (trams && i.kind === 'tram_rail'))) out.push(i);
  if (train) railway(items, out, isBorder);
  if (trams) tram(items, out, rails);
  return out;
}

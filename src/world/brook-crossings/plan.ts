// Small bridges over brooks as the survey from the air has them are dams: the ground goes up to the path and down again behind it, and
// nothing shows that water goes through. Here the dam is dug out to the bed of the brook on both sides, the old ground between the two
// edges stays as the deck, and headwalls with an opening stand below the edges (build.ts). Only where a mapped brook crosses a mapped
// bridge and the bed is found on both sides. Pure maths, no three.js.
import type { BarrierLine, RoadLine, WaterShape } from '../../core/types';
import type { HeightTile } from '../heightgrid';
import { sampleTile } from '../heightgrid';
import type { Triangles } from '../tiles/solids';

const FLOWS = new Set(['river', 'stream', 'ditch', 'drain']);
/** The longest bridge that is looked at, metres, and the widest brook. */
const LONG = 30;
const WIDEST = 6;
/** The bed is looked for so far from the middle of the way, metres along the brook. */
const LOOK = 12;
/** The deck lies at least this high over the bed: lower, no opening would show over the water. */
export const LEAST = 0.9;
/** A railing this near to the middle line stands on the edge of the deck; without one the paving tells the edge, up to `PAVED` more than mapped. */
const RAIL = 7;
const PAVED = 3;
const MORE = 0.5;
/** Deck beyond the line of the railing, so that it stands on the wall. */
const LEDGE = 0.25;
/** The bank beside the dug bed rises so much a metre. Below the deck the bed is wider: the walls hide it. */
const BANK = 0.9;
const BELOW = 1.8;
/** So much ground over the bed already counts as the bed. */
const OPEN = 0.25;
/** The deck's underside below its top; the walls go this far beyond what is dug. */
export const SLAB = 0.35;
const WING = 0.6;

export type XZ = readonly [number, number];
export interface Crossing {
  id: string;
  /** Start of the way, its direction, the direction across it, its length. */
  a: XZ;
  u: XZ;
  n: XZ;
  long: number;
  /** The two edges, metres across (the first is negative), each with its wall. */
  sides: [Side, Side];
  /** Has the map railings there? */
  railed: boolean;
}
export interface Side {
  o: number;
  /** Wall from … to, metres along the way; the opening in it. */
  from: number;
  to: number;
  open: [number, number];
  bed: number;
  /** Height of the deck's edge every `STEP` metres from `from` to `to`. */
  top: number[];
}
export const STEP = 0.5;
export const placeOf = (c: Crossing, s: number, o: number): XZ => [c.a[0] + c.u[0] * s + c.n[0] * o, c.a[1] + c.u[1] * s + c.n[1] * o];

type Way = Pick<RoadLine, 'id' | 'line' | 'width' | 'surface'> & { bridge?: unknown };
type Fence = Pick<BarrierLine, 'kind' | 'line'>;

/** Where a line from p in direction d meets a segment: metres along d, and the share of the segment. */
function meet(p: XZ, d: XZ, ax: number, az: number, bx: number, bz: number): [number, number] | null {
  const [ex, ez] = [bx - ax, bz - az];
  const det = d[0] * ez - d[1] * ex;
  if (Math.abs(det) < 1e-6) return null;
  return [((ax - p[0]) * ez - (az - p[1]) * ex) / det, ((ax - p[0]) * d[1] - (az - p[1]) * d[0]) / det];
}

/** Metres from a point to the nearest brook line. */
function toBrook(lines: readonly (readonly number[])[], x: number, z: number): number {
  let d = Infinity;
  for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) {
    const [ax, az, dx, dz] = [l[i]!, l[i + 1]!, l[i + 2]! - l[i]!, l[i + 3]! - l[i + 1]!];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
}

/**
 * Digs out the brooks below the bridges of a tile. `heights` is changed; returned are the bridges and the old ground between their edges
 * as triangles. `paved`: is this paving? Bridges nearer to the border of the tile than what they change stay: the next tile would not match.
 */
export function openCrossings(t: HeightTile, heights: Float32Array, ways: readonly Way[], water: readonly WaterShape[], fences: readonly Fence[], paved: (x: number, z: number) => boolean): { crossings: Crossing[]; deck: Triangles | null } {
  const before = t;
  const ground = (x: number, z: number): number => sampleTile(before, x, z) ?? NaN;
  const brooks = water.filter((w) => w.line && !w.tunnel && !w.modelled && FLOWS.has(w.kind) && (w.width ?? 2) <= WIDEST);
  const crossings: Crossing[] = [];
  const [vertices, indices]: [number[], number[]] = [[], []];
  const step = t.size / (t.samples - 1);
  for (const { id, line: l, width, bridge, surface } of ways) {
    const a: XZ = [l[0]!, l[1]!];
    const long = Math.hypot(l.at(-2)! - a[0], l.at(-1)! - a[1]);
    if (!bridge || long < 1 || long > LONG || surface === 'wood') continue;
    const u: XZ = [(l.at(-2)! - a[0]) / long, (l.at(-1)! - a[1]) / long];
    const n: XZ = [-u[1], u[0]];
    const at = (s: number, o: number): XZ => [a[0] + u[0] * s + n[0] * o, a[1] + u[1] * s + n[1] * o];
    // the brook where it crosses, at any distance across the way: [metres along the way, its slant]
    const crossing = (o: number): { s: number; slant: number; width: number } | null => {
      let best: { s: number; slant: number; width: number } | null = null;
      for (const w of brooks) for (let i = 0; i + 3 < w.line!.length; i += 2) {
        const [ax, az, bx, bz] = w.line!.slice(i, i + 4) as [number, number, number, number];
        const m = meet(at(0, o), u, ax, az, bx, bz);
        if (!m || m[1] < 0 || m[1] > 1 || m[0] < -2 || m[0] > long + 2) continue;
        const slant = Math.abs((bx - ax) * n[0] + (bz - az) * n[1]) / Math.hypot(bx - ax, bz - az);
        if (!best || Math.abs(m[0] - long / 2) < Math.abs(best.s - long / 2)) best = { s: m[0], slant, width: w.width ?? 2 };
      }
      return best;
    };
    const middle = crossing(0);
    if (!middle || middle.slant < 0.5) continue;
    const rail = (side: number): number => {
      const seen = [-1, 0, 1].flatMap((d) => {
        let near = Infinity;
        for (const f of fences) if (f.kind !== 'hedge') for (let i = 0; i + 3 < f.line.length; i += 2) {
          const m = meet(at(middle.s + d, 0), [n[0] * side, n[1] * side], f.line[i]!, f.line[i + 1]!, f.line[i + 2]!, f.line[i + 3]!);
          if (m && m[1] >= 0 && m[1] <= 1 && m[0] > 0.3 && m[0] < RAIL) near = Math.min(near, m[0]);
        }
        return near < RAIL ? [near] : [];
      }).sort((p, q) => p - q);
      return seen.length ? seen[seen.length >> 1]! : 0;
    };
    const rails = [rail(-1), rail(1)];
    const edges = [-1, 1].map((side, i) => {
      if (rails[i]) return rails[i]! + LEDGE;
      let o = width / 2 + MORE;
      while (o < width / 2 + PAVED && paved(...at(middle.s, side * (o + 0.25)))) o += 0.25;
      return o;
    }) as [number, number];
    // the bed on both sides, and how far out the dam goes
    const beds = [-1, 1].map((side, i) => {
      const look: [number, number][] = [];
      for (let o = edges[i]!; o <= edges[i]! + LOOK; o += 0.5) {
        const c = crossing(side * o);
        const [x, z] = c ? at(c.s, side * o) : [NaN, NaN];
        const low = Math.min(...[-1, 0, 1].map((d) => ground(x + u[0] * d, z + u[1] * d)));
        if (!Number.isNaN(low)) look.push([o, low]);
      }
      if (!look.length) return null;
      const bed = Math.min(...look.map(([, y]) => y));
      return { bed, out: look.find(([, y]) => y < bed + OPEN)![0] + 1 };
    });
    const [left, right] = beds;
    const deck = ground(...at(middle.s, 0));
    if (!left || !right || !(deck - Math.max(left.bed, right.bed) >= LEAST)) continue;
    const bedAt = (o: number): number => left.bed + (right.bed - left.bed) * Math.max(0, Math.min(1, (o + edges[0]) / (edges[0] + edges[1])));
    // dig
    const lines = brooks.map((w) => w.line!);
    const half = middle.width / 2;
    const dug: [number, number][] = [];
    let border = false;
    const reach = Math.ceil((Math.max(long, left.out + right.out) + 6) / step);
    const [ci, cj] = [Math.round((at(middle.s, 0)[0] - t.x0) / step), Math.round((at(middle.s, 0)[1] - t.z0) / step)];
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const [x, z] = [t.x0 + i * step, t.z0 + j * step];
      const [s, o] = [(x - a[0]) * u[0] + (z - a[1]) * u[1], (x - a[0]) * n[0] + (z - a[1]) * n[1]];
      if (o < -left.out || o > right.out || s < middle.s - LONG / 2 || s > middle.s + LONG / 2) continue;
      const under = o > -edges[0] && o < edges[1];
      const y = bedAt(o) + BANK * Math.max(0, toBrook(lines, x, z) - half - (under ? BELOW : 0.4));
      if (i < 1 || j < 1 || i >= t.samples - 1 || j >= t.samples - 1) {
        border ||= y < (sampleTile(before, x, z) ?? Infinity) - 0.02;
        continue;
      }
      const k = j * t.samples + i;
      if (y < before.heights[k]! - 0.02) dug.push([k, y]);
    }
    if (border || !dug.length) continue;
    for (const [k, y] of dug) heights[k] = Math.min(heights[k]!, y);
    // the old ground between the edges, where it was dug out
    const low = new Set(dug.map(([k]) => k));
    const cells = new Set(dug.flatMap(([k]) => [k, k - 1, k - t.samples, k - t.samples - 1]));
    for (const c of cells) for (const tri of [[c, c + t.samples, c + 1], [c + 1, c + t.samples, c + t.samples + 1]]) {
      if (!tri.some((k) => low.has(k))) continue;
      let poly = tri.map((k) => [t.x0 + (k % t.samples) * step, before.heights[k]!, t.z0 + Math.floor(k / t.samples) * step]);
      for (const [edge, side] of [[edges[0], -1], [edges[1], 1]] as const) {
        const inside = (p: number[]): number => edge - side * ((p[0]! - a[0]) * n[0] + (p[2]! - a[1]) * n[1]);
        poly = poly.flatMap((p, i) => {
          const q = poly[(i + 1) % poly.length]!;
          const [d, e] = [inside(p), inside(q)];
          return [...(d >= 0 ? [p] : []), ...(d >= 0 !== e >= 0 ? [p.map((v, c) => v + ((q[c]! - v) * d) / (d - e))] : [])];
        });
      }
      const first = vertices.length / 3;
      for (const p of poly) vertices.push(...p);
      for (let i = 2; i < poly.length; i++) indices.push(first, first + i - 1, first + i);
    }
    const now = { ...t, heights };
    const sides = [-1, 1].map((side, i): Side => {
      const o = side * edges[i]!;
      const c = crossing(o) ?? middle;
      let [from, to] = [c.s, c.s];
      for (let s = c.s - LONG / 2; s <= c.s + LONG / 2; s += 0.25) {
        const [x, z] = at(s, o);
        if (ground(x, z) - (sampleTile(now, x, z) ?? NaN) > 0.05) [from, to] = [Math.min(from, s), Math.max(to, s)];
      }
      [from, to] = [from - WING, to + WING];
      const wide = Math.min(Math.max(1, c.width / c.slant), to - from - 1);
      const count = Math.ceil((to - from) / STEP);
      return { o, from, to, open: [c.s - wide / 2, c.s + wide / 2], bed: i ? right.bed : left.bed, top: Array.from({ length: count + 1 }, (_, k) => ground(...at(from + ((to - from) * k) / count, o))) };
    }) as [Side, Side];
    crossings.push({ id, a, u, n, long, sides, railed: rails.every(Boolean) });
  }
  return { crossings, deck: indices.length ? { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) } : null };
}

/** Metres from a point to the nearest wall of a crossing. */
export function toWall(c: Crossing, x: number, z: number): number {
  const [s, o] = [(x - c.a[0]) * c.u[0] + (z - c.a[1]) * c.u[1], (x - c.a[0]) * c.n[0] + (z - c.a[1]) * c.n[1]];
  return Math.min(...c.sides.map((w) => Math.hypot(o - w.o, Math.max(0, w.from - s, s - w.to))));
}

// The river wall as solid triangles: floors to walk and drive on, walls to bump into. Pure.
import type { BoxCollision } from '../../core/types';
import type { Triangles } from '../tiles/solids';
import { APRON, FLIGHT, HEAD, PLACES, ROOM, type Bank } from './bank';
import { CRANE, gaps, holes, rack, stretches, type Item } from './plan';
import { outside } from './tube';

class Net {
  v: number[] = [];
  i: number[] = [];
  constructor(private bank: Bank) {}
  /** Corners as [s, height, d]. */
  quad(...c: (readonly [number, number, number])[]): void {
    const p = c.map(([s, y, d]) => {
      const o = this.bank.at(s, d);
      return [o.x, y, o.z] as const;
    });
    const cut = [[0, 1, 2], [0, 2, 3]].map((t) => [t, outside(this.bank.lid, p[t[0]!]!, p[t[1]!]!, p[t[2]!]!)] as const);
    const n = this.v.length / 3;
    if (cut.every(([, left]) => !left)) {
      for (const o of p) this.v.push(...o);
      this.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
      return;
    }
    // a road tunnel lies there: only what does not reach into it
    for (const [t, left] of cut) for (const piece of left ?? [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]]) for (const w of piece) {
      this.i.push(this.v.length / 3);
      this.v.push(...[0, 1, 2].map((i) => w[0]! * p[t[0]!]![i]! + w[1]! * p[t[1]!]![i]! + w[2]! * p[t[2]!]![i]!));
    }
  }
  /** An upright box without a floor. */
  box(s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, top = true): void {
    this.quad([s0, y0, d1], [s1, y0, d1], [s1, y1, d1], [s0, y1, d1]);
    this.quad([s1, y0, d0], [s0, y0, d0], [s0, y1, d0], [s1, y1, d0]);
    this.quad([s0, y0, d0], [s0, y0, d1], [s0, y1, d1], [s0, y1, d0]);
    this.quad([s1, y0, d1], [s1, y0, d0], [s1, y1, d0], [s1, y1, d1]);
    if (top) this.quad([s0, y1, d1], [s1, y1, d1], [s1, y1, d0], [s0, y1, d0]);
  }
  done(): Triangles {
    return { vertices: Float32Array.from(this.v), indices: Uint32Array.from(this.i) };
  }
}

/** Half sizes along and out, and the height, of what cannot be walked through. */
const SOLID: Partial<Record<Item['kind'], [number, number, number]>> = {
  high: [0.3, 0.65, 1.1], table: [0.4, 0.95, 0.75], bistro: [0.35, 0.35, 0.74], parasol: [0.06, 0.06, 2.3], closed: [0.1, 0.1, 2.6], tall: [0.15, 0.15, 3], post: [0.08, 0.08, 2.7], palm: [0.32, 0.32, 1.6],
  heater: [0.22, 0.22, 2.1], planter: [0.25, 1.3, 1.1], bollard: [0.2, 0.2, 0.6], lamp: [0.09, 0.09, 4], bench: [0.9, 0.25, 0.45], bin: [0.22, 0.22, 1], ring: [0.08, 0.08, 1.5], mast: [0.1, 0.1, 6], hut: [1.3, 0.85, 2.4],
};

export function buildSolids(b: Bank): { floors: Triangles; walls: Triangles } {
  const [floors, walls] = [new Net(b), new Net(b)];
  const L = b.length;
  const nets = (s0: number, s1: number, ds: (s: number) => readonly number[], y: (s: number, d: number) => number): void => {
    for (const [a, c] of stretches(s0, s1, [], 2)) {
      const [p, q] = [ds(a), ds(c)];
      for (let k = 0; k + 1 < p.length; k++) if (![[a, p[k]!], [a, p[k + 1]!], [c, q[k]!], [c, q[k + 1]!]].every(([s, d]) => d! >= 0 && b.lost(s!, d!))) floors.quad([a, y(a, p[k + 1]!), p[k + 1]!], [c, y(c, q[k + 1]!), q[k + 1]!], [c, y(c, q[k]!), q[k]!], [a, y(a, p[k]!), p[k]!]);
    }
  };
  for (const { from, to, inner } of b.open) nets(from, to, (s) => [...(b.data.bars.length ? [-ROOM] : []), ...across(b, s, b.data.steps ? [0, b.data.steps.depth, 14] : [0, 3, 6, 8, 10, 12, 15.5], 0, inner)], (s, d) => b.floor(s, d));
  if (b.data.rise) {
    const { from, up, to, wide, stair } = b.data.rise;
    const y = (s: number, d: number): number => b.riseAt(s, d) ?? b.floor(s, d);
    nets(from, up, () => [0, wide / 2, wide], y);
    nets(up, to, () => [0, wide / 2, wide], (s) => b.top(s));
    const end = Math.min(wide, b.steps({ top: to }) * FLIGHT.run);
    const mid = to + stair / 2;
    nets(to, to + stair, () => [0, end / 2, end, wide], (_, d) => y(mid, d));
    // the open side, the end with the steps, and the balustrade on them
    for (const [s0, s1] of stretches(from + 2, to, [])) walls.box(s0, s1, wide - RISE_WALL, wide, b.data.foot - 0.4, b.riseAt(s0, wide)! + 1);
    walls.box(to - RISE_WALL, to, 0.4, wide, b.data.foot - 0.4, b.top(to) + 1);
    for (const e of [0, end / 2]) walls.box(to + stair, to + stair + RISE_WALL, e, e + end / 2, b.data.foot - 0.4, y(mid, e) + 0.9);
  }
  if (!b.data.plain) nets(0, L, () => [-b.data.deck, -1.5, 0], (s, d) => b.deck(s, d));
  // where another stretch runs up to ours: no lip at the edge
  if (!b.data.steps && !b.data.meets && PLACES.some((p) => p.meets === b.data.id)) nets(-1, 0, (s) => across(b, s, [0, 3, 6, 8, 10, 12, 15.5], 0), (s, d) => b.floor(0, d) + 0.08 * s);
  for (const [s0, s1] of ends(b)) nets(s0, s1, (s) => across(b, s, [-3, 0, 2, 4, 6, 8, 10, 12, 15], 0), (s, d) => b.surveyed(s, d) + 0.04);

  // the wall round its openings; behind it the rooms
  const upright = !b.data.steps && !b.data.plain;
  const rooms = holes(b).filter((h) => h.kind === 'room');
  if (upright) for (const [s0, s1] of stretches(0, L, rooms.map((h) => [h.s - h.w / 2, h.s + h.w / 2] as const))) walls.quad([s0, b.data.foot - 0.3, 0], [s1, b.data.foot - 0.3, 0], [s1, b.top(s1), 0], [s0, b.top(s0), 0]);
  for (const h of rooms) {
    const [s0, s1, y0] = [h.s - h.w / 2, h.s + h.w / 2, b.data.foot - 0.2];
    walls.quad([s0, y0, 0], [s0, y0, -ROOM], [s0, b.top(s0), -ROOM], [s0, b.top(s0), 0]);
    walls.quad([s1, y0, -ROOM], [s1, y0, 0], [s1, b.top(s1), 0], [s1, b.top(s1), -ROOM]);
    walls.quad([s0, y0, -ROOM], [s1, y0, -ROOM], [s1, b.top(s1), -ROOM], [s0, b.top(s0), -ROOM]);
    walls.quad([s0, b.data.foot + h.y1, 0], [s1, b.data.foot + h.y1, 0], [s1, b.top(s1), 0], [s0, b.top(s0), 0]);
    // the counter
    walls.box(s0, s1, -ROOM + 0.55, -ROOM + 1.1, y0, b.data.foot + 1.1);
  }
  // parapet, the edge of the quay, the walls at both ends
  if (upright) for (const [s0, s1] of stretches(0, L, gaps(b))) walls.box(s0, s1, -0.34, 0, b.top(s0), b.top(s0) + 1.02);
  if (b.data.quayWall) for (const [s0, s1] of stretches(0, L, [])) walls.quad([s0, b.data.water - 2, b.wide(s0)], [s1, b.data.water - 2, b.wide(s1)], [s1, b.floor(s1, b.wide(s1)), b.wide(s1)], [s0, b.floor(s0, b.wide(s0)), b.wide(s0)]);
  for (const [s, e] of wings(b)) for (let d = 0; d < b.data.wing; d += 1.5) walls.box(Math.min(s, s + e * WING), Math.max(s, s + e * WING), d, d + 1.5, b.data.foot - 1, wing(b, s, d));

  if (b.data.rail) for (const [s0, s1] of stretches(b.data.joined ?? 0, L, b.gates)) walls.box(s0, s1, b.wide(s0) - 0.32, b.wide(s0) - 0.24, b.floor(s0, b.wide(s0)) - 0.2, b.floor(s0, b.wide(s0)) + 1.05);

  // stairs: a ramp for the feet, stone at the open side
  for (const f of b.data.flights) {
    const [y, half, w] = [b.top(f.top), FLIGHT.landing / 2, FLIGHT.wide];
    const [a, c] = [f.top + f.to * half, f.top + f.to * (half + b.steps(f) * FLIGHT.run)];
    const foot = b.floor(c, w / 2);
    floors.quad([f.top - half, y, w], [f.top + half, y, w], [f.top + half, y, 0], [f.top - half, y, 0]);
    const n = 4;
    for (let k = 0; k < n; k++) {
      const [s0, s1] = [a + ((c - a) * k) / n, a + ((c - a) * (k + 1)) / n];
      const [y0, y1] = [y + ((foot - y) * k) / n, y + ((foot - y) * (k + 1)) / n];
      floors.quad([s0, y0, w], [s1, y1, w], [s1, y1, 0], [s0, y0, 0]);
      const [p, q] = [w, w + FLIGHT.rail];
      for (const d of [p, q]) walls.quad([s0, b.data.foot - 0.4, d], [s1, b.data.foot - 0.4, d], [s1, y1 + 0.95, d], [s0, y0 + 0.95, d]);
      walls.quad([s0, y0 + 0.95, q], [s1, y1 + 0.95, q], [s1, y1 + 0.95, p], [s0, y0 + 0.95, p]);
    }
    const back = f.top - f.to * half;
    walls.box(Math.min(back, f.top + f.to * half), Math.max(back, f.top + f.to * half), w, w + FLIGHT.rail, b.data.foot - 0.4, y + 0.95);
    walls.box(Math.min(back, back - f.to * 0.34), Math.max(back, back - f.to * 0.34), 0, w + FLIGHT.rail, b.data.foot - 0.4, y + 0.95);
  }
  if (b.data.clock) {
    const { at, out } = b.data.clock;
    walls.box(at - 2.3, at + 2.3, 0, out + 2.3, b.data.foot - 0.4, b.top(at) + 0.6);
    walls.box(at - 1.7, at + 1.7, out - 1.7, out + 1.7, b.top(at), b.top(at) + 12);
  }

  for (const q of b.lapped()) floors.quad(...q);
  if (b.data.head) {
    const [r, y, low] = [b.wide(0) / 2, b.data.foot, b.data.head.low];
    const at = (k: number, h: number): [number, number, number] => [-Math.sin((k / 10) * Math.PI) * r, h, r - Math.cos((k / 10) * Math.PI) * r];
    for (let k = 0; k < 10; k++) {
      if (k % 2 === 0) floors.quad([0, y, r], at(k, y), at(k + 1, y), at(k + 2, y));
      walls.quad(at(k, low - 0.6), at(k + 1, low - 0.6), at(k + 1, y + 1), at(k, y + 1));
    }
    const end = HEAD.top - HEAD.long(b);
    floors.quad([end, low, 0], [HEAD.top, y, 0], [HEAD.top, y, -HEAD.wide], [end, low, -HEAD.wide]);
    for (const d of [0, -HEAD.wide]) walls.quad([end, low - 0.6, d], [HEAD.top, low - 0.6, d], [HEAD.top, y + 0.95, d], [end, low + 0.95, d]);
  }
  if (b.data.keeps && b.data.quayWall) for (const [s, on] of [[0, !b.data.joins?.[0] && !b.data.head], [L, !b.data.joins?.[1]]] as const) if (on) walls.quad([s, b.data.water - 2, 0], [s, b.data.water - 2, b.wide(s)], [s, b.floor(s, b.wide(s)), b.wide(s)], [s, b.floor(s, 0), 0]);
  for (const s of b.data.cranes ?? []) {
    const [c, y] = [CRANE.at(b, s), b.data.foot];
    for (const i of [-1, 1]) for (const j of [-1, 1]) walls.box(s + i * CRANE.long - 0.2, s + i * CRANE.long + 0.2, c + j * CRANE.wide - 0.2, c + j * CRANE.wide + 0.2, y - 0.2, y + CRANE.high);
    walls.box(s - 1.6, s + 1.6, c - 1.8, c + 1.8, y + CRANE.high, y + CRANE.high + 3);
  }

  // what stands on the quay and the promenade can be taken away: see `furniture`
  return { floors: floors.done(), walls: walls.done() };
}

/** What stands on the quay or on a square, as boxes that come and go with it; `above` = what stands on the promenade instead. */
export function furniture(b: Bank, list: readonly Item[], above = false): BoxCollision[] {
  return list.flatMap((o) => {
    if (o.kind === 'cycles' && o.d < 0 === above) return rack(b, o).flatMap(({ x, bike }): BoxCollision[] => {
      const [p, [tx, tz], y] = [b.at(o.s + x, o.d), b.dir(o.s + x), above ? b.deck(o.s, o.d) : b.floor(o.s, o.d)];
      const box = (at: { x: number; z: number }, hx: number, hz: number, h: number): BoxCollision => ({ x: at.x, z: at.z, y0: y - 0.1, y1: y + h, hx, hz, rotation: Math.atan2(-tz, tx) });
      return [box(p, 0.04, 0.4, 0.8), ...(bike ? [box(bike, 0.2, 0.85, 1)] : [])];
    });
    const h = SOLID[o.kind];
    if (!h || o.d < 0 !== above) return [];
    const [p, [tx, tz], y] = [b.at(o.s, o.d), b.dir(o.s), above ? b.deck(o.s, o.d) : b.floor(o.s, o.d)];
    return [{ x: p.x, z: p.z, y0: y - 0.1, y1: y + h[2], hx: h[0], hz: h[1], rotation: Math.atan2(-tz, tx) }];
  });
}

/** How thick the wall beside a ramp is. */
export const RISE_WALL = 0.34;

/** Distances across the quay as far as its edge less `rim`; the same number of them everywhere. `inner` = where the open paving begins. */
export function across(b: Bank, s: number, ds: readonly number[], rim: number, inner = 0): number[] {
  const all = b.data.line.map((l) => l[3]!);
  const [least, out] = [Math.min(...all), b.wide(s) - rim];
  const parts = Math.max(...all) > 12 ? 8 : 4;
  if (least < 6) return Array.from({ length: parts + 1 }, (_, k) => (k / parts) * out);
  return [...(inner ? [inner] : []), ...ds.filter((d) => d < least - rim - 0.6 && (!inner || d > inner + 0.4)), out];
}

/** Where the paving goes on past the ends: from, to. */
export const ends = (b: Bank): [number, number][] => ([[-APRON, 0], [b.length, b.length + APRON]] as [number, number][]).filter((_, i) => b.data.seams[i]);
/** Walls at the ends: where, and to which side they are thick. */
export const wings = (b: Bank): [number, number][] => ([[0, -1], [b.length, 1]] as [number, number][]).filter((_, i) => b.data.wings[i]);
export const WING = 0.35;

/** Height of the walls that hold the slope at both ends. */
export const wing = (b: Bank, s: number, d: number): number =>
  b.data.cheeks ? b.top(s) + b.data.cheeks : Math.max(b.floor(s, d) + 0.35, Math.min(b.top(s) + 0.5, b.surveyed(s, d) + 0.75));

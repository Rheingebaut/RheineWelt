// Draws the rooms of a station: plates on the walls, floors, ceilings, and what stands and hangs on the platforms (style.ts).
// In the station's frame: x along the platforms, z across.
import { isOn } from '../../core/switches';
import { type Rect, type Rgb, type Shape } from '../market/shape';
import { wire } from './bore';
import { PICTURE } from './look';
import { DARK, dim, half, LAMP, lightOf, paint, PALE, part, rails, RED, SLAB, sleepers, STEEL, STONE, WHITE, type Light } from './paint';
import { EDGE, middle, rooms, trackAt, type Face, type Level, type P3, type Station } from './plan';
import { boardsOf, freeOn, sideOf, SIZES, standing, styleOf, type Standing, type Style } from './style';

/** Metres one picture of floor or ceiling covers, and the light is worked out at every so many. */
const TILE = 3;
/** Width of a plate on the wall. */
const PLATE = 2.4;
/** Over the rail: top of the dark foot, the band with the name, what is left for the curve at the ceiling. */
const FOOT = 0.5;
const BAND = [2.32, 2.8] as const;
const CURVE = 0.6;
/** A hall higher than this has more lamps than those in its ceiling. */
const TALL = 8;
const RUBBER = paint(0x85888a);
const GRANITE = paint(0x85888a);
/** Not cooled for the lamps: under daylight from a glass front it would be blue. */
const WARM_GRANITE = half(0x6e6a64);
const NIGHT = paint(0x1b1c1e);
/** Lamps over the platforms: metres from one to the next and from the edge. */
const LAMPS = 2.7;
const OVER = 0.95;
/** Pictures of the ribbed strip on one piece of an edge (4 m). */
const RIBS = 5;

/** Lamps of a station: place, floor of their room. */
export function lampsOf(st: Station): number[][] {
  const out: number[][] = [];
  for (const l of st.levels) for (const p of l.platforms) for (const k of [0, 1] as const) {
    if (!p.tracks[k]) continue;
    const [t0, t1] = l.t as [number, number];
    for (let t = t0 + LAMPS / 2; t < t1; t += LAMPS) {
      const n = p.edges.length;
      const edge = p.edges[Math.min(n - 1, Math.floor(((t - t0) / (t1 - t0)) * n))]![k]!;
      out.push([t, l.lid - 0.3, edge + (k ? -OVER : OVER), l.rail + EDGE, 0]);
    }
  }
  // where the lamps over the edges do not reach: wide platforms, and the side at the wall
  for (const l of st.levels) for (const p of l.platforms) if (p.u[1]! - p.u[0]! > 8 || !p.tracks[0] || !p.tracks[1]) {
    const u = !p.tracks[0] ? p.u[0]! + 1.6 : !p.tracks[1] ? p.u[1]! - 1.6 : middle(p);
    for (let t = l.t[0]! + LAMPS; t < l.t[1]! - 1; t += LAMPS * 1.5) if (freeOn(st, l, t, u, -1)) out.push([t, l.lid - 0.12, u, l.rail + EDGE, 0]);
  }
  for (const [t0, t1, u0, u1, top] of st.foyers as [number, number, number, number, number?][]) for (let t = t0 + 2.5; t < t1 - 1; t += 5) for (let u = u0 + 2.5; u < u1 - 1; u += 5) {
    out.push([t, (top ?? st.lid) - 0.05, u, st.floor, 1]);
    // a tall hall has its lamps hanging: they light the floor, whoever builds the hall draws them
    if ((top ?? 0) > st.floor + TALL) for (let y = st.floor + 4.4; y < top! - 3; y += 4.4) out.push([t, y, u, st.floor, 2]);
  }
  return out;
}
export const lightIn = (st: Station): Light => lightOf(lampsOf(st), { dim: 0.2, strong: 5.2, reach: 10 });

function* cuts(a: number, b: number, step: number): Generator<[number, number, number]> {
  for (let i = Math.floor(a / step + 1e-4); i * step < b - 1e-4; i++) yield [Math.max(a, i * step), Math.min(b, (i + 1) * step), i];
}

/** A level floor or ceiling. */
function level(s: Shape, p: readonly P3[], colour: Rgb, rect: Rect, light: Light, f = 1): void {
  const [t, u] = [p.map((q) => q[0]), p.map((q) => q[2])];
  const y = p[0]![1];
  const up = p[1]![0] === p[0]![0]; // the floors begin across, the ceilings along
  const n: P3 = [0, up ? 1 : -1, 0];
  for (const [t0, t1, i] of cuts(Math.min(...t), Math.max(...t), TILE)) for (const [u0, u1, j] of cuts(Math.min(...u), Math.max(...u), TILE)) {
    const [f0, f1, g0, g1] = [t0 / TILE - i, t1 / TILE - i, u0 / TILE - j, u1 / TILE - j];
    const at = part(rect, f0, 1 - g1, f1, 1 - g0);
    const g = (a: number, b: number): number => light([a, y, b], n) * f;
    if (up) s.quad([t0, y, u1], [t1, y, u1], [t1, y, u0], [t0, y, u0], colour, [g(t0, u1), g(t1, u1), g(t1, u0), g(t0, u0)], at);
    else s.quad([t0, y, u0], [t1, y, u0], [t1, y, u1], [t0, y, u1], colour, [g(t0, u0), g(t1, u0), g(t1, u1), g(t0, u1)], [at[0], at[3], at[2], at[1]]);
  }
}

/** Something flat on an upright wall from a to b (left to right for who looks at it), by metres along the axis it runs on. */
type OnWall = (v0: number, v1: number, y0: number, y1: number, colour: Rgb, f: number, rect?: Rect, off?: number, offTop?: number) => void;
function onWall(s: Shape, a: P3, b: P3, light: Light): { put: OnWall; from: number; to: number } {
  const k = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? 0 : 2;
  const back = b[k] < a[k];
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  const n: P3 = [-(b[2] - a[2]) / l, 0, (b[0] - a[0]) / l];
  const put: OnWall = (v0, v1, y0, y1, colour, f, rect, off = 0, offTop = off) => {
    if (v1 - v0 < 1e-3 || y1 - y0 < 1e-3) return;
    const p = (v: number, y: number, o: number): P3 => (k === 0 ? [v, y, a[2] + n[2] * o] : [a[0] + n[0] * o, y, v]);
    const [i, j] = back ? [v1, v0] : [v0, v1];
    const c = [p(i, y0, off), p(j, y0, off), p(j, y1, offTop), p(i, y1, offTop)] as [P3, P3, P3, P3];
    s.quad(...c, colour, c.map((q) => light([q[0] + n[0] * 0.05, q[1], q[2] + n[2] * 0.05], n) * f), rect);
  };
  return { put, from: Math.min(a[k], b[k]), to: Math.max(a[k], b[k]) };
}

/** Plates, ribs, band and posters on a wall of a platform hall; `track`: a long one behind a track or a platform. */
function clad(s: Shape, st: Station, style: Style, l: Level, a: P3, b: P3, y0: number, y1: number, light: Light, track: boolean): void {
  const { put, from, to } = onWall(s, a, b, light);
  const wide = to - from;
  const colour = paint(style.panel);
  const steel = paint(0x8f9395);
  const zones: [number, number, 'foot' | 'low' | 'band' | 'high' | 'curve'][] = [[-9, FOOT, 'foot'], [FOOT, BAND[0], 'low'], [BAND[0], BAND[1], 'band'], [BAND[1], l.lid - l.rail - (track ? CURVE : 0), 'high'], [l.lid - l.rail - CURVE, track ? l.lid - l.rail + 0.01 : -9, 'curve']];
  for (const [z0, z1, zone] of zones) {
    const [h0, h1] = [Math.max(y0, l.rail + z0), Math.min(y1, l.rail + z1)];
    if (h1 - h0 < 1e-3) continue;
    for (const [v0, v1, i] of cuts(from, to, PLATE)) {
      const share = (v: number): number => v / PLATE - i;
      const cut = (r: Rect): Rect => part(r, share(v0), (h0 - l.rail - z0) / (z1 - z0), share(v1), (h1 - l.rail - z0) / (z1 - z0));
      if (zone === 'foot') put(v0, v1, h0, h1, NIGHT, 1, PICTURE.pale);
      else if (zone === 'band') put(v0, v1, h0, h1, WHITE, 1.15, part(PICTURE.blank, 0.1, 0, 0.9, 1));
      else if (zone === 'curve') put(v0, v1, h0, h1, dim(style.kind === 'panels' ? colour : PALE, 0.8), 0.9, undefined, 0, 0.42);
      else if (style.kind === 'panels') put(v0, v1, h0, h1, colour, 1.1, cut(PICTURE.panel));
      else if (zone === 'low') put(v0, v1, h0, h1, i % 2 ? GRANITE : dim(GRANITE, 0.8), 1, cut(PICTURE.granite));
      else put(v0, v1, h0, h1, colour, 1, cut(PICTURE.panel));
      // the ribs between the plates
      if (style.kind === 'panels' && (zone === 'low' || zone === 'high') && wide > 1 && share(v0) < 1e-3 && h1 - h0 > 0.4) {
        put(v0 - 0.035, v0 + 0.035, h0, h1, steel, 1.1, undefined, 0.05);
        put(v0 - 0.05, v0 - 0.035, h0, h1, DARK, 0.5, undefined, 0.012);
        put(v0 + 0.035, v0 + 0.05, h0, h1, DARK, 0.5, undefined, 0.012);
      }
    }
  }
  if (!track || y0 > l.rail + FOOT || y1 < l.rail + BAND[1]) return;
  for (const [v0, v1, i] of cuts(from, to, PLATE)) {
    if (v1 - v0 < PLATE - 0.01) continue;
    const kind = ((i % 6) + 6) % 6;
    const mid = (v0 + v1) / 2;
    if (kind === 0 && mid - 2 > from && mid + 2 < to) put(mid - 1.92, mid + 1.92, l.rail + BAND[0], l.rail + BAND[1], WHITE, 1.25, PICTURE.band(st.name), 0.012);
    if (kind === 3) for (const o of [-0.57, 0.57]) {
      put(mid + o - 0.53, mid + o + 0.53, l.rail + 0.72, l.rail + 2.2, DARK, 0.8, undefined, 0.02);
      put(mid + o - 0.49, mid + o + 0.49, l.rail + 0.77, l.rail + 2.15, WHITE, 1.2, PICTURE.poster((((i + 60) / 6) | 0) * 2 + (o > 0 ? 1 : 0)), 0.03);
    }
  }
}

/** A round column, with the light of its place on every side of it. */
function column(s: Shape, t: number, u: number, y0: number, y1: number, r: number, colour: Rgb, light: Light, foot: Rgb = DARK): void {
  const N = 12;
  const at = (k: number, y: number, q = r): P3 => [t + Math.sin((k / N) * 2 * Math.PI) * q, y, u + Math.cos((k / N) * 2 * Math.PI) * q];
  const heights = [y0, y0 + 0.16, (y0 + y1) / 2, y1];
  for (let k = 0; k < N; k++) for (let i = 0; i < 3; i++) {
    const [a, b] = [heights[i]!, heights[i + 1]!];
    const g = (j: number, y: number): number => { const p = at(j, y); return light(p, [(p[0] - t) / r, 0, (p[2] - u) / r]); };
    const q = i ? r : r + 0.02;
    s.quad(at(k, a, q), at(k + 1, a, q), at(k + 1, b, q), at(k, b, q), i ? colour : foot, [g(k, a), g(k + 1, a), g(k + 1, b), g(k, b)], part(PICTURE.steel, k / N, 0, (k + 1) / N, 1));
  }
  // the ring at its foot
  for (let k = 0; k < N; k++) s.quad(at(k, y0 + 0.009), at(k, y0 + 0.009, r + 0.07), at(k + 1, y0 + 0.009, r + 0.07), at(k + 1, y0 + 0.009), NIGHT, 0.12);
}

/** Walls, floors, ceilings and columns of all halls. */
export function drawRooms(s: Shape, st: Station, light: Light): void {
  const style = styleOf(st);
  const { floors, ceilings, walls } = rooms(st);
  const [plates, stone] = [style.upper ? half(style.upper.wall) : paint(style.panel), style.kind === 'stone'];
  for (const f of floors) {
    if (f.look === 'stair' || f.look === 'open') continue; // steps
    if (f.look === 'cap') level(s, f.p, PALE, PICTURE.white, light);
    else if (f.look === 'bed' || f.look === 'tube') level(s, f.p, paint(0xb0a89c), PICTURE.gravel, light, 0.8);
    else if (f.look === 'hall') level(s, f.p, stone ? GRANITE : RUBBER, stone ? PICTURE.granite : PICTURE.studs, light, 1.25);
    else if (style.dark && f.look === 'foyer') level(s, f.p, style.upper ? half(style.upper.floor) : WARM_GRANITE, PICTURE.granite, light, style.upper ? 1.2 : 1);
    else level(s, f.p, SLAB, stone ? PICTURE.granite : PICTURE.slabs, light);
  }
  for (const f of ceilings) {
    if (f.look === 'hall') level(s, f.p, stone ? PALE : paint(0x6f7274), stone ? PICTURE.pale : PICTURE.slats, light, stone ? 1 : 1.3);
    else if (f.look === 'bed' || f.look === 'tube') level(s, f.p, NIGHT, PICTURE.pale, light, 0.8);
    else if (style.dark && f.look === 'foyer' && f.p[0]![1] < st.lid + 1) level(s, f.p, paint(0x5a5c5e), PICTURE.slats, light, 1.3);
    else level(s, f.p, PALE, PICTURE.pale, light, 1.3);
  }
  // round columns stand where the plan has square ones, in the upper halls
  const round = st.columns as [number, number][];
  for (const [t, u] of round) column(s, t, u, st.floor, st.lid, 0.44, paint(style.column), light);
  const ofColumn = (f: Face, list: readonly number[][]): boolean => list.some(([t, u]) => f.p.every((q) => Math.abs(q[0] - t!) < 0.32 && Math.abs(q[2] - u!) < 0.32));
  for (const f of walls) {
    const [a, b, c, d] = f.p as [P3, P3, P3, P3];
    if (f.look === 'open' || (f.look === 'foyer' && ofColumn(f, round))) continue;
    const { put, from, to } = onWall(s, a, b, light);
    // beside a stair the wall goes on under the steps
    const [y0, y1] = [Math.min(a[1], b[1]) - (f.look === 'stair' ? 0.12 : 0), Math.max(c[1], d[1])];
    const l = st.levels.find((o) => y0 > o.rail - 1 && y1 < o.lid + 0.1);
    if (f.look === 'tube' || !l) {
      if (f.look === 'tube') for (const [v0, v1] of cuts(from, to, TILE)) put(v0, v1, y0, y1, STONE, 0.8, PICTURE.pale);
      else for (const [h0, h1, j] of cuts(y0 - st.floor, y1 - st.floor, f.look === 'foyer' ? 4 : TILE)) for (const [v0, v1, i] of cuts(from, to, PLATE)) {
        const step = f.look === 'foyer' ? 4 : TILE;
        put(v0, v1, st.floor + h0, st.floor + h1, plates, 1.15, part(style.dark ? PICTURE.pale : PICTURE.panel, v0 / PLATE - i, h0 / step - j, v1 / PLATE - i, h1 / step - j));
      }
      continue;
    }
    if (f.look === 'bed' && ofColumn(f, st.posts)) for (const [h0, h1] of cuts(y0, y1, 1.5)) put(from, to, h0, h1, paint(0x3a3d40), 1.2, PICTURE.steel);
    else if (f.look === 'bed' && y1 <= l.rail + EDGE + 0.01) for (const [v0, v1] of cuts(from, to, TILE)) put(v0, v1, y0, y1, dim(STONE, 0.55), 0.8, PICTURE.pale);
    else clad(s, st, style, l, a, b, y0, y1, light, Math.abs(a[2] - b[2]) < 1e-3 && (f.look === 'bed' || to - from > 25));
  }
  // a dark foot round the upper halls
  for (const f of walls) if (f.look === 'foyer' && !ofColumn(f, round) && Math.abs(f.p[0]![1] - st.floor) < 0.01) {
    const { put, from, to } = onWall(s, f.p[0]!, f.p[1]!, light);
    put(from, to, st.floor, Math.min(st.floor + 0.14, f.p[2]![1]), DARK, 0.7, undefined, 0.012);
  }
  for (const [t, y, u, , upper] of lampsOf(st) as [number, number, number, number, number][]) {
    if (upper === 2) continue;
    if (upper && style.dark && isOn('mainStation')) continue; // it draws its own
    if (upper) s.box(t, y, u, 1.5, 0.09, 0.22, WHITE, LAMP);
    else {
      s.box(t, y, u, 1.7, 0.05, 0.13, WHITE, LAMP);
      s.box(t, y + 0.07, u, 1.8, 0.1, 0.2, DARK, 0.15);
    }
  }
}

function bench(s: Shape, t: number, y: number, u: number, way: number, light: Light): void {
  const g = light([t, y + 0.5, u], [0, 1, 0]) * 1.1;
  // looks along +z of its own frame
  s.place(t, y, u, way > 0 ? 0 : Math.PI);
  s.box(0, 0.36, -0.02, 2.4, 0.06, 0.06, DARK, g * 0.6);
  for (const x of [-0.95, 0.95]) {
    s.box(x, 0.18, -0.02, 0.07, 0.36, 0.07, DARK, g * 0.5);
    s.box(x, 0.02, -0.02, 0.3, 0.03, 0.4, DARK, g * 0.6);
  }
  for (const x of [-0.9, -0.3, 0.3, 0.9]) {
    s.box(x, 0.42, 0.04, 0.5, 0.03, 0.42, STEEL, g, PICTURE.ribs);
    s.box(x, 0.68, -0.2, 0.5, 0.42, 0.03, STEEL, g * 0.9, PICTURE.ribs);
  }
  for (const x of [-1.18, -0.6, 0, 0.6, 1.18]) s.box(x, 0.55, 0.02, 0.03, 0.04, 0.36, DARK, g * 0.7);
  s.place(0, 0, 0);
}

function thing(s: Shape, l: Level, o: Standing, way: number, colour: Rgb, light: Light): void {
  const { t, u } = o;
  const y = l.rail + EDGE;
  const g = light([t, y + 1.2, u], [0, 0, way]) + 0.15;
  const [ht, hu, h] = SIZES[o.kind];
  if (o.kind === 'column') {
    column(s, t, u, y, l.lid, ht, colour, light);
    // red cases with an extinguisher, on every third
    if (Math.abs(Math.round(t / 4.2)) % 3 === 0) {
      s.box(t, y + 1.15, u + way * (hu + 0.09), 0.3, 0.62, 0.2, RED, g * 0.9);
      s.quad([t - 0.11 * way, y + 1.05, u + way * (hu + 0.196)], [t + 0.11 * way, y + 1.05, u + way * (hu + 0.196)], [t + 0.11 * way, y + 1.27, u + way * (hu + 0.196)], [t - 0.11 * way, y + 1.27, u + way * (hu + 0.196)], WHITE, g, PICTURE.fire);
    }
  } else if (o.kind === 'bench') bench(s, t, y, u, way, light);
  else if (o.kind === 'bin') {
    column(s, t, u, y, y + h, ht, STEEL, light);
    s.box(t, y + h + 0.01, u, 0.3, 0.03, 0.3, DARK, g * 0.3);
  } else if (o.kind === 'help') {
    s.box(t, y + h / 2, u, ht * 2, h, hu * 2, RED, g * 0.7);
    for (const k of [1, -1]) {
      s.quad([t - 0.18 * k, y + 1.75, u + k * (hu + 0.006)], [t + 0.18 * k, y + 1.75, u + k * (hu + 0.006)], [t + 0.18 * k, y + 1.84, u + k * (hu + 0.006)], [t - 0.18 * k, y + 1.84, u + k * (hu + 0.006)], WHITE, 1.3, PICTURE.word('Notruf'));
      s.quad([t - 0.13 * k, y + 1.42, u + k * (hu + 0.006)], [t + 0.13 * k, y + 1.42, u + k * (hu + 0.006)], [t + 0.13 * k, y + 1.68, u + k * (hu + 0.006)], [t - 0.13 * k, y + 1.68, u + k * (hu + 0.006)], WHITE, 1.3, PICTURE.info);
      s.box(t, y + 1.2, u + k * hu, 0.12, 0.12, 0.05, STEEL, g);
    }
  } else {
    for (const x of [-ht, ht]) s.box(t + x, y + h / 2, u, 0.06, h, 0.08, STEEL, g * 0.8);
    s.box(t, y + 1.28, u, ht * 2, 1.36, 0.12, DARK, g * 0.4);
    s.box(t, y + 2.03, u, ht * 2, 0.2, 0.16, paint(0x12479b), 1.1);
    for (const k of [1, -1]) {
      const face = (x0: number, x1: number, y0: number, y1: number, rect: Rect, f: number): void => s.quad([t + x0 * k, y + y0, u + 0.066 * k], [t + x1 * k, y + y0, u + 0.066 * k], [t + x1 * k, y + y1, u + 0.066 * k], [t + x0 * k, y + y1, u + 0.066 * k], WHITE, f, rect);
      face(-0.6, 0.05, 0.75, 1.85, PICTURE.map, 1.1);
      face(0.1, 0.6, 0.95, 1.75, PICTURE.times, 1.1);
    }
  }
}

/** The boards with the next trains: half width of the part for one track, where its middle lies, heights over the platform hall's ceiling. */
export const BOARD = { half: 0.86, off: 1.18, top: 0.22, high: 0.62, deep: 0.16, clock: 0.25 };
function board(s: Shape, l: Level, p: Level['platforms'][number], t: number): void {
  const y = l.lid - BOARD.top - BOARD.high / 2;
  s.place(t, y, middle(p), Math.PI / 2); // its own x runs to smaller u
  p.names.forEach((n, i) => {
    const x = p.names.length > 1 ? (i ? -BOARD.off : BOARD.off) : p.tracks[0] ? BOARD.off : -BOARD.off;
    s.box(x, 0, 0, BOARD.half * 2, BOARD.high, BOARD.deep, DARK, 0.12);
    for (const k of [1, -1]) s.quad([x - 0.36 * k, 0.12, (BOARD.deep / 2 + 0.005) * k], [x + 0.36 * k, 0.12, (BOARD.deep / 2 + 0.005) * k], [x + 0.36 * k, 0.29, (BOARD.deep / 2 + 0.005) * k], [x - 0.36 * k, 0.29, (BOARD.deep / 2 + 0.005) * k], WHITE, 1.3, PICTURE.word(`Gleis ${n}` as 'Gleis 1'));
    s.box(x, BOARD.high / 2 + BOARD.top / 2, 0, 0.05, BOARD.top, 0.05, STEEL, 0.4);
  });
  s.box(0, 0, 0, 0.6, BOARD.high, BOARD.deep, DARK, 0.12);
  for (const k of [1, -1]) s.quad([-BOARD.clock * k, -BOARD.clock, 0.085 * k], [BOARD.clock * k, -BOARD.clock, 0.085 * k], [BOARD.clock * k, BOARD.clock, 0.085 * k], [-BOARD.clock * k, BOARD.clock, 0.085 * k], WHITE, 1.4, PICTURE.clock);
  s.place(0, 0, 0);
}

/** Edges, tracks, and all that stands on the platforms of a floor. */
export function drawPlatforms(s: Shape, st: Station, l: Level, light: Light): void {
  const [t0, t1] = l.t as [number, number];
  const top = l.rail + EDGE;
  const colour = paint(styleOf(st).column);
  for (const p of l.platforms) {
    const n = p.edges.length;
    for (const k of [0, 1]) {
      const line = p.tracks[k];
      const way = k ? -1 : 1; // from the edge onto the platform
      if (!line) continue;
      for (let i = 0; i < n; i++) {
        const [a, b] = [t0 + ((t1 - t0) * i) / n, t0 + ((t1 - t0) * (i + 1)) / n];
        const edge = p.edges[i]![k]!;
        const strip = (o0: number, o1: number, col: Rgb, f: number, rect?: Rect, q0 = 0, q1 = 1): void => {
          const [c, d] = [a + (b - a) * q0, a + (b - a) * q1];
          const [v0, v1] = [edge + way * o0, edge + way * o1].sort((x, y) => x - y) as [number, number];
          const g = [[c, v1], [d, v1], [d, v0], [c, v0]].map(([t, u]) => light([t!, top, u!], [0, 1, 0]) * f);
          s.quad([c, top + 0.006, v1], [d, top + 0.006, v1], [d, top + 0.006, v0], [c, top + 0.006, v0], col, g, rect);
        };
        // pale stone, the white line, the ribs one feels with a stick
        strip(0, 0.5, paint(0xb5ab98), 1.1, PICTURE.granite);
        strip(0.5, 0.6, WHITE, 1.35);
        for (let q = 0; q < RIBS; q++) strip(0.64, 0.94, paint(0xc9c6bc), 1.1, PICTURE.ribs, q / RIBS, (q + 1) / RIBS);
        // the front of the stone
        const u = edge - way * 0.012;
        const g = light([(a + b) / 2, top - 0.1, u], [0, 0, -way]);
        const [x0, x1] = way > 0 ? [b, a] : [a, b];
        s.quad([x0, top - 0.14, u], [x1, top - 0.14, u], [x1, top + 0.006, u], [x0, top + 0.006, u], paint(0xb5ab98), g);
      }
      const ends = [t0 - 2.2, ...Array.from({ length: n - 1 }, (_, i) => t0 + ((t1 - t0) * (i + 1)) / n), t1 + 2.2];
      for (let i = 0; i + 1 < ends.length; i++) {
        const [a, b] = [ends[i]!, ends[i + 1]!].map((t) => ({ p: [t, l.rail, trackAt(line, t)] as P3, s: t, r: [0, 1] as const }));
        rails(s, a!, b!, light);
        sleepers(s, a!, b!, light);
        wire(s, a!, b!, () => l.lid - l.rail, light);
      }
    }
    for (const o of standing(st, l, p)) thing(s, l, o, sideOf(o, p), colour, light);
    for (const t of boardsOf(st, l, p)) board(s, l, p, t);
  }
}

// Draws a station (plan.ts), and the mouths of the tubes; the tubes themselves: bore.ts. Everything of one place is one mesh. No lamps that light: what is lit shines a
// little by itself, more towards the lamps.
import { isOn } from '../../core/switches';
import type * as THREE from 'three';
import { rgb, Shape, type Rect, type Rgb } from '../market/shape';
import { PICTURE } from './look';
import { AMBER, DARK, half, LAMP, paint, PALE, part, SLAB, STEEL, STONE, WHITE, YELLOW } from './paint';
import { BOARD, drawPlatforms, drawRooms, lightIn } from './hall';
import { levelAt, localOf, middle, parapets, rooms, trackAt, type Lift, type P3, type Station } from './plan';
import type { Departure } from '../../traffic/rails/departures';
import type { LiftState } from './lifts';
import { boardsOf, escalatorsOf, restOf } from './style';
import { collars, frames, type TUBES } from './tubes';

const OUT = { concrete: rgb(0xa9a69e), cap: rgb(0x8a8882), steel: rgb(0x9ea2a3), dark: rgb(0x2b2d2f), white: rgb(0xf1f0ea), blue: rgb(0x12479b) };
const STREET = { tiles: half(0xe6e4dc), slab: half(0x9d9b94), stone: half(0x8a8882), yellow: half(0xe2c22e), steel: half(0xb4b8ba) };
const WARM = paint(0xf3dcae);
const GOODS = [0x9c5a2e, 0xc9a13b, 0x7d2f35, 0x3e6b4a, 0xe4e0d2, 0x35588a].map(paint);
/** Glow of plain surfaces. */
const LIT = 0.62;
/** Metres one picture of tiles or slabs covers. */
const TILE = 3;

const mix = (a: P3, b: P3, f: number): P3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const long = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A four-sided piece in tiles of the picture: a, b, c, d anticlockwise, the lower side first. */
function tiled(s: Shape, [a, b, c, d]: readonly [P3, P3, P3, P3], colour: Rgb, glow: number | readonly [number, number], rect: Rect): void {
  const [w, h] = [Math.max(long(a, b), long(d, c)), Math.max(long(a, d), long(b, c))];
  if (!(w > 1e-3) || !(h > 1e-3)) return;
  const [n, m] = [Math.max(1, Math.ceil(w / TILE - 1e-3)), Math.max(1, Math.ceil(h / TILE - 1e-3))];
  const [g0, g1] = typeof glow === 'number' ? [glow, glow] : glow;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const [f0, f1] = [Math.min(1, (i * TILE) / w), Math.min(1, ((i + 1) * TILE) / w)];
    const [k0, k1] = [Math.min(1, (j * TILE) / h), Math.min(1, ((j + 1) * TILE) / h)];
    const q = (f: number, k: number): P3 => mix(mix(a, b, f), mix(d, c, f), k);
    const [y0, y1] = [g0 + (g1 - g0) * k0, g0 + (g1 - g0) * k1];
    s.quad(q(f0, k0), q(f1, k0), q(f1, k1), q(f0, k1), colour, [y0, y0, y1, y1], part(rect, 0, 0, ((f1 - f0) * w) / TILE, ((k1 - k0) * h) / TILE));
  }
}

/** Cuts at whole pictures, counted from the station's middle: so the joints go on from one piece to the next. */
function grid(a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  for (let v = a; v < b - 1e-4; ) {
    const next = Math.min(b, (Math.floor(v / TILE + 1e-4) + 1) * TILE);
    out.push([v, next]);
    v = next;
  }
  return out;
}
const share = (v: number, from: number): number => Math.min(1, Math.max(0, (v - Math.floor(from / TILE + 1e-4) * TILE) / TILE));

/** An upright wall between two corners, from y0 to y1. */
function wall(s: Shape, a: P3, b: P3, y0: number, y1: number, colour: Rgb, glow: number | ((y: number) => number), rect: Rect): void {
  const k = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? 0 : 2;
  const back = b[k] < a[k];
  for (const [v0, v1] of grid(Math.min(a[k], b[k]), Math.max(a[k], b[k]))) for (const [h0, h1] of grid(y0, y1)) {
    const p = (v: number, y: number): P3 => (k === 0 ? [v, y, a[2]] : [a[0], y, v]);
    const [l, r] = back ? [v1, v0] : [v0, v1];
    const [g0, g1] = typeof glow === 'number' ? [glow, glow] : [glow(h0), glow(h1)];
    s.quad(p(l, h0), p(r, h0), p(r, h1), p(l, h1), colour, [g0, g0, g1, g1], part(rect, back ? 1 - share(l, v0) : share(l, v0), share(h0, h0), back ? 1 - share(r, v0) : share(r, v0), share(h1, h0)));
  }
}

/** One station with its entrances, in a frame of its own: x along the platforms, z across. */
export function buildStation(st: Station): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  const { floor, lid } = st;
  const light = lightIn(st);
  drawRooms(s, st, light);
  // the walls of the stairs to the street, darker the deeper
  for (const { p, look } of rooms(st).walls) if (look === 'open') {
    const [p0, p1, p2, p3] = p as [P3, P3, P3, P3];
    wall(s, p0, p1, Math.min(p0[1], p1[1]) - 0.12, Math.max(p2[1], p3[1]), STREET.tiles, (y) => 0.05 + 0.5 * Math.min(1, Math.max(0, 1 - (y - floor) / 3.5)), PICTURE.tiles);
  }
  stairs(s, st);
  escalators(s, st);
  for (const p of parapets(st)) tiled(s, p.p as [P3, P3, P3, P3], p.top ? OUT.cap : OUT.concrete, 0, PICTURE.pale);
  for (const e of [...st.entrances.filter((q) => !q.trains), ...(st.marks ?? []).map(([t, u, y, axis]) => ({ post: [t, u, y], axis }))]) {
    const [t, u, y] = e.post as [number, number, number];
    s.place(0, 0, 0);
    s.box(t, y + 1.5, u, 0.1, 3, 0.1, OUT.steel);
    const turn = e.axis === 't' ? Math.PI / 2 : 0;
    s.place(t, y + 3.35, u, turn);
    s.box(0, 0, 0, 0.86, 0.86, 0.14, OUT.blue);
    for (const side of [1, -1]) s.quad([-0.4 * side, -0.4, 0.075 * side], [0.4 * side, -0.4, 0.075 * side], [0.4 * side, 0.4, 0.075 * side], [-0.4 * side, 0.4, 0.075 * side], OUT.white, 0.5, PICTURE.u);
    s.place(t, y + 2.7, u, turn);
    s.box(0, 0, 0, 1.9, 0.3, 0.13, OUT.dark);
    for (const side of [1, -1]) s.quad([-0.92 * side, -0.13, 0.07 * side], [0.92 * side, -0.13, 0.07 * side], [0.92 * side, 0.13, 0.07 * side], [-0.92 * side, 0.13, 0.07 * side], OUT.white, 0.35, PICTURE.name(st.name));
    s.place(0, 0, 0);
  }
  for (const l of st.levels) drawPlatforms(s, st, l, light);
  if (!st.levels.length) shutters(s, st);
  if (isOn('stairHeads')) posts(s, st);
  // boards over the ways down
  for (const [t, u, word] of st.boards ?? []) hang(s, t, st.foyers.find(([a, b, c, d]) => t > a! && t < b! && u > c! && u < d!)?.[4] ?? lid, u, 'u', [word], 3.4);
  if (!isOn('mainStation')) for (const q of st.shops ?? []) shop(s, floor, q); // else src/world/main-station/ draws them
  for (const f of st.stairs) if (f.half) {
    if (!f.street) hang(s, (f.m0 + f.m1) / 2, lid, f.a + (f.b > f.a ? -0.5 : 0.5), 't', ['Ausgang']);
  } else if (!f.street) {
    const p = levelAt(st, f.low)?.platforms.find((o) => o.u[0]! < (f.m0 + f.m1) / 2 && (f.m0 + f.m1) / 2 < o.u[1]!);
    if (f.axis === 't' && p) hang(s, f.b + (f.b > f.a ? 0.4 : -0.4), levelAt(st, f.high)?.lid ?? lid, (f.m0 + f.m1) / 2, 'u', p.names.map((n) => `Gleis ${n}`));
  } else if (!st.levels.length) continue; // before a shutter nothing points anywhere
  else if (f.axis === 't') hang(s, f.a + (f.b > f.a ? -0.5 : 0.5), levelAt(st, f.low)?.lid ?? lid, (f.m0 + f.m1) / 2, 'u', ['Ausgang']);
  else if (!f.trains || !isOn('mainStation')) hang(s, (f.m0 + f.m1) / 2, lid, f.a + (f.b > f.a ? -0.5 : 0.5), 't', [f.trains ? 'Zu den Zügen' : 'Ausgang']);
  // lifts: what stands in the street, open where the doors are, and the frames of all doors
  for (const { t, u, top, doors, street } of st.lifts) {
    if (street !== undefined) {
      for (const side of [1, -1]) {
        s.box(t, (street - 0.6 + top) / 2, u + side * 1.01, 2.1, top - street + 0.6, 0.08, OUT.steel);
        for (const k of [-0.8, 0.8]) s.box(t + side * 1.01, (street - 0.6 + top) / 2, u + k, 0.08, top - street + 0.6, 0.4, OUT.steel);
        s.box(t + side * 1.01, (street + 2.14 + top) / 2, u, 0.08, top - street - 2.14, 1.2, OUT.steel);
        s.box(t + side * 1.01, street - 0.3, u, 0.08, 0.6, 1.2, OUT.steel);
      }
      s.box(t, top - 0.04, u, 2.1, 0.08, 2.1, OUT.steel);
    }
    for (const y of doors) for (const side of [1, -1]) {
      for (const k of [-0.64, 0.64]) s.box(t + side * 1.06, y + 1.1, u + k, 0.05, 2.2, 0.08, DARK, 0.1);
      s.box(t + side * 1.06, y + 2.18, u, 0.05, 0.08, 1.2, DARK, 0.1);
      // the button beside it
      s.box(t + side * 1.06, y + 1.1, u + 0.8, 0.04, 0.2, 0.1, STEEL, 0.5);
      s.box(t + side * 1.085, y + 1.12, u + 0.8, 0.02, 0.05, 0.05, WHITE, 1.5);
    }
  }
  return s.geometry();
}

/** What moves of the lifts of a station: all doors, and the car of the one that is in use. */
export function buildLifts(st: Station, now: { lift: Lift; state: LiftState } | null): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const lift of st.lifts) {
    const { t, u, doors } = lift;
    const mine = now?.lift === lift ? now.state : null;
    doors.forEach((y, i) => {
      for (const side of [1, -1] as const) {
        const open = mine?.open.find((o) => o.door === i && o.side === side)?.share ?? 0;
        // two leaves that slide into the wall: what is behind it is not drawn
        const wide = 0.6 * (1 - open);
        if (wide > 0.01) for (const k of [-1, 1]) s.box(t + side * 1.01, y + 1.07, u + k * (0.6 - wide / 2), 0.04, 2.14, wide, STEEL, k > 0 ? 0.5 : 0.46);
      }
    });
    if (!mine) continue;
    const { y } = mine;
    const wall = (dt: number, dy: number, du: number, w: number, h: number, d: number, colour: Rgb, glow: number, rect?: Rect): void => s.box(t + dt, y + dy, u + du, w, h, d, colour, glow, rect);
    wall(0, 0.006, 0, 1.86, 0.02, 1.86, SLAB, 0.5, PICTURE.slabs);
    wall(0, 2.32, 0, 1.86, 0.04, 1.86, PALE, 0.6);
    for (const k of [-0.35, 0.35]) wall(0, 2.29, k, 1.1, 0.03, 0.16, WHITE, LAMP);
    for (const side of [1, -1] as const) {
      wall(0, 1.16, side * 0.92, 1.86, 2.32, 0.03, STEEL, 0.45);
      wall(0, 0.95, side * 0.87, 1.6, 0.05, 0.04, DARK, 0.2);
      for (const k of [-0.765, 0.765]) wall(side * 0.92, 1.16, k, 0.03, 2.32, 0.33, STEEL, 0.4);
      wall(side * 0.92, 2.23, 0, 0.03, 0.18, 1.2, STEEL, 0.4);
      const open = mine.open.find((o) => o.side === side)?.share ?? 0;
      const wide = 0.6 * (1 - open);
      if (wide > 0.01) for (const k of [-1, 1]) {
        wall(side * 0.93, 1.07, k * (0.6 - wide / 2), 0.02, 2.14, wide, STEEL, 0.42);
        wall(side * 0.917, 1.07, k * (0.606 - wide), 0.01, 2.14, 0.012, DARK, 0.1);
      }
      // above the doors a lamp for every floor: the one he passes is lit
      wall(side * 0.9, 2.22, 0, 0.02, 0.13, 0.2 * doors.length + 0.06, DARK, 0.2);
      const near = doors.reduce((a, d, i) => (Math.abs(d - y) < Math.abs(doors[a]! - y) ? i : a), 0);
      doors.forEach((_, i) => wall(side * 0.885, 2.22, side * 0.2 * (i - (doors.length - 1) / 2), 0.02, 0.07, 0.12, i === near ? YELLOW : SLAB, i === near ? 3 : 0.25));
    }
    // the panel with a button for every floor
    wall(0.45, 1.25, 0.9, 0.22, 0.5, 0.02, DARK, 0.2);
    doors.forEach((_, i) => wall(0.45, 1.1 + i * 0.14, 0.885, 0.06, 0.06, 0.02, WHITE, i === mine.open[0]?.door ? 3 : 1.2));
  }
  return s.geometry();
}

/** A lit window with things on its shelves in the wall of a passage, and a board over it. */
function shop(s: Shape, floor: number, [t0, t1, u, way, sells]: NonNullable<Station['shops']>[number]): void {
  const mid = (t0 + t1) / 2;
  const box = (t: number, y: number, off: number, w: number, h: number, d: number, colour: Rgb, glow: number): void => s.box(t, floor + y, u + way * off, w, h, d, colour, glow);
  box(mid, 1.2, 0.04, t1 - t0, 2.4, 0.08, DARK, 0.1);
  box(mid, 1.2, 0.06, t1 - t0 - 0.3, 1.9, 0.08, WARM, 1.1);
  const n = Math.floor((t1 - t0 - 0.6) / 0.42);
  for (const y of [0.45, 1.0, 1.55]) {
    box(mid, y, 0.12, t1 - t0 - 0.3, 0.03, 0.08, STEEL, 0.6);
    for (let i = 0; i < n; i++) {
      const k = (i * 7 + Math.round(y * 20) + Math.abs(Math.round(t0)) * 3) % 11;
      const [m, h, z] = [t0 + 0.5 + i * 0.42, y + 0.19 + k * 0.024, u + way * 0.17];
      if (k < 9) s.quad([m - way * 0.14, floor + y, z], [m + way * 0.14, floor + y, z], [m + way * 0.14, floor + h, z], [m - way * 0.14, floor + h, z], GOODS[k % GOODS.length]!, 0.75);
    }
  }
  s.quad([mid - way * 1.25, floor + 2.06, u + way * 0.14], [mid + way * 1.25, floor + 2.06, u + way * 0.14], [mid + way * 1.25, floor + 2.5, u + way * 0.14], [mid - way * 1.25, floor + 2.5, u + way * 0.14], WHITE, 1.2, PICTURE.word(sells));
}

/** The end of a stair to a stop the game does not have: a roller shutter over the whole wall, and a board that says so. */
function shutters(s: Shape, st: Station): void {
  const { floor, lid } = st;
  for (const [t0, , u0, u1] of st.foyers as [number, number, number, number][]) {
    const [mid, wide, high] = [(u0 + u1) / 2, u1 - u0, lid - floor];
    s.box(t0 + 0.1, lid - 0.17, mid, 0.2, 0.34, wide, DARK, 0.3);
    const n = Math.floor((high - 0.34) / 0.11);
    for (let i = 0; i < n; i++) s.box(t0 + 0.05, floor + (i + 0.5) * 0.11, mid, i % 2 ? 0.06 : 0.09, 0.11, wide - 0.1, STEEL, i % 2 ? 0.26 : 0.36);
    s.place(t0 + 0.14, floor + 1.55, mid, Math.PI / 2);
    s.box(0, 0, 0, 1.36, 0.4, 0.05, DARK, 0.2);
    for (const side of [1, -1]) s.quad([-0.65 * side, -0.16, 0.03 * side], [0.65 * side, -0.16, 0.03 * side], [0.65 * side, 0.16, 0.03 * side], [-0.65 * side, 0.16, 0.03 * side], WHITE, 0.9, PICTURE.word('Zugang geschlossen'));
    s.place(0, 0, 0);
  }
}

/** Steel posts before the head of a wide stair: no car goes down there (`carStops`), somebody on foot walks between them. */
function posts(s: Shape, st: Station): void {
  for (const f of st.stairs) {
    const wide = f.m1 - f.m0;
    if (!f.street || f.trains || wide < 2.2) continue;
    const v = f.b + Math.sign(f.b - f.a) * 0.35;
    const n = Math.ceil(wide / 1.5) - 1;
    for (let i = 1; i <= n; i++) {
      const m = f.m0 + (wide * i) / (n + 1);
      const [t, u] = f.axis === 't' ? [v, m] : [m, v];
      s.box(t, f.high + 0.35, u, 0.09, 1.1, 0.09, OUT.steel);
      s.box(t, f.high + 0.78, u, 0.1, 0.12, 0.1, OUT.white);
    }
  }
}

/** A board hanging from the ceiling, written on both sides; `along`: which way its face is wide. */
function hang(s: Shape, t: number, lid: number, u: number, along: 't' | 'u', words: string[], wide = 1.3): void {
  const half = wide / 2 - 0.03;
  s.place(t, lid - 0.42, u, along === 'u' ? Math.PI / 2 : 0);
  s.box(0, 0, 0, wide * words.length + 0.06, 0.36, 0.08, DARK, 0.1);
  for (const x of [-0.5, 0.5]) s.box(x * wide * words.length * 0.8, 0.3, 0, 0.03, 0.26, 0.03, STEEL, 0.2);
  for (const side of [1, -1]) words.forEach((w, i) => {
    const x = (i - (words.length - 1) / 2) * wide * side;
    s.quad([x - half * side, -0.155, 0.045 * side], [x + half * side, -0.155, 0.045 * side], [x + half * side, 0.155, 0.045 * side], [x - half * side, 0.155, 0.045 * side], WHITE, 1.2, PICTURE.word(w));
  });
  s.place(0, 0, 0);
}

function stairs(s: Shape, st: Station): void {
  for (const f of st.stairs) {
    const { slab, stone, yellow, steel } = f.street ? STREET : { slab: SLAB, stone: STONE, yellow: YELLOW, steel: STEEL };
    const [rise, run] = [(f.high - f.low) / f.n, (f.b - f.a) / f.n];
    const at = (a: number, y: number, m: number): P3 => (f.axis === 't' ? [a, y, m] : [m, y, a]);
    const [m0, m1] = restOf(f);
    const quad = (p: P3[], g: number | number[], colour: Rgb): void => {
      // seen from above and from the foot
      const [a, b, c] = p as [P3, P3, P3];
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      const back = f.axis === 't' ? n[0]! : n[2]!;
      const flip = Math.abs(n[1]!) > 1e-6 ? n[1]! < 0 : back * Math.sign(run) > 0;
      const q = (flip ? [...p].reverse() : p) as [P3, P3, P3, P3];
      s.quad(...q, colour, g as number);
    };
    for (let i = 0; i < f.n; i++) {
      // half a step lower than the floors: he is carried by the slope through the middle of the steps
      const [y0, y1] = [f.low + Math.max(0, i - 0.5) * rise, f.low + (i + 0.5) * rise];
      const [a0, a1] = [f.a + i * run, f.a + (i + 1) * run];
      const g = f.street ? LIT * (1 - i / f.n) + 0.03 : LIT;
      quad([at(a0, y0, m0), at(a0, y0, m1), at(a0, y1, m1), at(a0, y1, m0)], g * 0.7, stone);
      quad([at(a0, y1, m0), at(a0, y1, m1), at(a1, y1, m1), at(a1, y1, m0)], g, slab);
      quad([at(a0, y1 + 0.004, m0), at(a0, y1 + 0.004, m1), at(a0 + run * 0.16, y1 + 0.004, m1), at(a0 + run * 0.16, y1 + 0.004, m0)], g, yellow);
    }
    // the last half step up to the floor
    quad([at(f.b, f.high - rise / 2, m0), at(f.b, f.high - rise / 2, m1), at(f.b, f.high, m1), at(f.b, f.high, m0)], f.street ? 0.03 : LIT, stone);
    // hand rails on both walls, on wide stairs one in the middle
    const slope = Math.atan2(f.high - f.low, Math.abs(f.b - f.a));
    const rails = [m0 + 0.09, m1 - 0.09, ...(m1 - m0 > 5 ? [(m0 + m1) / 2] : [])];
    const steps = Math.max(2, Math.round(Math.abs(f.b - f.a) / 1.5));
    for (const m of rails) for (let i = 0; i < steps; i++) {
      const [k0, k1] = [i / steps, (i + 1) / steps];
      const p = (k: number, up: number, side: number): P3 => at(f.a + (f.b - f.a) * k, f.low + (f.high - f.low) * k + 0.92 + up, m + side);
      const g = f.street ? 0.3 * (1 - k0) : 0.45;
      const r = 0.025 / Math.cos(slope);
      for (const [x0, y0, x1, y1] of [[-r, r, r, r], [r, r, r, -r], [r, -r, -r, -r], [-r, -r, -r, r]] as const) {
        // both faces: seen from every side
        const q: [P3, P3, P3, P3] = [p(k0, y0, x0), p(k0, y1, x1), p(k1, y1, x1), p(k1, y0, x0)];
        s.quad(...q, steel, g);
        s.quad(q[3], q[2], q[1], q[0], steel, g);
      }
    }
  }
}

/** What stands still of the escalators: balustrades with their hand rails, the plates one steps on. */
function escalators(s: Shape, st: Station): void {
  for (const { stair: f, m0, m1 } of escalatorsOf(st)) {
    const at = (a: number, y: number, m: number): P3 => (f.axis === 't' ? [a, y, m] : [m, y, a]);
    const way = Math.sign(f.b - f.a);
    // foot, slope, head: the rail runs level for a bit at both ends
    const line = [[f.a - way * 0.9, f.low], [f.a, f.low], [f.b, f.high], [f.b + way * 0.9, f.high]] as const;
    const both = (p: [P3, P3, P3, P3], colour: Rgb, g: number, rect?: Rect): void => {
      s.quad(...p, colour, g, rect);
      s.quad(p[1], p[0], p[3], p[2], colour, g, rect);
    };
    for (const [m, out] of [[m0, -1], [m1, 1]] as const) for (let i = 0; i < 3; i++) {
      const [[a0, y0], [a1, y1]] = [line[i]!, line[i + 1]!];
      const n = i === 1 ? 6 : 1;
      for (let k = 0; k < n; k++) {
        const [a, b, y, z] = [a0 + ((a1 - a0) * k) / n, a0 + ((a1 - a0) * (k + 1)) / n, y0 + ((y1 - y0) * k) / n, y0 + ((y1 - y0) * (k + 1)) / n];
        const [u, v] = [m, m + out * 0.16];
        both([at(a, y - 0.1, u), at(b, z - 0.1, u), at(b, z + 0.9, u), at(a, y + 0.9, u)], STEEL, 0.62, PICTURE.steel);
        both([at(a, y - 0.1, v), at(b, z - 0.1, v), at(b, z + 0.9, v), at(a, y + 0.9, v)], STEEL, 0.5, PICTURE.steel);
        // the rail over both
        both([at(a, y + 0.9, u - out * 0.02), at(b, z + 0.9, u - out * 0.02), at(b, z + 0.97, u - out * 0.02), at(a, y + 0.97, u - out * 0.02)], DARK, 0.3);
        both([at(a, y + 0.97, u - out * 0.02), at(b, z + 0.97, u - out * 0.02), at(b, z + 0.97, v), at(a, y + 0.97, v)], DARK, 0.45);
      }
      if (i !== 1) {
        const [a, y] = i ? [a1, y1] : [a0, y0];
        both([at(a, y, m), at(a, y, m + out * 0.16), at(a, y + 0.97, m + out * 0.16), at(a, y + 0.97, m)], DARK, 0.35);
      }
    }
    for (const [a, y, w] of [[f.a, f.low, -way], [f.b, f.high, way]] as const) {
      const [p, q] = [a, a + w * 0.85].sort((v, o) => v - o) as [number, number];
      const c: [P3, P3, P3, P3] = [at(p, y + 0.012, m1), at(q, y + 0.012, m1), at(q, y + 0.012, m0), at(p, y + 0.012, m0)];
      if (f.axis === 't') s.quad(...c, STEEL, 0.55, PICTURE.ribs);
      else s.quad(c[3], c[2], c[1], c[0], STEEL, 0.55, PICTURE.ribs);
    }
  }
}

/** The steps of the escalators of a station, and how each corner moves in the time of one step. */
export function buildSteps(st: Station): { geometry: THREE.BufferGeometry; moves: Float32Array } | null {
  const s = new Shape(PICTURE.white);
  const moves: number[] = [];
  for (const { stair: f, m0, m1, way } of escalatorsOf(st)) {
    const [rise, run] = [(f.high - f.low) / f.n, (f.b - f.a) / f.n];
    const at = (a: number, y: number, m: number): P3 => (f.axis === 't' ? [a, y, m] : [m, y, a]);
    const quad = (p: [P3, P3, P3, P3], colour: Rgb, g: number, rect?: Rect): void => {
      const from = s.points;
      // seen from above and from the foot
      const flip = (f.axis === 't') === run < 0;
      if (flip) s.quad(...p, colour, g, rect);
      else s.quad(p[1], p[0], p[3], p[2], colour, g, rect);
      for (let i = from; i < s.points; i++) moves.push(...at(run * way, rise * way, 0));
    };
    // one more than there is room for: it comes out of the floor as another goes in
    for (let i = way > 0 ? -1 : 0; i < f.n + (way > 0 ? 0 : 1); i++) {
      const [y0, y1] = [f.low + (i - 0.5) * rise - 0.02, f.low + (i + 0.5) * rise - 0.02];
      const [a0, a1] = [f.a + i * run, f.a + (i + 1) * run];
      quad([at(a0, y0, m1), at(a0, y0, m0), at(a0, y1, m0), at(a0, y1, m1)], DARK, 0.35, PICTURE.ribs);
      quad([at(a0, y1, m1), at(a0, y1, m0), at(a1, y1, m0), at(a1, y1, m1)], STEEL, 0.32, PICTURE.ribs);
      quad([at(a0, y1 + 0.004, m1), at(a0, y1 + 0.004, m0), at(a0 + run * 0.1, y1 + 0.004, m0), at(a0 + run * 0.1, y1 + 0.004, m1)], YELLOW, 0.7);
    }
  }
  return s.points ? { geometry: s.geometry(), moves: Float32Array.from(moves) } : null;
}

const ROWS = 3;
/** What the boards of a station say, a list of lines for every track: `U78 Messe Ost  4 min`. */
export function linesOf(st: Station, trains: readonly Departure[]): string[][] {
  const out: string[][] = [];
  for (const l of st.levels) {
    const here = trains.filter((d) => Math.abs(d.y - l.rail) < 1).map((d) => ({ d, at: localOf(st, d.x, d.z) }));
    const all = l.platforms.flatMap((p) => p.tracks.filter((k) => k !== null));
    for (const line of all) out.push(here.filter(({ at: [t, u] }) => all.reduce((a, b) => (Math.abs(trackAt(b, t) - u) < Math.abs(trackAt(a, t) - u) ? b : a)) === line)
      .map(({ d }) => d).sort((a, b) => a.seconds - b.seconds).slice(0, ROWS).map(({ ref, to, seconds }) => {
        const wait = seconds < 30 ? 'jetzt' : `${Math.max(1, Math.round(seconds / 60))} min`;
        return `${ref.padEnd(4)}${to.slice(0, LETTERS - 5 - wait.length).padEnd(LETTERS - 4 - wait.length)}${wait}`;
      }));
  }
  return out;
}
/** Letters in a line of a board. */
const LETTERS = 28;

/** The letters on the boards, and the hands of the clocks. */
export function buildBoards(st: Station, lines: readonly (readonly string[])[], minute: number): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  let track = 0;
  for (const l of st.levels) for (const p of l.platforms) {
    const texts = p.tracks.map((k) => (k ? (lines[track++] ?? []) : null));
    for (const t of boardsOf(st, l, p)) {
      s.place(t, l.lid - BOARD.top - BOARD.high / 2, middle(p), Math.PI / 2);
      for (const side of [1, -1]) {
        const z = (BOARD.deep / 2 + 0.006) * side;
        texts.forEach((text, i) => text?.slice(0, ROWS).forEach((line, r) => {
          const mid = i ? -BOARD.off : BOARD.off;
          const w = (BOARD.half * 2 - 0.08) / LETTERS;
          [...line].forEach((c, q) => {
            if (c === ' ') return;
            const [x, y] = [mid + side * (-BOARD.half + 0.04 + q * w), 0.09 - r * 0.13];
            s.quad([x, y - 0.115, z], [x + side * w, y - 0.115, z], [x + side * w, y, z], [x, y, z], AMBER, 2.2, PICTURE.glyph(c));
          });
        }));
        for (const [angle, long, wide] of [[(minute / 720) * 2 * Math.PI, 0.13, 0.034], [((minute % 60) / 60) * 2 * Math.PI, 0.2, 0.022]] as const) {
          const at = (along: number, off: number): P3 => [side * (Math.sin(angle) * along + Math.cos(angle) * off), Math.cos(angle) * along - Math.sin(angle) * off, 0.09 * side];
          s.quad(at(-0.04, -wide / 2), at(-0.04, wide / 2), at(long, wide / 2), at(long, -wide / 2), DARK);
          s.quad(at(long, -wide / 2), at(long, wide / 2), at(-0.04, wide / 2), at(-0.04, -wide / 2), DARK);
        }
      }
    }
  }
  s.place(0, 0, 0);
  return s.geometry();
}

/** The concrete frame of a mouth with the walls of its ramp, stained by the rain, in the world's frame less its place. */
export function buildMouth(m: (typeof TUBES)['mouths'][number]): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const p of frames(m)) tiled(s, p.map((q): P3 => [q[0] - m.x, q[1], q[2] - m.z]) as [P3, P3, P3, P3], OUT.concrete, 0, part(PICTURE.cast, 0, 0.3, TILE / 8, 0.3 + TILE / 6.4));
  return s.geometry();
}

export function buildCollars(st: Station): THREE.BufferGeometry | null {
  const s = new Shape(PICTURE.white);
  for (const p of collars()) if (Math.hypot(p[0]![0] - st.x, p[0]![2] - st.z) < 150) s.quad(...(p.map((q): P3 => [q[0] - st.x, q[1], q[2] - st.z]) as [P3, P3, P3, P3]), STONE, 0.1);
  return s.points ? s.geometry() : null;
}

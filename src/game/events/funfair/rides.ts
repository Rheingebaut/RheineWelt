// The rides, the beer tent and the arch over the way in: simple shapes one knows from afar, with their lights. What moves is drawn
// round its own axle; index.ts turns it. Frame: u to the right of whoever stands before it, y up, w towards him (plan.ts).
import { plain, wood } from '../../../world/riverside/build';
import type { Paint, Shape, V } from '../../../world/riverside/shape';
import { board, bulb, BULBS, chain, dice } from './booths';
import { ARCH_SIGN, signOf } from './picture';
import { ARCH, CHAINS, SCOOTER, SHIP, TABLES, TENT, TOWER, WHEEL, type Stand } from './plan';

const TAU = 2 * Math.PI;
const WHITE = '#eef0ee';
const RED = '#c8201e';
const GOLD = '#e2b23c';
const on = (r: number, t: number, w: number): V => [Math.sin(t) * r, Math.cos(t) * r, w];

/** Somebody who sits: trunk, head, thighs. Seen from some way off only. */
function rider(m: Shape, x: number, y: number, z: number, i: number, back = 1): void {
  const top = plain(['#b8312a', '#2f5f9e', '#e0a92c', '#3d7a4a', '#f1efe9', '#6a3f7a', '#33343a'][Math.floor(dice(i, 3) * 7)]!);
  m.box(x, y, z, 0.36, 0.52, 0.22, top, 'u');
  m.box(x, y, z + back * 0.2, 0.34, 0.14, 0.36, plain(i % 2 ? '#3f5676' : '#2a2b31'), 'u');
  m.turned(x, z, [[0.05, y + 0.52], [0.1, y + 0.6], [0.1, y + 0.72], [0, y + 0.8]], 6, plain(['#e3b591', '#c98f68', '#8a5a3c'][i % 3]!));
  m.turned(x, z - back * 0.02, [[0.11, y + 0.68], [0.1, y + 0.79], [0, y + 0.83]], 6, plain(['#3a2619', '#c9a25a', '#1d1a19', '#8a8580'][i % 4]!));
}

/** A fence of hoops along a line. */
function fence(m: Shape, a: V, b: V): void {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.8));
  const p = (i: number, y: number): V => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + y, a[2] + ((b[2] - a[2]) * i) / n];
  for (let i = 0; i <= n; i++) m.rod(p(i, 0), p(i, 1.05), 0.03, plain('#c9cdcf'), 4);
  for (const y of [0.55, 1.05]) m.rod(p(0, y), p(n, y), 0.026, plain('#c9cdcf'), 4);
}

// ---------------------------------------------------------------- the big wheel

/** What stands: platform, legs, axle, name, pay box. */
export function wheelStand(m: Shape, q: Stand): void {
  const w = -WHEEL.back;
  m.block(-12.5, 12.5, w - 5, w + 5, [-0.5, -0.5], [0.55, 0.55], plain('#31456e'), 'u', 0, wood('#a07c55'));
  for (const e of [-1, 1]) {
    const hub: V = [0, WHEEL.axle, w + e * 1.9];
    for (const u of [-1, 1]) {
      m.rod([u * 11.3, 0.5, w + e * 4.3], hub, 0.34, plain(WHITE), 8);
      m.rod([u * 11.3, 0.5, w + e * 4.3], [u * 11.3, 0.5, w - e * 0.1], 0.14, plain(WHITE), 5);
    }
    // ties between the legs, and a line of light up each of them
    for (const k of [0.3, 0.6]) m.rod([-11.3 * (1 - k), 0.5 + (WHEEL.axle - 0.5) * k, w + e * (4.3 - 2.4 * k)], [11.3 * (1 - k), 0.5 + (WHEEL.axle - 0.5) * k, w + e * (4.3 - 2.4 * k)], 0.13, plain(WHITE), 6);
    for (const u of [-1, 1]) chain(m, [u * 11.3, 1.2, w + e * 4.7], [u * 0.3, WHEEL.axle - 0.6, w + e * 2.3], 0.9, 0.08);
  }
  m.rod([0, WHEEL.axle, w - 2.4], [0, WHEEL.axle, w + 2.4], 0.6, plain(GOLD), 14);
  // steps up to the gondolas, and where one waits
  m.block(-2, 2, w + 5, w + 6.2, [-0.3, -0.3], [0.28, 0.28], wood('#a07c55'));
  fence(m, [-12.3, 0.55, w + 4.9], [-2.2, 0.55, w + 4.9]);
  fence(m, [2.2, 0.55, w + 4.9], [12.3, 0.55, w + 4.9]);
  for (const u of [-1, 1]) m.rod([u * 4.4, 0, 0], [u * 4.4, 3.4, 0], 0.11, plain(WHITE), 8), chain(m, [u * 4.4, 0.4, 0.14], [u * 4.4, 3.3, 0.14], 0.4);
  board(m, 0, 3.45, 0.06, 9.2, 1.5, signOf(q.id));
  // the pay box
  m.block(5.5, 9, -2.2, 0, [-0.4, -0.4], [2.6, 2.6], plain('#c8201e'), 'u');
  m.quad([5.9, 1.05, 0.01], [8.6, 1.05, 0.01], [8.6, 2.1, 0.01], [5.9, 2.1, 0.01], plain('#ffe9b8'), 1.2);
  m.block(5.3, 9.2, -2.4, 0.5, [2.6, 2.6], [2.78, 2.78], plain(GOLD), '');
  chain(m, [5.3, 2.68, 0.55], [9.2, 2.68, 0.55]);
}

/** Its two rims, before and behind the gondolas. */
const RIM = 1.5;
/** What turns, round the axle: two rims with spokes and lights. */
export function wheelRim(m: Shape): void {
  const n = WHEEL.cars;
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
    // half a step beside the gondolas: no spoke stands before a guest
    const [a, b] = [((i - 0.5) / n) * TAU, ((i + 0.5) / n) * TAU];
    const w = e * RIM;
    m.rod(on(WHEEL.r, a, w), on(WHEEL.r, b, w), 0.09, plain(WHITE), 5);
    m.rod(on(WHEEL.r * 0.62, a, w * 0.95), on(WHEEL.r * 0.62, b, w * 0.95), 0.08, plain(WHITE), 4);
    m.rod(on(0.5, a, e * 1.5), on(WHEEL.r, a, w), 0.055, plain('#dfe3e4'), 4);
    // the spokes shine in turn, and the rim between them
    const c = plain(BULBS[(i % 4) * 2 + 1]!);
    m.rod(on(WHEEL.r * 0.18, a, w * 1.1 + e * 0.1), on(WHEEL.r * 0.96, a, w + e * 0.1), 0.05, c, 3, 3.4);
    m.rod(on(WHEEL.r, a, w + e * 0.17), on(WHEEL.r, b, w + e * 0.17), 0.05, plain(i % 2 ? '#fff0c8' : '#ff5a3c'), 3, 3.4);
  }
  for (let i = 0; i < n; i++) m.rod(on(WHEEL.r, (i / n) * TAU, -RIM), on(WHEEL.r, (i / n) * TAU, RIM), 0.07, plain('#9aa0a4'), 5);
  // a star round the axle on both sides
  for (const e of [-1, 1]) for (let i = 0; i < 16; i++) {
    const [a, b, w] = [(i / 16) * TAU, ((i + 1) / 16) * TAU, e * 1.75];
    m.tri([0, 0, w + e * 0.1], on(i % 2 ? 1.5 : 3.4, a, w), on(i % 2 ? 3.4 : 1.5, b, w), plain(i % 4 < 2 ? '#ffc21f' : '#ff3b2e'), 1.8);
  }
}
/** Where a guest's eyes are in his gondola, below its axle; and its floor. */
export const SEAT = { eye: -1.28, floor: -2.45 };
/** A gondola under its axle: a round tub with a rail and a roof. */
export function gondola(m: Shape, colour: string): void {
  const c = plain(colour);
  m.turned(0, 0, [[0.35, -2.75], [0.95, -2.55], [1.15, -1.95]], 14, c);
  m.turned(0, 0, [[0, SEAT.floor], [1, SEAT.floor]], 12, plain('#6c5a48'));
  m.turned(0, 0, [[1.13, -1.95], [1.2, -1.92], [1.13, -1.88]], 14, plain(WHITE), 0.5);
  for (let i = 0; i < 4; i++) m.rod([Math.sin(i * 1.571 + 0.785) * 1.12, -1.95, Math.cos(i * 1.571 + 0.785) * 1.12], [Math.sin(i * 1.571 + 0.785) * 1.05, -0.5, Math.cos(i * 1.571 + 0.785) * 1.05], 0.025, plain(WHITE), 4);
  m.turned(0, 0, [[1.3, -0.56], [1.25, -0.48], [0.4, -0.12], [0, -0.05]], 14, (_, side) => (side % 2 ? c : plain('#f6f1e4')), 0.12);
  m.turned(0, 0, [[0, -0.53], [1.28, -0.57]], 14, plain('#ffe9b8'), 0.5);
}
export const GONDOLAS = ['#c8201e', '#f0b71d', '#2460b0'] as const;

// ---------------------------------------------------------------- the others

/** Mast, platform and fence of the chain carousel. */
export function chainsStand(m: Shape, q: Stand): void {
  const w = -CHAINS.back;
  m.turned(0, w, [[7.6, -0.5], [7.6, 0.4], [0, 0.4]], 26, plain('#7d2f6e'), 0, true);
  m.turned(0, w, [[1.3, 0.4], [1.1, 2.6], [0.7, 3], [0.7, 8.4]], 14, (_, side) => plain(side % 2 ? RED : '#f6f1e4'), 0.35);
  const c = (i: number): V => [Math.sin((i / 20) * TAU) * CHAINS.fence, 0, w + Math.cos((i / 20) * TAU) * CHAINS.fence];
  for (let i = 1; i < 19; i++) fence(m, c(i), c(i + 1));
  for (const u of [-1, 1]) m.rod([u * 3.4, 0, 0], [u * 3.4, 3.2, 0], 0.09, plain(WHITE), 7);
  board(m, 0, 3.2, 0.06, 7.2, 1.15, signOf(q.id));
}
/** Height of its turning crown, and how far its seats fly out at full speed. */
const CROWN = 8.6;
export const CHAIN_LOW = 0.9;
/** What turns: crown with its painted ring and bulbs. Origin on the ground under the mast. */
export function chainsCrown(m: Shape): void {
  m.turned(0, 0, [[5.6, CROWN], [6.2, CROWN - 0.1], [6.3, CROWN + 1], [5.9, CROWN + 1.05], [2.2, CROWN + 2.6], [0.9, CROWN + 3.1], [0, CROWN + 4.3]], 24, (ring, side) => plain(ring === 1 ? (side % 2 ? '#f0b71d' : '#f6f1e4') : side % 2 ? RED : '#f6f1e4'), 0.4);
  m.turned(0, 0, [[0.6, CROWN - 0.1], [5.9, CROWN - 0.02]], 24, plain('#ffe2a0'), 0.9);
  for (let i = 0; i < 48; i++) for (const y of [0, 0.9]) bulb(m, Math.sin((i / 48) * TAU) * 6.34, CROWN + y, Math.cos((i / 48) * TAU) * 6.34, i, 0.06);
}
/** One seat on its chains, hanging from its own origin at the crown. */
export function chainSeat(m: Shape, i: number): void {
  const long = CROWN - CHAIN_LOW - 0.5;
  for (const x of [-0.24, 0.24]) m.rod([x, 0, 0], [x, -long + 0.45, 0], 0.014, plain('#c9cdcf'), 3);
  m.box(0, -long - 0.03, 0, 0.5, 0.05, 0.44, plain(['#c8201e', '#2460b0', '#f0b71d'][i % 3]!), '');
  if (i % 4 !== 3) rider(m, 0, -long + 0.02, 0, i);
}
export const SEATS = { many: 20, r: 5.5, y: CROWN - 0.05 };

/** The frame of the swinging ship. */
export function shipStand(m: Shape, q: Stand): void {
  const w = -SHIP.back;
  m.block(-8.5, 8.5, w - 3, w + 3, [-0.5, -0.5], [0.45, 0.45], plain('#1f4f5e'), 'u', 0, wood('#8c6a48'));
  for (const e of [-1, 1]) {
    for (const u of [-1, 1]) m.rod([u * 5.2, 0.4, w + e * 2.5], [0, SHIP.axle + 0.2, w + e * 2.1], 0.24, plain(GOLD), 7), chain(m, [u * 5.2, 0.9, w + e * 2.85], [u * 0.2, SHIP.axle, w + e * 2.45], 0.6, 0.06);
  }
  m.rod([0, SHIP.axle, w - 2.4], [0, SHIP.axle, w + 2.4], 0.28, plain('#8d9294'), 10);
  fence(m, [-8.4, 0.45, w + 2.9], [-1.5, 0.45, w + 2.9]);
  fence(m, [1.5, 0.45, w + 2.9], [8.4, 0.45, w + 2.9]);
  for (const u of [-1, 1]) m.rod([u * 4.1, 0, -0.9], [u * 4.1, 3.3, -0.9], 0.09, plain(WHITE), 7);
  board(m, 0, 3.3, -0.84, 8.4, 1.35, signOf(q.id));
}
/** The ship under its axle. */
export function ship(m: Shape): void {
  const n = 12;
  const keel = (i: number): { u: number; low: number; high: number; half: number } => {
    const k = (i / n) * 2 - 1;
    return { u: k * 6, low: -7.9 + 1.9 * Math.abs(k) ** 2.4, high: -6.6 + 2 * Math.abs(k) ** 2.2, half: 1.45 * (1 - 0.75 * Math.abs(k) ** 3) };
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [keel(i), keel(i + 1)];
    for (const e of [-1, 1]) {
      const side = (o: typeof a, y: number, k: number): V => [o.u, y, e * o.half * k];
      const face = (p: V, q: V, r: V, s: V, c: Paint, glow = 0): void => (e > 0 ? m.quad(p, q, r, s, c, glow) : m.quad(q, p, s, r, c, glow));
      const mid = (o: typeof a): number => o.low + (o.high - o.low) * 0.6;
      face(side(a, a.low, 0.25), side(b, b.low, 0.25), side(b, mid(b), 0.95), side(a, mid(a), 0.95), wood('#7a3a22'));
      face(side(a, mid(a), 0.95), side(b, mid(b), 0.95), side(b, b.high, 1), side(a, a.high, 1), plain(i % 2 ? '#f0b71d' : RED), 0.3);
      bulb(m, b.u, b.high + 0.08, e * b.half, i, 0.06);
    }
    m.quad([a.u, a.low + 0.3, a.half * 0.8], [b.u, b.low + 0.3, b.half * 0.8], [b.u, b.low + 0.3, -b.half * 0.8], [a.u, a.low + 0.3, -a.half * 0.8], wood('#8c6a48'));
    if (i > 0 && i < n - 1) for (const z of [-0.65, 0, 0.65]) if (dice(i, z * 10 + 9) > 0.25) rider(m, (a.u + b.u) / 2, Math.max(a.low, b.low) + 0.7, z * (1 - 0.3 * Math.abs(a.u / 6)), i * 3 + Math.round(z * 2));
  }
  // a dragon's head at either end, as far as one sees it from the lane
  for (const e of [-1, 1]) m.rod([e * 6, -4.9, 0], [e * 6.6, -3.2, 0], 0.26, plain(GOLD), 7), m.rod([e * 6.5, -3.3, 0], [e * 7.3, -3.1, 0], 0.22, plain(GOLD), 6);
  for (const e of [-1, 1]) for (const u of [-1, 1]) m.rod([0, 0, e * 1.7], [u * 3.6, -6, e * 1.35], 0.12, plain(WHITE), 6);
  m.rod([0, 0, -1.9], [0, 0, 1.9], 0.4, plain(RED), 10);
}

/** The tower of the falling seats. */
export function towerStand(m: Shape, q: Stand): void {
  const w = -TOWER.back;
  const half = 0.75;
  m.block(-3.2, 3.2, w - 3.2, w + 3.2, [-0.5, -0.5], [0.6, 0.6], plain('#2a2f55'), 'u');
  const levels = 15;
  const corner = (k: number, y: number): V => [[-half, half, half, -half][k % 4]!, y, w + [half, half, -half, -half][k % 4]!];
  for (let k = 0; k < 4; k++) {
    m.rod(corner(k, 0.5), corner(k, TOWER.high), 0.13, plain(WHITE), 5);
    for (let i = 0; i < levels; i++) {
      const [a, b] = [0.6 + (i * (TOWER.high - 0.6)) / levels, 0.6 + ((i + 1) * (TOWER.high - 0.6)) / levels];
      m.rod(corner(k, a), corner(k + 1, b), 0.05, plain('#d5dadd'), 3);
      m.rod(corner(k, b), corner(k + 1, b), 0.05, plain('#d5dadd'), 3);
    }
    // a strip of light down each corner
    const [x, , z] = corner(k, 0);
    for (let i = 0; i < 12; i++) m.rod([x * 1.25, 4 + i * 2.8, w + (z - w) * 1.25], [x * 1.25, 6 + i * 2.8, w + (z - w) * 1.25], 0.07, plain(i % 3 === 0 ? '#3f8dff' : i % 3 === 1 ? '#fff0c8' : '#ff3b2e'), 4, 4);
  }
  m.turned(0, w, [[1.1, TOWER.high], [1.9, TOWER.high + 0.5], [1.9, TOWER.high + 1.3], [0, TOWER.high + 2.6]], 12, plain('#f0b71d'), 1.2);
  m.rod([0, TOWER.high + 2.5, w], [0, TOWER.high + 5, w], 0.05, plain(WHITE), 5);
  bulb(m, 0, TOWER.high + 5, w, 1, 0.16);
  for (const [a, b] of [[[-4.4, -4.4], [-4.4, 4.4]], [[4.4, -4.4], [4.4, 4.4]], [[-4.4, -4.4], [4.4, -4.4]], [[-4.4, 4.4], [-1.2, 4.4]], [[1.2, 4.4], [4.4, 4.4]]] as const) fence(m, [a[0], 0, w + a[1]], [b[0], 0, w + b[1]]);
  for (const u of [-1, 1]) m.rod([u * 3.1, 0, w + 4.6], [u * 3.1, 3, w + 4.6], 0.09, plain(WHITE), 7);
  board(m, 0, 3, w + 4.66, 6.4, 1.05, signOf(q.id));
}
/** The ring of seats; its origin is its height. */
export function lift(m: Shape): void {
  m.turned(0, 0, [[1.2, -0.3], [1.55, -0.3], [1.55, 1.5], [1.2, 1.5], [1.2, -0.3]], 16, (_, side) => plain(side % 2 ? '#f0b71d' : RED), 0.5);
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * TAU;
    const held = m.warp;
    m.warp = ([u, y, w]) => held([u * Math.cos(t) + w * Math.sin(t), y, -u * Math.sin(t) + w * Math.cos(t)]);
    m.box(0, 0, 1.9, 0.5, 0.1, 0.5, plain('#26282c'), '');
    m.box(0, 0.1, 1.68, 0.5, 0.95, 0.1, plain('#26282c'), 'u');
    if (i % 5 !== 2) rider(m, 0, 0.1, 1.9, i + 40);
    bulb(m, 0, 1.55, 1.6, i, 0.08);
    m.warp = held;
  }
}

/** The bumper cars under their roof. */
export function scooter(m: Shape, q: Stand): void {
  const { half: h, deep: d } = SCOOTER;
  m.block(-h, h, -d, 0, [-0.5, -0.5], [0.45, 0.45], plain('#7d1f2a'), 'u', 0, plain('#55595e'));
  m.quad([-h + 1, 0.46, -1], [h - 1, 0.46, -1], [h - 1, 0.46, -d + 1], [-h + 1, 0.46, -d + 1], plain('#6a7078'), 0.35);
  for (const u of [-h + 0.3, -h / 2, 0, h / 2, h - 0.3]) for (const w of [-0.3, -d + 0.3]) m.rod([u, 0.4, w], [u, 4.3, w], 0.12, plain(WHITE), 7), w > -1 && chain(m, [u, 0.8, w + 0.16], [u, 4.2, w + 0.16], 0.45);
  m.block(-h - 0.3, h + 0.3, -d - 0.3, 0.3, [4.3, 4.3], [4.5, 4.5], plain('#3a3f46'), 'u');
  m.quad([-h, 4.29, 0], [-h, 4.29, -d], [h, 4.29, -d], [h, 4.29, 0], plain('#c9ced3'), 0.5);
  // a painted front with arches over the roof
  for (let k = 0; k < 12; k++) {
    const [a, b] = [-h + k * 2, -h + (k + 1) * 2];
    m.quad([a, 4.3, 0.32], [b, 4.3, 0.32], [b, 5, 0.32], [a, 5, 0.32], plain(k % 2 ? '#f0b71d' : '#c8201e'), 0.55);
    for (let i = 0; i < 6; i++) {
      const p = (j: number): V => [a + 1 - Math.cos((j / 6) * Math.PI), 5 + 0.7 * Math.sin((j / 6) * Math.PI), 0.32];
      m.tri([a + 1, 5, 0.32], p(i + 1), p(i), plain(k % 2 ? '#c8201e' : '#f0b71d'), 0.55);
    }
    bulb(m, a + 1, 5.78, 0.34, k, 0.07);
  }
  for (const y of [4.32, 5]) chain(m, [-h, y, 0.38], [h, y, 0.38], 0.5, 0.05);
  board(m, 0, 5.75, 0.3, 9, 1.45, signOf(q.id));
  for (let i = 0; i < 10; i++) {
    const [u, w, t] = [-9 + (i % 5) * 4.3 + dice(i, 1) * 1.6, -3.4 - Math.floor(i / 5) * 5 - dice(i, 2) * 2, dice(i, 3) * TAU];
    const held = m.warp;
    m.warp = ([x, y, z]) => held([u + x * Math.cos(t) + z * Math.sin(t), y, w - x * Math.sin(t) + z * Math.cos(t)]);
    const c = plain(['#d8232a', '#2460b0', '#f0b71d', '#2f8f46', '#8a2a86'][i % 5]!);
    m.turned(0, 0, [[0.95, 0.5], [1, 0.62], [0.95, 0.74]], 12, plain('#1d1e20'));
    m.block(-0.55, 0.55, -0.85, 0.85, [0.6, 0.6], [1, 1], c, 'u', 0.1);
    m.block(-0.5, 0.5, 0.35, 0.85, [1, 1], [1.12, 1.12], c, 'u', 0.1);
    m.rod([0, 0.8, -0.8], [0, 4.28, -0.8], 0.02, plain('#9aa0a4'), 4);
    if (i % 4 !== 1) rider(m, 0, 0.72, -0.3, i + 70);
    m.warp = held;
  }
}

/** The beer tent: canvas, open to the lane, tables inside. */
export function tent(m: Shape, q: Stand): void {
  const { half: h, deep: d, eaves, ridge } = TENT;
  const [white, blue] = [plain('#f6f2e6'), plain('#2a62a8')];
  const n = 13;
  const mid = -d / 2;
  for (let k = 0; k < n; k++) {
    const [a, b] = [-h + (2 * h * k) / n, -h + (2 * h * (k + 1)) / n];
    const c = k % 2 ? blue : white;
    m.quad([a, eaves, 0.3], [b, eaves, 0.3], [b, ridge, mid], [a, ridge, mid], c, 0.28);
    m.quad([b, eaves, -d - 0.3], [a, eaves, -d - 0.3], [a, ridge, mid], [b, ridge, mid], c, 0.28);
    m.quad([b, -0.3, -d], [a, -0.3, -d], [a, eaves, -d], [b, eaves, -d], white, 0.3);
    // scallops along the front
    for (let i = 0; i < 2; i++) {
      const [x0, x1] = [a + ((b - a) * i) / 2, a + ((b - a) * (i + 1)) / 2];
      m.tri([x0, eaves, 0.31], [(x0 + x1) / 2, eaves - 0.42, 0.31], [x1, eaves, 0.31], i % 2 ? white : blue, 0.4);
    }
  }
  for (const e of [-1, 1]) {
    m.quad([e * h, -0.3, 0.2], [e * h, -0.3, -d], [e * h, eaves, -d], [e * h, eaves, 0.2], white, 0.3);
    m.tri([e * h, eaves, 0.2], [e * h, eaves, -d], [e * h, ridge, mid], white, 0.35);
  }
  for (let k = 0; k <= 4; k++) m.rod([-h + (k * h) / 2, 0, 0.15], [-h + (k * h) / 2, eaves, 0.15], 0.07, plain('#d9dcd6'), 6);
  chain(m, [-h, eaves + 0.08, 0.4], [h, eaves + 0.08, 0.4], 0.5, 0.05);
  for (const u of [-9.6, -4.8, 0, 4.8, 9.6]) chain(m, [u, eaves + 0.5, -0.8], [u, eaves + 0.5, -d + 0.8], 0.8, 0.06, 0.4);
  for (const u of [-h, 0, h]) m.rod([u, ridge, mid], [u, ridge + 2, mid], 0.04, plain(WHITE), 5), m.quad([u, ridge + 1.2, mid], [u + 1.3, ridge + 1.1, mid], [u + 1.3, ridge + 1.8, mid], [u, ridge + 2, mid], plain(u ? RED : '#2a62a8'), 0.1);
  board(m, 0, eaves + 0.55, 0.62, 9, 1.45, signOf(q.id));
  for (const u of [-3.8, 3.8]) m.rod([u, 0, 0.5], [u, eaves + 0.6, 0.5], 0.08, plain(WHITE), 6);
  // the bar at the back
  m.block(-h + 1, h - 1, -d + 0.6, -d + 1.4, [0, 0], [1.1, 1.1], wood('#7a4a2a'), 'u', 0.3, wood('#c79a66'));
  for (let i = 0; i < 24; i++) m.turned(-h + 1.8 + i * 0.94, -d + 1.1, [[0.04, 1.1], [0.045, 1.28], [0, 1.28]], 6, plain('#c8812a'), 0.35);
}
/** Tables with benches and glasses in the tent: seen from near only. */
export function tables(m: Shape): void {
  TABLES.forEach(([u, w], i) => {
    m.box(u, 0.72, w, 1.9, 0.05, 0.6, wood('#c89a5e'), '');
    for (const e of [-1, 1]) m.box(u, 0.42, w + e * 0.66, 1.9, 0.045, 0.26, wood('#b98a50'), ''), m.box(u + e * 0.75, 0, w, 0.05, 0.72, 0.5, plain('#2f6b45'), 'u');
    for (const a of [-0.75, 0.75]) for (const e of [-1, 1]) m.box(u + a, 0, w + e * 0.66, 0.05, 0.42, 0.2, plain('#2f6b45'), 'u');
    for (let k = 0; k < 5; k++) m.turned(u - 0.75 + k * 0.36, w + (k % 2 ? 0.16 : -0.16), [[0.03, 0.77], [0.036, 0.77 + 0.16], [0, 0.93]], 6, plain((i + k) % 3 ? '#c8812a' : '#f2e6c0'), 0.3);
  });
}

/** The arch over the way in; frame: across the lane, looking along it from outside. */
export function arch(m: Shape): void {
  const { half: h, high } = ARCH;
  for (const e of [-1, 1]) {
    m.block(e * h - 0.3, e * h + 0.3, -0.3, 0.3, [-0.5, -0.5], [high, high], plain('#c8201e'), 'u', 0.1);
    for (const w of [-0.36, 0.36]) chain(m, [e * h, 0.5, w], [e * h, high - 0.1, w], 0.4, 0.055);
    m.turned(e * h, 0, [[0.5, high], [0.6, high + 0.3], [0.3, high + 0.9], [0, high + 1.5]], 10, plain('#f0b71d'), 0.9);
  }
  board(m, 0, high - 0.35, 0.2, 2 * h - 0.7, 1.45, ARCH_SIGN, true);
  for (const e of [0, 1]) chain(m, [-h + 0.5, high - 0.4 + e * 1.55, 0.04], [h - 0.5, high - 0.4 + e * 1.55, 0.04], 0.42, 0.05);
}

/** Bulbs over the lane from booth to booth, high enough for a van. */
export function garlands(m: Shape, mast: (s: number, t: number) => V, from: number, to: number): void {
  for (let s = from; s <= to; s += 15) chain(m, mast(s, -6.4), mast(s + 4, 6.4), 0.5, 0.05, 0.45);
}

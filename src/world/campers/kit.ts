// The bodies of the camp sites: caravans with their porches, gardens, both open and shut for the winter, a plain version of each for
// the distance; lamps, board, flags, kiosk and wash house. All of it in the one material of the river wall (../riverside/look.ts).
// Frame of a pitch: x along its front edge, y up, z away from the lane. No brand, no make: the caravans are nobody's.
import { leaf, plain, wood } from '../riverside/build';
import { layer } from '../riverside/look';
import type { Paint, Shape, V } from '../riverside/shape';
import { bicycle } from '../riverside/details';
import { PART } from './picture';
import { CARAVAN, dice, FENCE, GARDEN, GATE, PORCH, PORCHES, SEAT, SLAB, WIDE } from './rules';

const WHITE: Paint['colour'] = [1, 1, 1];
const CAMP: Paint = { layer: layer('camp'), size: 1, colour: WHITE };
const SLABS: Paint = { layer: layer('ashlar'), size: 1.9, colour: [1.45, 1.36, 1.24] };
const GRAVEL: Paint = { layer: layer('asphalt'), size: 2.2, colour: [1.35, 1.22, 1] };
const STEEL = plain('#a9b0b2');
const DARK = plain('#24272a');
const TYRE = plain('#1b1c1e');
const HEDGE = leaf('#4f7a3a');
const HEDGE_TOP = leaf('#6b9a4c');

/** Shade of a caravan, its stripes from above to below, and whether a roof on posts stands over it. */
const VANS = [
  { body: '#f0eee6', stripes: ['#a8522a', '#d98f3a'], roof: false, dish: true },
  { body: '#ece7d6', stripes: ['#6d4a2c'], roof: true, dish: false },
  { body: '#f2f1ec', stripes: ['#2b5a96', '#7fa9cf'], roof: false, dish: true },
  { body: '#e9e4d2', stripes: ['#8a2f2a'], roof: false, dish: false },
  { body: '#f1f0ea', stripes: ['#4d7f58', '#a9c29a'], roof: true, dish: true },
  { body: '#e6e2d6', stripes: ['#c7852c', '#7a4a24'], roof: false, dish: false },
] as const;

/** A window in a wall that looks along ±z. */
function pane(m: Shape, x: number, y: number, z: number, w: number, h: number, part: readonly number[], glow: number, out: 1 | -1): void {
  const e = out * 0.012;
  const [a, b] = out > 0 ? [x - w / 2, x + w / 2] : [x + w / 2, x - w / 2];
  m.quad([a, y, z + e], [b, y, z + e], [b, y + h, z + e], [a, y + h, z + e], CAMP, glow, part);
}

/** Long side of a caravan, from the front below round: the ends lean, the roof is a little bowed. */
const outline = (l: number): readonly (readonly [number, number])[] => [[-l + 0.06, 0.42], [-l - 0.04, 0.95], [-l + 0.02, 1.35], [-l + 0.34, 2.2], [-l + 0.62, 2.42], [-l * 0.4, 2.5], [l * 0.4, 2.5], [l - 0.5, 2.42], [l - 0.24, 2.2], [l, 1.35], [l + 0.03, 0.95], [l - 0.04, 0.42]];

function caravan(m: Shape, n: number, open: boolean): void {
  const v = VANS[n]!;
  const { x: cx, z: cz, hx, hz } = CARAVAN;
  const l = hx - 0.25 - (n % 3) * 0.12;
  const paint = plain(v.body);
  const line = outline(l);
  for (const e of [-1, 1]) for (let i = 1; i + 1 < line.length; i++) {
    const at = (k: number): V => [cx + line[k]![0], line[k]![1], cz + e * hz];
    m.tri(at(0), at(i), at(i + 1), paint);
  }
  for (let i = 0; i < line.length; i++) {
    const [a, b] = [line[i]!, line[(i + 1) % line.length]!];
    m.quad([cx + a[0], a[1], cz - hz], [cx + b[0], b[1], cz - hz], [cx + b[0], b[1], cz + hz], [cx + a[0], a[1], cz + hz], i > 2 && i < 8 ? plain('#d9d8d0') : paint);
  }
  // stripes round the body
  v.stripes.forEach((c, k) => {
    const y = 1.02 - k * 0.12;
    for (const e of [-1, 1]) m.quad([cx - l, y, cz + e * (hz + 0.006)], [cx + l, y, cz + e * (hz + 0.006)], [cx + l, y + 0.08, cz + e * (hz + 0.006)], [cx - l, y + 0.08, cz + e * (hz + 0.006)], plain(c));
  });
  // windows: two long ones to the back, one beside the door; the end window
  const glow = open ? 1.5 : 0;
  for (const u of [-1.35, 0.9]) pane(m, cx + u, 1.32, cz + hz, 1.25, 0.6, PART.curtains, glow, 1);
  pane(m, cx + 1.55, 1.32, cz - hz, 0.95, 0.6, PART.curtains, glow, -1);
  const [p, q] = [line[2]!, line[3]!];
  const lean = (t: number): [number, number] => [cx + p[0] + (q[0] - p[0]) * t - 0.012, p[1] + (q[1] - p[1]) * t];
  const [[x0, y0], [x1, y1]] = [lean(0.05), lean(0.75)];
  m.quad([x0, y0, cz - hz * 0.75], [x0, y0, cz + hz * 0.75], [x1, y1, cz + hz * 0.75], [x1, y1, cz - hz * 0.75], CAMP, glow, PART.curtains);
  // wheel, boards round the foot, steadies, drawbar with the box for the gas
  m.rod([cx + 0.2, 0.31, cz - hz - 0.01], [cx + 0.2, 0.31, cz - hz + 0.16], 0.31, TYRE, 12), m.rod([cx + 0.2, 0.31, cz + hz - 0.16], [cx + 0.2, 0.31, cz + hz + 0.01], 0.31, TYRE, 12);
  if (n % 2) m.quad([cx - l + 0.1, 0.02, cz + hz - 0.05], [cx + l - 0.1, 0.02, cz + hz - 0.05], [cx + l - 0.1, 0.45, cz + hz - 0.05], [cx - l + 0.1, 0.45, cz + hz - 0.05], wood('#8a7358'));
  for (const e of [-1, 1]) for (const w of [-0.8, 0.8]) m.rod([cx + e * (l - 0.35), 0, cz + w], [cx + e * (l - 0.35), 0.45, cz + w], 0.025, STEEL, 4);
  m.rod([cx - l, 0.42, cz - 0.4], [cx - l - 0.85, 0.42, cz], 0.035, STEEL, 4), m.rod([cx - l, 0.42, cz + 0.4], [cx - l - 0.85, 0.42, cz], 0.035, STEEL, 4), m.rod([cx - l - 0.8, 0, cz], [cx - l - 0.8, 0.6, cz], 0.03, STEEL, 5);
  m.box(cx - l - 0.28, 0.46, cz, 0.42, 0.42, 1.0, paint);
  // hatch, chimney, aerial or dish
  m.box(cx - 0.4, 2.49, cz, 0.5, 0.09, 0.5, plain('#c6cbc8')), m.turned(cx + 1.2, cz + 0.6, [[0.05, 2.45], [0.05, 2.72], [0.08, 2.73], [0, 2.8]], 6, STEEL);
  if (v.dish) {
    const [x, z] = [cx + l + 0.45, cz + 0.55];
    m.rod([x, 0, z], [x, 2.35, z], 0.022, STEEL, 5);
    // the bowl looks south and up, to its satellite; every pitch turns otherwise, nobody measures
    for (let k = 0; k < 10; k++) {
      const at = (i: number, r: number, d: number): V => [x + Math.cos((i / 10) * 2 * Math.PI) * r, 2.45 + Math.sin((i / 10) * 2 * Math.PI) * r * 0.9 - d * 0.4, z + 0.1 + d];
      m.quad(at(k, 0.36, 0.12), at(k + 1, 0.36, 0.12), at(k + 1, 0.12, 0.02), at(k, 0.12, 0.02), plain('#dcdfdc')), m.tri(at(k, 0.12, 0.02), at(k + 1, 0.12, 0.02), at(0, 0, 0), plain('#dcdfdc'));
    }
    m.rod([x, 2.12, z + 0.14], [x, 2.42, z + 0.5], 0.012, STEEL, 4), m.box(x, 2.4, z + 0.5, 0.07, 0.07, 0.09, DARK, '');
  } else {
    m.rod([cx + 1.6, 2.45, cz - 0.5], [cx + 1.6, 3.5, cz - 0.5], 0.016, STEEL, 4);
    for (let k = 0; k < 5; k++) m.rod([cx + 1.28 + k * 0.16, 3.42, cz - 0.72 + k * 0.03], [cx + 1.28 + k * 0.16, 3.42, cz - 0.28 - k * 0.03], 0.007, STEEL, 3);
    m.rod([cx + 1.25, 3.42, cz - 0.5], [cx + 1.95, 3.42, cz - 0.5], 0.01, STEEL, 3);
  }
  if (v.roof) {
    // sheets on posts against leaves and snow
    for (const x of [cx - l - 0.05, cx + l + 0.05]) for (const z of [cz - hz - 0.12, cz + hz + 0.12]) m.rod([x, 0, z], [x, z < cz ? 2.95 : 2.7, z], 0.035, wood('#7d6a52'), 4);
    for (let k = 0; k < 12; k++) {
      const [a, b] = [cx - l - 0.3 + (k * (2 * l + 0.6)) / 12, cx - l - 0.3 + ((k + 1) * (2 * l + 0.6)) / 12];
      const y = (k % 2) * 0.03;
      m.quad([a, 2.95 + y, cz - hz - 0.3], [b, 2.98 - y, cz - hz - 0.3], [b, 2.7 - y, cz + hz + 0.3], [a, 2.67 + y, cz + hz + 0.3], plain(k % 2 ? '#b9bdb8' : '#c9ccc5'));
    }
  }
}

function porch(m: Shape, n: number, open: boolean): void {
  const { x0, x1, kind, cloth } = PORCHES[n]!;
  const { z0, z1 } = PORCH;
  const [hi, lo] = [2.42, 2.02];
  const mid = (x0 + x1) / 2;
  m.block(x0 - 0.1, x1 + 0.1, z0 - 0.1, z1, [0, 0], [SLAB, SLAB], SLABS);
  if (kind === 'roof') {
    // only a sun sail on poles; rolled up at the caravan when nobody is there
    if (!open) return void m.rod([x0, 2.3, z1 - 0.12], [x1, 2.3, z1 - 0.12], 0.09, plain(cloth[1]), 8);
    const parts = 10;
    for (let k = 0; k < parts; k++) {
      const [a, b] = [x0 + ((x1 - x0) * k) / parts, x0 + ((x1 - x0) * (k + 1)) / parts];
      const c = plain(cloth[k % 2]!);
      const at = (x: number, t: number): V => [x, hi - (hi - lo) * t - 0.1 * Math.sin(Math.PI * t), z1 + (z0 - z1) * t];
      for (let i = 0; i < 3; i++) m.quad(at(a, i / 3), at(b, i / 3), at(b, (i + 1) / 3), at(a, (i + 1) / 3), c, 0.05);
      m.quad([a, lo - 0.16, z0], [b, lo - 0.16, z0], at(b, 1), at(a, 1), c, 0.05);
    }
    for (const x of [x0, x1]) m.rod([x, SLAB, z0], [x, lo, z0], 0.022, STEEL, 5), m.rod([x, lo - 0.05, z0], [x + (x < 0 ? -0.7 : 0.7), 0, z0 - 0.7], 0.006, plain('#e5e2d4'), 3);
    return;
  }
  const boards = kind === 'boards';
  const wall = boards ? wood(cloth[0]) : plain(cloth[1]);
  const band = plain(cloth[0]);
  const glow = open ? 1.1 : 0;
  // roof, falling away from the caravan
  if (boards) {
    m.quad([x0 - 0.15, lo + 0.06, z0 - 0.2], [x1 + 0.15, lo + 0.06, z0 - 0.2], [x1 + 0.15, hi + 0.06, z1], [x0 - 0.15, hi + 0.06, z1], plain('#6c716e'));
    m.block(x0 - 0.15, x1 + 0.15, z0 - 0.22, z0 - 0.18, [lo - 0.06, lo - 0.06], [lo + 0.07, lo + 0.07], plain(cloth[1]), '');
  } else for (let k = 0; k < 8; k++) {
    const [a, b] = [x0 + ((x1 - x0) * k) / 8, x0 + ((x1 - x0) * (k + 1)) / 8];
    m.quad([a, lo, z0], [b, lo, z0], [b, hi, z1], [a, hi, z1], k % 2 ? band : wall, 0.04);
    // the valance in points
    m.tri([a, lo, z0 - 0.02], [b, lo, z0 - 0.02], [(a + b) / 2, lo - 0.17, z0 - 0.03], k % 2 ? wall : band);
  }
  for (const x of [x0, x1]) {
    m.quad([x, SLAB, z1], [x, SLAB, z0], [x, lo, z0], [x, hi, z1], wall);
    const e = x < mid ? -0.012 : 0.012;
    m.quad([x + e, 0.95, z0 + 0.45], [x + e, 0.95, z1 - 0.45], [x + e, 1.8, z1 - 0.45], [x + e, 1.8, z0 + 0.45], CAMP, glow, boards ? PART.net : PART.foil);
    if (!boards) m.quad([x + e, SLAB, z0], [x + e, SLAB, z1], [x + e, 0.55, z1], [x + e, 0.55, z0], band);
  }
  // front: window, door, window. With somebody there the door stands open and one looks in
  const door = 0.46;
  for (const [a, b] of [[x0, mid - door], [mid + door, x1]] as const) {
    m.quad([a, SLAB, z0], [b, SLAB, z0], [b, lo, z0], [a, lo, z0], wall);
    if (!boards) m.quad([a, SLAB, z0 - 0.01], [b, SLAB, z0 - 0.01], [b, 0.55, z0 - 0.01], [a, 0.55, z0 - 0.01], band);
    pane(m, (a + b) / 2, 0.95, z0, Math.max(0.3, b - a - 0.3), 0.85, boards ? PART.net : PART.foil, glow, -1);
    if (boards && open) {
      // a box of flowers under the window
      m.box((a + b) / 2, 0.72, z0 - 0.11, b - a - 0.4, 0.16, 0.18, wood('#6b4a30'));
      for (let k = 0; k < 7; k++) m.turned(a + 0.3 + (k * (b - a - 0.6)) / 6, z0 - 0.11, [[0, 0.84], [0.09, 0.93], [0, 1.03]], 5, k % 2 ? plain(['#d23b34', '#e6739a'][n % 2]!) : leaf('#5c8a40'));
    }
  }
  const leafOf = boards ? wood(cloth[1]) : band;
  m.quad([mid - door, 1.95, z0], [mid + door, 1.95, z0], [mid + door, lo, z0], [mid - door, lo, z0], wall);
  if (!open) return m.quad([mid - door, SLAB, z0], [mid + door, SLAB, z0], [mid + door, 1.95, z0], [mid - door, 1.95, z0], leafOf);
  if (boards) m.quad([mid + door, SLAB, z0], [mid + door + 0.25, SLAB, z0 - 0.88], [mid + door + 0.25, 1.95, z0 - 0.88], [mid + door, 1.95, z0], leafOf);
  else m.rod([mid - door, 1.9, z0 - 0.04], [mid + door, 1.9, z0 - 0.04], 0.07, band, 7);
  // inside: a cupboard, a table with a cloth, a lamp that glows
  m.box(x0 + 0.4, SLAB, z1 - 0.3, 0.6, 1.1, 0.45, wood('#b08a5c')), m.box(mid + 0.8, SLAB, z1 - 0.8, 0.9, 0.7, 0.7, plain('#e9e2cc')), m.turned(mid, (z0 + z1) / 2, [[0.02, 1.95], [0.16, 1.7], [0.15, 1.69], [0, 1.72]], 8, plain('#ffd896'), 2.5);
}

/** A caravan with its porch. */
export function buildHome(m: Shape, n: number, open: boolean): void {
  caravan(m, n, open);
  porch(m, n, open);
}

// ---------------------------------------------------------------- gardens

function chair(m: Shape, x: number, z: number, face: number, colour: string): void {
  const [s, c] = [Math.sin(face), Math.cos(face)];
  // local: sitter looks along −w
  const at = (u: number, y: number, w: number): V => [x + c * u + s * w, y, z - s * u + c * w];
  const y = SLAB + SEAT;
  const frame = plain('#e8e6dd');
  const cloth = plain(colour);
  m.quad(at(-0.22, y, -0.2), at(0.22, y, -0.2), at(0.22, y - 0.02, 0.2), at(-0.22, y - 0.02, 0.2), cloth);
  m.quad(at(-0.22, y, 0.2), at(0.22, y, 0.2), at(0.22, y + 0.56, 0.36), at(-0.22, y + 0.56, 0.36), cloth);
  for (const e of [-1, 1]) {
    m.rod(at(e * 0.25, SLAB, -0.22), at(e * 0.25, y + 0.2, -0.16), 0.014, frame, 4), m.rod(at(e * 0.25, SLAB, 0.28), at(e * 0.25, y + 0.58, 0.37), 0.014, frame, 4);
    m.rod(at(e * 0.25, y + 0.21, -0.2), at(e * 0.25, y + 0.21, 0.26), 0.022, frame, 4);
  }
}

function fence(m: Shape, kind: string, a: V, b: V, n: number): void {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (long < 0.2 || kind === 'none') return;
  const at = (t: number, y: number, off = 0): V => [a[0] + ((b[0] - a[0]) * t) + ((b[2] - a[2]) / long) * off, y, a[2] + (b[2] - a[2]) * t - ((b[0] - a[0]) / long) * off];
  if (kind === 'hedge') {
    const parts = Math.max(2, Math.round(long / 0.9));
    const high = (k: number): number => FENCE + 0.08 * (dice(k, n + 60) - 0.4);
    const half = (k: number): number => 0.2 + 0.04 * (dice(k, n + 70) - 0.5);
    for (let k = 0; k < parts; k++) {
      const [t, u] = [k / parts, (k + 1) / parts];
      for (const e of [-1, 1]) m.quad(at(t, 0, e * half(k)), at(u, 0, e * half(k + 1)), at(u, high(k + 1) - 0.08, e * half(k + 1)), at(t, high(k) - 0.08, e * half(k)), HEDGE), m.quad(at(t, high(k) - 0.08, e * half(k)), at(u, high(k + 1) - 0.08, e * half(k + 1)), at(u, high(k + 1), 0), at(t, high(k), 0), HEDGE_TOP);
    }
    for (const t of [0, 1]) m.quad(at(t, 0, -0.2), at(t, 0, 0.2), at(t, FENCE - 0.1, 0.18), at(t, FENCE - 0.1, -0.18), HEDGE);
    return;
  }
  const paint = kind === 'pickets' ? wood('#e9e5d8') : wood('#8a6a48');
  const posts = Math.max(1, Math.round(long / 1.7));
  for (let k = 0; k <= posts; k++) m.rod(at(k / posts, 0), at(k / posts, FENCE), 0.04, paint, 4);
  for (const y of kind === 'pickets' ? [0.2, 0.55] : [0.3, 0.68]) m.quad(at(0, y), at(1, y), at(1, y + 0.08), at(0, y + 0.08), paint);
  if (kind === 'rails') {
    // boards laid crosswise: the hunter's fence
    const cross = Math.max(2, Math.round(long / 0.34));
    for (let k = 0; k < cross; k++) for (const e of [0, 1]) m.quad(at((k + e) / cross, 0.12, 0.03 * (e * 2 - 1)), at((k + e + 0.12) / cross, 0.12, 0.03 * (e * 2 - 1)), at((k + 1 - e + 0.12) / cross, FENCE - 0.06, 0.03 * (e * 2 - 1)), at((k + 1 - e) / cross, FENCE - 0.06, 0.03 * (e * 2 - 1)), paint);
    return;
  }
  const n1 = Math.max(2, Math.round(long / 0.17));
  for (let k = 0; k < n1; k++) {
    const [t, u] = [(k + 0.18) / n1, (k + 0.78) / n1];
    m.quad(at(t, 0.06, 0.03), at(u, 0.06, 0.03), at(u, FENCE - 0.08, 0.03), at(t, FENCE - 0.08, 0.03), paint), m.tri(at(t, FENCE - 0.08, 0.03), at(u, FENCE - 0.08, 0.03), at((t + u) / 2, FENCE, 0.03), paint);
  }
}

function gnome(m: Shape, x: number, z: number, n: number): void {
  const coat = plain(['#2d5c9a', '#b5332a', '#3f7a45', '#c78a2a'][n % 4]!);
  m.turned(x, z, [[0.075, 0], [0.09, 0.05], [0.07, 0.2], [0.05, 0.25]], 7, coat);
  m.turned(x, z, [[0.05, 0.25], [0.062, 0.3], [0.05, 0.35]], 7, plain('#e8b592'));
  m.turned(x, z, [[0.068, 0.335], [0.045, 0.42], [0, 0.52]], 7, plain('#c9281f'));
  // the beard looks to the lane
  m.tri([x - 0.05, 0.31, z - 0.055], [x + 0.05, 0.31, z - 0.055], [x, 0.16, z - 0.09], plain('#f3f1ea'));
}

function tub(m: Shape, x: number, z: number, n: number, open: boolean): void {
  m.turned(x, z, [[0.13, 0], [0.19, 0.26], [0.2, 0.3], [0.17, 0.3], [0, 0.27]], 9, plain(n % 2 ? '#a85a38' : '#8f9088'));
  if (!open) return m.turned(x, z, [[0.12, 0.27], [0.06, 0.42], [0, 0.44]], 6, leaf('#7a6a48'));
  m.turned(x, z, [[0.14, 0.28], [0.25, 0.42], [0.14, 0.58], [0, 0.62]], 7, leaf('#5b8b42'));
  const c = plain(['#d8302c', '#e9739c', '#f2c632', '#f4f0ea', '#8a5cc0'][n % 5]!);
  for (let k = 0; k < 7; k++) {
    const [t, r] = [k * 2.4, 0.06 + (k % 4) * 0.045];
    const y = 0.63 - r * 0.7;
    m.turned(x + Math.cos(t) * r, z + Math.sin(t) * r, [[0, y - 0.03], [0.05, y + 0.02], [0, y + 0.05]], 4, c);
  }
}

/** A garden with its things. Shut: fences, paving and shed stay, chairs are stacked under a cover, the rest is put away. */
export function buildGarden(m: Shape, n: number, open: boolean): void {
  const g = GARDEN[n]!;
  const seats = ['#3f6fa3', '#c9742e', '#4d8457', '#b23c34', '#e0c25a', '#6d7f8a'][n]!;
  fence(m, g.fence, [-WIDE / 2 + 0.1, 0, 0.25], [g.gate - GATE / 2, 0, 0.25], n), fence(m, g.fence, [g.gate + GATE / 2, 0, 0.25], [WIDE / 2 - 0.1, 0, 0.25], n + 1);
  fence(m, g.side, [-WIDE / 2 + 0.2, 0, 0.35], [-WIDE / 2 + 0.2, 0, 9.8], n + 2);
  // slabs from the gate to the porch, one beside the other, and a terrace under the table
  for (let k = 0; k < 9; k++) {
    const z = 0.3 + k * 0.47;
    const e = 0.03 * (dice(k, n) - 0.5);
    m.block(g.gate - 0.48 + e, g.gate - 0.02 + e, z, z + 0.44, [0, 0], [SLAB - 0.004 * (k % 3), SLAB], SLABS), m.block(g.gate + 0.02 - e, g.gate + 0.48 - e, z, z + 0.44, [0, 0], [SLAB, SLAB - 0.005 * (k % 2)], SLABS);
  }
  const [tx, tz] = g.table;
  m.block(tx - 1.35, tx + 1.35, tz - 1.2, tz + 1.3, [0, 0], [SLAB, SLAB], n % 2 ? SLABS : GRAVEL);
  // a bed along the front with a stone edge
  const [bx] = g.bed;
  m.block(bx - 1.1, bx + 1.1, 0.55, 1.15, [0, 0], [0.09, 0.09], { layer: layer('asphalt'), size: 1.4, colour: [0.34, 0.24, 0.16] });
  for (let k = 0; k < 12; k++) {
    const [x, z] = [bx - 1 + (k % 6) * 0.4, 0.7 + (k > 5 ? 0.3 : 0)];
    if (open) {
      m.turned(x, z, [[0.05, 0.06], [0.13, 0.17], [0, 0.3]], 4, leaf(k % 2 ? '#5a8a3c' : '#73984a'));
      m.turned(x, z, [[0, 0.25], [0.06, 0.31], [0, 0.35]], 4, plain(['#e8453a', '#f1c933', '#f2eee6', '#c65ca0', '#e98a35', '#7f63b5'][(k * 5 + n) % 6]!));
    } else if (k % 3 === 0) m.turned(x, z, [[0.07, 0.06], [0.05, 0.14], [0, 0.17]], 5, leaf('#6d6242'));
  }
  g.gnomes.forEach(([x, z], k) => gnome(m, x, z + 0.35, k + n));
  if (g.gnomes.length > 1) {
    // a windmill as high as a knee
    const [x, z] = [g.gnomes[0]![0], g.gnomes[0]![1] + 0.95];
    m.turned(x, z, [[0.2, 0], [0.13, 0.5], [0.16, 0.52], [0, 0.68]], 8, plain('#efe8d6'), 0, true);
    for (let k = 0; k < 4; k++) {
      const [c, s] = [Math.cos((k * Math.PI) / 2 + 0.4), Math.sin((k * Math.PI) / 2 + 0.4)];
      m.quad([x - s * 0.02, 0.5 + c * 0.02, z - 0.19], [x + c * 0.34 - s * 0.02, 0.5 + s * 0.34 + c * 0.02, z - 0.19], [x + c * 0.34 + s * 0.05, 0.5 + s * 0.34 - c * 0.05, z - 0.19], [x + s * 0.05, 0.5 - c * 0.05, z - 0.19], plain('#a8322b'));
    }
  }
  if (g.shed) {
    const [x, z] = g.shed;
    m.block(x - 0.6, x + 0.6, z - 0.8, z + 0.8, [0, 0], [1.85, 1.65], wood(['#8d6a48', '#6f7f5c', '#a08b6c'][n % 3]!), 'ut');
    m.quad([x - 0.72, 1.9, z + 0.92], [x + 0.72, 1.66, z + 0.92], [x + 0.72, 1.66, z - 0.92], [x - 0.72, 1.9, z - 0.92], plain('#4e5552'));
    m.quad([x + 0.32, 0.05, z - 0.812], [x - 0.32, 0.05, z - 0.812], [x - 0.32, 1.58, z - 0.812], [x + 0.32, 1.58, z - 0.812], wood('#e3dcc8')), m.box(x + 0.24, 0.85, z - 0.83, 0.03, 0.1, 0.03, DARK, '');
  }
  // two bottles of gas beside the caravan, a can, a hose on its reel
  for (const [k, c] of [[0, '#8d9599'], [1, '#b5402f']] as const) m.turned(-3.35 + k * 0.38, 7.3, [[0.14, 0], [0.15, 0.05], [0.15, 0.48], [0.07, 0.6], [0.09, 0.62], [0.09, 0.7], [0, 0.7]], 9, plain(c));
  m.box(3.55, 0, 6.9, 0.28, 0.32, 0.18, plain('#3c6ea5'));
  if (g.flag) {
    // the town's colours, plain: red over white
    const [x, z] = g.flag;
    m.turned(x, z, [[0.05, 0], [0.04, 5.2], [0, 5.28]], 6, plain('#eceae2')), m.turned(x, z, [[0.05, 5.26], [0.07, 5.32], [0, 5.38]], 6, plain('#d8a83a'));
    if (open) for (let k = 0; k < 6; k++) {
      const at = (i: number, y: number): V => [x + 0.05 + i * 0.2, y - 0.012 * i * i, z + 0.07 * Math.sin(i * 1.15)];
      m.quad(at(k, 4.35), at(k + 1, 4.35), at(k + 1, 4.72), at(k, 4.72), plain('#f4f2ea'), 0.04), m.quad(at(k, 4.72), at(k + 1, 4.72), at(k + 1, 5.1), at(k, 5.1), plain('#c9281f'), 0.04);
    }
  }
  if (!open) {
    // chairs and table in one heap under a cover, the parasol tied up beside it
    m.block(tx - 0.62, tx + 0.62, tz - 0.42, tz + 0.42, [SLAB, SLAB], [0.98, 0.84], plain(n % 2 ? '#5d7a63' : '#4f6f8f')), m.rod([tx - 0.66, 0.42, tz - 0.45], [tx + 0.66, 0.42, tz - 0.45], 0.012, plain('#e8c33a'), 3);
    if (g.parasol) m.turned(tx + 0.95, tz, [[0.2, SLAB], [0.2, 0.12], [0.025, 0.14], [0.025, 0.7], [0.09, 0.95], [0.07, 1.9], [0, 2.15]], 7, plain(g.parasol[1]));
    if (g.grill) m.turned(g.grill[0], g.grill[1], [[0.27, 0.05], [0.29, 0.6], [0.2, 0.86], [0, 0.9]], 8, plain('#2f3336'));
    for (const e of [-1, 1]) tub(m, g.gate + e * 0.85, 4.3, n + e, false);
    return;
  }
  // table with a cloth, cups, a candle against the gnats; chairs
  m.box(tx, 0.7, tz, 0.95, 0.035, 1.1, plain('#f0eee6'), ''), m.box(tx, 0.725, tz, 0.99, 0.02, 0.8, plain(['#d9574c', '#e9c65a', '#6f9fc4', '#7fae74', '#e6e1d2', '#d98a4a'][n]!), '');
  for (const e of [-1, 1]) for (const f of [-1, 1]) m.rod([tx + e * 0.4, SLAB, tz + f * 0.47], [tx + e * 0.36, 0.7, tz + f * 0.42], 0.018, STEEL, 4);
  for (let k = 0; k < 4; k++) m.turned(tx + 0.27 * (k % 2 ? 1 : -1), tz + 0.22 * (k > 1 ? 1 : -1), [[0.03, 0.745], [0.036, 0.84], [0, 0.84]], 6, plain(k % 3 ? '#8a4a16' : '#f2f0e8'));
  m.turned(tx, tz, [[0.04, 0.745], [0.045, 0.83], [0, 0.835]], 6, plain('#ffb84a'), 3);
  for (const [x, z, face] of g.chairs) chair(m, x, z, face, seats);
  if (g.parasol) {
    const top = (k: number, r: number, y: number): V => [tx + Math.sin((k / 8) * 2 * Math.PI) * r, y, tz + 0.02 + Math.cos((k / 8) * 2 * Math.PI) * r];
    m.rod([tx, SLAB, tz + 0.02], [tx, 2.5, tz + 0.02], 0.02, plain('#eceae2'), 5);
    for (let k = 0; k < 8; k++) {
      const c = plain(g.parasol[(k % 2) as 0 | 1]);
      m.tri(top(k, 0, 2.52), top(k, 1.25, 2.12), top(k + 1, 1.25, 2.12), c, 0.03), m.quad(top(k, 1.25, 1.98), top(k + 1, 1.25, 1.98), top(k + 1, 1.25, 2.12), top(k, 1.25, 2.12), c, 0.03);
    }
  }
  if (g.grill) {
    const [x, z] = g.grill;
    for (let k = 0; k < 3; k++) m.rod([x + 0.3 * Math.sin(k * 2.1), 0, z + 0.3 * Math.cos(k * 2.1)], [x + 0.15 * Math.sin(k * 2.1), 0.66, z + 0.15 * Math.cos(k * 2.1)], 0.014, STEEL, 4);
    m.turned(x, z, [[0.06, 0.6], [0.2, 0.66], [0.27, 0.78], [0.255, 0.78], [0, 0.72]], 12, plain('#26292b')), m.turned(x, z, [[0.23, 0.745], [0, 0.755]], 10, plain('#7a2f16'), 1.2);
    for (let k = -3; k <= 3; k++) m.rod([x + k * 0.07, 0.8, z - 0.24], [x + k * 0.07, 0.8, z + 0.24], 0.005, STEEL, 3);
    for (let k = 0; k < 5; k++) m.rod([x - 0.14 + k * 0.07, 0.82, z - 0.07], [x - 0.13 + k * 0.07, 0.82, z + 0.07], 0.018, plain(k % 2 ? '#8a4a24' : '#a86034'), 6);
    // charcoal in its bag
    m.box(x + 0.5, 0, z + 0.3, 0.3, 0.42, 0.2, plain('#8a6f4a'));
  }
  for (const e of [-1, 1]) tub(m, g.gate + e * 0.85, 4.3, n + e, true);
  tub(m, -WIDE / 2 + 0.75, 4.4, n + 3, true);
  if (g.dryer) {
    // a tree of lines with the washing of two days
    const [x, z] = g.dryer;
    m.rod([x, 0, z], [x, 1.85, z], 0.024, STEEL, 5);
    const arm = (k: number, r: number, y = 1.95): V => [x + Math.cos((k * Math.PI) / 2 + 0.5) * r, y, z + Math.sin((k * Math.PI) / 2 + 0.5) * r];
    for (let k = 0; k < 4; k++) {
      m.rod([x, 1.45, z], arm(k, 0.95), 0.012, STEEL, 4);
      for (const r of [0.5, 0.72, 0.94]) m.rod(arm(k, r), arm(k + 1, r), 0.004, plain('#7fb8d8'), 3);
      for (let i = 0; i < 3; i++) {
        const [a, b] = [arm(k, 0.93), arm(k + 1, 0.93)];
        const on = (t: number, y: number): V => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
        const [t, u] = [0.06 + i * 0.32, 0.06 + i * 0.32 + 0.24];
        m.quad(on(t, 1.95 - 0.34 - 0.3 * dice(k * 3 + i, n)), on(u, 1.95 - 0.34 - 0.3 * dice(k * 3 + i, n)), on(u, 1.94), on(t, 1.94), plain(['#f3f1ea', '#5f8fb8', '#d0605a', '#efe2b0', '#8fb58a'][(k * 3 + i + n) % 5]!), 0.02);
      }
    }
  }
  if (g.bikes) {
    const free = m.warp;
    const [x, z] = [3.9, 8.2];
    m.warp = ([u, y, w]) => free([x + u, y, z + w]);
    bicycle(m, n);
    m.warp = free;
  }
  if (g.lawn) m.turned(g.lawn[0] + 1.3, g.lawn[1] + 0.2, [[0, 0], [0.09, 0.035], [0.12, 0.12], [0.09, 0.205], [0, 0.24]], 9, (_r, s) => plain(s % 3 ? '#e8463a' : '#f4f1e8'));
}

/** A pitch from afar: what throws a shadow and what has a colour. */
export function buildFar(m: Shape, n: number, open = true): void {
  const v = VANS[n]!;
  const { x, z, hx, hz } = CARAVAN;
  const l = hx - 0.3;
  const paint = plain(v.body);
  m.block(x - l, x + l, z - hz, z + hz, [0.42, 0.42], [1.4, 1.4], paint, 'ut');
  m.quad([x - l, 1.4, z - hz], [x + l, 1.4, z - hz], [x + l - 0.4, 2.48, z - hz], [x - l + 0.45, 2.48, z - hz], paint), m.quad([x - l, 1.4, z + hz], [x + l, 1.4, z + hz], [x + l - 0.4, 2.48, z + hz], [x - l + 0.45, 2.48, z + hz], paint);
  for (const e of [-1, 1]) m.quad([x + e * l, 1.4, z - hz], [x + e * l, 1.4, z + hz], [x + e * (l - 0.42), 2.48, z + hz], [x + e * (l - 0.42), 2.48, z - hz], paint);
  m.quad([x - l + 0.45, 2.48, z - hz], [x + l - 0.4, 2.48, z - hz], [x + l - 0.4, 2.48, z + hz], [x - l + 0.45, 2.48, z + hz], plain('#d9d8d0'));
  for (const e of [-1, 1] as const) {
    m.quad([x - l, 0.92, z + e * (hz + 0.02)], [x + l, 0.92, z + e * (hz + 0.02)], [x + l, 1.1, z + e * (hz + 0.02)], [x - l, 1.1, z + e * (hz + 0.02)], plain(v.stripes[0]));
    pane(m, x + (e > 0 ? 0 : 1.5), 1.32, z + e * (hz + 0.01), e > 0 ? 3.2 : 0.95, 0.6, PART.curtains, open ? 1 : 0, e);
  }
  if (v.roof) m.quad([x - l - 0.3, 2.95, z - hz - 0.3], [x + l + 0.3, 2.95, z - hz - 0.3], [x + l + 0.3, 2.7, z + hz + 0.3], [x - l - 0.3, 2.7, z + hz + 0.3], plain('#c1c4be'));
  const { x0, x1, kind, cloth } = PORCHES[n]!;
  const [a, b] = [PORCH.z0, PORCH.z1];
  const wall = kind === 'boards' ? wood(cloth[0]) : plain(cloth[1]);
  if (kind !== 'roof') {
    m.quad([x0, 0, a], [x1, 0, a], [x1, 2.02, a], [x0, 2.02, a], wall), m.quad([x0, 0, b], [x0, 0, a], [x0, 2.02, a], [x0, 2.42, b], wall), m.quad([x1, 0, a], [x1, 0, b], [x1, 2.42, b], [x1, 2.02, a], wall);
    pane(m, (x0 + x1) / 2, 0.95, a, (x1 - x0) * 0.75, 0.85, kind === 'boards' ? PART.net : PART.foil, open ? 0.8 : 0, -1);
  }
  m.quad([x0, 2.04, a], [x1, 2.04, a], [x1, 2.44, b], [x0, 2.44, b], kind === 'boards' ? plain('#6c716e') : { ...plain(cloth[0]), colour: plain(cloth[0]).colour.map((c, i) => (c + plain(cloth[1]).colour[i]!) / 2) as unknown as Paint['colour'] });
}

/** Hedge, shed and parasol from afar. */
export function buildGardenFar(m: Shape, n: number, open: boolean): void {
  const g = GARDEN[n]!;
  const strip = (x0: number, x1: number, z0: number, z1: number, kind: string): void => {
    if (kind === 'hedge') m.block(x0, x1, z0, z1, [0, 0], [FENCE, FENCE], HEDGE, 'u', 0, HEDGE_TOP);
    else if (kind !== 'none') (x1 - x0 > z1 - z0 ? m.quad([x0, 0.1, z0], [x1, 0.1, z0], [x1, FENCE, z0], [x0, FENCE, z0], wood(kind === 'pickets' ? '#d9d5c8' : '#8a6a48')) : m.quad([x0, 0.1, z0], [x0, 0.1, z1], [x0, FENCE, z1], [x0, FENCE, z0], wood(kind === 'pickets' ? '#d9d5c8' : '#8a6a48')));
  };
  strip(-WIDE / 2 + 0.1, g.gate - GATE / 2, 0.08, 0.42, g.fence), strip(g.gate + GATE / 2, WIDE / 2 - 0.1, 0.08, 0.42, g.fence), strip(-WIDE / 2 + 0.02, -WIDE / 2 + 0.38, 0.4, 9.8, g.side);
  m.quad([g.gate - 0.48, 0.06, 0.3], [g.gate + 0.48, 0.06, 0.3], [g.gate + 0.48, 0.06, 4.5], [g.gate - 0.48, 0.06, 4.5], SLABS);
  if (g.shed) m.box(g.shed[0], 0, g.shed[1], 1.25, 1.75, 1.7, wood('#8d6a48'));
  const [x, z] = g.table;
  if (!open) return m.box(x, SLAB, z, 1.24, 0.88, 0.84, plain('#56756f'));
  m.box(x, 0.4, z, 1.7, 0.34, 0.9, plain('#dcd8ca'));
  if (g.parasol) for (let k = 0; k < 6; k++) {
    const at = (i: number): V => [x + Math.sin((i / 6) * 2 * Math.PI) * 1.25, 2.05, z + Math.cos((i / 6) * 2 * Math.PI) * 1.25];
    m.tri([x, 2.52, z], at(k), at(k + 1), plain(g.parasol[(k % 2) as 0 | 1]));
  }
}

// ---------------------------------------------------------------- the site

/** Height of the light in a lane lamp. */
export const LAMP = 3.35;
/** A low lamp like a mushroom; stands at the origin. */
export function buildLamp(m: Shape): void {
  m.turned(0, 0, [[0.09, 0], [0.09, 0.35], [0.045, 0.4], [0.04, 3.1]], 7, plain('#3f5a48'));
  m.turned(0, 0, [[0.1, 3.1], [0.15, 3.2], [0.15, 3.42]], 9, plain('#fff0cf'), 5);
  m.turned(0, 0, [[0.3, 3.4], [0.24, 3.5], [0, 3.58]], 10, plain('#3f5a48'));
}

/** The board at the gate, facing −z: name of the site over the rules. */
export function buildBoard(m: Shape, site: number): void {
  for (const x of [-1.75, 1.75]) m.rod([x, 0, 0], [x, 2.75, 0], 0.07, wood('#6b4a30'), 6);
  m.block(-1.75, 1.75, -0.05, 0.05, [1.95, 1.95], [2.62, 2.62], wood('#6b4a30'), '');
  m.quad([1.7, 1.98, -0.06], [-1.7, 1.98, -0.06], [-1.7, 2.6, -0.06], [1.7, 2.6, -0.06], CAMP, 0.4, PART.board(site)), m.quad([-1.7, 1.98, 0.06], [1.7, 1.98, 0.06], [1.7, 2.6, 0.06], [-1.7, 2.6, 0.06], CAMP, 0.4, PART.board(site));
  m.block(-1.95, 1.95, -0.22, 0.22, [2.74, 2.74], [2.8, 2.8], wood('#5a4030'), '');
  m.block(-0.55, 0.55, -0.04, 0.04, [0.78, 0.78], [1.88, 1.88], wood('#6b4a30'), '');
  m.quad([0.52, 0.81, -0.05], [-0.52, 0.81, -0.05], [-0.52, 1.85, -0.05], [0.52, 1.85, -0.05], CAMP, 0.15, PART.rules);
  for (const x of [-1.2, 1.2]) tub(m, x, -0.15, x > 0 ? 2 : 0, true);
}

/** A mast with a plain flag in two or three stripes, from below to above; `n` = which. */
export function buildFlag(m: Shape, n: number): void {
  m.turned(0, 0, [[0.07, 0], [0.05, 7.6], [0, 7.7]], 7, plain('#eceae2'));
  const stripes = [['#f4f2ea', '#c9281f'], ['#f4f2ea', '#2d6394', '#f4f2ea'], ['#3f7a45', '#f4f2ea']][n % 3]!;
  for (let k = 0; k < 8; k++) stripes.forEach((c, j) => {
    const at = (i: number, t: number): V => [0.06 + i * 0.24, 6 + 1.45 * t - 0.01 * i * i, 0.1 * Math.sin(i * 0.95 + n)];
    m.quad(at(k, j / stripes.length), at(k + 1, j / stripes.length), at(k + 1, (j + 1) / stripes.length), at(k, (j + 1) / stripes.length), plain(c), 0.03);
  });
}

/** A wooden kiosk, its hatch to −z; half sizes in KIOSK. */
export const KIOSK = { hx: 1.5, hz: 1.1, high: 2.6 };
export function buildKiosk(m: Shape): void {
  const { hx, hz } = KIOSK;
  const boards = wood('#d8c9a2');
  m.block(-hx, hx, hz - 0.06, hz, [0, 0], [2.4, 2.4], boards, ''), m.block(-hx, -hx + 0.06, -hz, hz, [0, 0], [2.4, 2.4], boards, ''), m.block(hx - 0.06, hx, -hz, hz, [0, 0], [2.4, 2.4], boards, '');
  m.block(-hx, hx, -hz, -hz + 0.06, [0, 0], [1.02, 1.02], boards, ''), m.block(-hx, hx, -hz, -hz + 0.06, [2.05, 2.05], [2.4, 2.4], boards, '');
  m.block(-hx + 0.1, hx - 0.1, -hz - 0.3, -hz + 0.25, [1.02, 1.02], [1.07, 1.07], wood('#8a6a48'), '');
  m.quad([-hx + 0.06, 0.05, hz - 0.07], [hx - 0.06, 0.05, hz - 0.07], [hx - 0.06, 2.35, hz - 0.07], [-hx + 0.06, 2.35, hz - 0.07], { layer: layer('shelves'), size: 1, colour: WHITE }, 0.8, [0, 0, 1, 1]);
  // flap up, roof, sign over it
  m.quad([-hx + 0.05, 2.12, -hz], [hx - 0.05, 2.12, -hz], [hx - 0.05, 2.32, -hz - 0.95], [-hx + 0.05, 2.32, -hz - 0.95], wood('#b5332a'));
  for (const x of [-hx + 0.15, hx - 0.15]) m.rod([x, 1.1, -hz], [x, 2.28, -hz - 0.8], 0.015, STEEL, 4);
  m.quad([-hx - 0.2, 2.62, -hz - 0.2], [hx + 0.2, 2.62, -hz - 0.2], [hx + 0.2, 2.42, hz + 0.25], [-hx - 0.2, 2.42, hz + 0.25], plain('#5a5f5c'));
  m.quad([1.1, 2.62, -hz - 0.15], [-1.1, 2.62, -hz - 0.15], [-1.1, 3.12, -hz - 0.15], [1.1, 3.12, -hz - 0.15], CAMP, 0.8, PART.kiosk), m.quad([-1.1, 2.62, -hz - 0.13], [1.1, 2.62, -hz - 0.13], [1.1, 3.12, -hz - 0.13], [-1.1, 3.12, -hz - 0.13], wood('#8a6a48'));
  m.quad([-0.62, 0.2, -hz - 0.012], [-1.32, 0.2, -hz - 0.012], [-1.32, 0.9, -hz - 0.012], [-0.62, 0.9, -hz - 0.012], CAMP, 0.3, PART.prices);
  // rolls in a basket, papers in a stand, a bin
  m.box(0.9, 1.07, -hz - 0.05, 0.6, 0.12, 0.36, wood('#a57b48'));
  for (let k = 0; k < 8; k++) m.turned(0.68 + (k % 4) * 0.15, -hz - 0.13 + Math.floor(k / 4) * 0.17, [[0.03, 1.15], [0.075, 1.2], [0, 1.26]], 6, plain('#d29a55'));
  m.block(hx + 0.2, hx + 0.7, -hz - 0.1, -hz + 0.3, [0, 0], [1.0, 1.0], STEEL, '');
  for (let k = 0; k < 3; k++) m.quad([hx + 0.68, 0.12 + k * 0.3, -hz - 0.12], [hx + 0.22, 0.12 + k * 0.3, -hz - 0.12], [hx + 0.22, 0.36 + k * 0.3, -hz - 0.12], [hx + 0.68, 0.36 + k * 0.3, -hz - 0.12], plain(['#f0ede2', '#e8dfc4', '#dfe4e6'][k]!));
  m.turned(-hx - 0.45, -hz + 0.1, [[0.2, 0], [0.23, 0.75], [0.19, 0.76], [0, 0.7]], 9, plain('#3f5a48'));
}

/** The wash house, doors to −z, with basins under its eaves and washing behind it. */
export const WASH = { hx: 4, hz: 2.2, high: 2.9 };
export function buildWash(m: Shape): void {
  const { hx, hz } = WASH;
  const wall: Paint = { layer: layer('plaster'), size: 2.4, colour: [0.92, 0.94, 0.95] };
  m.block(-hx, hx, -hz, hz, [-0.3, -0.3], [2.6, 2.6], wall, 'ut'), m.block(-hx - 0.02, hx + 0.02, -hz - 0.02, hz + 0.02, [-0.3, -0.3], [0.35, 0.35], plain('#6f8794'), 'u');
  for (const e of [-1, 1]) m.quad([-hx - 0.3, 2.55, e * (hz + (e < 0 ? 1.1 : 0.3))], [hx + 0.3, 2.55, e * (hz + (e < 0 ? 1.1 : 0.3))], [hx + 0.3, 3.3, 0], [-hx - 0.3, 3.3, 0], plain('#7c4334'));
  for (const x of [-hx, hx]) m.tri([x, 2.6, -hz], [x, 2.6, hz], [x, 3.25, 0], wall);
  for (const x of [-hx + 0.1, 0, hx - 0.1]) m.rod([x, 0, -hz - 1], [x, 2.55, -hz - 1], 0.05, wood('#6b4a30'), 5);
  m.block(-hx, hx, -hz - 1.15, -hz, [-0.2, -0.2], [0.06, 0.06], SLABS);
  for (const [x, c] of [[-2.9, '#3c6ea5'], [2.9, '#b5402f']] as const) m.quad([x + 0.45, 0.06, -hz - 0.015], [x - 0.45, 0.06, -hz - 0.015], [x - 0.45, 2.05, -hz - 0.015], [x + 0.45, 2.05, -hz - 0.015], plain(c)), m.quad([x + 0.2, 1.45, -hz - 0.025], [x - 0.2, 1.45, -hz - 0.025], [x - 0.2, 1.85, -hz - 0.025], [x + 0.2, 1.85, -hz - 0.025], plain('#f2f1ea'), 1.2);
  // a long basin with taps between the doors, the sign over it
  m.block(-1.7, 1.7, -hz - 0.5, -hz, [0.62, 0.62], [0.86, 0.86], plain('#c5cccd'), ''), m.rod([-1.6, 1.15, -hz - 0.04], [1.6, 1.15, -hz - 0.04], 0.018, STEEL, 4);
  for (let k = 0; k < 4; k++) m.rod([-1.2 + k * 0.8, 1.15, -hz - 0.04], [-1.2 + k * 0.8, 1.05, -hz - 0.22], 0.014, STEEL, 4);
  m.quad([1.3, 1.62, -hz - 0.03], [-1.3, 1.62, -hz - 0.03], [-1.3, 2.27, -hz - 0.03], [1.3, 2.27, -hz - 0.03], CAMP, 0.9, PART.wash);
  for (let k = 0; k < 4; k++) m.quad([-3 + k * 1.75, 1.75, hz + 0.015], [-2.2 + k * 1.75, 1.75, hz + 0.015], [-2.2 + k * 1.75, 2.25, hz + 0.015], [-3 + k * 1.75, 2.25, hz + 0.015], plain('#dfe9ea'), 1.4);
  // the light under the eaves
  for (const x of [-2, 2]) m.turned(x, -hz - 0.5, [[0, 2.35], [0.09, 2.4], [0.09, 2.5]], 7, plain('#fff0cf'), 4);
}

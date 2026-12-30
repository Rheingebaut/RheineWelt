// Builds one row of shop fronts into Forms, in the row's own frame (plan.ts): x from its middle, y above its pavement, z out
// into the street; the baked wall is at z = 0. Three forms: `front` (seen from afar), `goods` (near by) and `glass`.
// Pictures and materials are the avenue's (../boulevard/look.ts), letters our own (words.ts).
import * as THREE from 'three';
import { rnd } from '../riverside/look';
import type { Paint } from '../riverside/shape';
import type { Form } from '../boulevard/form';
import { awning, buildThing } from '../boulevard/fronts';
import { paint, POLISHED, quarter, type LayerName } from '../boulevard/look';
import { doorOf, ROOF, SKIN, type LookName, type Row, type Thing, type Unit } from './plan';
import { OWN, place, upright } from './words';

export interface Forms {
  front: Form;
  goods: Form;
  glass: Form;
}

const S = SKIN;
/** Round to the other side. */
const BACK = new THREE.Matrix4().makeRotationY(Math.PI);
const AS_IS = new THREE.Matrix4();
const FOOT = -0.6;
const flat = (f: Form, x0: number, x1: number, y0: number, y1: number, z: number, p: Paint, glow = 0): void => {
  if (x1 - x0 > 0.001 && y1 - y0 > 0.001) f.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], p, glow);
};
const slab = (f: Form, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, p: Paint, skip = 'b', glow = 0): void => f.block(x0, x1, z0, z1, [y0, y0], [y1, y1], p, skip, glow);

/** A word in one line; answers its width. */
function line(f: Form, text: string, x: number, y: number, z: number, high: number, most: number, colour: string, glow: number): number {
  const { rect, wide } = place(text);
  const w = Math.min(most, high * wide);
  const h = w / wide;
  f.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], paint('signs', colour), glow, rect);
  return w;
}
/** Japanese signs side by side. */
function across(f: Form, text: string, x: number, y: number, z: number, high: number, colour: string, glow: number): void {
  const c = [...text];
  c.forEach((s, i) => line(f, s, x + (i - (c.length - 1) / 2) * high * 0.96, y, z, high, high, colour, glow));
}
/** Japanese signs one below the other, from `top` down. */
function down(f: Form, text: string, x: number, top: number, z: number, high: number, colour: string, glow: number): void {
  [...text].forEach((s, i) => line(f, upright(s), x, top - (i + 0.5) * high * 0.96, z, high, high, colour, glow));
}

interface Style {
  /** Round the shop: posts, foot. */
  base: readonly [LayerName, string];
  frame: string;
  board: readonly string[];
  ink: readonly string[];
  /** What is behind the window, and its own light. */
  room: readonly [LayerName, string, number?];
  shine: number;
  /** Shelves full of goods on the back wall, so full. */
  shelf?: number;
  /** Foot of the window. */
  sill: number;
  /** Cloths over the door. */
  noren?: readonly string[];
  /** Paper lanterns: so many, and their colour. */
  lanterns?: readonly [number, readonly string[]];
  /** Wooden bars before the window, share of its width. */
  bars?: number;
  awning?: readonly string[];
}
const STYLES: Record<Exclude<LookName, 'glass' | 'door' | 'wall' | 'hotel'>, Style> = {
  ramen: { base: ['granite', '#3a3836'], frame: '#2b2826', board: ['#b3231d', '#1d1b1a', '#c93a1e'], ink: ['#fff4dc', '#f6d36a', '#ffffff'], room: ['wood', '#a88a68'], shine: 0.42, sill: 0.75, noren: ['#b3231d', '#23304f'], lanterns: [4, ['#d8301f']] },
  izakaya: { base: ['wood', '#3a2618'], frame: '#2a1c12', board: ['#2a1c12', '#24221f', '#1f2c4a'], ink: ['#f3e3c0', '#f7f1e2', '#f0c964'], room: ['wood', '#93785c'], shine: 0.38, sill: 0.6, noren: ['#23304f', '#5a1f24', '#2f3d33'], lanterns: [2, ['#f2ead8', '#d8301f']], bars: 0.55 },
  sushi: { base: ['granite', '#2c2b2d'], frame: '#6b4a2e', board: ['#1f1f21', '#efe9dc', '#24324a'], ink: ['#f7f1e2', '#1d1b1a', '#f7f1e2'], room: ['wood', '#c4ab8a'], shine: 0.5, sill: 0.5, noren: ['#efe9dc', '#23304f'], lanterns: [1, ['#f2ead8']], bars: 0.35 },
  cafe: { base: ['stucco', '#e6ded0'], frame: '#efece4', board: ['#f1ebdd', '#4a5d4e', '#d9a6a0'], ink: ['#4a3a2c', '#f5efe0', '#3b2a2a'], room: ['scenes', '#ffffff'], shine: 0.6, sill: 0.55, awning: ['#8f3b34', '#4d6a58', '#d9b98e'] },
  sweets: { base: ['stucco', '#f0e6e2'], frame: '#d8d4cc', board: ['#f6d7da', '#f4efe4', '#a9c4b4'], ink: ['#8f2f45', '#5a3a2c', '#2f4438'], room: ['scenes', '#ffffff'], shine: 0.7, sill: 0.7, lanterns: [2, ['#e9a0a8', '#f2ead8']], noren: ['#e7a9b0', '#f4efe4'] },
  market: { base: ['granite', '#6c6a66'], frame: '#1f6b45', board: ['#1f6b45', '#b3231d', '#e9e4d8'], ink: ['#f6d048', '#ffffff', '#234a86'], room: ['stucco', '#efe9da'], shelf: 0.95, shine: 0.75, sill: 0.45 },
  books: { base: ['granite', '#77706a'], frame: '#2f3437', board: ['#e9e6de', '#a52a24', '#27425c'], ink: ['#a52a24', '#ffffff', '#f1ead8'], room: ['books', '#ffffff', 2.1], shine: 0.7, sill: 0.4 },
  tea: { base: ['granite', '#5d6166'], frame: '#6f8593', board: ['#33404c', '#5a4632', '#e7e0d0'], ink: ['#e9eef2', '#f1e3c4', '#3a2c20'], room: ['wood', '#cdb08a'], shelf: 0.6, shine: 0.7, sill: 0.7 },
  travel: { base: ['stucco', '#cfcdc6'], frame: '#8a8f93', board: ['#f0efe9', '#2c5a86', '#c7412f'], ink: ['#c7412f', '#ffffff', '#ffffff'], room: ['stucco', '#dfe3e2'], shine: 0.55, sill: 0.5 },
  salon: { base: ['marble', '#e8e6e1'], frame: '#25272a', board: ['#25272a', '#efece6'], ink: ['#f3f1ec', '#25272a'], room: ['marble', '#e6e2da'], shine: 0.65, sill: 0.3 },
  pharmacy: { base: ['stucco', '#efefec'], frame: '#c9ccce', board: ['#f4f4f1'], ink: ['#b3231d'], room: ['stucco', '#f4f4f0'], shelf: 0.85, shine: 0.75, sill: 0.5 },
  shop: { base: ['granite', '#7d7a75'], frame: '#3c4043', board: ['#e7e3da', '#3a3d40', '#6d5a48'], ink: ['#2a2622', '#efece4', '#f4ecdc'], room: ['stucco', '#e9e4da'], shine: 0.55, sill: 0.4 },
  kiosk: { base: ['stucco', '#d7d3c8'], frame: '#55595c', board: ['#e0b72c', '#2c5a86'], ink: ['#1d1b1a', '#ffffff'], room: ['stucco', '#e6e2d8'], shelf: 0.95, shine: 0.7, sill: 0.8 },
  bar: { base: ['wood', '#241a14'], frame: '#17120f', board: ['#1a1718'], ink: ['#ff9db0'], room: ['wood', '#4f3a34'], shine: 0.35, sill: 0.8, lanterns: [1, ['#d8301f']], noren: ['#3a1f3f'] },
};
const of = <T>(list: readonly T[], seed: number): T => list[seed % list.length]!;

/** A paper lantern hanging from `y`, `r` thick, with a word running down it. */
function lantern(f: Form, x: number, y: number, z: number, r: number, colour: string, word: string | undefined): void {
  const high = r * 2.7;
  const dark = paint('plain', '#1b1716');
  const paper = paint('drape', colour);
  f.rod([x, y, z], [x, y - 0.12, z], 0.008, dark, 3);
  const top = y - 0.12;
  f.turned(x, z, [[r * 0.5, top - high], [r * 0.52, top - high + 0.04]], 10, dark);
  f.turned(x, z, [[r * 0.5, top - high + 0.04], [r * 0.86, top - high * 0.84], [r, top - high * 0.6], [r, top - high * 0.4], [r * 0.86, top - high * 0.16], [r * 0.5, top - 0.04]], 12, paper, 0.95);
  f.turned(x, z, [[r * 0.52, top - 0.04], [r * 0.5, top], [0, top]], 10, dark);
  if (!word) return;
  const n = [...word].length;
  const h = Math.min(r * 1.2, (high * 0.8) / n);
  down(f, word, x, top - high / 2 + (n * h * 0.96) / 2, z + r + 0.012, h, colour === '#d8301f' ? '#1b1716' : '#8f1d18', 0);
}

/** Cloths on a rod over a door x0 … x1, their upper edge at `y`. */
function noren(f: Form, x0: number, x1: number, y: number, z: number, colour: string, word: string | undefined, n: number): void {
  const pale = colour === '#efe9dc' || colour === '#f4efe4' || colour === '#e7a9b0';
  const cloth = paint('drape', colour);
  f.rod([x0 - 0.1, y, z], [x1 + 0.1, y, z], 0.018, paint('wood', '#6b4a2e'), 5);
  const signs = [...(word ?? '')];
  const parts = Math.max(2, Math.min(4, signs.length || 3));
  const wide = (x1 - x0) / parts;
  const long = 0.82;
  for (let i = 0; i < parts; i++) {
    const [a, b] = [x0 + i * wide + 0.012, x0 + (i + 1) * wide - 0.012];
    // each hangs a little differently
    const sway = (rnd(n, i, 1) - 0.5) * 0.08;
    f.quad([a, y - long, z + sway], [b, y - long, z + sway * 0.6], [b, y, z], [a, y, z], cloth, 0.12);
    if (signs[i]) line(f, signs[i]!, (a + b) / 2, y - long * 0.5, z + Math.max(0, sway) * 0.5 + 0.014, Math.min(wide * 0.8, 0.4), 1, pale ? '#8f1d18' : '#f6f0e0', 0.12);
  }
}

/** Sheets of paper on a pane: price lists, pictures of dishes. */
function papers(f: Form, x0: number, x1: number, y0: number, y1: number, z: number, seed: number, most: number): void {
  const n = Math.min(most, Math.floor((x1 - x0) / 0.42));
  for (let i = 0; i < n; i++) {
    const [w, h] = rnd(seed, i, 1) > 0.5 ? [0.21, 0.3] : [0.3, 0.42];
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n + (rnd(seed, i, 2) - 0.5) * 0.1;
    const y = y0 + 0.1 + rnd(seed, i, 3) * Math.max(0.05, y1 - y0 - h - 0.3);
    flat(f, x - w / 2, x + w / 2, y, y + h, z, paint('plain', of(['#f3f0e6', '#f0d34a', '#f4f4f0', '#d9443a', '#f3f0e6'], Math.floor(rnd(seed, i, 4) * 50))), 0.1);
    // a dish and lines of writing
    flat(f, x - w * 0.36, x + w * 0.36, y + h * 0.5, y + h * 0.9, z + 0.003, paint('plain', of(['#b5562c', '#5f7d3c', '#c98a3a', '#7b2f2a'], Math.floor(rnd(seed, i, 5) * 40))), 0.1);
    for (let k = 0; k < 3; k++) flat(f, x - w * 0.36, x + w * (0.36 - 0.2 * rnd(seed, i, 6 + k)), y + h * (0.12 + k * 0.11), y + h * (0.16 + k * 0.11), z + 0.003, paint('plain', '#3a3632'));
  }
}

/** What lies in a window, on its board at `y`. */
function display(f: Form, look: LookName, x0: number, x1: number, y: number, top: number, seed: number): void {
  const z = 0.24;
  const n = Math.floor((x1 - x0) / 0.36);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
    const r = (k: number): number => rnd(seed, i, k);
    if (look === 'ramen' || look === 'izakaya' || look === 'sushi') {
      // bowls and plates of wax
      if (r(1) > 0.75) continue;
      f.turned(x, z, [[0.05, y], [0.12, y + 0.08], [0.125, y + 0.09]], 9, paint('plain', of(['#b3231d', '#f0ead8', '#23304f', '#1d1b1a'], Math.floor(r(2) * 40))), 0.15);
      f.turned(x, z, [[0.118, y + 0.082], [0, y + 0.1]], 9, paint('plain', of(['#c98a3a', '#e2b66a', '#6f8a45', '#e08a6a'], Math.floor(r(3) * 40))), 0.25);
    } else if (look === 'market' || look === 'kiosk' || look === 'pharmacy') {
      const h = 0.18 + 0.5 * r(1);
      f.box(x, y, z, 0.3, h, 0.2, paint('plain', of(['#d9443a', '#f0d34a', '#2f7d4f', '#f3f0e6', '#2c5a86', '#e98a2c'], Math.floor(r(2) * 60))), 'ub', 0.2);
      flat(f, x - 0.1, x + 0.1, y + h * 0.3, y + h * 0.75, z + 0.103, paint('plain', '#f6f2e6'), 0.2);
    } else if (look === 'books') {
      f.quad([x - 0.11, y, z + 0.1], [x + 0.11, y, z + 0.1], [x + 0.11, y + 0.3, z], [x - 0.11, y + 0.3, z], paint('plain', of(['#d9443a', '#f0d34a', '#3c6f86', '#e7a9b0', '#f3f0e6', '#5b3458'], Math.floor(r(1) * 60))), 0.25);
      f.quad([x - 0.08, y + 0.17, z + 0.05], [x + 0.08, y + 0.17, z + 0.05], [x + 0.08, y + 0.25, z + 0.02], [x - 0.08, y + 0.25, z + 0.02], paint('plain', '#1d1b1a'), 0.1);
    } else if (look === 'tea') {
      if (r(1) > 0.8) continue;
      const c = paint('marble', of(['#2f4f5f', '#f0ece2', '#7b3a2a', '#5f6f52'], Math.floor(r(2) * 40)));
      f.turned(x, z, [[0.05, y], [0.1, y + 0.06], [0.09, y + 0.14], [0.03, y + 0.18], [0, y + 0.2]], 9, c, 0.2);
      f.bow(x, y + 0.14, z, 0.08, 0.008, paint('wood', '#3a2618'), 0, 5);
    } else if (look === 'cafe' || look === 'sweets') {
      f.turned(x, z, [[0.13, y], [0.13, y + 0.012], [0.02, y + 0.014], [0.02, y + 0.12], [0.13, y + 0.125], [0.13, y + 0.135], [0, y + 0.137]], 9, paint('plain', '#f4f1ea'), 0.2);
      for (let k = 0; k < 3; k++) f.ball(x + Math.cos(k * 2.1) * 0.06, y + 0.17, z + Math.sin(k * 2.1) * 0.06, 0.044, paint('plain', of(['#e7a9b0', '#f3ead8', '#9fb87a', '#6b3a20', '#d9a04a'], Math.floor(r(k + 2) * 50))), 0.25, [1, 0.8, 1], 6);
    } else if (look === 'salon' || look === 'shop' || look === 'travel') {
      if (r(1) > 0.45) continue;
      const h = 0.5 + 0.6 * r(2);
      flat(f, x - 0.22, x + 0.22, y + 0.2, Math.min(top - 0.3, y + 0.2 + h), z - 0.08, paint(look === 'travel' ? 'scenes' : 'plain', of(['#d7dfe2', '#c9b79a', '#8fa3a0', '#b98a6a'], Math.floor(r(3) * 40))), 0.35);
    }
  }
}

/** A small restaurant behind the pane: strips with dishes and prices on the wall, a counter with who sits at it, lamps over it. */
function eatery(f: Form, x0: number, x1: number, sill: number, head: number, seed: number, frame: string): void {
  const strip = paint('plain', '#efe6cf');
  const n = Math.floor((x1 - x0 - 0.2) / 0.26);
  for (let i = 0; i < n; i++) {
    if (rnd(seed, i, 30) > 0.8) continue;
    const x = x0 + 0.23 + i * 0.26;
    const y = head - 0.78 - 0.06 * rnd(seed, i, 31);
    flat(f, x - 0.055, x + 0.055, y, y + 0.46, 0.045, strip, 0.4);
    // writing, as strokes one below the other
    for (let k = 0; k < 5; k++) flat(f, x - 0.028, x + 0.028, y + 0.06 + k * 0.078, y + 0.1 + k * 0.078, 0.05, paint('plain', k ? '#2a2320' : '#b3231d'));
  }
  const top = Math.max(sill + 0.28, 1.05);
  slab(f, x0, x1, 0.03, 0.12, sill, top, paint('wood', frame), 'blr'), slab(f, x0, x1, 0.03, 0.16, top, top + 0.04, paint('wood', '#b98a5c'), 'blr', 0.3);
  // heads and shoulders of the guests, dark against the light
  for (let x = x0 + 0.45, i = 0; x < x1 - 0.35; x += 0.62, i++) {
    if (rnd(seed, i, 32) > 0.6) continue;
    const coat = paint('plain', of(['#2b3140', '#4a3a34', '#3f4a40', '#54343a', '#20242a'], Math.floor(rnd(seed, i, 33) * 50)));
    f.turned(x, 0.215, [[0.19, top - 0.02], [0.205, top + 0.12], [0.18, top + 0.21], [0.065, top + 0.27], [0.055, top + 0.33]], 10, coat, 0.06);
    f.ball(x, top + 0.42, 0.215, 0.105, paint('plain', of(['#1b1614', '#2a1d16', '#4a3222'], i)), 0.04, [0.9, 1.15, 0.95], 8);
  }
  for (let x = x0 + 0.5; x < x1 - 0.2; x += 1.05) f.rod([x, head, 0.25], [x, head - 0.72, 0.25], 0.006, paint('plain', '#1b1716'), 3), f.turned(x, 0.25, [[0.11, head - 0.86], [0.12, head - 0.8], [0.03, head - 0.72], [0, head - 0.72]], 9, paint('plain', '#f6e3b8'), 1.3);
}

const GOODS: Partial<Record<LookName, readonly string[]>> = {
  market: ['#c8463c', '#e8c84a', '#2f7d4f', '#f3f0e6', '#3a6791', '#e08a3a', '#f3f0e6', '#7b3a2a'],
  kiosk: ['#d9443a', '#2c5a86', '#f0d34a', '#f3f0e6', '#2f7d4f'],
  pharmacy: ['#f6f6f2', '#dfe8ea', '#8fb8c4', '#f6f6f2', '#c7d9b8'],
  tea: ['#2f4f5f', '#f0ece2', '#7b3a2a', '#5f6f52', '#d9c9a8', '#f0ece2', '#8c3f35'],
};
/** Boards on the back wall with packets, tins and jars; only their fronts. */
function shelves(f: Form, x0: number, x1: number, y0: number, y1: number, seed: number, full: number, look: LookName): void {
  const colours = GOODS[look] ?? GOODS.market!;
  for (let y = y0, r = 0; y < y1 - 0.2; y += 0.36, r++) {
    slab(f, x0, x1, 0.03, 0.17, y - 0.025, y, paint('wood', '#d8c7a8'), 'blr', 0.5);
    for (let x = x0 + 0.03, i = 0; x < x1 - 0.12; i++) {
      // the same thing stands several times side by side
      const kind = Math.floor(i / 4);
      const [w, h] = [0.08 + 0.09 * rnd(seed, r, kind), 0.13 + 0.15 * rnd(seed, r, kind + 40)];
      if (rnd(seed + 7, r, kind) < full && x + w < x1) flat(f, x, x + w, y, y + h, 0.15, paint('plain', of(colours, Math.floor(rnd(seed + 3, r, kind) * 800))), 0.55), flat(f, x + w * 0.2, x + w * 0.8, y + h * 0.35, y + h * 0.65, 0.153, paint('plain', '#f6f2e6'), 0.55);
      x += w + 0.018;
    }
  }
}

/** A window x0 … x1 with its foot, room, frame and pane. */
function window_(o: Forms, u: Unit, st: Style, x0: number, x1: number, head: number, side: number): void {
  const { front: f, goods: g, glass } = o;
  if (x1 - x0 < 0.35) return;
  const [e0, e1] = [x0 + 0.012, x1 - 0.012];
  const frame = paint('brushed', st.frame);
  slab(f, x0, x1, 0, S - 0.04, FOOT, st.sill, paint(st.base[0], st.base[1]), 'bu');
  // the room: back, ends, ceiling with its light
  const back = paint(st.room[0], st.room[1], st.room[2]);
  const n = Math.max(1, Math.round((x1 - x0) / 1.9));
  if (st.room[0] === 'scenes') for (let k = 0; k < n; k++) f.quad([x0 + ((x1 - x0) * k) / n, st.sill, 0.03], [x0 + ((x1 - x0) * (k + 1)) / n, st.sill, 0.03], [x0 + ((x1 - x0) * (k + 1)) / n, head, 0.03], [x0 + ((x1 - x0) * k) / n, head, 0.03], back, st.shine, quarter(3));
  else f.quad([x0, st.sill, 0.03], [x1, st.sill, 0.03], [x1, head, 0.03], [x0, head, 0.03], back, [st.shine * 0.7, st.shine * 0.7, st.shine * 1.15, st.shine * 1.15]);
  const wall = paint('stucco', '#e9dfcc');
  f.quad([e0, st.sill, 0.03], [e0, st.sill, S - 0.08], [e0, head, S - 0.08], [e0, head, 0.03], wall, st.shine * 0.6);
  f.quad([e1, st.sill, S - 0.08], [e1, st.sill, 0.03], [e1, head, 0.03], [e1, head, S - 0.08], wall, st.shine * 0.6);
  f.quad([x0, head - 0.012, S - 0.08], [x0, head - 0.012, 0.03], [x1, head - 0.012, 0.03], [x1, head - 0.012, S - 0.08], wall, 1.1);
  if (u.look === 'ramen' || u.look === 'izakaya' || u.look === 'sushi' || u.look === 'bar') eatery(g, e0, e1, st.sill, head, u.seed + side, st.frame);
  if (st.shelf) shelves(g, x0 + 0.06, x1 - 0.06, st.sill + 0.42, head - 0.1, u.seed + side, st.shelf, u.look);
  // frame and bars
  const z = S - 0.08;
  slab(f, x0, x1, z, z + 0.08, st.sill, st.sill + 0.07, frame), slab(f, x0, x1, z, z + 0.08, head - 0.07, head, frame);
  for (let k = 0; k <= n; k++) {
    const x = Math.min(x1 - 0.03, Math.max(x0 + 0.03, x0 + ((x1 - x0) * k) / n));
    slab(f, x - 0.03, x + 0.03, z, z + 0.07, st.sill, head, frame, 'but');
  }
  if (head - st.sill > 2) slab(f, x0, x1, z, z + 0.06, head - 0.62, head - 0.56, frame);
  glass.quad([x0, st.sill, z + 0.03], [x1, st.sill, z + 0.03], [x1, head, z + 0.03], [x0, head, z + 0.03], paint('plain'));
  display(g, u.look, x0 + 0.08, x1 - 0.08, st.sill + 0.01, head, u.seed + side);
  if (st.bars) {
    const wood = paint('wood', st.frame);
    const to = x0 + (x1 - x0) * st.bars;
    for (let x = x0 + 0.08; x < to; x += 0.13) slab(g, x, x + 0.045, z + 0.08, z + 0.13, st.sill, head - 0.62, wood, 'but');
    slab(g, x0, to, z + 0.08, z + 0.14, st.sill + 0.8, st.sill + 0.86, wood);
  }
  const many = u.look === 'ramen' ? 6 : u.look === 'market' ? 5 : u.look === 'izakaya' || u.look === 'kiosk' || u.look === 'books' || u.look === 'sweets' ? 3 : u.look === 'travel' ? 5 : 1;
  papers(g, st.bars ? x0 + (x1 - x0) * st.bars : x0 + 0.1, x1 - 0.1, st.sill + 0.35, head - 0.7, z + 0.045, u.seed + side * 7, many);
}

/** A glazed door, `half` wide to each side of `x`. */
function door(f: Form, glass: Form | null, x: number, half: number, high: number, frame: string, shine: number, wood = false, plain = false): void {
  const p = paint(wood ? 'wood' : 'brushed', frame);
  const z = S - 0.3;
  f.quad([x - half, 0, 0.03], [x + half, 0, 0.03], [x + half, high, 0.03], [x - half, high, 0.03], paint(plain ? 'panes' : 'stucco', plain ? '#6f7a80' : '#8d7c66'), plain ? POLISHED : [shine * 0.25, shine * 0.25, shine, shine], plain ? quarter(1) : undefined);
  const side = half - 0.012;
  for (const e of [-1, 1]) f.quad([x + e * side, 0, e > 0 ? S : 0.03], [x + e * side, 0, e > 0 ? 0.03 : S], [x + e * side, high, e > 0 ? 0.03 : S], [x + e * side, high, e > 0 ? S : 0.03], paint('stucco', '#b9b0a0'), shine * 0.5);
  f.quad([x - half, 0.015, S], [x + half, 0.015, S], [x + half, 0.015, 0.03], [x - half, 0.015, 0.03], paint('granite', '#77736d'), 0.05);
  f.quad([x - half, high - 0.012, 0.03], [x + half, high - 0.012, 0.03], [x + half, high - 0.012, S], [x - half, high - 0.012, S], paint('stucco', '#e6dfd0'), shine);
  const bars = half > 0.65 ? [-half + 0.04, 0, half - 0.04] : [-half + 0.04, half - 0.04];
  for (const e of bars) slab(f, x + e - 0.04, x + e + 0.04, z, z + 0.06, 0, high, p, 'but');
  slab(f, x - half, x + half, z, z + 0.06, 0, 0.16, p), slab(f, x - half, x + half, z, z + 0.06, high - 0.1, high, p);
  if (wood) for (let y = 0.7; y < high - 0.2; y += 0.42) slab(f, x - half, x + half, z, z + 0.04, y, y + 0.03, p);
  glass?.quad([x - half, 0.16, z + 0.02], [x + half, 0.16, z + 0.02], [x + half, high, z + 0.02], [x - half, high, z + 0.02], paint('plain'));
  f.rod([x + (half > 0.65 ? 0.1 : half - 0.14), 0.85, z + 0.1], [x + (half > 0.65 ? 0.1 : half - 0.14), 1.35, z + 0.1], 0.016, paint('brushed', '#c9ccce'), 5);
}

/** One shop from post to post. */
function shop(o: Forms, u: Unit, row: Row, x0: number, x1: number): void {
  const { front: f, goods: g } = o;
  const st = STYLES[u.look as keyof typeof STYLES];
  const wide = x1 - x0;
  const roofed = row.canopy;
  const top = row.high - (roofed ? 0.42 : 0);
  // the board: on the canopy's edge, or over the window
  const head = roofed ? top - 0.12 : top - 0.82;
  const board = of(st.board, u.seed);
  const ink = st.ink[st.board.indexOf(board) % st.ink.length]!;
  const post = Math.min(0.24, wide * 0.05);
  const base = paint(st.base[0], st.base[1]);
  for (const [a, b] of [[x0, x0 + post], [x1 - post, x1]] as const) slab(f, a, b, 0, S + 0.03, FOOT, top, base, 'bu');
  slab(f, x0 + post, x1 - post, 0, S, head, top, roofed ? paint('stucco', '#d9d5cb') : base);
  const mid = (x0 + x1) / 2;
  const sign = u.sign;
  const shine = u.look === 'bar' ? 1.6 : 0.55;
  const panel = (z: number, y0: number, y1: number, w: number): void => {
    const h = y1 - y0;
    slab(f, mid - w / 2, mid + w / 2, z, z + 0.12, y0, y1, paint('plain', board), 'b', 0.22);
    slab(f, mid - w / 2 - 0.03, mid + w / 2 + 0.03, z - 0.02, z + 0.1, y0 - 0.03, y1 + 0.03, paint('brushed', '#4a4d50'), 'f');
    const n = sign ? [...sign].length : 0;
    const jp = Math.min(h * 0.74, (w * 0.32) / Math.max(1, n));
    const room = w - 0.4 - (n ? n * jp + 0.3 : 0);
    if (n) across(f, sign!, mid - w / 2 + 0.2 + (n * jp) / 2, y0 + h / 2, z + 0.135, jp, ink, shine);
    line(f, u.name!, mid + (n ? (n * jp + 0.3) / 2 : 0), y0 + h / 2, z + 0.135, h * 1.12, room, ink, shine);
  };
  if (roofed) panel(ROOF - 0.16, row.high - 0.02, row.high + 0.72, Math.min(wide - 0.3, 6.4));
  else panel(S, head + 0.08, top - 0.08, wide - 0.12);
  // door and windows
  const half = wide < 3 ? 0.5 : u.look === 'market' ? 1.05 : u.look === 'sushi' || u.look === 'izakaya' ? 0.75 : 0.55;
  const at = doorOf(u) - row.frame.long / 2;
  const high = Math.min(head - 0.05, 2.45);
  const japanese = u.look === 'izakaya' || u.look === 'sushi';
  const [d0, d1] = [Math.max(x0 + post, at - half - 0.06), Math.min(x1 - post, at + half + 0.06)];
  const dx = (d0 + d1) / 2;
  const dh = (d1 - d0) / 2 - 0.06;
  door(f, o.glass, dx, dh, high, st.frame, st.shine, japanese);
  for (const [a, b] of [[d0, dx - dh], [dx + dh, d1]] as const) slab(f, a, b, 0, S, FOOT, head, paint(japanese ? 'wood' : 'brushed', st.frame), 'bu');
  slab(f, dx - dh, dx + dh, 0, S - 0.02, high, head, paint(japanese ? 'wood' : 'brushed', st.frame));
  window_(o, u, st, x0 + post, d0, head, 1), window_(o, u, st, d1, x1 - post, head, 2);
  // cloths, lanterns, awning
  if (st.noren && sign) noren(g, dx - dh - 0.05, dx + dh + 0.05, Math.min(high, 2.25), S + 0.06, of(st.noren, u.seed >> 2), sign.length <= 4 ? sign : undefined, u.seed);
  if (st.lanterns && sign) {
    const [n, colours] = st.lanterns;
    const y = roofed ? row.high - 0.42 : head + 0.02;
    const z = roofed ? 1.15 : S + 0.32;
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? (dx < mid ? d1 + 0.35 : d0 - 0.35) : x0 + 0.5 + ((wide - 1) * i) / (n - 1);
      if (!roofed) g.rod([x, y, S], [x, y, z + 0.02], 0.012, paint('brushed', '#2a2a2a'), 4);
      lantern(g, x, y, z, n > 2 ? 0.15 : 0.21, of(colours, i + (u.seed % 3)), sign);
    }
  }
  if (st.awning && !roofed) awning(f, x0 + 0.1, x1 - 0.1, head + 0.03, S + 0.03, of(st.awning, u.seed >> 1), u.seed % 3 === 0, 1.15, 0.5);
  // a small sign hanging under the canopy, across the way of who walks there
  if (roofed) {
    const x = dx < mid ? x1 - 0.5 : x0 + 0.5;
    for (const e of [-0.2, 0.2]) g.rod([x, row.high - 0.42, 1.2 + e], [x, row.high - 0.56, 1.2 + e], 0.008, paint('plain', '#222222'), 3);
    g.box(x, row.high - 1.0, 1.2, 0.1, 0.44, 0.6, paint('plain', board), '', 0.3);
  }
  // a menu in a lit case beside the door
  if (['ramen', 'izakaya', 'sushi', 'cafe'].includes(u.look)) {
    const x = dx < mid ? d1 + 0.02 : d0 - 0.02;
    slab(g, x - 0.17, x + 0.17, S + 0.005, S + 0.06, 1.15, 1.65, paint('wood', '#3a2618')), flat(g, x - 0.14, x + 0.14, 1.18, 1.62, S + 0.066, paint('plain', '#f6f0dc'), 0.7);
    for (let k = 0; k < 7; k++) flat(g, x - 0.11, x + 0.11 - 0.08 * rnd(u.seed, k), 1.23 + k * 0.053, 1.245 + k * 0.053, S + 0.07, paint('plain', '#4a4038'));
  }
}

function hotel(o: Forms, u: Unit, row: Row, x0: number, x1: number): void {
  const { front: f, goods: g } = o;
  const [mid, top] = [(x0 + x1) / 2, row.high];
  const stone = paint('granite', '#a08f82', 1.4);
  const metal = paint('brushed', '#b0a07a');
  const half = Math.min(2.2, (x1 - x0) / 2 - 0.8);
  for (const [a, b] of [[x0, mid - half - 0.3], [mid + half + 0.3, x1]] as const) {
    slab(f, a, b, 0, S, FOOT, 0.5, stone, 'bu'), slab(f, a, b, 0, S, top - 0.7, top, stone);
    const n = Math.max(1, Math.round((b - a) / 2.2));
    for (let k = 0; k <= n; k++) {
      const x = a + ((b - a) * k) / n;
      slab(f, Math.max(a, x - 0.2), Math.min(b, x + 0.2), 0, S, 0.5, top - 0.7, stone, 'but');
      if (k === n) continue;
      const [c, d] = [x + 0.2, a + ((b - a) * (k + 1)) / n - 0.2];
      flat(f, c, d, 0.5, top - 0.7, 0.05, paint('wood', '#8a5f3c'), 0.55);
      // the lobby: a lamp, the back of a chair
      g.ball((c + d) / 2, 2.2, 0.22, 0.16, paint('plain', '#ffe9c0'), 1.6), g.rod([(c + d) / 2, 2.3, 0.22], [(c + d) / 2, top - 0.7, 0.22], 0.008, metal, 3);
      g.box((c + d) / 2, 0.5, 0.2, 0.7, 0.55, 0.25, paint('drape', '#5a2f34'), 'ub', 0.15);
      o.glass.quad([c, 0.5, S - 0.1], [d, 0.5, S - 0.1], [d, top - 0.7, S - 0.1], [c, top - 0.7, S - 0.1], paint('plain'));
    }
  }
  slab(f, mid - half - 0.3, mid - half, 0, S + 0.05, FOOT, top, stone, 'bu'), slab(f, mid + half, mid + half + 0.3, 0, S + 0.05, FOOT, top, stone, 'bu');
  slab(f, mid - half, mid + half, 0, S, 2.8, top, stone);
  for (const x of [mid - half / 2, mid + half / 2]) door(f, o.glass, x, half / 2, 2.8, '#b0a07a', 0.65);
  // a thin roof on two rods, lamps under it, the name on its edge
  slab(f, mid - half - 0.5, mid + half + 0.5, S, 2.6, 3.0, 3.22, metal, 'b');
  for (const e of [-1, 1]) f.rod([mid + e * half, 3.2, 2.3], [mid + e * half, top + 0.3, S], 0.02, metal, 5);
  for (let i = 0; i < 4; i++) g.quad([mid - half + (i + 0.35) * (half / 2), 2.995, 1.2], [mid - half + (i + 0.65) * (half / 2), 2.995, 1.2], [mid - half + (i + 0.65) * (half / 2), 2.995, 1.45], [mid - half + (i + 0.35) * (half / 2), 2.995, 1.45], paint('plain', '#fff1d0'), 2);
  line(f, u.name!, mid, 3.46, 2.55, 0.5, half * 2 + 0.6, '#efe3c2', 0.9);
}

/** Between the shops: house door, plain glass with blinds, or wall. */
function between(o: Forms, u: Unit, row: Row, x0: number, x1: number): void {
  const { front: f } = o;
  const top = row.high - (row.canopy ? 0.42 : 0);
  const stone = paint(row.stone[0], row.stone[1]);
  if (u.look === 'wall') return slab(f, x0, x1, 0, S, FOOT, top, stone, 'bu');
  const mid = (x0 + x1) / 2;
  if (u.look === 'door') {
    const half = Math.min(0.62, (x1 - x0) / 2 - 0.15);
    slab(f, x0, mid - half, 0, S, FOOT, top, stone, 'bu'), slab(f, mid + half, x1, 0, S, FOOT, top, stone, 'bu');
    slab(f, mid - half, mid + half, 0, S, 2.5, top, stone);
    door(f, o.glass, mid, half, 2.5, of(['#6d7175', '#3b2f28', '#c9ccce'], u.seed), 0.22, false, true);
    // a lower panel and a bar at half height: the usual door of such a house
    slab(f, mid - half, mid + half, S - 0.32, S - 0.235, 0.16, 0.8, paint('brushed', of(['#6d7175', '#3b2f28', '#c9ccce'], u.seed)));
    // bells and letter boxes
    if (x1 - mid - half > 0.45) slab(o.goods, mid + half + 0.12, mid + half + 0.36, S, S + 0.02, 1.2, 1.55, paint('brushed', '#c4c6c8'));
    return;
  }
  const sill = 0.45;
  const head = top - 0.45;
  slab(f, x0, x1, 0, S, FOOT, sill, stone, 'bu'), slab(f, x0, x1, 0, S, head, top, stone);
  for (const [a, b] of [[x0, x0 + 0.2], [x1 - 0.2, x1]] as const) slab(f, a, b, 0, S, sill, head, stone, 'but');
  const n = Math.max(1, Math.round((x1 - x0 - 0.4) / 1.7));
  for (let k = 0; k < n; k++) {
    const [a, b] = [x0 + 0.2 + ((x1 - x0 - 0.4) * k) / n, x0 + 0.2 + ((x1 - x0 - 0.4) * (k + 1)) / n];
    // an office: upright blinds, here and there half open
    const shut = rnd(u.seed, k, 1) > 0.35;
    if (shut) f.quad([a, sill, 0.2], [b, sill, 0.2], [b, head, 0.2], [a, head, 0.2], paint('drape', '#d9d8d2', 0.6), 0.08);
    else f.quad([a, sill, 0.1], [b, sill, 0.1], [b, head, 0.1], [a, head, 0.1], paint('panes', '#c4ced2'), POLISHED, quarter(k % 4));
    slab(f, a, a + 0.06, 0.2, S - 0.1, sill, head, paint('brushed', '#5f6468'), 'but');
  }
  slab(f, x0 + 0.2, x1 - 0.2, 0.2, S - 0.1, head - 0.06, head, paint('brushed', '#5f6468'));
  o.glass.quad([x0 + 0.2, sill, S - 0.14], [x1 - 0.2, sill, S - 0.14], [x1 - 0.2, head, S - 0.14], [x0 + 0.2, head, S - 0.14], paint('plain'));
}

/** The whole row; `o`'s frame has its nought in the row's middle on the pavement. */
export function buildRow(o: Forms, row: Row): void {
  const w = row.frame.long;
  const f = o.front;
  for (const u of row.units) {
    const [x0, x1] = [u.x0 - w / 2, u.x1 - w / 2];
    if (u.look === 'hotel') hotel(o, u, row, x0, x1);
    else if (u.look === 'glass' || u.look === 'door' || u.look === 'wall') between(o, u, row, x0, x1);
    else shop(o, u, row, x0, x1);
  }
  const stone = paint(row.stone[0], row.stone[1]);
  if (row.canopy) {
    const pale = paint('stucco', '#d6d2c8');
    slab(f, -w / 2, w / 2, 0, ROOF, row.high - 0.42, row.high - 0.28, pale, 'b');
    slab(f, -w / 2, w / 2, 0, ROOF + 0.04, row.high - 0.28, row.high - 0.12, paint('stucco', '#bdb9b0'), 'b');
    for (let x = -w / 2 + 1; x < w / 2; x += 2.1) o.goods.turned(x, 1.0, [[0, row.high - 0.425], [0.1, row.high - 0.424]], 8, paint('plain', '#fff1d0'), 1.8);
    slab(f, -w / 2, w / 2, 0, S, row.high - 0.12, row.high, stone);
  } else slab(f, -w / 2, w / 2, 0, S + 0.08, row.high - 0.02, row.high + 0.08, stone, 'b');
  for (const e of [-1, 1]) f.quad([(e * w) / 2, FOOT, e > 0 ? S : 0], [(e * w) / 2, FOOT, e > 0 ? 0 : S], [(e * w) / 2, row.high, e > 0 ? 0 : S], [(e * w) / 2, row.high, e > 0 ? S : 0], stone);
}

/** A thing on the pavement, its foot at the form's nought; the wall runs along x behind it. */
export function buildRowThing(f: Form, t: Thing): void {
  const { unit: u, n } = t;
  const st = STYLES[u.look as keyof typeof STYLES] as Style | undefined;
  const colour = st ? of(st.board, u.seed) : '#2a2622';
  const ink = st ? st.ink[st.board.indexOf(colour) % st.ink.length]! : '#ffffff';
  if (t.kind === 'table') return buildThing(f, { kind: 'table', x: 0, y: 0, z: 0, turn: 0, of: '', n });
  if (t.kind === 'board') {
    // two boards leaning on each other, set across the pavement
    f.at(0, 0, 0, (rnd(n, 1) - 0.5) * 0.9, () => {
      const wood = paint('wood', n % 2 ? '#8a5a34' : '#33302d');
      for (const side of [AS_IS, BACK]) f.in(side, () => {
        f.quad([-0.3, 0.02, 0.24], [0.3, 0.02, 0.24], [0.3, 1.05, 0.03], [-0.3, 1.05, 0.03], wood);
        f.quad([-0.25, 0.14, 0.222], [0.25, 0.14, 0.222], [0.25, 0.98, 0.052], [-0.25, 0.98, 0.052], paint('plain', n % 3 ? '#23282a' : '#f3efe2'), 0.05);
        const pen = n % 3 ? '#f1ead8' : '#8f1d18';
        // the board leans: every line lies on its slope
        const lean = (y: number): number => 0.226 - (y - 0.14) * 0.202;
        const { rect, wide } = place(OWN[n % 3]!);
        const h = 0.48 / wide;
        f.quad([-0.24, 0.92 - h, lean(0.92 - h) + 0.008], [0.24, 0.92 - h, lean(0.92 - h) + 0.008], [0.24, 0.92, lean(0.92) + 0.008], [-0.24, 0.92, lean(0.92) + 0.008], paint('signs', pen), 0.05, rect);
        for (let k = 0; k < 7; k++) {
          const y = 0.24 + k * 0.075;
          f.quad([-0.2, y, lean(y) + 0.006], [0.2 - 0.12 * rnd(n, k, 2), y, lean(y) + 0.006], [0.2 - 0.12 * rnd(n, k, 2), y + 0.02, lean(y + 0.02) + 0.006], [-0.2, y + 0.02, lean(y + 0.02) + 0.006], paint('plain', pen));
        }
      });
    });
  } else if (t.kind === 'banner') {
    // a cloth on a bent pole in a foot filled with water
    const pole = paint('brushed', '#d8d9da');
    f.turned(0, 0, [[0.2, 0], [0.2, 0.09], [0.06, 0.16], [0, 0.16]], 10, paint('plain', '#eceae4'));
    f.rod([0, 0.1, 0], [0, 2.35, 0], 0.014, pole, 5), f.rod([0, 2.33, 0], [0.56, 2.33, 0], 0.01, pole, 4);
    const cloth = colour === '#e9e4d8' || colour === '#f4efe4' ? '#b3231d' : colour;
    const word = [...(u.sign ?? '')];
    for (const e of [1, -1]) f.quad([e > 0 ? 0.02 : 0.56, 0.55, 0.004 * e], [e > 0 ? 0.56 : 0.02, 0.55, 0.004 * e], [e > 0 ? 0.56 : 0.02, 2.32, 0.004 * e], [e > 0 ? 0.02 : 0.56, 2.32, 0.004 * e], paint('drape', cloth), 0.05);
    const h = Math.min(0.42, 1.55 / Math.max(1, word.length));
    const pen = cloth === '#b3231d' ? '#fff4dc' : ink;
    down(f, word.join(''), 0.29, 2.2, 0.012, h, pen, 0.05);
    f.in(BACK, () => down(f, word.join(''), -0.29, 2.2, 0.012, h, pen, 0.05));
  } else if (t.kind === 'crates') {
    // fruit and vegetables in boxes on a slanting stand
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) {
      const [x, y, z] = [-0.5 + i * 0.5, 0.32 + r * 0.24, 0.16 - r * 0.32];
      f.box(x, 0, z, 0.47, y, 0.29, paint('plain', '#2f5f43'), 'ub');
      f.box(x, y, z, 0.47, 0.12, 0.29, paint('wood', '#c29a68'), 'ut');
      const fruit = of(['#e98a2c', '#c7412f', '#8fae4a', '#f0d34a', '#6f8a45', '#7b3f6a'], n + r * 3 + i);
      for (let k = 0; k < 8; k++) f.ball(x - 0.165 + (k % 4) * 0.11, y + 0.12, z - 0.06 + Math.floor(k / 4) * 0.12, 0.06, paint('plain', fruit), 0, [1, 0.85, 1], 6);
      flat(f, x - 0.07, x + 0.07, y + 0.02, y + 0.11, z + 0.15, paint('plain', '#f6e76a'));
    }
  } else if (t.kind === 'rack') {
    // magazines and cards on a stand
    const wire = paint('brushed', '#5d6266');
    for (const e of [-1, 1]) f.rod([e * 0.56, 0, 0.2], [e * 0.56, 1.1, -0.12], 0.014, wire, 4), f.rod([e * 0.56, 0, -0.2], [e * 0.56, 1.1, -0.12], 0.014, wire, 4);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) {
      const [x, y, z] = [-0.45 + i * 0.225, 0.2 + r * 0.22, 0.16 - r * 0.064];
      f.quad([x - 0.1, y, z], [x + 0.1, y, z], [x + 0.1, y + 0.25, z - 0.05], [x - 0.1, y + 0.25, z - 0.05], paint('plain', of(['#d9443a', '#f0d34a', '#3c6f86', '#e7a9b0', '#f3f0e6', '#5b3458', '#e98a2c'], Math.floor(rnd(n, r, i) * 70))));
    }
  } else if (t.kind === 'lamp') {
    // a paper lamp in a wooden house of its own, with a small roof
    const wood = paint('wood', '#3a2618');
    f.box(0, 0, 0, 0.3, 0.1, 0.3, paint('granite', '#6a6764')), f.box(0, 0.1, 0, 0.08, 0.3, 0.08, wood);
    f.box(0, 0.4, 0, 0.28, 0.58, 0.28, paint('plain', '#f6ecd2'), '', 0.9);
    for (const x of [-0.14, 0.14]) for (const z of [-0.14, 0.14]) f.box(x, 0.38, z, 0.035, 0.63, 0.035, wood);
    f.turned(0, 0, [[0.3, 0.99], [0.29, 1.03], [0.05, 1.2], [0, 1.22]], 4, wood, 0, true);
    const word = u.sign ? [...u.sign].slice(0, 3).join('') : '';
    for (const side of [AS_IS, BACK]) f.in(side, () => down(f, word, 0, 0.95, 0.145, Math.min(0.24, 0.52 / Math.max(1, word.length)), '#1b1716', 0));
  } else {
    // a pot with bamboo
    f.turned(0, 0, [[0.15, 0], [0.21, 0.42], [0.22, 0.44], [0.19, 0.44], [0.18, 0.38], [0, 0.38]], 10, paint('stucco', n % 2 ? '#2f3437' : '#7a4a34', 0.6));
    for (let k = 0; k < 5; k++) {
      const [x, z, h] = [(rnd(n, k, 1) - 0.5) * 0.24, (rnd(n, k, 2) - 0.5) * 0.24, 1.1 + rnd(n, k, 3) * 0.7];
      f.rod([x, 0.38, z], [x * 1.6, h, z * 1.6], 0.012, paint('plain', '#7d9a4a'), 4);
      for (let l = 0; l < 7; l++) {
        const [y, a] = [0.7 + ((h - 0.7) * l) / 6, rnd(n, k, l + 4) * 6.28];
        const [px, pz] = [x * (1 + y * 0.4), z * (1 + y * 0.4)];
        const [ex, ez] = [Math.cos(a) * 0.2, Math.sin(a) * 0.2];
        f.tri([px, y, pz], [px + ex - ez * 0.12, y + 0.02, pz + ez + ex * 0.12], [px + ex * 1.3, y - 0.05, pz + ez * 1.3], paint('leaf', '#5f7d3c', 0.3)), f.tri([px, y, pz], [px + ex * 1.3, y - 0.05, pz + ez * 1.3], [px + ex + ez * 0.12, y + 0.02, pz + ez - ex * 0.12], paint('leaf', '#6f8a45', 0.3));
      }
    }
  }
}

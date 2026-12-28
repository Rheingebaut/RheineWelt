// The house fronts of the avenue: shops on the ground floor, and a skin over the plain storeys above them. Built in the
// front's own frame (plan.ts): x along it, y above its pavement, z out into the street; the old wall is at z = 0.
import { rnd } from '../riverside/look';
import type { Paint, V } from '../riverside/shape';
import type { Form } from './form';
import { chair, dice, display, letters, type Dice } from './goods';
import { paint, POLISHED, quarter, type LayerName } from './look';
import { DEEP, SKIN, type Front, type Shop, type StyleName, type Thing, type Unit } from './plan';

type Kind = 'sash' | 'grid' | 'band' | 'curtain' | 'triple';
interface Style {
  wall: [LayerName, string];
  /** Sills, bands, surrounds. */
  trim: [LayerName, string];
  /** Round the shops. */
  base: [LayerName, string];
  /** Window bars, shop frames. */
  frame: string;
  kind: Kind;
  /** Width of a bay, and of the window in it (0..1). */
  bay: number;
  open: number;
  storey: number;
  arch?: boolean;
  /** Little roofs over the windows of the first floor. */
  gables?: boolean;
  balconies?: boolean;
  /** Pillars through all storeys, metres out. */
  pillars?: number;
  /** How far the cornice stands out. */
  cornice: number;
  /** The first storey in rough blocks. */
  rustic?: boolean;
  /** Middle bays stand out as an oriel. */
  oriel?: boolean;
}
const S = SKIN;
export const STYLES: Record<StyleName, Style> = {
  gruender: { wall: ['stucco', '#e4d7bd'], trim: ['stucco', '#f5eedf'], base: ['limestone', '#cfc2a6'], frame: '#f4f1e8', kind: 'sash', bay: 2.7, open: 0.46, storey: 3.9, gables: true, balconies: true, cornice: 0.65 },
  gruender2: { wall: ['stucco', '#c9d0c4'], trim: ['stucco', '#f0efe6'], base: ['marble', '#3b3f3d'], frame: '#f6f5ef', kind: 'sash', bay: 2.5, open: 0.48, storey: 3.8, gables: true, oriel: true, cornice: 0.6 },
  palace: { wall: ['limestone', '#e2d8c2'], trim: ['limestone', '#efe8d8'], base: ['rustic', '#c9bda5'], frame: '#4a4034', kind: 'sash', bay: 3.0, open: 0.5, storey: 4.1, arch: true, balconies: true, pillars: 0.2, rustic: true, cornice: 0.8 },
  arches: { wall: ['stucco', '#d9b98e'], trim: ['limestone', '#efe5cf'], base: ['limestone', '#e8dcc4'], frame: '#2f4a3c', kind: 'sash', bay: 2.8, open: 0.55, storey: 3.9, arch: true, oriel: true, cornice: 0.5 },
  arches2: { wall: ['limestone', '#cdbfa6'], trim: ['limestone', '#e6dcc6'], base: ['marble', '#5a2a26'], frame: '#efe9dc', kind: 'sash', bay: 3.1, open: 0.56, storey: 3.9, arch: true, balconies: true, cornice: 0.55 },
  grid: { wall: ['travertine', '#efe6d3'], trim: ['travertine', '#fff7e6'], base: ['travertine', '#d8ccb4'], frame: '#a88b52', kind: 'grid', bay: 2.4, open: 0.74, storey: 3.45, cornice: 0.4 },
  travertine: { wall: ['travertine', '#dccbb0'], trim: ['brushed', '#b89a62'], base: ['marble', '#e9e4da'], frame: '#8a7142', kind: 'grid', bay: 3.2, open: 0.8, storey: 3.5, pillars: 0.12, cornice: 0.25 },
  limestone: { wall: ['limestone', '#e6e0d2'], trim: ['limestone', '#f4efe4'], base: ['granite', '#4c4a4c'], frame: '#3b3d40', kind: 'grid', bay: 2.1, open: 0.62, storey: 3.5, cornice: 0.5 },
  granite: { wall: ['granite', '#6d6a6c'], trim: ['brushed', '#c2c4c6'], base: ['granite', '#3a383b'], frame: '#b9bcc0', kind: 'grid', bay: 2.9, open: 0.78, storey: 3.5, cornice: 0.2 },
  bands: { wall: ['marble', '#efece6'], trim: ['brushed', '#8f9296'], base: ['marble', '#26282a'], frame: '#6d7175', kind: 'band', bay: 1.6, open: 0.96, storey: 3.4, cornice: 0.15 },
  curtain: { wall: ['brushed', '#565b60'], trim: ['brushed', '#aeb3b7'], base: ['granite', '#5a5a5e'], frame: '#9ba0a4', kind: 'curtain', bay: 1.5, open: 0.95, storey: 3.5, cornice: 0.12 },
  brick: { wall: ['brick', '#8e4d3a'], trim: ['limestone', '#e0d4ba'], base: ['limestone', '#cbbd9f'], frame: '#efeade', kind: 'sash', bay: 2.4, open: 0.54, storey: 3.7, cornice: 0.45 },
  pavilion: { wall: ['marble', '#e6e2d9'], trim: ['brushed', '#b89a62'], base: ['marble', '#2f3a36'], frame: '#b89a62', kind: 'curtain', bay: 1.9, open: 0.94, storey: 3.4, cornice: 0.5 },
  // the department store of 1915 on the square: pillars, three narrow windows between them, a low storey on top
  sandstone: { wall: ['limestone', '#d6bf98'], trim: ['limestone', '#e6d3b0'], base: ['limestone', '#cdb58d'], frame: '#efece2', kind: 'triple', bay: 5.05, open: 0.76, storey: 3.75, pillars: 0.42, cornice: 0.7 },
};

const at = (l: readonly [LayerName, string]): Paint => paint(l[0], l[1]);

/** The wall above the shops, `y0` … `y1`. */
function storeys(f: Form, w: number, y0: number, y1: number, st: Style, r: Dice): void {
  const [wall, trim, frame] = [at(st.wall), at(st.trim), paint('stucco', st.frame, 0.5)];
  const n = Math.max(1, Math.round((y1 - y0 - 0.5) / st.storey));
  const high = (y1 - y0 - 0.45) / n;
  const m = Math.max(1, Math.round((w - 0.4) / st.bay));
  const bay = w / m;
  const oriel = st.oriel && m >= 3 ? [Math.floor(m / 2) - (m % 2 ? 0 : 1), Math.floor(m / 2)] : null;
  const flat = (x0: number, x1: number, a: number, b: number, z: number, p = wall): void => void (x1 - x0 > 0.001 && b - a > 0.001 && f.quad([x0, a, z], [x1, a, z], [x1, b, z], [x0, b, z], p));
  for (let s = 0; s < n; s++) {
    const [a, b] = [y0 + s * high, y0 + (s + 1) * high];
    const last = s === n - 1;
    const own = st.rustic && s === 0 ? paint('rustic', st.wall[1]) : wall;
    for (let i = 0; i < m; i++) {
      const z = S + (oriel && i >= oriel[0]! && i <= oriel[1]! && s > 0 && !last ? 0.75 : 0);
      const [x0, x1] = [-w / 2 + i * bay, -w / 2 + (i + 1) * bay];
      const mid = (x0 + x1) / 2;
      const half = (bay * st.open) / 2;
      const low = st.kind === 'sash' ? 0.55 : st.kind === 'triple' ? 0.75 : st.kind === 'curtain' ? 0.35 : 0.85;
      const top = last && st.kind === 'triple' ? high - 0.9 : high - (st.kind === 'curtain' ? 0.12 : st.arch ? 0.95 : 0.55);
      const [p, q] = [a + low, a + top];
      flat(x0, mid - half, a, b, z, own), flat(mid + half, x1, a, b, z, own);
      flat(mid - half, mid + half, a, p, z, st.kind === 'curtain' ? paint('granite', '#3d4246') : own);
      const inner = z - 0.24;
      const lit = r(s * 31 + i) > 0.62 ? 0.75 : 0;
      if (st.arch) {
        // round head
        const N = 8;
        for (let k = 0; k < N; k++) {
          const [t0, t1] = [(k / N) * Math.PI, ((k + 1) / N) * Math.PI];
          const rise = Math.min(half, 0.6);
          const [c, d]: [V, V] = [[mid + Math.cos(t0) * half, q + Math.sin(t0) * rise, z], [mid + Math.cos(t1) * half, q + Math.sin(t1) * rise, z]];
          f.quad(c, [c[0], b, z], [d[0], b, z], d, own);
          f.quad([c[0], c[1], inner], c, d, [d[0], d[1], inner], trim);
          f.tri([mid, q, inner], [c[0], c[1], inner], [d[0], d[1], inner], paint('plain', '#4a5358'), lit);
          const g = (v: V, k2: number): V => [mid + (v[0] - mid) * k2, q + (v[1] - q) * k2, z + 0.05];
          f.quad(g(c, 1), g(c, 1.17), g(d, 1.17), g(d, 1), trim);
        }
      } else flat(mid - half, mid + half, q, b, z, own);
      // reveals, pane, bars
      f.quad([mid - half, p, z], [mid - half, p, inner], [mid - half, q, inner], [mid - half, q, z], trim);
      f.quad([mid + half, p, inner], [mid + half, p, z], [mid + half, q, z], [mid + half, q, inner], trim);
      f.quad([mid - half, p, z], [mid + half, p, z], [mid + half, p, inner], [mid - half, p, inner], trim);
      if (!st.arch) f.quad([mid - half, q, inner], [mid + half, q, inner], [mid + half, q, z], [mid - half, q, z], trim);
      const parts = st.kind === 'triple' ? 3 : 1;
      for (let k = 0; k < parts; k++) {
        const [g0, g1] = [mid - half + (2 * half * k) / parts, mid - half + (2 * half * (k + 1)) / parts];
        f.quad([g0, p, inner], [g1, p, inner], [g1, q, inner], [g0, q, inner], paint('panes', '#ffffff'), lit || POLISHED, quarter(Math.floor(r(s * 17 + i * 3 + k) * 4)));
        if (k) f.block(g0 - 0.16, g0 + 0.16, inner - 0.02, z - 0.02, [p, p], [q, q], trim, 'ubt');
      }
      const bar = (u0: number, u1: number, v0: number, v1: number): void => f.quad([u0, v0, inner + 0.05], [u1, v0, inner + 0.05], [u1, v1, inner + 0.05], [u0, v1, inner + 0.05], frame);
      for (const e of [-1, 1]) bar(...([mid + e * half - (e > 0 ? 0.07 : 0), mid + e * half + (e > 0 ? 0 : 0.07)] as [number, number]), p, q);
      bar(mid - half, mid + half, p, p + 0.07), bar(mid - half, mid + half, q - 0.07, q);
      if (st.kind === 'sash') bar(mid - 0.04, mid + 0.04, p, q), bar(mid - half, mid + half, p + (q - p) * 0.68, p + (q - p) * 0.68 + 0.08);
      if (st.kind === 'grid' || st.kind === 'curtain') bar(mid - 0.03, mid + 0.03, p, q);
      if (st.kind === 'triple') for (const e of [-1, 0, 1]) bar(mid + (e * half * 2) / 3 - 0.03, mid + (e * half * 2) / 3 + 0.03, p, q), bar(mid - half, mid + half, p + (q - p) * 0.66, p + (q - p) * 0.66 + 0.06);
      // sill, surround, gable
      if (st.kind !== 'curtain' && st.kind !== 'band') f.block(mid - half - 0.12, mid + half + 0.12, z, z + 0.16, [p - 0.13, p - 0.13], [p, p], trim, 'b');
      if (st.kind === 'sash' && !st.arch) for (const e of [-1, 1]) f.block(mid + e * half + (e > 0 ? 0 : -0.16), mid + e * half + (e > 0 ? 0.16 : 0), z, z + 0.06, [p, p], [q + 0.16, q + 0.16], trim, 'bu');
      if (st.gables && s < 2 && i % 2 === s % 2) {
        f.quad([mid - half - 0.25, q + 0.2, z + 0.02], [mid + half + 0.25, q + 0.2, z + 0.02], [mid + half + 0.25, q + 0.22, z + 0.26], [mid - half - 0.25, q + 0.22, z + 0.26], trim);
        for (const e of [-1, 1]) f.quad([mid + e * (half + 0.25), q + 0.22, z + 0.26], [mid, q + 0.62, z + 0.26], [mid, q + 0.62, z], [mid + e * (half + 0.25), q + 0.22, z], trim);
        f.tri([mid - half - 0.25, q + 0.22, z + 0.24], [mid + half + 0.25, q + 0.22, z + 0.24], [mid, q + 0.6, z + 0.24], trim);
      } else if (st.gables) f.block(mid - half - 0.22, mid + half + 0.22, z, z + 0.2, [q + 0.18, q + 0.18], [q + 0.32, q + 0.32], trim, 'b');
      if (st.balconies && s >= 1 && !last && (i + s) % 2 === 0) railing(f, mid - bay * 0.42, mid + bay * 0.42, a + 0.25, z, 0.85);
      // the oriel's sides
      if (z > S + 0.1) {
        if (i === oriel![0]) f.quad([x0, a, S], [x0, a, z], [x0, b, z], [x0, b, S], wall);
        if (i === oriel![1]) f.quad([x1, a, z], [x1, a, S], [x1, b, S], [x1, b, z], wall);
        if (s === 1) f.quad([x0, a, S], [x1, a, S], [x1, a, z], [x0, a, z], trim);
        if (s === n - 2) f.quad([x0, b, z], [x1, b, z], [x1, b + 0.35, S], [x0, b + 0.35, S], paint('brushed', '#5f8f7c'));
      }
    }
    // a band between storeys
    if (st.kind === 'sash' || st.kind === 'grid') f.block(-w / 2, w / 2, S, S + (s === 0 ? 0.2 : 0.09), [a - 0.1, a - 0.1], [a + 0.1, a + 0.1], trim, 'b');
    if (st.kind === 'triple' && last) f.block(-w / 2, w / 2, S, S + 0.5, [a - 0.05, a - 0.05], [a + 0.25, a + 0.25], trim, 'b');
  }
  if (st.pillars) for (let i = 0; i <= m; i++) {
    const [x, half] = [-w / 2 + i * bay, st.kind === 'triple' ? 0.52 : 0.24];
    const top = st.kind === 'triple' ? y1 - 0.45 - high : y1 - 0.45;
    const [a, b] = [Math.max(-w / 2, x - half), Math.min(w / 2, x + half)];
    f.block(a, b, S, S + st.pillars, [y0, y0], [top, top], wall, 'b', st.kind === 'triple' ? 0.05 : 0);
    f.block(a - 0.05, b + 0.05, S, S + st.pillars + 0.1, [top - 0.4, top - 0.4], [top, top], trim, 'b');
    if (st.kind === 'triple') for (let k = 0; k < 3; k++) f.block(a + 0.14 + k * 0.28, a + 0.3 + k * 0.28, S + st.pillars, S + st.pillars + 0.05, [y0 + 0.6, y0 + 0.6], [top - 0.7, top - 0.7], trim, 'bu');
  }
  // cornice, and what closes the skin at the top
  const c = st.cornice;
  f.block(-w / 2, w / 2, 0, S + c * 0.5, [y1 - 0.45, y1 - 0.45], [y1 - 0.25, y1 - 0.25], trim, 'b');
  f.block(-w / 2, w / 2, 0, S + c, [y1 - 0.25, y1 - 0.25], [y1 + 0.05, y1 + 0.05], trim, 'b');
  if (c >= 0.6) for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) f.box(x, y1 - 0.5, S + c * 0.35, 0.16, 0.25, c * 0.7, trim, 'bt');
  for (const e of [-1, 1]) f.quad([(e * w) / 2, y0, e > 0 ? S : 0], [(e * w) / 2, y0, e > 0 ? 0 : S], [(e * w) / 2, y1, e > 0 ? 0 : S], [(e * w) / 2, y1, e > 0 ? S : 0], wall);
}

/** Iron rail of a small balcony with its slab. */
function railing(f: Form, x0: number, x1: number, y: number, z: number, out: number): void {
  const iron = paint('plain', '#1d2021');
  f.block(x0, x1, z, z + out, [y - 0.16, y - 0.16], [y, y], paint('stucco', '#e6decb'), 'b');
  for (const h of [0.12, 0.98]) f.rod([x0, y + h, z + out - 0.05], [x1, y + h, z + out - 0.05], 0.022, iron, 4), f.rod([x0, y + h, z], [x0, y + h, z + out - 0.05], 0.022, iron, 4), f.rod([x1, y + h, z], [x1, y + h, z + out - 0.05], 0.022, iron, 4);
  const n = Math.round((x1 - x0) / 0.16);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    f.quad([x - 0.011, y + 0.12, z + out - 0.05], [x + 0.011, y + 0.12, z + out - 0.05], [x + 0.011, y + 0.98, z + out - 0.05], [x - 0.011, y + 0.98, z + out - 0.05], iron);
  }
}

/** What stands behind a shop's window. */
const BACK: Partial<Record<Shop, [LayerName, string, number]>> = {
  dress: ['drape', '#e9dfcc', 0.5], suit: ['wood', '#7a5434', 0.4], fur: ['drape', '#5a2430', 0.45], shoes: ['shelves', '#ffffff', 0.7], bags: ['shelves', '#ffffff', 0.7], jewels: ['drape', '#1d2c50', 0.5], optic: ['stucco', '#eef1f0', 0.7],
  books: ['books', '#ffffff', 0.6], sweets: ['marble', '#f3e6d8', 0.7], cafe: ['wood', '#8a5a34', 0.55], perfume: ['shelves', '#fff3ee', 0.8], china: ['shelves', '#ffffff', 0.75], art: ['stucco', '#f2efe8', 0.75], hats: ['drape', '#8fa3a0', 0.5],
  bank: ['wood', '#6b4a30', 0.45], hotel: ['wood', '#7a4a2a', 0.6], flowers: ['stucco', '#cfdcc6', 0.65], passage: ['marble', '#efe4cf', 0.8],
};
interface Pane { x0: number; x1: number; y0: number; y1: number; z: number }

/** Where the windows and the door of a shop are; x from its middle. */
export function panes(w: number, high: number, shop: Shop, i: number): { windows: Pane[]; door: Pane } {
  const [y0, y1] = [shop === 'bank' || shop === 'hotel' ? 0.75 : shop === 'cafe' ? 0.25 : 0.42, high - 1.12];
  const wide = shop === 'passage' ? Math.min(4.4, w - 2.2) : shop === 'cafe' || shop === 'hotel' ? 1.9 : 1.35;
  // the door in the middle, or to one side in a narrow shop
  const mid = w > 7.2 || shop === 'passage' || shop === 'hotel' ? 0 : (i % 2 ? 1 : -1) * (w / 2 - wide / 2 - 0.55);
  const e = w / 2 - 0.42;
  const windows: Pane[] = [];
  for (const [a, b] of [[-e, mid - wide / 2 - 0.12], [mid + wide / 2 + 0.12, e]] as const) if (b - a > 0.9) windows.push({ x0: a, x1: b, y0, y1, z: 0.12 });
  return { windows, door: { x0: mid - wide / 2, x1: mid + wide / 2, y0: 0, y1: shop === 'passage' ? high - 0.7 : y1 - 0.25, z: shop === 'passage' ? -DEEP : -1.15 } };
}

/** One shop without what lies in its windows. `drop` = how much lower the pavement is at its ends than at the frame's nought. */
function shopfront(f: Form, w: number, high: number, u: Unit, st: Style, i: number, sign: string | null): void {
  const { windows, door } = panes(w, high, u.shop, i);
  const stone = at(st.base);
  const brass = i % 3;
  const metal = paint('brushed', brass === 0 ? '#c79a4c' : brass === 1 ? '#3b2f28' : '#c9ccce');
  const back = BACK[u.shop] ?? ['stucco', '#f0ead8', 0.6];
  const [deep, foot] = [-DEEP, -0.5];
  const top = high - 1.12;
  // pillars at both ends and beside the door
  for (const e of [-1, 1]) {
    f.block(e > 0 ? w / 2 - 0.42 : -w / 2, e > 0 ? w / 2 : -w / 2 + 0.42, -0.4, S + 0.1, [foot, foot], [high, high], stone, 'bu');
    f.block(e > 0 ? w / 2 - 0.46 : -w / 2, e > 0 ? w / 2 : -w / 2 + 0.46, -0.1, S + 0.16, [foot, foot], [0.4, 0.4], paint('granite', '#55524f'), 'bu');
  }
  // the board with the name, and a moulding over it
  f.block(-w / 2 + 0.42, w / 2 - 0.42, 0, S + 0.02, [top + 0.12, top + 0.12], [high, high], i % 4 === 1 ? paint('wood', '#3a2618') : i % 4 === 3 ? paint('marble', '#1c1f20') : stone, 'b', i % 2 ? POLISHED : 0);
  f.block(-w / 2, w / 2, 0, S + 0.26, [high - 0.12, high - 0.12], [high + 0.1, high + 0.1], at(st.trim), 'b');
  if (sign) letters(f, sign, 0, (top + high) / 2 + 0.02, S + 0.09, 0.62, w - 1.3, i % 4 === 1 || i % 4 === 3 ? '#e9c877' : i % 4 === 2 ? '#f5efe0' : '#4a3216', i % 4 === 0 ? 0.35 : 1.5);
  // one room behind all of it
  const shine = back[2];
  const wall = u.shop === 'passage' ? paint('marble', back[1]) : paint(back[0], back[1], back[0] === 'books' || back[0] === 'shelves' ? 2.2 : undefined);
  f.quad([-w / 2 + 0.1, 0, deep], [w / 2 - 0.1, 0, deep], [w / 2 - 0.1, top + 0.3, deep], [-w / 2 + 0.1, top + 0.3, deep], wall, [shine * 0.6, shine * 0.6, shine, shine]);
  for (const e of [-1, 1]) f.quad([e * (w / 2 - 0.1), 0, e > 0 ? 0 : deep], [e * (w / 2 - 0.1), 0, e > 0 ? deep : 0], [e * (w / 2 - 0.1), top + 0.3, e > 0 ? deep : 0], [e * (w / 2 - 0.1), top + 0.3, e > 0 ? 0 : deep], paint('stucco', '#efe6d4'), shine * 0.7);
  f.quad([-w / 2, top + 0.13, deep], [w / 2, top + 0.13, deep], [w / 2, top + 0.13, 0.1], [-w / 2, top + 0.13, 0.1], paint('stucco', '#fff8e8'), 1.2);
  f.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 0, deep], [-w / 2, 0, deep], paint(i % 2 ? 'parquet' : 'marble', i % 2 ? '#b98a5c' : '#e9dfcd'), 0.18);
  for (const p of windows) {
    // the floor of the window, its foot, frame and bars
    f.block(p.x0, p.x1, -1.75, S, [foot, foot], [p.y0, p.y0], stone, 'bu');
    f.quad([p.x0, p.y0 + 0.005, 0.1], [p.x1, p.y0 + 0.005, 0.1], [p.x1, p.y0 + 0.005, -1.75], [p.x0, p.y0 + 0.005, -1.75], paint(u.shop === 'jewels' ? 'stucco' : 'wood', u.shop === 'jewels' ? '#24314f' : '#d3b48a'), 0.4);
    f.block(p.x0 - 0.04, p.x1 + 0.04, p.z - 0.04, p.z + 0.1, [p.y0, p.y0], [p.y0 + 0.07, p.y0 + 0.07], metal, 'b', POLISHED);
    f.block(p.x0 - 0.04, p.x1 + 0.04, p.z - 0.04, p.z + 0.1, [p.y1, p.y1], [p.y1 + 0.13, p.y1 + 0.13], metal, 'b', POLISHED);
    const n = Math.max(1, Math.round((p.x1 - p.x0) / 2.3));
    for (let k = 0; k <= n; k++) f.box(p.x0 + ((p.x1 - p.x0) * k) / n, p.y0, p.z, 0.07, p.y1 - p.y0, 0.09, metal, 'ut', POLISHED);
    if (i % 3 === 1) f.box((p.x0 + p.x1) / 2, p.y1 - 0.62, p.z, p.x1 - p.x0, 0.05, 0.07, metal, 'lr', POLISHED);
  }
  // the way in: sides, lintel, two leaves of glass with long handles
  for (const e of [door.x0 - 0.06, door.x1 + 0.06]) f.block(e - 0.06, e + 0.06, door.z, S, [foot, foot], [top + 0.13, top + 0.13], stone, 'bt');
  f.block(door.x0, door.x1, -0.1, S, [door.y1, door.y1], [top + 0.13, top + 0.13], stone, 'b');
  f.quad([door.x0, 0.015, S], [door.x1, 0.015, S], [door.x1, 0.015, door.z], [door.x0, 0.015, door.z], paint('marble', '#8f8778'), 0.05);
  if (u.shop === 'passage') {
    // an arcade: the picture goes on inside, ribs of light under a glass roof
    for (let k = 0; k < 4; k++) f.bow(0, door.y1 - 1.0, 0.1 - k * 0.75, (door.x1 - door.x0) / 2, 0.06, metal, 0.6, 12);
    f.quad([door.x0, 0, deep + 0.05], [door.x1, 0, deep + 0.05], [door.x1, door.y1, deep + 0.05], [door.x0, door.y1, deep + 0.05], paint('shelves', '#fff2dc', 1.1), 0.9);
    f.ball(0, door.y1 - 0.9, -0.8, 0.2, paint('plain', '#fff1cf'), 2.2);
  } else {
    const mid = (door.x0 + door.x1) / 2;
    for (const x of [door.x0 + 0.04, mid, door.x1 - 0.04]) f.box(x, 0, door.z, 0.08, door.y1, 0.06, metal, 'ut', POLISHED);
    f.box(mid, door.y1 - 0.62, door.z, door.x1 - door.x0, 0.08, 0.06, metal, 'lr', POLISHED);
    f.box(mid, 0, door.z, door.x1 - door.x0, 0.2, 0.05, metal, 'lru', POLISHED);
    for (const e of [-1, 1]) f.rod([mid + e * 0.12, 0.85, door.z + 0.09], [mid + e * 0.12, 1.5, door.z + 0.09], 0.02, paint('brushed', '#d9ae55'), 6, POLISHED);
  }
  if (u.awning) for (const p of windows) awning(f, p.x0 - 0.1, p.x1 + 0.1, top + 0.1, S + 0.03, u.awning, i % 3 === 0);
  // lamps over the name
  if (i % 4 === 1 || i % 4 === 2) for (let x = -w / 2 + 1.2; x < w / 2 - 0.8; x += 1.9) f.rod([x, high - 0.02, S + 0.1], [x, high + 0.02, S + 0.42], 0.014, metal, 4), f.ball(x, high - 0.02, S + 0.42, 0.055, paint('plain', '#fff0cc'), 2.4, [1.3, 0.8, 1], 6);
}

/** Cloth on a frame, with a valance; striped or plain. */
export function awning(f: Form, x0: number, x1: number, y: number, z: number, colour: string, striped: boolean, out = 1.25, fall = 0.62): void {
  const n = Math.max(1, Math.round((x1 - x0) / (striped ? 0.32 : 0.9)));
  for (let i = 0; i < n; i++) {
    const p = paint('stucco', striped && i % 2 ? '#f0e9d9' : colour, 0.5);
    const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const [m, sag] = [z + out * 0.5, y - fall * 0.5 - 0.035];
    f.quad([a, sag, m], [b, sag, m], [b, y, z], [a, y, z], p, 0.03), f.quad([a, y - fall, z + out], [b, y - fall, z + out], [b, sag, m], [a, sag, m], p, 0.03);
    const c = (a + b) / 2;
    f.quad([a, y - fall - 0.17, z + out + 0.01], [c, y - fall - 0.24, z + out + 0.01], [c, y - fall, z + out], [a, y - fall, z + out], p, 0.03);
    f.quad([c, y - fall - 0.24, z + out + 0.01], [b, y - fall - 0.17, z + out + 0.01], [b, y - fall, z + out], [c, y - fall, z + out], p, 0.03);
  }
  for (const x of [x0, x1]) f.tri([x, y, z], [x, y - fall, z + out], [x, y - fall, z], paint('stucco', colour, 0.5), 0.03), f.rod([x, y - fall, z], [x, y - fall, z + out], 0.016, paint('brushed', '#8a8d90'), 4);
}

const seedOf = (id: string): number => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
/** The middle of a unit, x from the middle of the front, and what one front's units have for heights. */
const units = (o: Front): { u: Unit; x: number; w: number; i: number }[] => {
  const w = o.frame.long / o.units.length;
  const from = seedOf(o.id);
  return o.units.map((u, i) => ({ u, x: (i + 0.5) * w - o.frame.long / 2, w, i: from + i }));
};

/** The whole front, seen from far too. The frame's nought is the middle of the wall on the pavement. */
export function buildFront(f: Form, o: Front, high: number, name: (u: Unit) => string | null): void {
  const st = STYLES[o.style];
  for (const { u, x, w, i } of units(o)) f.at(x, 0, 0, 0, () => shopfront(f, w, o.shopHigh, u, st, i, name(u)));
  storeys(f, o.frame.long, o.shopHigh, high, st, dice(seedOf(o.id)));
}

/** The goods, drawn only near by. */
export function buildGoods(f: Form, o: Front): void {
  for (const { u, x, w, i } of units(o)) {
    if (u.shop === 'passage') continue;
    for (const [k, p] of panes(w, o.shopHigh, u.shop, i).windows.entries()) f.at(x + (p.x0 + p.x1) / 2, p.y0, 0.05, 0, () => {
      display(f, u.shop, p.x1 - p.x0, 1.75, i * 7 + k);
      // spots under the ceiling
      for (let q = p.x0 - (p.x0 + p.x1) / 2 + 0.4; q < (p.x1 - p.x0) / 2; q += 0.8) f.ball(q, p.y1 - p.y0 + 0.08, -0.3, 0.05, paint('plain', '#fff4da'), 2.6, [1, 0.6, 1], 6);
    });
  }
}

/** The panes, as quads for the glass. */
export function buildGlass(f: Form, o: Front): void {
  for (const { u, x, w, i } of units(o)) {
    const { windows, door } = panes(w, o.shopHigh, u.shop, i);
    for (const p of u.shop === 'passage' ? windows : [...windows, door]) f.quad([x + p.x0, p.y0, p.z], [x + p.x1, p.y0, p.z], [x + p.x1, p.y1, p.z], [x + p.x0, p.y1, p.z], paint('plain'));
  }
}

/** Tables, tubs, boards before the shops; each in a frame of its own. */
export function buildThing(f: Form, o: Thing): void {
  const r = (k: number): number => rnd(o.n, k, 5);
  if (o.kind === 'table') {
    f.turned(0, 0, [[0.21, 0], [0.03, 0.03], [0.03, 0.7], [0.35, 0.715], [0.35, 0.74], [0, 0.74]], 14, paint('marble', '#ece6da'), -0.3);
    for (let k = 0; k < 2 + (o.n % 2); k++) {
      const t = k * 2.1 + r(1);
      chair(f, Math.sin(t) * 0.62, 0, Math.cos(t) * 0.62, t + Math.PI, o.n % 3 ? '#5a3420' : '#1f4a35');
    }
  } else if (o.kind === 'tub') {
    f.box(0, 0, 0, 0.52, 0.5, 0.52, paint('stucco', '#2b2d2c', 0.6));
    f.rod([0, 0.45, 0], [0, 0.95, 0], 0.025, paint('wood', '#5a4028'), 5);
    f.ball(0, 1.2, 0, 0.33, paint('leaf', '#2f5a2c', 0.35), 0, [1, 1, 1], 12);
  } else if (o.kind === 'board') {
    for (const k of [-1, 1]) f.quad([-0.3 * k, 0, 0.18 * k], [0.3 * k, 0, 0.18 * k], [0.3 * k, 1, 0.02 * k], [-0.3 * k, 1, 0.02 * k], paint('wood', '#5a3a22')), f.quad([-0.25 * k, 0.12, 0.17 * k], [0.25 * k, 0.12, 0.17 * k], [0.25 * k, 0.94, 0.04 * k], [-0.25 * k, 0.94, 0.04 * k], paint('stucco', '#23302b'));
  } else {
    for (let s = 0; s < 3; s++) f.block(-0.85, 0.85, 0.18 - s * 0.24, 0.42 - s * 0.24, [0, 0], [0.3 + s * 0.22, 0.3 + s * 0.22], paint('wood', '#8a6a48'));
    for (let i = 0; i < 18; i++) f.ball(-0.72 + (i % 6) * 0.29, 0.42 + Math.floor(i / 6) * 0.22, 0.3 - Math.floor(i / 6) * 0.24, 0.12, paint('leaf', ['#c5344a', '#4f7a3a', '#f3e9c4', '#8d5fae', '#e8873a'][Math.floor(r(i) * 5)]!, 0.14), 0.03, [1, 0.9, 1], 7);
  }
}

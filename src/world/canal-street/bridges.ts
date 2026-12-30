// Two bridges over the canal: the footbridge of steel arches between stone piers, and the road bridge with
// its low stone arch, balustrade and lamp columns. Built in a frame of their own: x along the bridge to the east, z to the
// south, y above the sea.
import * as THREE from 'three';
import type { BoxCollision } from '../../core/types';
import type { Form } from '../boulevard/form';
import { paint } from '../boulevard/look';
import type { Paint, V } from '../riverside/shape';
import { FOOT, ROAD, STREET, type Line } from './plan';

const STONE = paint('limestone', '#b0a998');
const DARK = paint('limestone', '#827c6e');
const CAP = paint('stucco', '#b5ad9c');
const PAVING = paint('granite', '#b5aca0');
const IRON = paint('plain', '#24292b');
const STEEL = paint('plain', '#33393c');
const GLASS = paint('plain', '#f3e6c4');

/** A lantern that hangs on an arm; `way` = to which side of x it stands out. */
function lantern(f: Form, x: number, y: number, z: number, way: number, size = 1): void {
  const out = x + way * 0.62 * size;
  f.rod([x, y, z], [out, y + 0.12 * size, z], 0.022, IRON, 4);
  f.rod([x, y - 0.42 * size, z], [out - way * 0.16 * size, y + 0.06 * size, z], 0.018, IRON, 4);
  f.rod([out, y + 0.12 * size, z], [out, y - 0.06 * size, z], 0.018, IRON, 4);
  const top = y - 0.06 * size;
  f.turned(out, z, [[0.02, top], [0.1 * size, top - 0.07 * size], [0.21 * size, top - 0.2 * size]], 6, IRON, 0, true);
  f.turned(out, z, [[0.09 * size, top - 0.6 * size], [0.17 * size, top - 0.46 * size], [0.18 * size, top - 0.2 * size]], 6, GLASS, 0.9, true);
  f.turned(out, z, [[0, top - 0.7 * size], [0.1 * size, top - 0.59 * size]], 6, IRON, 0, true);
  for (let k = 0; k < 6; k++) {
    const [s, c] = [Math.sin((k / 6) * 2 * Math.PI), Math.cos((k / 6) * 2 * Math.PI)];
    f.rod([out + s * 0.095 * size, top - 0.6 * size, z + c * 0.095 * size], [out + s * 0.195 * size, top - 0.2 * size, z + c * 0.195 * size], 0.011, IRON, 3);
  }
}

/** Mouldings round a square pillar: half width, from, to. */
const rings = (f: Form, x: number, z: number, list: readonly (readonly [number, number, number])[], p: Paint): void => {
  for (const [h, a, b] of list) f.box(x, a, z, h * 2, b - a, h * 2, p, '');
};
/** A pillar with sloping sides on a square. */
function taper(f: Form, x: number, z: number, h0: number, y0: number, h1: number, y1: number, p: Paint): void {
  const c = (h: number, y: number, k: number): V => [x + (k === 1 || k === 2 ? h : -h), y, z + (k < 2 ? h : -h)];
  for (let k = 0; k < 4; k++) f.quad(c(h0, y0, k), c(h0, y0, (k + 1) % 4), c(h1, y1, (k + 1) % 4), c(h1, y1, k), p);
}

/** Four-sided needle with two lanterns on the footbridge's piers. */
function needle(f: Form, x: number, z: number, y: number): void {
  rings(f, x, z, [[0.62, y, y + 0.95], [0.7, y + 0.95, y + 1.08], [0.52, y + 1.08, y + 1.45]], CAP);
  taper(f, x, z, 0.42, y + 1.45, 0.29, y + 4.3, STONE);
  rings(f, x, z, [[0.36, y + 4.3, y + 4.42], [0.27, y + 4.42, y + 4.62]], CAP);
  taper(f, x, z, 0.3, y + 4.62, 0.05, y + 5.15, CAP);
  f.ball(x, y + 5.2, z, 0.1, CAP);
  for (const e of [-1, 1]) lantern(f, x + e * 0.3, y + 3.75, z, e, 1.1);
}

/** The curve of an arch: half span `half`, from y0 at its ends to y1 in the middle, flat like a circle's piece. */
const arch = (half: number, y0: number, y1: number, n: number): [number, number][] => {
  const [s, r] = [y1 - y0, (half * half + (y1 - y0) ** 2) / (2 * (y1 - y0))];
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = -half + (2 * half * i) / n;
    return [x, y0 + Math.sqrt(Math.max(0, r * r - x * x)) - (r - s)];
  });
};

function solid(line: Line, out: BoxCollision[], x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void {
  const [x, z] = line.at((x0 + x1) / 2, (z0 + z1) / 2);
  out.push({ x, z, y0, y1, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, rotation: line.turn });
}
/** A frame whose upright axis lies along z: for a roll. */
const rolled = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z);
const inFrame = (f: Form, line: Line, what: () => void): void => f.at(line.middle[0], 0, line.middle[1], line.turn, what);

export function buildFootbridge(f: Form): BoxCollision[] {
  const { half, deck, water, over, pier, abutment: abut } = STREET.foot;
  const L = FOOT.long / 2;
  const solids: BoxCollision[] = [];
  const end = L + over;
  inFrame(f, FOOT, () => {
    // deck: paving, stone cornice, underside
    f.quad([-end, deck, half], [end, deck, half], [end, deck, -half], [-end, deck, -half], PAVING);
    f.quad([-abut, deck - 0.5, half - 0.2], [abut, deck - 0.5, half - 0.2], [abut, deck - 0.5, -half + 0.2], [-abut, deck - 0.5, -half + 0.2], STEEL);
    for (const s of [-1, 1]) {
      const [a, b] = s > 0 ? [half - 0.35, half + 0.12] : [-half - 0.12, -half + 0.35];
      f.block(-end + 1.2, end - 1.2, a, b, [deck - 0.34, deck - 0.34], [deck + 0.1, deck + 0.1], CAP, '');
      f.block(-abut, abut, a + 0.08, b - 0.08, [deck - 0.62, deck - 0.62], [deck - 0.34, deck - 0.34], STEEL, 't');
    }
    // piers in the water with a stepped foot, from side to side
    for (const e of [-1, 1]) {
      f.block(e * pier - 0.55, e * pier + 0.55, -half, half, [water - 0.8, water - 0.8], [deck - 0.6, deck - 0.6], STONE, 'ut');
      f.block(e * pier - 0.85, e * pier + 0.85, -half - 0.3, half + 0.3, [water - 0.8, water - 0.8], [water + 0.35, water + 0.35], DARK, 'u');
      f.block(e * pier - 0.7, e * pier + 0.7, -half - 0.12, half + 0.12, [deck - 0.95, deck - 0.95], [deck - 0.6, deck - 0.6], CAP, '');
      // abutments under the needles, and wing walls into the bank
      const [x0, x1] = e > 0 ? [abut, end - 0.6] : [-end + 0.6, -abut];
      f.block(x0, x1, -half + 0.1, half - 0.1, [water - 0.8, water - 0.8], [deck - 0.3, deck - 0.3], STONE, 'ut');
      for (const s of [-1, 1]) {
        const x = e * (abut + 0.75);
        f.block(x - 0.85, x + 0.85, s * (half + 0.02) - 0.8, s * (half + 0.02) + 0.8, [water - 0.8, water - 0.8], [deck - 0.05, deck - 0.05], STONE, 'u');
        f.block(x - 0.95, x + 0.95, s * half - 0.9, s * half + 0.9, [deck - 0.05, deck - 0.05], [deck + 0.14, deck + 0.14], CAP, '');
        needle(f, x, s * half, deck + 0.14);
        // stone parapet to the bank: open bands between blocks, and a scroll at the end
        const far = e * (end - 0.5);
        const [p0, p1] = e > 0 ? [x + 0.65, far] : [far, x - 0.65];
        for (const [u0, u1] of [[0.1, 0.34], [0.46, 0.66], [0.78, 1.0]] as const) f.block(p0, p1, s * half - 0.17, s * half + 0.17, [deck + u0, deck + u0], [deck + u1, deck + u1], CAP, '');
        for (let k = 0; k <= 3; k++) {
          const q = p0 + ((p1 - p0) * k) / 3;
          f.box(q, deck, s * half, 0.3, 1.0, 0.3, STONE);
        }
        f.in(rolled(far, deck + 0.55, s * half), () => f.turned(0, 0, [[0, -0.24], [0.5, -0.24], [0.5, 0.24], [0, 0.24]], 12, CAP));
      }
    }
    // steel arches: ribs of two flanges, uprights to the deck, ties across
    const curve = arch(pier - 0.5, water + 0.45, deck - 0.72, 16);
    const ribs = [-half + 0.25, -half / 3, half / 3, half - 0.25];
    for (const z of ribs) {
      for (let i = 0; i + 1 < curve.length; i++) {
        const [[x0, a], [x1, b]] = [curve[i]!, curve[i + 1]!];
        f.block(x0, x1, z - 0.05, z + 0.05, [a - 0.3, b - 0.3], [a, b], STEEL, 'lrtu');
        for (const up of [-0.32, -0.02]) f.block(x0, x1, z - 0.17, z + 0.17, [a + up, b + up], [a + up + 0.05, b + up + 0.05], STEEL, 'lr');
      }
      for (let i = 1; i + 1 < curve.length; i++) {
        const [x, y] = curve[i]!;
        if (deck - 0.6 - y > 0.12) f.box(x, y, z, 0.1, deck - 0.6 - y, 0.1, STEEL, 'ut');
      }
    }
    for (let i = 2; i < curve.length - 1; i += 3) f.box(curve[i]![0], curve[i]![1] - 0.24, 0, 0.09, 0.12, 2 * half - 0.5, STEEL, '');
    // railing between the needles
    for (const s of [-1, 1]) {
      const z = s * (half - 0.1);
      const a = abut - 0.05;
      const y = deck + 0.1;
      for (const [u, h] of [[0.08, 0.035], [0.84, 0.03], [1.02, 0.05]] as const) f.block(-a, a, z - 0.025, z + 0.025, [y + u, y + u], [y + u + h, y + u + h], IRON, 'lr');
      const n = Math.round((2 * a) / 0.17);
      const own = 11;
      for (let i = 0; i <= n; i++) {
        const x = -a + (2 * a * i) / n;
        if (i % own === 0) {
          f.box(x, y, z, 0.07, 1.12, 0.07, IRON);
          f.ball(x, y + 1.16, z, 0.06, IRON, 0, [1, 1, 1], 5);
          for (const e of [-1, 1]) f.bow(x + e * 0.2, y + 0.5, z, 0.14, 0.013, IRON, 0, 5);
        } else f.box(x, y + 0.1, z, 0.018, 0.76, 0.018, IRON, 'ut');
      }
    }
  });
  for (const s of [-1, 1]) {
    solid(FOOT, solids, -end + 0.4, end - 0.4, s * half - 0.15, s * half + 0.15, deck - 0.6, deck + 1.1);
    for (const e of [-1, 1]) solid(FOOT, solids, e * (abut + 0.75) - 0.7, e * (abut + 0.75) + 0.7, s * half - 0.7, s * half + 0.7, water, deck + 5);
  }
  for (const e of [-1, 1]) {
    solid(FOOT, solids, e * pier - 0.6, e * pier + 0.6, -half, half, water - 1, deck - 0.6);
    solid(FOOT, solids, Math.min(e * abut, e * end), Math.max(e * abut, e * end), -half, half, water - 1, deck - 0.1);
  }
  return solids;
}

/** Eight-sided column with rings and two hanging lanterns; its plinth stands on the parapet's pier. */
function column(f: Form, x: number, z: number, y: number): void {
  rings(f, x, z, [[0.72, y, y + 1.0], [0.8, y + 1.0, y + 1.16], [0.6, y + 1.16, y + 1.34]], CAP);
  const o = (r: number, up: number): [number, number] => [r, y + up];
  f.turned(x, z, [o(0.56, 1.34), o(0.56, 1.6), o(0.42, 1.78), o(0.4, 2.0), o(0.37, 3.7), o(0.48, 3.78), o(0.48, 3.95), o(0.35, 4.05), o(0.32, 5.4), o(0.42, 5.5), o(0.42, 5.66), o(0.26, 5.8), o(0.2, 6.05), o(0, 6.2)], 8, (ring) => (ring === 4 || ring === 8 ? STONE : CAP), 0, true);
  for (let k = 0; k < 8; k++) {
    // flutes: dark lines up the shaft
    const t = ((k + 0.5) / 8) * 2 * Math.PI;
    const [s, c] = [Math.sin(t), Math.cos(t)];
    f.rod([x + s * 0.36, y + 2.2, z + c * 0.36], [x + s * 0.335, y + 3.6, z + c * 0.335], 0.035, DARK, 4);
  }
  for (const e of [-1, 1]) lantern(f, x + e * 0.3, y + 4.75, z, e, 1.25);
}

/** A stone balustrade from x0 to x1 whose foot follows `y`: piers, turned balusters, a rail. */
function balustrade(f: Form, x0: number, x1: number, z: number, y: (x: number) => number): void {
  const n = Math.max(1, Math.round((x1 - x0) / 2.7));
  for (let i = 0; i < n; i++) {
    const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const [ya, yb] = [y(a), y(b)];
    f.block(a, b, z - 0.24, z + 0.24, [ya - 0.05, yb - 0.05], [ya + 0.2, yb + 0.2], CAP, 'ulr');
    f.block(a, b, z - 0.25, z + 0.25, [ya + 0.84, yb + 0.84], [ya + 1.04, yb + 1.04], CAP, 'lr');
    f.box(a, ya + 0.15, z, 0.44, 0.72, 0.42, STONE, 'ut');
    const m = Math.round((b - a - 0.44) / 0.3);
    for (let k = 0; k < m; k++) {
      const x = a + 0.22 + ((b - a - 0.44) * (k + 0.5)) / m;
      const foot = y(x) + 0.2;
      f.turned(x, z, [[0.055, foot], [0.1, foot + 0.2], [0.05, foot + 0.5], [0.08, foot + 0.65]], 6, CAP);
    }
  }
  f.box(x1, y(x1) + 0.15, z, 0.44, 0.72, 0.42, STONE, 'ut');
}

export function buildRoadBridge(f: Form): BoxCollision[] {
  const { north, south, seam, deck, water, arch: half, columns, northEdge: [edge, rise] } = STREET.road;
  const L = ROAD.long / 2;
  const solids: BoxCollision[] = [];
  // the world's deck rises in the middle of its northern edge
  const up = (x: number): number => edge + rise * Math.max(0, 1 - (x / (L + 2)) ** 2);
  const flat = (): number => deck + 0.06;
  inFrame(f, ROAD, () => {
    f.quad([-L, deck, south], [L, deck, south], [L, deck, seam], [-L, deck, seam], PAVING);
    // the vault from face to face, dark inside
    const curve = arch(half, water + 0.2, deck - 0.55, 20);
    for (let i = 0; i + 1 < curve.length; i++) {
      const [[x0, a], [x1, b]] = [curve[i]!, curve[i + 1]!];
      f.quad([x0, a, south], [x1, b, south], [x1, b, north], [x0, a, north], DARK);
    }
    for (const e of [-1, 1]) f.quad([e * half, water - 0.8, south], [e * half, water - 0.8, north], [e * half, water + 0.2, north], [e * half, water + 0.2, south], DARK);
    for (const [z, s, top] of [[south, 1, flat], [north, -1, up]] as const) {
      // the face over the arch and beside it
      const xs = [-L - 1, -columns, ...curve.map((c) => c[0]), columns, L + 1];
      for (let i = 0; i + 1 < xs.length; i++) {
        const [x0, x1] = [xs[i]!, xs[i + 1]!];
        const low = (x: number, other: number): number => (Math.abs(x) > half + 0.001 || Math.abs(other) > half + 0.001 ? water - 0.8 : curve.find((c) => Math.abs(c[0] - x) < 0.001)![1]);
        f.quad([x0, low(x0, x1), z], [x1, low(x1, x0), z], [x1, top(x1), z], [x0, top(x0), z], STONE);
      }
      // ring of wedge stones round the opening
      for (let i = 0; i + 1 < curve.length; i++) {
        const [[x0, a], [x1, b]] = [curve[i]!, curve[i + 1]!];
        const w = (x: number, y: number, o: number): V => [x * (1 + o / (half * 1.6)), y + o * 0.8, z + s * 0.06];
        f.quad(w(x0, a, 0), w(x1, b, 0), w(x1, b, 0.55), w(x0, a, 0.55), i % 2 ? CAP : STONE);
        f.quad([x0, a, z], [x1, b, z], [x1, b, z + s * 0.06], [x0, a, z + s * 0.06], CAP);
      }
      // keystone, cornice, flat pillars beside the arch
      f.block(-0.28, 0.28, Math.min(z, z + s * 0.16), Math.max(z, z + s * 0.16), [deck - 0.62, deck - 0.62], [top(0), top(0)], CAP, 'u');
      for (let i = 0; i < 8; i++) {
        const [a, b] = [-columns + (2 * columns * i) / 8, -columns + (2 * columns * (i + 1)) / 8];
        f.block(a, b, z - 0.3, z + s * 0.2 + (s < 0 ? 0.6 : 0), [top(a) - 0.14, top(b) - 0.14], [top(a) + 0.04, top(b) + 0.04], CAP, 'lr');
      }
      for (const e of [-1, 1]) {
        const x = e * (half + 1.0);
        f.block(x - 0.5, x + 0.5, Math.min(z, z + s * 0.24), Math.max(z, z + s * 0.24), [water - 0.8, water - 0.8], [top(x) - 0.14, top(x) - 0.14], STONE, 'u');
        f.block(x - 0.7, x + 0.7, Math.min(z, z + s * 0.45), Math.max(z, z + s * 0.45), [water - 0.8, water - 0.8], [water + 0.3, water + 0.3], DARK, 'u');
      }
      const inner = z - s * 0.12;
      balustrade(f, -columns + 0.7, columns - 0.7, inner, top);
      // corner piers with their columns, and the walls that go on into the bank
      for (const e of [-1, 1]) {
        const x = e * columns;
        const y = top(x);
        f.block(x - 0.95, x + 0.95, inner - 0.95, inner + 0.95, [water - 0.8, water - 0.8], [y - 0.12, y - 0.12], STONE, 'u');
        f.block(x - 1.08, x + 1.08, inner - 1.08, inner + 1.08, [water - 0.8, water - 0.8], [water + 0.4, water + 0.4], DARK, 'u');
        f.block(x - 1.05, x + 1.05, inner - 1.05, inner + 1.05, [y - 0.3, y - 0.3], [y + 0.02, y + 0.02], CAP, '');
        column(f, x, inner, y);
        const far = e * (L + 0.9);
        balustrade(f, Math.min(x + e * 0.8, far), Math.max(x + e * 0.8, far), inner, top);
        f.box(far, water, inner, 0.6, top(far) + 1.15 - water, 0.6, STONE);
        f.box(far, top(far) + 1.15, inner, 0.74, 0.12, 0.74, CAP, '');
        solid(ROAD, solids, x - 0.8, x + 0.8, inner - 0.8, inner + 0.8, water - 1, y + 5);
      }
      solid(ROAD, solids, -L - 1.2, L + 1.2, inner - 0.24, inner + 0.24, deck - 0.6, top(0) + 1.05);
    }
  });
  for (const e of [-1, 1]) solid(ROAD, solids, Math.min(e * half, e * L), Math.max(e * half, e * L), seam, south, water - 1, deck - 0.1);
  return solids;
}

// The booths: a showman's trailer with its open front, lit inside, an awning, a board with the name in a frame of bulbs, and what
// it sells. All in the material of the river wall. Frame: u along the counter, y up, w out to the lane (plan.ts).
import { plain, wood } from '../../../world/riverside/build';
import { layer } from '../../../world/riverside/look';
import type { Paint, Shape, V } from '../../../world/riverside/shape';
import { awning } from '../fishmarket/stalls';
import { BALL, SHELF } from './booths-size';
import { signOf } from './picture';
import { HALF, type BoothKind, type Stand } from './plan';

export const LETTERS: Paint = { layer: layer('funfair'), size: 1, colour: [1, 1, 1] };
const SHELVES: Paint = { layer: layer('shelves'), size: 1.6, colour: [1, 1, 1] };
/** Colours of the bulbs, one after the other. */
export const BULBS = ['#fff0c8', '#ff3b2e', '#fff0c8', '#ffc21f', '#fff0c8', '#36c45a', '#fff0c8', '#3f8dff'] as const;
const CLOTH: readonly (readonly [string, string])[] = [['#c8201e', '#f6f1e4'], ['#1f4f9c', '#f6f1e4'], ['#e9a91f', '#f6f1e4'], ['#1f7a4d', '#f6f1e4'], ['#8a2a86', '#f6f1e4']];
const WALLS = ['#b9322b', '#2a5a9a', '#d9982a', '#2f7a55', '#7d3a8a'] as const;
/** Top of the counter, floor inside, underside of the roof. */
export const COUNTER = 1.12;
const FLOOR = 0.5;
const ROOF = 3;
const BACK = -2.6;

export const dice = (i: number, k: number): number => {
  const v = Math.sin(i * 53.7 + k * 91.3) * 43758.5453;
  return v - Math.floor(v);
};

/** One bulb: a small block that shines. */
export const bulb = (m: Shape, x: number, y: number, z: number, i: number, r = 0.045): void => m.box(x, y - r, z, r * 2, r * 2, r * 2, plain(BULBS[i % BULBS.length]!), '', 5);

/** Bulbs along a line, one every `step` metres. */
export function chain(m: Shape, a: V, b: V, step = 0.42, r = 0.045, sag = 0): void {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    bulb(m, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t, i, r);
  }
}

/** A board with its name on both sides and bulbs round it. */
export function board(m: Shape, x: number, y: number, z: number, wide: number, high: number, rect: readonly number[], both = false): void {
  m.block(x - wide / 2 - 0.08, x + wide / 2 + 0.08, z - 0.1, z - 0.01, [y - 0.08, y - 0.08], [y + high + 0.08, y + high + 0.08], plain('#e2b23c'), both ? 'fb' : 'f');
  m.quad([x - wide / 2, y, z], [x + wide / 2, y, z], [x + wide / 2, y + high, z], [x - wide / 2, y + high, z], LETTERS, 1.1, rect);
  if (both) m.quad([x + wide / 2, y, z - 0.11], [x - wide / 2, y, z - 0.11], [x - wide / 2, y + high, z - 0.11], [x + wide / 2, y + high, z - 0.11], LETTERS, 1.1, rect);
  for (const e of [0, 1]) chain(m, [x - wide / 2, y - 0.04 + e * (high + 0.08), z + 0.05], [x + wide / 2, y - 0.04 + e * (high + 0.08), z + 0.05]);
}

/** What is seen from far away: body, awning, name, bulbs. */
export function shell(m: Shape, q: Stand, n: number): void {
  const wall = plain(WALLS[n % WALLS.length]!);
  const inside = plain('#f3e6c8');
  // floor on its wheels, a skirt before them
  m.block(-HALF, HALF, BACK, 0, [-0.5, -0.5], [FLOOR, FLOOR], plain('#3b3a3a'), 'u', 0, wood('#8c6a48'));
  m.quad([HALF, FLOOR, BACK], [-HALF, FLOOR, BACK], [-HALF, ROOF, BACK], [HALF, ROOF, BACK], wall);
  m.quad([-HALF, FLOOR, BACK + 0.04], [HALF, FLOOR, BACK + 0.04], [HALF, ROOF, BACK + 0.04], [-HALF, ROOF, BACK + 0.04], inside, 0.85);
  for (const e of [-1, 1]) {
    const x = e * HALF;
    m.block(Math.min(x, x - e * 0.07), Math.max(x, x - e * 0.07), BACK, 0, [FLOOR, FLOOR], [ROOF, ROOF], wall, '');
const [front, back] = e < 0 ? [0, BACK] : [BACK, 0];
    const i = x - e * 0.08;
    m.quad([i, FLOOR, front], [i, FLOOR, back], [i, ROOF, back], [i, ROOF, front], inside, 0.7);
  }
  m.block(-HALF - 0.08, HALF + 0.08, BACK - 0.08, 0.1, [ROOF, ROOF], [ROOF + 0.12, ROOF + 0.12], wall, '');
  m.quad([-HALF, ROOF - 0.01, 0], [-HALF, ROOF - 0.01, BACK], [HALF, ROOF - 0.01, BACK], [HALF, ROOF - 0.01, 0], inside, 0.9);
  // the counter, painted in fields
  m.block(-HALF, HALF, -0.5, 0, [COUNTER - 0.07, COUNTER - 0.07], [COUNTER, COUNTER], wood('#b98d5c'), '');
  const cloth = CLOTH[n % CLOTH.length]!;
  for (let k = 0; k < 7; k++) m.quad([-HALF + k, -0.1, 0.01], [-HALF + k + 1, -0.1, 0.01], [-HALF + k + 1, COUNTER - 0.06, 0.01], [-HALF + k, COUNTER - 0.06, 0.01], plain(cloth[k % 2]!), 0.12);
  awning(m, ROOF - 0.05, 0, 1.25, 0.42, HALF + 0.1, cloth);
  board(m, 0, ROOF + 0.24, 0.1, 6.4, 1.05, signOf(q.id));
  // a crown of points over the board, as showmen like it
  for (let k = 0; k < 8; k++) {
    const [a, b] = [-3.2 + k * 0.8, -3.2 + (k + 1) * 0.8];
    m.tri([a, ROOF + 1.36, 0.02], [b, ROOF + 1.36, 0.02], [(a + b) / 2, ROOF + 1.86, 0.02], plain(cloth[k % 2]!), 0.5);
  }
}

/** A cuddly bear: body, head, ears, snout. */
function bear(m: Shape, x: number, y: number, z: number, size: number, colour: string): void {
  const [c, pale] = [plain(colour), plain('#f4e6cc')];
  m.turned(x, z, [[0, y], [0.13 * size, y + 0.05 * size], [0.15 * size, y + 0.16 * size], [0.08 * size, y + 0.29 * size]], 7, c, 0.3);
  m.turned(x, z, [[0.06 * size, y + 0.28 * size], [0.12 * size, y + 0.36 * size], [0.1 * size, y + 0.47 * size], [0, y + 0.5 * size]], 7, c, 0.3);
  m.box(x, y + 0.34 * size, z + 0.11 * size, 0.07 * size, 0.06 * size, 0.06 * size, pale, 'u', 0.3);
  for (const e of [-1, 1]) m.box(x + e * 0.09 * size, y + 0.46 * size, z, 0.06 * size, 0.07 * size, 0.04 * size, c, 'u', 0.3);
}
const PLUSH = ['#d98a3c', '#e9dcc2', '#e46a9a', '#5b9ad6', '#8f5a30', '#f0c23a', '#7ac06a'] as const;
function plush(m: Shape, n: number, rows: number, from = -3.1, to = 3.1): void {
  for (let r = 0; r < rows; r++) {
    const y = 1.05 + r * 0.62;
    m.block(from - 0.1, to + 0.1, BACK + 0.05, BACK + 0.55 - r * 0.08, [y - 0.05, y - 0.05], [y, y], wood('#d9c49a'), '');
    const many = Math.round((to - from) / 0.5);
    for (let i = 0; i <= many; i++) bear(m, from + ((to - from) * i) / many, y, BACK + 0.32 - r * 0.05, 0.95 + 0.2 * dice(i + n, r), PLUSH[Math.floor(dice(i, r + n) * PLUSH.length)]!);
  }
}

/** A heart of gingerbread on its ribbon, seen from the front. */
function heart(m: Shape, x: number, y: number, z: number, s: number, i: number): void {
  const edge = Array.from({ length: 17 }, (_, k): [number, number] => {
    const t = (k / 16) * 2 * Math.PI;
    return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16];
  });
  for (const [k, d, c] of [[1, 0, '#6b3516'], [0.84, 0.012, ['#fff3e0', '#f29bb4', '#ffd97a'][i % 3]!], [0.74, 0.02, '#7d4320']] as const) for (let j = 0; j < 16; j++) {
    const [a, b] = [edge[j]!, edge[j + 1]!];
    m.tri([x, y, z + d], [x + b[0] * s * k, y + b[1] * s * k, z + d], [x + a[0] * s * k, y + a[1] * s * k, z + d], plain(c), 0.25);
  }
  m.rod([x - s * 0.5, y + s * 0.8, z], [x, y + s * 2.1, z], 0.006, plain('#c8201e'), 3);
  m.rod([x + s * 0.5, y + s * 0.8, z], [x, y + s * 2.1, z], 0.006, plain('#c8201e'), 3);
}
function hearts(m: Shape, n: number): void {
  for (let i = 0; i < 9; i++) if (i < 3 || i > 5) heart(m, -3.1 + i * 0.78, 2.28 - (i % 2) * 0.16, -0.12, 0.17 + 0.05 * dice(i, n), i);
}

const STEEL = '#b9bec0';
/** A row of bottles or glasses on the counter. */
function glasses(m: Shape, from: number, many: number, colour: string, tall = 0.2): void {
  for (let i = 0; i < many; i++) m.turned(from + i * 0.13, -0.18 - (i % 2) * 0.12, [[0.028, COUNTER], [0.036, COUNTER + tall], [0, COUNTER + tall]], 7, plain(colour), 0.2);
}

const GOODS: Record<BoothKind, (m: Shape, n: number) => void> = {
  sausage: (m, n) => {
    // the round grill that hangs on its chains, with the sausages in rings
    m.turned(0, -1.3, [[0.3, 0.6], [0.62, 0.95], [0.66, 1.02], [0.6, 1.02], [0.3, 0.9], [0, 0.88]], 18, plain('#2b2a2a'));
    m.turned(0, -1.3, [[0.55, 0.98], [0, 0.985]], 16, plain('#ff5a1e'), 1.6);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8 + r * 5; i++) {
      const t = (i / (8 + r * 5)) * 2 * Math.PI;
      const [x, z] = [Math.cos(t) * (0.2 + r * 0.17), -1.3 + Math.sin(t) * (0.2 + r * 0.17)];
      m.rod([x - Math.sin(t) * 0.07, 1.06, z + Math.cos(t) * 0.07], [x + Math.sin(t) * 0.07, 1.06, z - Math.cos(t) * 0.07], 0.02, plain(['#9a4a1e', '#b8642c', '#7d3814'][(i + n) % 3]!), 6, 0.3);
    }
    for (let i = 0; i < 3; i++) m.rod([Math.cos(i * 2.1) * 0.6, 1.02, -1.3 + Math.sin(i * 2.1) * 0.6], [0, 2.1, -1.3], 0.012, plain('#55585a'), 3);
    m.turned(0, -1.3, [[0.75, 2], [0.25, 2.5], [0.25, ROOF]], 14, plain('#8d9294'));
    for (let i = 0; i < 10; i++) m.turned(-2.9 + (i % 5) * 0.16, -0.3 + Math.floor(i / 5) * 0.16, [[0, COUNTER], [0.07, COUNTER + 0.02], [0.06, COUNTER + 0.07], [0, COUNTER + 0.09]], 7, plain('#d99a4a'), 0.2);
    for (const [x, c] of [[2, '#c8201e'], [2.2, '#e9b61f'], [2.4, '#f4f0e4']] as const) m.turned(x, -0.2, [[0.045, COUNTER], [0.045, COUNTER + 0.2], [0.01, COUNTER + 0.28]], 8, plain(c), 0.2);
  },
  nuts: (m, n) => {
    m.turned(1.9, -0.9, [[0.16, 0.9], [0.42, 1.05], [0.46, 1.28], [0.43, 1.28], [0.3, 1.12], [0, 1.1]], 18, plain('#c8713a'), 0.3);
    for (let i = 0; i < 40; i++) m.box(1.9 + (dice(i, 1) - 0.5) * 0.6, 1.17 + dice(i, 2) * 0.04, -0.9 + (dice(i, 3) - 0.5) * 0.6, 0.035, 0.025, 0.02, plain('#6a2c12'), 'u', 0.25);
    // paper cones in a rack
    for (let i = 0; i < 18; i++) {
      const [x, z] = [-2.9 + (i % 9) * 0.24, -0.16 - Math.floor(i / 9) * 0.2];
      m.turned(x, z, [[0.005, COUNTER], [0.06, COUNTER + 0.22]], 7, plain(i % 2 ? '#c8201e' : '#f4ead2'), 0.25);
      m.turned(x, z, [[0.055, COUNTER + 0.21], [0, COUNTER + 0.27]], 6, plain('#6a2c12'), 0.25);
    }
    hearts(m, n);
  },
  sweets: (m, n) => {
    hearts(m, n + 3);
    for (let i = 0; i < 12; i++) {
      const [x, y] = [-1.2 + (i % 6) * 0.48, 1.55 + Math.floor(i / 6) * 0.72];
      m.rod([x, y - 0.3, -1.9], [x, y, -1.9], 0.008, plain('#f4f0e4'), 3);
      m.turned(x, -1.9, [[0, y - 0.1], [0.15, y], [0.17, y + 0.16], [0.1, y + 0.3], [0, y + 0.34]], 8, plain(['#f7a8c4', '#fbe3ec', '#a9d8f0'][i % 3]!), 0.35);
    }
    for (let i = 0; i < 8; i++) m.turned(-2.8 + i * 0.3, -0.25, [[0, COUNTER + 0.1], [0.06, COUNTER + 0.14], [0.06, COUNTER + 0.2], [0, COUNTER + 0.24]], 8, plain('#d01f1c'), 0.3);
  },
  lottery: (m, n) => {
    plush(m, n, 3);
    for (const x of [-2.2, 0, 2.2]) m.turned(x, -0.25, [[0.12, COUNTER], [0.18, COUNTER + 0.3], [0.16, COUNTER + 0.3], [0.1, COUNTER + 0.22], [0, COUNTER + 0.22]], 12, plain('#e9b61f'), 0.3);
  },
  darts: (m, n) => {
    m.quad([-3.2, 0.9, BACK + 0.06], [3.2, 0.9, BACK + 0.06], [3.2, 2.8, BACK + 0.06], [-3.2, 2.8, BACK + 0.06], plain('#22305e'), 0.4);
    for (let r = 0; r < 5; r++) for (let i = 0; i < 18; i++) if (dice(i + n, r) > 0.12) {
      const [x, y] = [-3 + i * 0.353, 1 + r * 0.36];
      m.turned(x, BACK + 0.18, [[0, y], [0.1, y + 0.1], [0.11, y + 0.18], [0, y + 0.29]], 7, plain(['#d8232a', '#f4c21d', '#2b6cb0', '#2f8f46', '#e8559a'][(i + r * 2) % 5]!), 0.45);
    }
  },
  crepes: (m) => {
    for (const x of [-1.2, 0.2]) m.turned(x, -0.28, [[0.24, COUNTER], [0.24, COUNTER + 0.1], [0, COUNTER + 0.1]], 16, plain('#2b2a2a')), m.turned(x, -0.28, [[0.2, COUNTER + 0.11], [0, COUNTER + 0.112]], 16, plain('#e9b868'), 0.3);
    glasses(m, 1.4, 9, '#7a3a12', 0.16);
    m.quad([-3, 1, BACK + 0.06], [3, 1, BACK + 0.06], [3, 2.6, BACK + 0.06], [-3, 2.6, BACK + 0.06], SHELVES, 0.7);
  },
  fish: (m) => {
    m.block(-3, 0.4, -0.48, -0.06, [COUNTER, COUNTER], [COUNTER + 0.12, COUNTER + 0.06], plain('#dfe8ec'), 'u', 0.3);
    for (let i = 0; i < 22; i++) {
      const [x, z] = [-2.85 + (i % 11) * 0.29, -0.36 + Math.floor(i / 11) * 0.2];
      m.box(x, COUNTER + 0.08, z, 0.2, 0.06, 0.09, plain('#d9a258'), 'u', 0.25), m.box(x, COUNTER + 0.14, z, 0.22, 0.02, 0.07, plain(i % 3 ? '#9fb0b8' : '#f09a6e'), 'u', 0.25), m.box(x, COUNTER + 0.16, z, 0.19, 0.05, 0.085, plain('#e0ad64'), 'u', 0.25);
    }
    for (let k = 0; k < 20; k++) m.quad([-3.3 + k * 0.33, 1.2 + 0.1 * Math.sin(k), BACK + 0.06], [-2.97 + k * 0.33, 1.2 + 0.1 * Math.sin(k + 1), BACK + 0.06], [-2.97 + k * 0.33, 1.9 + 0.14 * Math.sin((k + 1) * 0.9), BACK + 0.06], [-3.3 + k * 0.33, 1.9 + 0.14 * Math.sin(k * 0.9), BACK + 0.06], plain('#2a5fa8'), 0.5);
  },
  shooting: (m, n) => {
    m.quad([-3.3, 0.9, BACK + 0.06], [3.3, 0.9, BACK + 0.06], [3.3, 2.9, BACK + 0.06], [-3.3, 2.9, BACK + 0.06], plain('#173524'), 0.4);
    for (let r = 0; r < 4; r++) {
      const y = 1.05 + r * 0.44;
      m.block(-3.2, 3.2, BACK + 0.08, BACK + 0.3, [y - 0.04, y - 0.04], [y, y], wood('#8a5a34'), '');
      for (let i = 0; i < 20; i++) {
        const x = -3.05 + i * 0.32;
        if (r % 2) m.turned(x, BACK + 0.2, [[0.02, y], [0.014, y + 0.14]], 5, plain('#f4f0e4'), 0.35);
        else m.rod([x, y, BACK + 0.2], [x, y + 0.16, BACK + 0.2], 0.006, plain('#3f8a3c'), 3), m.turned(x, BACK + 0.2, [[0, y + 0.13], [0.06, y + 0.18], [0.045, y + 0.24], [0, y + 0.25]], 6, plain(PLUSH[(i + r + n) % PLUSH.length]!), 0.45);
      }
    }
    for (let i = 0; i < 4; i++) m.rod([-2.4 + i * 1.6, COUNTER + 0.04, -0.05], [-2.25 + i * 1.6, COUNTER + 0.1, -0.95], 0.02, plain('#3a2a1e'), 5);
  },
  // the cans themselves stand in the game (cans-scene.ts); beside them what there is to win
  cans: (m, n) => {
    m.quad([-3.3, 0.9, BACK + 0.06], [3.3, 0.9, BACK + 0.06], [3.3, 2.9, BACK + 0.06], [-3.3, 2.9, BACK + 0.06], plain('#5f8fd8'), 0.55);
    for (let i = 0; i < 26; i++) m.box(-3.1 + dice(i, 7) * 6.2, 1 + dice(i, 8) * 1.8, BACK + 0.07, 0.05, 0.05, 0.02, plain('#ffe27a'), 'u', 1.2);
    plush(m, n, 2, -3.1, -1.6);
    plush(m, n + 4, 2, 1.6, 3.1);
    m.block(-0.9, 0.9, SHELF.w - 0.16, SHELF.w + 0.16, [FLOOR, FLOOR], [SHELF.y, SHELF.y], wood('#a8402c'), 'u', 0.3, wood('#d9b888'));
    for (let i = 0; i < 3; i++) m.turned(0.5 + i * 0.12, -0.2, [[0, COUNTER], [BALL, COUNTER + BALL * 0.6], [BALL, COUNTER + BALL * 1.4], [0, COUNTER + BALL * 2]], 8, plain('#f4f0e4'), 0.2);
  },
  ice: (m) => {
    for (let i = 0; i < 12; i++) m.turned(-2.4 + (i % 6) * 0.34, -0.14 - Math.floor(i / 6) * 0.22, [[0.14, COUNTER], [0.12, COUNTER + 0.07], [0, COUNTER + 0.1]], 10, plain(['#f7e3b0', '#6b3a1e', '#f2a0b4', '#bfe0a4', '#fbf7ec', '#f6c04a'][i % 6]!), 0.3);
    for (const [x, c] of [[1.6, '#f7a8c4'], [2.5, '#fbf2dc']] as const) m.turned(x, -1.4, [[0.03, 0.9], [0.24, 1.75]], 12, plain('#d9a258'), 0.3), m.turned(x, -1.4, [[0.26, 1.72], [0.28, 1.95], [0.12, 2.15], [0, 2.3]], 12, plain(c), 0.4);
  },
  drinks: (m) => {
    m.quad([-3.2, 1, BACK + 0.06], [3.2, 1, BACK + 0.06], [3.2, 2.7, BACK + 0.06], [-3.2, 2.7, BACK + 0.06], SHELVES, 0.8);
    glasses(m, -2.8, 20, '#c8812a', 0.17);
    for (const x of [1.2, 1.6, 2]) m.turned(x, -0.3, [[0.05, COUNTER], [0.05, COUNTER + 0.34], [0, COUNTER + 0.36]], 9, plain('#e2b23c'), 0.3), m.rod([x, COUNTER + 0.28, -0.3], [x, COUNTER + 0.28, -0.14], 0.016, plain(STEEL), 5);
    m.turned(2.8, -1.2, [[0.24, FLOOR], [0.3, FLOOR + 0.35], [0.24, FLOOR + 0.7], [0, FLOOR + 0.7]], 12, wood('#8a5a34'));
  },
};

/** What is seen from near only. */
export const goods = (m: Shape, kind: BoothKind, n: number): void => GOODS[kind](m, n);

/** One can: a tin with a coloured band. Its middle is the origin. */
export function can(m: Shape, r: number, h: number): void {
  m.turned(0, 0, [[0, -h / 2], [r, -h / 2], [r, -h * 0.3], [r, h * 0.3], [r, h / 2], [0, h / 2]], 14, (ring) => plain(ring === 2 ? '#d8232a' : '#d3d7d8'), 0.35);
  m.turned(0, 0, [[r * 1.01, -h * 0.07], [r * 1.01, h * 0.07]], 14, plain('#fff3cf'), 0.35);
}
export const ball = (m: Shape): void => m.turned(0, 0, [[0, -BALL], [BALL * 0.8, -BALL * 0.6], [BALL, 0], [BALL * 0.8, BALL * 0.6], [0, BALL]], 9, plain('#f6efdc'), 0.3);

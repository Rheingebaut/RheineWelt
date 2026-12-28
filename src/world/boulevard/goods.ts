// What lies in the shop windows. Every display is built in the window's own frame: x along it from its middle, y up from
// its floor, z out to the glass (0); the window is `w` wide and `d` deep.
import { sculpt, type Lump, type Skin } from '../../game/events/shared/sculpt';
import type { Form } from './form';
import { paint, POLISHED, quarter, word } from './look';
import type { Shop } from './plan';
import { rnd } from '../riverside/look';

export type Dice = (k: number) => number;
export const dice = (seed: number): Dice => (k) => rnd(seed, k, 77);
const pick = <T,>(list: readonly T[], v: number): T => list[Math.floor(v * list.length) % list.length]!;

const CLOTH = ['#1d1f26', '#7c1f2c', '#c8b08a', '#e9e2d6', '#2f4a63', '#5b6b4a', '#a85a3a', '#3c2a45', '#8f9298', '#c79aa4', '#1f3a34', '#d8c9b0'];
const GOLD = '#d9ae55';
const skins = new Map<string, Skin>();
const skin = (key: string, make: () => Lump[], cell: number, palette: Record<string, string>): Skin => {
  let s = skins.get(key);
  if (!s) skins.set(key, (s = sculpt({ palette, lumps: make() }, cell)));
  return s;
};

type Dress = 'dress' | 'coat' | 'suit' | 'gown' | 'fur' | 'blouse';
/** A shop-window figure: no face, one arm bent, weight on one leg. */
function figure(as: Dress, one: string, two: string): Skin {
  return skin(`${as} ${one} ${two}`, () => {
    const man = as === 'suit';
    const w = man ? 1.14 : 1;
    const out: Lump[] = [
      { as: 'limb', a: [0.075, 0.86, 0], b: [0.09, 0.06, 0.03], r: [0.075, 0.04], twice: true, paint: man ? 'one' : 'leg', soft: 0.03 },
      { as: 'ball', at: [0.095, 0.045, 0.07], r: [0.042, 0.035, 0.11], twice: true, paint: 'shoe', soft: 0.02 },
      { as: 'ball', at: [0, 0.93, 0], r: [0.15 * w, 0.13, 0.105], paint: man ? 'one' : 'two' },
      { as: 'limb', a: [0, 1.02, 0], b: [0, 1.28, 0.01], r: [0.105 * w, 0.13 * w], paint: 'one' },
      { as: 'ball', at: [0, 1.36, -0.005], r: [0.185 * w, 0.075, 0.09], paint: 'one' },
      { as: 'limb', a: [0, 1.4, 0], b: [0, 1.52, 0.012], r: [0.05, 0.045], paint: 'skin', soft: 0.02 },
      { as: 'ball', at: [0, 1.63, 0.02], r: [0.075, 0.105, 0.092], paint: 'skin', soft: 0.02 },
      { as: 'limb', a: [-0.18 * w, 1.36, 0], b: [-0.27 * w, 1.1, -0.02], r: [0.052, 0.042], paint: 'one', soft: 0.04 },
      { as: 'limb', a: [-0.27 * w, 1.1, -0.02], b: [-0.17, 0.96, 0.13], r: [0.04, 0.028], paint: as === 'gown' ? 'skin' : 'one', soft: 0.02 },
      { as: 'limb', a: [0.18 * w, 1.36, 0], b: [0.24 * w, 1.08, 0], r: [0.052, 0.042], paint: 'one', soft: 0.04 },
      { as: 'limb', a: [0.24 * w, 1.08, 0], b: [0.25 * w, 0.84, 0.05], r: [0.04, 0.026], paint: as === 'gown' ? 'skin' : 'one', soft: 0.02 },
    ];
    if (as === 'dress') out.push({ as: 'limb', a: [0, 0.95, 0], b: [0, 0.6, 0.01], r: [0.14, 0.2], paint: 'one', soft: 0.05 });
    if (as === 'blouse') out.push({ as: 'limb', a: [0, 0.92, 0], b: [0, 0.62, 0.01], r: [0.14, 0.155], paint: 'two', soft: 0.03 });
    if (as === 'gown') out.push({ as: 'limb', a: [0, 0.95, 0], b: [0, 0.2, -0.03], r: [0.14, 0.26], paint: 'one', soft: 0.06 });
    if (as === 'coat' || as === 'fur') {
      out.push({ as: 'limb', a: [0, 1.2, 0], b: [0, 0.55, 0], r: [0.155, 0.21], paint: 'one', soft: 0.05 }, { as: 'ring', at: [0, 1.415, 0.01], r: [0.085, 0.045], paint: 'two', soft: 0.02 });
      out.push({ as: 'box', at: [0, 0.95, 0.2], r: [0.03, 0.85, 0.09], paint: 'two', how: 'dye' });
    }
    if (as === 'suit') {
      out.push({ as: 'limb', a: [0, 1.25, 0], b: [0, 0.84, 0], r: [0.15, 0.165], paint: 'one', soft: 0.04 });
      out.push({ as: 'ball', at: [0, 1.33, 0.13], r: [0.06, 0.14, 0.06], paint: 'white', how: 'dye' }, { as: 'box', at: [0, 1.27, 0.14], r: [0.035, 0.26, 0.08], paint: 'two', how: 'dye' });
    }
    return out;
  }, 0.036, { one, two, skin: '#d9cbb8', leg: '#b99a80', shoe: '#1b1716', white: '#f1efe8' });
}

export function mannequin(f: Form, x: number, z: number, turn: number, as: Dress, one: string, two: string): void {
  f.at(x, 0, z, turn, () => {
    f.turned(0, 0, [[0.2, 0], [0.2, 0.02], [0, 0.02]], 12, paint('brushed', '#b9bcc0'), POLISHED);
    f.skin(figure(as, one, two), paint(as === 'fur' ? 'fur' : 'stucco', '#ffffff', as === 'fur' ? 0.3 : 0.6), 0.1);
  });
}

export function bag(f: Form, x: number, y: number, z: number, turn: number, colour: string, s = 1): void {
  f.at(x, y, z, turn, () => {
    f.quad([-0.17, 0, 0.07], [0.17, 0, 0.07], [0.13, 0.22, 0.03], [-0.13, 0.22, 0.03], paint('stucco', colour, 0.4));
    f.quad([0.17, 0, -0.07], [-0.17, 0, -0.07], [-0.13, 0.22, -0.03], [0.13, 0.22, -0.03], paint('stucco', colour, 0.4));
    for (const k of [-1, 1]) f.quad([k * 0.17, 0, k * 0.07], [k * 0.17, 0, k * -0.07], [k * 0.13, 0.22, k * -0.03], [k * 0.13, 0.22, k * 0.03], paint('stucco', colour, 0.4));
    f.box(0, 0.13, 0.055, 0.05, 0.035, 0.02, paint('brushed', GOLD), 'b', POLISHED);
    f.bow(0, 0.21, 0, 0.09, 0.008, paint('stucco', colour, 0.4));
  }, s);
}
const suitcase = (f: Form, x: number, y: number, z: number, turn: number, colour: string, s = 1): void => f.at(x, y, z, turn, () => {
  f.box(0, 0, 0, 0.6, 0.42, 0.2, paint('stucco', colour, 0.5));
  for (const k of [-0.2, 0.2]) f.box(k, 0, 0, 0.05, 0.425, 0.205, paint('wood', '#6b4426'));
  f.bow(0, 0.42, 0, 0.06, 0.012, paint('wood', '#6b4426'));
}, s);
function shoe(f: Form, x: number, y: number, z: number, turn: number, colour: string, high: boolean): void {
  f.at(x, y, z, turn, () => {
    const p = paint('stucco', colour, 0.4);
    const lift = high ? 0.075 : 0.02;
    f.ball(0, 0.028, 0.08, 0.045, p, -0.5, [0.95, 0.6, 1.6]);
    f.ball(0, lift + 0.035, -0.06, 0.04, p, -0.5, [0.9, 0.9, 1.3]);
    f.quad([-0.035, 0.012, 0.06], [0.035, 0.012, 0.06], [0.034, lift + 0.03, -0.05], [-0.034, lift + 0.03, -0.05], p);
    if (high) f.rod([0, 0, -0.1], [0, lift + 0.02, -0.085], 0.009, paint('plain', '#1a1614'), 4);
    else f.box(0, 0, -0.075, 0.06, 0.03, 0.06, paint('plain', '#1a1614'));
  });
}
/** A block or column to stand things on. */
export const plinth = (f: Form, x: number, z: number, w: number, h: number, d: number, colour = '#efeae0', layer: 'stucco' | 'marble' | 'wood' = 'stucco'): void => f.box(x, 0, z, w, h, d, paint(layer, colour), 'u', 0.12);
/** A card with a price, not readable. */
const card = (f: Form, x: number, y: number, z: number): void => f.quad([x - 0.05, y, z + 0.03], [x + 0.05, y, z + 0.03], [x + 0.05, y + 0.065, z], [x - 0.05, y + 0.065, z], paint('plain', '#fbf8f0'), 0.3);
const bouquet = (f: Form, x: number, y: number, z: number, d: Dice, k: number, s = 1): void => f.at(x, y, z, 0, () => {
  f.turned(0, 0, [[0.07, 0], [0.1, 0.16], [0.075, 0.26]], 9, paint('stucco', pick(['#3d5f66', '#e8e4da', '#8a5a3a'], d(k))), -0.3);
  const c = pick(['#c5344a', '#f0c9d4', '#f3e9c4', '#8d5fae', '#e8873a'], d(k + 1));
  for (let i = 0; i < 9; i++) f.ball(0.13 * Math.sin(i * 2.4), 0.4 + 0.09 * Math.cos(i * 1.7), 0.13 * Math.cos(i * 2.4), 0.052, paint('leaf', i % 4 === 3 ? '#4f7a3a' : c, 0.12), 0.06, [1, 0.85, 1], 6);
  f.ball(0, 0.31, 0, 0.12, paint('leaf', '#41652f', 0.2), 0, [1, 0.8, 1], 7);
}, s);

/** A painting in its frame. */
const picture = (f: Form, x: number, y: number, z: number, w: number, h: number, i: number): void => {
  f.box(x, y - 0.06, z, w + 0.12, h + 0.12, 0.05, paint('brushed', '#b98f42'), 'b', -0.4);
  f.quad([x - w / 2, y, z + 0.03], [x + w / 2, y, z + 0.03], [x + w / 2, y + h, z + 0.03], [x - w / 2, y + h, z + 0.03], paint('scenes', '#e8dcc8'), 0.45, quarter(i % 2));
};

/** Fills one window. */
export function display(f: Form, shop: Shop, w: number, d: number, seed: number): void {
  const r = dice(seed);
  const row = (n: number, what: (x: number, i: number) => void): void => {
    for (let i = 0; i < n; i++) what(((i + 0.5) / n - 0.5) * (w - 0.5), i);
  };
  const many = (each: number): number => Math.max(1, Math.round((w - 0.4) / each));
  switch (shop) {
    case 'dress': case 'suit': case 'fur': {
      const n = Math.min(5, many(0.95));
      const [one, two] = [pick(CLOTH, r(1)), pick(CLOTH, r(2))];
      row(n, (x, i) => {
        const as: Dress = shop === 'suit' ? 'suit' : shop === 'fur' ? 'fur' : pick(['dress', 'coat', 'gown', 'blouse'] as const, r(10 + i));
        const c = shop === 'fur' ? pick(['#6b4a32', '#d9cdbd', '#2b2320', '#9a7654'], r(20 + i)) : shop === 'suit' ? pick(['#23262e', '#4a4d55', '#5a4a3a', '#2a3550'], r(20 + i)) : i % 3 === 2 ? two : i % 2 ? pick(CLOTH, r(30 + i)) : one;
        mannequin(f, x, -d * (0.36 + 0.26 * (i % 2)), (r(40 + i) - 0.5) * 1.1, as, c, shop === 'suit' ? pick(['#7c1f2c', '#2f4a63', '#c79a3a'], r(50 + i)) : pick(['#e9e2d6', '#1d1f26', one], r(50 + i)));
      });
      plinth(f, (r(3) - 0.5) * w * 0.5, -0.35, 0.5, 0.3, 0.35);
      bag(f, (r(3) - 0.5) * w * 0.5, 0.3, -0.35, r(4) - 0.5, pick(CLOTH, r(5)));
      break;
    }
    case 'shoes':
      for (let s = 0; s < 3; s++) {
        f.block(-w / 2 + 0.15, w / 2 - 0.15, -0.55 - s * 0.45, -0.2 - s * 0.45, [0, 0], [0.18 + s * 0.3, 0.18 + s * 0.3], paint('stucco', '#e9e1d2'), 'u', 0.12);
        const n = many(0.42);
        row(n, (x, i) => {
          const c = pick(['#17130f', '#5a2f1a', '#8a1f2a', '#d8c6a4', '#23304f', '#9a6a3a'], r(i + s * 20));
          for (const k of [-0.055, 0.055]) shoe(f, x + k, 0.18 + s * 0.3, -0.37 - s * 0.45, 0.45 - r(i) * 0.4, c, r(i + s * 20 + 7) > 0.45);
          if (i % 2) card(f, x + 0.16, 0.18 + s * 0.3, -0.24 - s * 0.45);
        });
      }
      break;
    case 'bags':
      row(many(0.72), (x, i) => {
        const h = 0.25 + 0.38 * r(i + 3) + (i % 2) * 0.3;
        plinth(f, x, -d * (0.25 + 0.3 * (i % 2)), 0.5, h, 0.38, '#ddd3c0', i % 2 ? 'wood' : 'stucco');
        if (r(i + 9) > 0.75) suitcase(f, x, h, -d * (0.25 + 0.3 * (i % 2)), 0.2, pick(['#6b3a1e', '#2a2a2d', '#a07a4a'], r(i)), 0.85);
        else bag(f, x, h, -d * (0.25 + 0.3 * (i % 2)), (r(i) - 0.5) * 0.7, pick(['#7a4a26', '#1c1a1a', '#8a1f2a', '#cfa86a', '#33502f', '#e4d8c4'], r(i + 30)), 1.25);
      });
      suitcase(f, w * 0.28, 0, -d * 0.8, -0.15, '#6b3a1e');
      suitcase(f, w * 0.27, 0.42, -d * 0.8, 0.05, '#a07a4a', 0.8);
      break;
    case 'jewels': case 'optic':
      // lit cases on columns, dark velvet, gold and stones
      row(many(0.85), (x, i) => {
        const z = -0.55 - 0.35 * (i % 2);
        plinth(f, x, z, 0.52, 0.95, 0.42, shop === 'jewels' ? '#2b2422' : '#d9dde0', shop === 'jewels' ? 'wood' : 'stucco');
        f.box(x, 0.95, z, 0.46, 0.03, 0.36, paint('stucco', shop === 'jewels' ? '#14203a' : '#f3f3ef'), 'u', 0.2);
        if (shop === 'optic') {
          for (let k = 0; k < 3; k++) for (const e of [-1, 1]) f.at(x + (k - 1) * 0.15 + e * 0.03, 1.03, z + 0.1, 0, () => f.turned(0, 0, [[0.026, 0], [0.026, 0.008], [0, 0.008]], 9, paint('plain', pick(['#2a1c14', '#7a1f2a', GOLD], r(i + k))), POLISHED));
          return;
        }
        for (const y of [1.0, 1.46]) f.box(x, y, z, 0.47, 0.012, 0.37, paint('brushed', GOLD), '', POLISHED);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) f.rod([x + a * 0.23, 0.98, z + b * 0.18], [x + a * 0.23, 1.46, z + b * 0.18], 0.006, paint('brushed', GOLD), 4);
        f.box(x, 1.43, z, 0.3, 0.02, 0.2, paint('plain', '#fff6dc'), 't', 1.6);
        // a bust with a chain, or a watch, or rings
        const kind = i % 3;
        if (kind === 0) {
          f.ball(x, 1.13, z, 0.1, paint('stucco', '#1c2a4c'), 0.05, [0.9, 1.15, 0.6]);
          for (let k = 0; k < 9; k++) f.ball(x + 0.075 * Math.cos((k / 8) * Math.PI), 1.19 - 0.09 * Math.sin((k / 8) * Math.PI), z + 0.062, 0.011, paint('plain', k === 4 ? '#bfe6ff' : '#ffe9b0'), 0.8, [1, 1, 1], 5);
        } else for (let k = 0; k < 6; k++) {
          const [p, q] = [x + ((k % 3) - 1) * 0.13, z + (k > 2 ? 0.08 : -0.06)];
          if (kind === 1) f.box(p, 1.0, q, 0.045, 0.07, 0.03, paint('stucco', '#f1ede4'), 'u', 0.2), f.turned(p, q + 0.018, [[0.022, 1.04], [0, 1.058]], 8, paint('brushed', GOLD), -1);
          else f.ball(p, 1.02, q, 0.02, paint('plain', pick(['#c8304a', '#a8e0ff', '#5fd6a0', '#ffe9a8'], r(i * 7 + k))), 0.9, [1, 1, 1], 5), f.rod([p, 0.98, q], [p, 1.01, q], 0.012, paint('brushed', GOLD), 5);
        }
      });
      if (shop === 'optic') picture(f, 0, 1.2, -d + 0.1, 1.2, 0.8, 0);
      break;
    case 'books':
      for (let s = 0; s < 3; s++) f.block(-w / 2 + 0.1, w / 2 - 0.1, -0.5 - s * 0.42, -0.12 - s * 0.42, [0, 0], [0.12 + s * 0.26, 0.2 + s * 0.26].map(() => 0.14 + s * 0.27) as [number, number], paint('wood', '#8a5f3a'), 'u', 0.08);
      for (let s = 0; s < 3; s++) row(many(0.27), (x, i) => {
        const [y, z] = [0.14 + s * 0.27, -0.33 - s * 0.42];
        const c = pick(['#8d2a22', '#25405f', '#d9cdb0', '#2d5a41', '#c98a2b', '#e9e4d6', '#3c6f86', '#1d1c1c'], r(i + s * 31));
        if (r(i + s * 31 + 9) > 0.35) {
          f.quad([x - 0.085, y, z + 0.07], [x + 0.085, y, z + 0.07], [x + 0.085, y + 0.24, z - 0.02], [x - 0.085, y + 0.24, z - 0.02], paint('stucco', c, 0.3), 0.2);
          f.quad([x - 0.06, y + 0.15, z + 0.018], [x + 0.06, y + 0.15, z + 0.018], [x + 0.06, y + 0.18, z + 0.007], [x - 0.06, y + 0.18, z + 0.007], paint('plain', '#f3ead2'), 0.3);
        } else for (let k = 0; k < 4; k++) f.box(x, y + k * 0.032, z, 0.17, 0.03, 0.22, paint('stucco', pick(['#8d2a22', '#25405f', '#d9cdb0', '#c98a2b'], r(i + k))), 'u', 0.12);
      });
      break;
    case 'sweets':
      for (let s = 0; s < 3; s++) {
        const [y, z] = [0.55 + s * 0.25, -0.35 - s * 0.45];
        f.block(-w / 2 + 0.1, w / 2 - 0.1, z - 0.22, z + 0.22, [0, 0], [y, y], paint('marble', '#efe6da'), 'u', 0.08);
        row(many(0.5), (x, i) => f.quad([x - 0.2, y + 0.012, z + 0.17], [x + 0.2, y + 0.012, z + 0.17], [x + 0.2, y + 0.05, z - 0.17], [x - 0.2, y + 0.05, z - 0.17], paint('sweets', '#ffffff', 1), 0.35, [((i + s) % 2) / 2, (i % 4) / 4, ((i + s) % 2) / 2 + 0.5, (i % 4) / 4 + 0.25]));
      }
      row(many(0.9), (x, i) => {
        // tall cakes and tins
        const y = 1.05;
        if (i % 2) f.turned(x, -1.25, [[0.15, y], [0.15, y + 0.12], [0.11, y + 0.12], [0.11, y + 0.23], [0.07, y + 0.23], [0.07, y + 0.33], [0, y + 0.33]], 14, paint('stucco', pick(['#f3e3d3', '#e9b7c0', '#6b3a20'], r(i)), 0.4), 0.2), f.ball(x, y + 0.36, -1.25, 0.03, paint('plain', '#c5222f'), 0.2);
        else for (let k = 0; k < 3; k++) f.box(x + (k - 1) * 0.13, y, -1.25, 0.12, 0.18 + 0.05 * k, 0.12, paint('brushed', pick(['#a3242e', '#1f4a35', GOLD], r(i + k))), 'u', -0.5);
      });
      break;
    case 'perfume':
      for (let s = 0; s < 3; s++) {
        const [y, z] = [0.4 + s * 0.28, -0.35 - s * 0.4];
        f.block(-w / 2 + 0.15, w / 2 - 0.15, z - 0.19, z + 0.19, [0, 0], [y, y], paint('marble', '#f3efe9'), 'u', 0.25);
        row(many(0.24), (x, i) => {
          const c = pick(['#e8b04a', '#d98aa0', '#9ec6d8', '#b9d8a0', '#8a5fae', '#f0e2c0'], r(i + s * 17));
          const h = 0.09 + 0.09 * r(i + s * 17 + 3);
          f.box(x, y, z, 0.08, h, 0.045, paint('plain', c), 'u', 0.45);
          f.box(x, y + h, z, 0.035, 0.035, 0.03, paint('brushed', GOLD), 'u', -0.8);
        });
      }
      bouquet(f, w * 0.3, 0.96, -1.3, r, 5, 1.2);
      break;
    case 'china':
      f.turned(0, -1.1, [[0.05, 0], [0.05, 0.72], [0.62, 0.74], [0.62, 0.76], [0, 0.76]], 18, paint('stucco', '#f4f1ea'), 0.15);
      for (let i = 0; i < 6; i++) {
        const [x, z] = [0.42 * Math.sin((i * Math.PI) / 3), -1.1 + 0.42 * Math.cos((i * Math.PI) / 3)];
        f.turned(x, z, [[0.13, 0.77], [0.09, 0.765], [0, 0.765]], 14, paint('plain', i % 2 ? '#fbfaf6' : '#cfdcea'), -0.6);
        f.turned(x, z, [[0.03, 0.77], [0.045, 0.83], [0.04, 0.83]], 10, paint('plain', '#fbfaf6'), -0.6);
      }
      bouquet(f, 0, 0.76, -1.1, r, 8);
      row(many(0.9), (x, i) => {
        if (Math.abs(x) < 0.7) return;
        const h = 0.4 + 0.35 * r(i);
        plinth(f, x, -0.5, 0.42, h, 0.36, '#e4e8ea');
        f.turned(x, -0.5, [[0.05, h], [0.11, h + 0.12], [0.1, h + 0.24], [0.04, h + 0.34], [0.06, h + 0.38]], 14, paint('plain', pick(['#3a5f9a', '#fbfaf6', '#7a2430', '#3f7a6a'], r(i + 4))), -0.8);
      });
      break;
    case 'art':
      row(many(1.5), (x, i) => picture(f, x, 0.95, -d + 0.12 + 0.3 * (i % 2), 0.95 - 0.25 * (i % 2), 0.75 + 0.3 * (i % 2), i + Math.floor(r(1) * 4)));
      plinth(f, w * 0.25, -0.6, 0.35, 0.85, 0.35, '#3a3633', 'marble');
      f.ball(w * 0.25, 1.06, -0.6, 0.13, paint('brushed', '#6b5233'), -0.6, [0.8, 1.3, 0.8], 10);
      f.ball(w * 0.25 + 0.03, 1.29, -0.6, 0.075, paint('brushed', '#6b5233'), -0.6, [0.9, 1.2, 1], 9);
      break;
    case 'hats':
      row(many(0.55), (x, i) => {
        const [h, z] = [0.5 + 0.75 * r(i + 3), -0.4 - 0.55 * (i % 3) * 0.6];
        f.rod([x, 0, z], [x, h, z], 0.012, paint('brushed', GOLD), 5);
        f.turned(x, z, [[0.12, 0], [0.12, 0.015], [0, 0.015]], 10, paint('brushed', GOLD), -0.8);
        const c = pick(CLOTH, r(i + 11));
        f.turned(x, z, [[0.19, h + 0.005], [0.105, h + 0.025], [0.1, h + 0.12], [0.075, h + 0.15], [0, h + 0.14]], 14, paint('stucco', c, 0.5), 0.05);
        f.turned(x, z, [[0.108, h + 0.03], [0.106, h + 0.065]], 14, paint('plain', pick(['#111111', '#7c1f2c', '#e9e2d6'], r(i + 12))));
      });
      break;
    case 'flowers':
      for (let s = 0; s < 2; s++) row(many(0.45), (x, i) => {
        plinth(f, x, -0.4 - s * 0.6, 0.4, 0.15 + s * 0.45, 0.4, '#8a6a48', 'wood');
        bouquet(f, x, 0.15 + s * 0.45, -0.4 - s * 0.6, r, i * 3 + s * 40, 1.15);
      });
      break;
    case 'cafe': case 'hotel':
      // small tables with chairs, lamps, and a cake stand
      row(many(1.6), (x, i) => {
        f.turned(x, -0.9, [[0.2, 0], [0.03, 0.03], [0.03, 0.7], [0.36, 0.72], [0.36, 0.745], [0, 0.745]], 14, paint('marble', '#efe9df'), -0.3);
        for (const k of [-1, 1]) chair(f, x + k * 0.62, 0, -0.9, k * -Math.PI / 2, '#5a3420');
        f.turned(x, -0.9, [[0.02, 0.745], [0.02, 0.95], [0.11, 0.95], [0.07, 1.1]], 9, paint('drape', '#f3d9a4'), 1.1);
        if (i % 2 === 0) f.turned(x + 0.18, -0.8, [[0.09, 0.75], [0.09, 0.755], [0.06, 0.755], [0.06, 0.82], [0, 0.82]], 10, paint('sweets', '#c98a5a'), 0.2);
      });
      break;
    case 'bank':
      row(2, (x, i) => (i ? bouquet(f, x, 0, -0.7, r, 3, 1.9) : picture(f, x, 0.9, -d + 0.12, 1.3, 0.8, 1)));
      break;
    default:
  }
}

export function chair(f: Form, x: number, y: number, z: number, turn: number, colour: string): void {
  f.at(x, y, z, turn, () => {
    const p = paint('wood', colour);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) f.rod([a * 0.17, 0, b * 0.17], [a * 0.16, b < 0 ? 0.88 : 0.45, b * 0.16], 0.014, p, 4);
    f.box(0, 0.44, 0, 0.38, 0.03, 0.38, paint('stucco', '#d8c39a'), '');
    f.block(-0.17, 0.17, -0.18, -0.15, [0.62, 0.62], [0.86, 0.86], p, '');
  });
}

/** Letters `h` high, lying a little before a wall at z. Returns how wide they are. */
export function letters(f: Form, text: string, x: number, y: number, z: number, h: number, most: number, colour: string, glow: number): number {
  const { rect, wide } = word(text);
  const w = Math.min(most, h * wide);
  const k = w / (h * wide);
  f.quad([x - w / 2, y - (h * k) / 2, z], [x + w / 2, y - (h * k) / 2, z], [x + w / 2, y + (h * k) / 2, z], [x - w / 2, y + (h * k) / 2, z], paint('signs', colour), glow, rect);
  return w;
}

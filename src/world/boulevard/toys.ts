// The Christmas windows of the department store: soft toy animals in little worlds, which nod, wave, row, bake and ride
// by themselves. Every animal is our own design, from round lumps (events/shared/sculpt.ts), without any maker's mark.
// Frame as in goods.ts: x along the window, y up from its floor, z out to the glass; an animal looks to +z.
import * as THREE from 'three';
import { sculpt, type Lump, type Skin } from '../../game/events/shared/sculpt';
import type { Form, Swing } from './form';
import { chair, dice, plinth, type Dice } from './goods';
import { paint, POLISHED, quarter } from './look';
import type { Scene } from './plan';

export type Species = 'bear' | 'white' | 'panda' | 'rabbit' | 'mouse' | 'elephant' | 'giraffe' | 'fox' | 'hedgehog' | 'deer' | 'penguin' | 'cat' | 'lion';
type Wear = 'none' | 'scarf' | 'apron' | 'tails' | 'vest' | 'gown';
interface Coat { fur: string; soft: string; ear: string }
const COATS: Record<Species, Coat> = {
  bear: { fur: '#b07a3e', soft: '#e3c48f', ear: '#d9ae72' }, white: { fur: '#efeae0', soft: '#fbf8f1', ear: '#d9c8b8' }, panda: { fur: '#f2efe8', soft: '#ffffff', ear: '#25211f' },
  rabbit: { fur: '#a98f78', soft: '#f1e8dc', ear: '#e6b7b0' }, mouse: { fur: '#9b9a9e', soft: '#dcd9d6', ear: '#e9b3b3' }, elephant: { fur: '#8f98a3', soft: '#b9c0c7', ear: '#d9a9a6' },
  giraffe: { fur: '#dba54e', soft: '#f1dfb4', ear: '#8a4f22' }, fox: { fur: '#cc6a2a', soft: '#f6efe2', ear: '#3a231a' }, hedgehog: { fur: '#6b4c35', soft: '#dcbf94', ear: '#c79a6c' },
  deer: { fur: '#9a6236', soft: '#e9d2ab', ear: '#e2bd94' }, penguin: { fur: '#23262d', soft: '#f6f3ec', ear: '#e99a2c' }, cat: { fur: '#6f6a68', soft: '#ece6de', ear: '#dba7a0' }, lion: { fur: '#d2a052', soft: '#efd9a4', ear: '#8f5a24' },
};

type Part = 'body' | 'head' | 'arm';
const skins = new Map<string, Skin>();
/** A toy one metre high (without ears); `cell` = how fine. */
function part(what: Part, s: Species, stands: boolean, wear: Wear, cloth: string): Skin {
  const key = [what, s, stands, wear, cloth].join(' ');
  let made = skins.get(key);
  if (made) return made;
  const c = COATS[s];
  const limbs = s === 'panda' ? 'ear' : 'fur';
  const l: Lump[] = [];
  const up = stands ? 0.12 : 0;
  if (what === 'body') {
    l.push({ as: 'ball', at: [0, 0.3 + up, 0], r: [0.2, 0.25, 0.175], paint: 'fur' }, { as: 'ball', at: [0, 0.29 + up, 0.09], r: [0.14, 0.18, 0.115], paint: 'soft', soft: 0.03 });
    if (stands) l.push({ as: 'limb', a: [0.1, 0.24, 0], b: [0.115, 0.07, 0.01], r: [0.092, 0.08], paint: limbs, twice: true }, { as: 'ball', at: [0.12, 0.05, 0.06], r: [0.075, 0.05, 0.115], paint: limbs, twice: true, soft: 0.03 });
    else l.push({ as: 'limb', a: [0.11, 0.11, 0.06], b: [0.21, 0.085, 0.31], r: [0.09, 0.075], paint: limbs, twice: true }, { as: 'ball', at: [0.225, 0.105, 0.37], r: [0.074, 0.088, 0.04], paint: s === 'panda' ? 'ear' : 'soft', twice: true, soft: 0.02 });
    if (s === 'giraffe') l.push({ as: 'limb', a: [0, 0.48 + up, 0], b: [0, 1.0 + up, 0.05], r: [0.11, 0.075], paint: 'fur' });
    if (s === 'fox') l.push({ as: 'limb', a: [0.02, 0.18 + up, -0.15], b: [0.22, 0.3 + up, -0.3], r: [0.06, 0.085], paint: 'fur' }, { as: 'ball', at: [0.27, 0.36 + up, -0.33], r: [0.07, 0.08, 0.07], paint: 'soft' });
    if (s === 'mouse' || s === 'lion' || s === 'cat') l.push({ as: 'limb', a: [0, 0.14 + up, -0.15], b: [0.24, 0.1 + up, -0.28], r: [0.025, 0.02], paint: s === 'mouse' ? 'ear' : 'fur', soft: 0.02 }, { as: 'limb', a: [0.24, 0.1 + up, -0.28], b: [0.33, 0.28 + up, -0.22], r: [0.02, 0.022], paint: 'ear', soft: 0.02 });
    if (s === 'hedgehog') l.push({ as: 'ball', at: [0, 0.36 + up, -0.07], r: [0.24, 0.29, 0.17], paint: 'fur' });
    if (s === 'giraffe') for (let i = 0; i < 16; i++) l.push({ as: 'ball', at: [0.17 * Math.sin(i * 2.4), 0.16 + i * 0.055 + up, 0.13 * Math.cos(i * 2.4)], r: [0.05, 0.045, 0.05], paint: 'ear', how: 'dye' });
    if (wear === 'apron') l.push({ as: 'ball', at: [0, 0.27 + up, 0.17], r: [0.16, 0.2, 0.1], paint: 'cloth', how: 'dye' });
    if (wear === 'vest' || wear === 'tails' || wear === 'gown') {
      l.push({ as: 'box', at: [0, 0.4 + up, 0], r: [0.6, wear === 'gown' ? 0.6 : 0.3, 0.6], paint: 'cloth', how: 'dye' });
      if (wear !== 'gown') l.push({ as: 'ball', at: [0, 0.44 + up, 0.17], r: [0.055, 0.15, 0.1], paint: 'white', how: 'dye' });
      if (wear === 'tails') l.push({ as: 'limb', a: [0.08, 0.28 + up, -0.15], b: [0.1, 0.05 + up, -0.2], r: [0.07, 0.035], paint: 'cloth', twice: true, soft: 0.02 });
    }
    if (wear === 'scarf') l.push({ as: 'ring', at: [0, 0.52 + up, 0.01], r: [0.115, 0.042], paint: ['cloth', 'white', 0.05, 'x'], soft: 0.012 }, { as: 'limb', a: [0.08, 0.5 + up, 0.13], b: [0.12, 0.29 + up, 0.19], r: [0.035, 0.045], paint: ['cloth', 'white', 0.05, 'y'], soft: 0.012 });
  } else if (what === 'arm') {
    // from the shoulder (0, 0, 0) forwards and down; on the left side it is mirrored
    l.push({ as: 'limb', a: [0, 0, 0], b: [0.1, -0.16, 0.13], r: [0.068, 0.06], paint: wear === 'none' || wear === 'scarf' || wear === 'apron' ? limbs : 'cloth' }, { as: 'ball', at: [0.105, -0.175, 0.15], r: [0.062, 0.062, 0.062], paint: limbs });
  } else {
    const [w, h] = s === 'elephant' ? [0.19, 0.19] : s === 'giraffe' ? [0.12, 0.125] : s === 'mouse' ? [0.16, 0.15] : [0.185, 0.17];
    if (s === 'lion') l.push({ as: 'ball', at: [0, 0.15, -0.05], r: [0.27, 0.27, 0.12], paint: 'ear', soft: 0.03 });
    if (s === 'hedgehog') l.push({ as: 'ball', at: [0, 0.18, -0.06], r: [0.225, 0.21, 0.15], paint: 'fur', soft: 0.03 });
    l.push({ as: 'ball', at: [0, 0.14, 0.02], r: [w, h, 0.165], paint: s === 'hedgehog' ? 'soft' : 'fur', soft: 0.03 });
    if (s === 'elephant') l.push({ as: 'limb', a: [0, 0.12, 0.16], b: [0, -0.06, 0.29], r: [0.07, 0.052], paint: 'fur' }, { as: 'limb', a: [0, -0.06, 0.29], b: [0, -0.02, 0.4], r: [0.05, 0.043], paint: 'fur' }, { as: 'ball', at: [0.27, 0.16, -0.03], r: [0.14, 0.175, 0.03], paint: 'fur', twice: true, soft: 0.04 }, { as: 'ball', at: [0.28, 0.15, 0.02], r: [0.1, 0.13, 0.05], paint: 'ear', how: 'dye', twice: true });
    else if (s === 'penguin') l.push({ as: 'ball', at: [0, 0.11, 0.1], r: [0.12, 0.11, 0.09], paint: 'soft', soft: 0.02 }, { as: 'limb', a: [0, 0.12, 0.17], b: [0, 0.095, 0.27], r: [0.045, 0.014], paint: 'ear', soft: 0.01 });
    else {
      const long = s === 'fox' || s === 'giraffe' || s === 'deer' || s === 'mouse' || s === 'hedgehog';
      l.push(long ? { as: 'limb', a: [0, 0.09, 0.12], b: [0, 0.065, 0.25], r: [0.085, 0.043], paint: 'soft', soft: 0.03 } : { as: 'ball', at: [0, 0.085, 0.155], r: [0.085, 0.066, 0.07], paint: 'soft', soft: 0.02 });
      const ear: Record<string, Lump[]> = {
        long: [{ as: 'limb', a: [0.075, 0.27, 0], b: [0.12, 0.56, -0.02], r: [0.045, 0.045], paint: 'fur', twice: true }, { as: 'limb', a: [0.08, 0.32, 0.05], b: [0.12, 0.54, 0.035], r: [0.025, 0.025], paint: 'ear', how: 'dye', twice: true }],
        big: [{ as: 'ball', at: [0.17, 0.3, -0.01], r: [0.115, 0.115, 0.028], paint: 'fur', twice: true, soft: 0.02 }, { as: 'ball', at: [0.17, 0.3, 0.03], r: [0.08, 0.08, 0.03], paint: 'ear', how: 'dye', twice: true }],
        sharp: [{ as: 'limb', a: [0.11, 0.24, 0], b: [0.155, 0.39, 0], r: [0.065, 0.014], paint: 'fur', twice: true, soft: 0.02 }, { as: 'ball', at: [0.135, 0.31, 0.045], r: [0.03, 0.05, 0.035], paint: 'ear', how: 'dye', twice: true }],
        side: [{ as: 'limb', a: [0.12, 0.2, -0.01], b: [0.25, 0.24, -0.03], r: [0.035, 0.022], paint: 'fur', twice: true, soft: 0.02 }],
        round: [{ as: 'ball', at: [0.145, 0.275, -0.01], r: [0.068, 0.068, 0.036], paint: s === 'panda' ? 'ear' : 'fur', twice: true, soft: 0.02 }, { as: 'ball', at: [0.145, 0.275, 0.032], r: [0.04, 0.04, 0.026], paint: 'ear', how: 'dye', twice: true }],
      };
      l.push(...ear[s === 'rabbit' ? 'long' : s === 'mouse' ? 'big' : s === 'fox' || s === 'cat' ? 'sharp' : s === 'giraffe' || s === 'deer' ? 'side' : 'round']!);
      if (s === 'giraffe') l.push({ as: 'limb', a: [0.05, 0.25, 0], b: [0.06, 0.36, 0], r: [0.016, 0.026], paint: 'ear', twice: true, soft: 0.01 });
      if (s === 'deer') l.push({ as: 'limb', a: [0.06, 0.28, 0], b: [0.17, 0.5, -0.02], r: [0.022, 0.016], paint: 'horn', twice: true, soft: 0.01 }, { as: 'limb', a: [0.11, 0.39, 0], b: [0.05, 0.5, 0.02], r: [0.017, 0.013], paint: 'horn', twice: true, soft: 0.01 }, { as: 'limb', a: [0.14, 0.44, -0.01], b: [0.25, 0.47, 0.02], r: [0.016, 0.013], paint: 'horn', twice: true, soft: 0.01 });
      if (s === 'panda') l.push({ as: 'ball', at: [0.08, 0.165, 0.165], r: [0.045, 0.055, 0.05], paint: 'ear', how: 'dye', twice: true });
      if (s === 'fox') l.push({ as: 'ball', at: [0.11, 0.08, 0.12], r: [0.075, 0.06, 0.09], paint: 'soft', how: 'dye', twice: true });
    }
  }
  made = sculpt({ palette: { ...c, cloth, white: '#f4f1ea', horn: '#7a5a3a' }, lumps: l }, what === 'body' ? 0.046 : 0.039);
  skins.set(key, made);
  return made;
}

/** Shoulders and neck of a toy one metre high. */
const NECK = 0.5;
interface Doing {
  /** Radians the head goes to and fro, and round which axis: 0 nods, 1 looks about, 2 tilts. */
  nod?: number;
  look?: 0 | 1 | 2;
  /** Right and left arm: how far it swings about x (up and down), and how it is held before that (radians, up). */
  right?: [angle: number, seconds: number, held?: number];
  left?: [angle: number, seconds: number, held?: number];
  /** Something in the right hand, built about the hand. */
  holds?: () => void;
  hat?: 'chef' | 'cap' | 'knit' | 'top' | 'night';
  wear?: Wear;
  cloth?: string;
  stands?: boolean;
  /** No movement of its own. */
  still?: boolean;
}

/** The sizes in the scenes were too small for the windows; all animals grow alike. */
const LARGER = 1.2;

/** An animal at a place, `size` metres high before `LARGER`, turned by `turn` (0 = looks out of the window). */
export function animal(f: Form, s: Species, x: number, y: number, z: number, turn: number, size: number, r: Dice, k: number, d: Doing = {}): void {
  const { stands = false, wear = 'none', cloth = '#b3262c' } = d;
  const up = stands ? 0.12 : 0;
  const fur = paint('fur', '#ffffff', 0.16 / size);
  const move = (m: Swing, what: () => void): void => (d.still ? what() : f.swing(m, what));
  f.at(x, y, z, turn, () => {
    f.skin(part('body', s, stands, wear, cloth), fur, 0.16);
    const neck = NECK + up + (s === 'giraffe' ? 0.5 : 0);
    move({ pivot: [0, neck, 0], axis: d.look ?? 0, angle: d.nod ?? 0.13, seconds: 2.6 + 2 * r(k), from: r(k + 1) }, () => f.at(0, neck, 0, 0, () => {
      f.skin(part('head', s, stands, wear, cloth), fur, 0.16);
      const [ex, ey, ez] = s === 'elephant' ? [0.105, 0.17, 0.15] : s === 'giraffe' ? [0.09, 0.17, 0.1] : s === 'mouse' ? [0.075, 0.17, 0.145] : [0.075, 0.165, 0.165];
      for (const e of [-1, 1]) f.ball(e * ex, ey, ez, 0.021, paint('plain', '#0d0a09'), POLISHED, [1, 1.1, 0.8], 7), f.ball(e * ex + 0.007, ey + 0.009, ez + 0.014, 0.0055, paint('plain', '#ffffff'), 1, [1, 1, 1], 4);
      if (s !== 'elephant' && s !== 'penguin') f.ball(0, ['fox', 'giraffe', 'deer', 'mouse', 'hedgehog'].includes(s) ? 0.085 : 0.112, ['fox', 'giraffe', 'deer', 'mouse', 'hedgehog'].includes(s) ? 0.29 : 0.222, 0.024, paint('plain', s === 'rabbit' || s === 'mouse' ? '#c9757a' : '#120d0b'), POLISHED, [1.2, 0.8, 0.8], 7);
      if (d.hat === 'chef') f.turned(0, 0, [[0.115, 0.27], [0.115, 0.35], [0.165, 0.42], [0.13, 0.49], [0, 0.5]], 12, paint('drape', '#ffffff', 0.3), 0.2);
      if (d.hat === 'cap') f.turned(0, 0, [[0.14, 0.255], [0.14, 0.31], [0.175, 0.345], [0, 0.365]], 14, paint('stucco', '#1c2d55', 0.4), 0.05), f.box(0, 0.262, 0.15, 0.2, 0.014, 0.09, paint('plain', '#111111'), '', POLISHED), f.ball(0, 0.305, 0.142, 0.02, paint('brushed', '#d9ae55'), POLISHED);
      if (d.hat === 'top') f.turned(0, 0, [[0.19, 0.275], [0.19, 0.287], [0.11, 0.287], [0.12, 0.45], [0, 0.45]], 14, paint('stucco', '#17171c', 0.4), 0);
      if (d.hat === 'knit' || d.hat === 'night') f.turned(0, 0, [[0.172, 0.215], [0.176, 0.265], [0.12, 0.35], [0.03, d.hat === 'night' ? 0.55 : 0.41], [0, d.hat === 'night' ? 0.56 : 0.41]], 12, (i) => paint('fur', i ? cloth : '#f6f2ea', 0.12), 0.14), f.ball(0, d.hat === 'night' ? 0.58 : 0.43, 0, 0.045, paint('fur', '#f6f2ea', 0.12), 0.14);
    }));
    for (const side of [1, -1]) {
      const [angle, seconds, held = 0] = (side > 0 ? d.right : d.left) ?? [0.07, 3 + r(k + 4), 0];
      const at = [side * 0.165, 0.44 + up, 0.015] as const;
      move({ pivot: at, axis: 0, angle, seconds, from: r(k + 5) }, () => f.in(mirrored(at, side, held), () => {
        f.skin(part('arm', s, stands, wear, cloth), fur, 0.16);
        if (side > 0 && d.holds) f.at(0.105, -0.175, 0.17, 0, d.holds);
      }));
    }
  }, size * LARGER);
}
/** Shoulder frame: raised by `held`, mirrored on the left. */
function mirrored(at: readonly [number, number, number], side: number, held: number): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(...at).multiply(new THREE.Matrix4().makeRotationX(-held)).multiply(new THREE.Matrix4().makeScale(side, 1, 1));
}

// ---------------------------------------------------------------- things of the little worlds
const SNOW = '#f7f9ff';
const snow = (f: Form, w: number, d: number, r: Dice): void => {
  f.quad([-w / 2, 0.02, 0], [w / 2, 0.02, 0], [w / 2, 0.14, -d], [-w / 2, 0.14, -d], paint('snow', SNOW), 0.34);
  // mounds stay inside the window: 1.5 of their radius to the sides, 0.9 to the front
  for (let i = 0; i < 9; i++) {
    const q = 0.28 + 0.25 * r(i + 80);
    const [sides, front] = [w / 2 - 1.5 * q - 0.04, 0.9 * q + 0.06];
    f.ball((r(i + 60) * 2 - 1) * sides, -0.02, -front - r(i + 70) * Math.max(0, d - 2 * front), q, paint('snow', SNOW, 0.7), 0.3, [1.5, 0.42, 0.9], 10);
  }
};
export const tree = (f: Form, x: number, z: number, h: number, lit: boolean): void => {
  f.turned(x, z, [[0.045, 0], [0.04, h * 0.2]], 6, paint('wood', '#5a3c24'));
  const rows = 6;
  for (let i = 0; i < rows; i++) {
    const [y, wide] = [h * (0.14 + 0.135 * i), h * 0.27 * (1 - i / (rows + 0.6))];
    f.turned(x, z, [[wide * 0.35, y + 0.02], [wide, y], [wide * 0.92, y + h * 0.028], [wide * 0.24, y + h * 0.19]], 9, (k) => (k === 1 || (k === 2 && i % 2) ? paint('snow', SNOW, 0.6) : paint('leaf', '#2f5f41', 0.22)), 0.12);
    if (lit) for (let k = 0; k < 6; k++) f.ball(x + Math.sin(k * 1.05 + i) * wide * 0.97, y + 0.015, z + Math.cos(k * 1.05 + i) * wide * 0.97, 0.018, paint('plain', '#ffe2a0'), 3.2, [1, 1, 1], 4);
  }
  star(f, x, h * 1.03, z, h * 0.06);
};
/** Five points, both sides, glowing. */
export function star(f: Form, x: number, y: number, z: number, r: number, glow = 2.4): void {
  const at = (i: number): [number, number, number] => {
    const q = i % 2 ? r * 0.42 : r;
    return [x + Math.sin((i * Math.PI) / 5) * q, y + Math.cos((i * Math.PI) / 5) * q, z];
  };
  for (let i = 0; i < 10; i++) for (const k of [-1, 1]) f.tri([x, y, z + k * r * 0.22], at(k > 0 ? i + 1 : i), at(k > 0 ? i : i + 1), paint('brushed', '#ffd36b'), glow);
}
export const parcel = (f: Form, x: number, y: number, z: number, w: number, h: number, colour: string, turn = 0.2): void => f.at(x, y, z, turn, () => {
  f.box(0, 0, 0, w, h, w * 0.8, paint('stucco', colour, 0.4), 'u', 0.1);
  f.box(0, 0, 0, w * 0.13, h + 0.004, w * 0.81, paint('drape', '#f3dfae', 0.4), 'u', 0.2);
  f.box(0, 0, 0, w * 1.01, h + 0.004, w * 0.12, paint('drape', '#f3dfae', 0.4), 'u', 0.2);
  for (const k of [-1, 1]) f.ball(k * w * 0.13, h + 0.03, 0, w * 0.12, paint('drape', '#f3dfae', 0.4), 0.2, [1.2, 0.7, 0.6], 6);
});
const backdrop = (f: Form, w: number, h: number, d: number, i: number, glow: number): void => {
  const n = Math.max(1, Math.round(w / h));
  for (let k = 0; k < n; k++) {
    const [a, b, c, e] = quarter(i) as [number, number, number, number];
    const [x0, x1] = [-w / 2 + (w * k) / n, -w / 2 + (w * (k + 1)) / n];
    f.quad([x0, 0, -d + 0.05], [x1, 0, -d + 0.05], [x1, h, -d + 0.05], [x0, h, -d + 0.05], paint('scenes'), glow, k % 2 ? [c, b, a, e] : [a, b, c, e]);
  }
};
/** Bulbs along the inner edge of the window, and a garland with them. */
const curtain = (f: Form, w: number, h: number): void => {
  for (const x of [-w / 2 + 0.16, w / 2 - 0.16]) f.quad([x - 0.16, 0, -0.16], [x + 0.16, 0, -0.16], [x + 0.16, h, -0.16], [x - 0.16, h, -0.16], paint('drape', '#8f1f2b', 0.5), 0.3);
  f.quad([-w / 2, h - 0.3, -0.12], [w / 2, h - 0.3, -0.12], [w / 2, h, -0.12], [-w / 2, h, -0.12], paint('drape', '#8f1f2b', 0.5), 0.34);
  for (let i = 0; i <= Math.round(w / 0.16); i++) f.ball(-w / 2 + i * 0.16, h - 0.31, -0.1, 0.02, paint('plain', '#ffe2a0'), 3, [1, 1, 1], 5);
};

/** One of the little worlds. `f` has to be a form whose geometry moves (look.ts). */
export function scene(f: Form, which: Scene, w: number, h: number, d: number, seed: number): void {
  const r = dice(seed);
  curtain(f, w, h);
  SCENES[which](f, w, h, d, r);
}

const SCENES: Record<Scene, (f: Form, w: number, h: number, d: number, r: Dice) => void> = {
  bakery: (f, w, h, d, r) => {
    backdrop(f, w, h, d, 3, 0.75);
    f.quad([-w / 2, 0.01, 0], [w / 2, 0.01, 0], [w / 2, 0.01, -d], [-w / 2, 0.01, -d], paint('parquet', '#d9a56c'), 0.12);
    // the oven with its fire
    f.at(w * 0.33, 0, -1.75, -0.35, () => {
      f.box(0, 0, 0, 1.15, 1.35, 0.8, paint('brick', '#c9714e'), 'u', 0.1);
      f.box(0, 1.35, -0.1, 0.45, 1.2, 0.4, paint('brick', '#c9714e'), 'u', 0.1);
      f.quad([-0.33, 0.45, 0.405], [0.33, 0.45, 0.405], [0.33, 0.9, 0.405], [-0.33, 0.9, 0.405], paint('plain', '#ff7a2a'), [3.2, 3.2, 1.1, 1.1]);
      for (let i = 0; i < 4; i++) f.ball(-0.22 + i * 0.15, 0.52, 0.42, 0.07, paint('stucco', '#b3702c', 0.3), 0.5, [1.2, 0.65, 0.7], 7);
      f.box(0, 0.38, 0.5, 0.85, 0.05, 0.22, paint('marble', '#d9d2c4'), 'u', 0.1);
    });
    // the long table with dough, trays and buns
    f.box(-w * 0.1, 0.5, -0.95, w * 0.62, 0.06, 0.55, paint('wood', '#c08a55'), '', 0.14);
    for (const k of [-1, 1]) f.box(-w * 0.1 + k * w * 0.28, 0, -0.95, 0.09, 0.5, 0.45, paint('wood', '#8a5a34'));
    f.ball(-w * 0.2, 0.585, -0.9, 0.17, paint('stucco', '#f0dfbd', 0.4), 0.2, [1.4, 0.4, 0.9], 10);
    for (let i = 0; i < 10; i++) f.ball(w * 0.03 + (i % 5) * 0.12, 0.59, -0.85 - Math.floor(i / 5) * 0.16, 0.05, paint('stucco', ['#c98a42', '#a8672a', '#dba95e'][i % 3]!, 0.3), 0.22, [1.1, 0.8, 0.9], 6);
    animal(f, 'bear', -w * 0.2, 0, -1.5, 0.05, 1.18, r, 1, { stands: true, wear: 'apron', cloth: '#f7f4ec', hat: 'chef', right: [0.3, 1.9, 0.55], left: [0.3, 1.9, 0.55], holds: () => f.rod([-0.42, 0, 0], [0.1, 0, 0], 0.035, paint('wood', '#d9a86a'), 8, 0.1) });
    animal(f, 'rabbit', w * 0.08, 0, -1.62, -0.25, 1.0, r, 9, { stands: true, wear: 'apron', cloth: '#d94a4a', hat: 'chef', look: 1, nod: 0.25, right: [0.18, 2.4, 0.9], holds: () => {
      f.turned(0, 0, [[0.2, 0.06], [0.2, 0.075], [0, 0.075]], 12, paint('wood', '#b9824c'), 0.1);
      for (let i = 0; i < 5; i++) f.ball(0.1 * Math.sin(i * 1.26), 0.11, 0.1 * Math.cos(i * 1.26), 0.05, paint('stucco', '#c98a42', 0.3), 0.2, [1, 0.8, 1], 6);
    } });
    animal(f, 'mouse', w * 0.2, 0.56, -0.8, -0.4, 0.42, r, 17, { nod: 0.3, right: [0.4, 1.1, 0.3], left: [0.4, 1.1, 0.3] });
    animal(f, 'mouse', -w * 0.37, 0.56, -0.85, 0.5, 0.4, r, 25, { hat: 'chef', look: 2, nod: 0.2 });
    animal(f, 'white', -w * 0.36, 0, -0.42, 0.35, 0.62, r, 33, { wear: 'scarf', cloth: '#2f6f4a', look: 1, nod: 0.3, right: [0.45, 1.5, 1.9] });
    animal(f, 'hedgehog', w * 0.32, 0, -0.5, -0.3, 0.58, r, 41, { wear: 'apron', cloth: '#f7f4ec', nod: 0.2 });
    for (let i = 0; i < 3; i++) f.turned(-w * 0.42 + i * 0.05, -1.9 + i * 0.5, [[0.2, 0], [0.24, 0.2], [0.2, 0.45], [0.09, 0.5], [0.15, 0.58]], 10, paint('drape', '#dcc9a0', 0.7), 0.1);
    for (let i = 0; i < 5; i++) f.swing({ pivot: [-w * 0.32 + i * w * 0.16, h - 0.3, -0.6], axis: 2, angle: 0.06, seconds: 3 + i * 0.3, from: i / 5 }, () => {
      const [x, y] = [-w * 0.32 + i * w * 0.16, h - 0.75];
      f.rod([x, y + 0.12, -0.6], [x, h - 0.3, -0.6], 0.006, paint('plain', '#b3262c'), 4, 0.2);
      for (const k of [-1, 1]) f.bow(x + k * 0.07, y, -0.6, 0.075, 0.026, paint('stucco', '#a8602a', 0.3), 0.25, 7);
      f.rod([x - 0.14, y, -0.6], [x + 0.05, y - 0.14, -0.6], 0.026, paint('stucco', '#a8602a', 0.3), 6, 0.25), f.rod([x + 0.14, y, -0.6], [x - 0.05, y - 0.14, -0.6], 0.026, paint('stucco', '#a8602a', 0.3), 6, 0.25);
    });
  },

  railway: (f, w, h, d, r) => {
    backdrop(f, w, h, d, 1, 1.0);
    snow(f, w, d, r);
    const [cx, cz, R] = [w * 0.05, -1.2, 0.95];
    // track on sleepers
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * 2 * Math.PI;
      f.at(cx + Math.sin(t) * R, 0.2, cz + Math.cos(t) * R, t, () => f.box(0, 0, 0, 0.05, 0.03, 0.36, paint('wood', '#6b4a30'), '', 0.1));
      for (const q of [R - 0.11, R + 0.11]) f.rod([cx + Math.sin(t) * q, 0.245, cz + Math.cos(t) * q], [cx + Math.sin(t + 0.1745) * q, 0.245, cz + Math.cos(t + 0.1745) * q], 0.011, paint('brushed', '#c9ccd2'), 4, POLISHED);
    }
    f.turned(cx, cz, [[R + 0.35, 0.02], [R + 0.22, 0.2], [R - 0.22, 0.2], [R - 0.4, 0.12], [0, 0.12]], 32, paint('snow', SNOW), 0.3);
    // engine and three wagons with passengers
    const ride = (i: number, what: () => void): void => f.round({ x: cx, z: cz, seconds: 17 }, () => f.at(cx + Math.sin(-i * 0.56) * R, 0.26, cz + Math.cos(-i * 0.56) * R, -i * 0.56 + Math.PI / 2, what));
    const wheels = (long: number): void => {
      for (const x of [-0.12, 0.12]) for (const z of [-long * 0.32, long * 0.32]) f.at(x, 0.05, z, 0, () => f.in(new THREE.Matrix4().makeRotationZ(Math.PI / 2), () => f.turned(0, 0, [[0, -0.015], [0.06, -0.015], [0.06, 0.015], [0, 0.015]], 9, paint('plain', '#b3262c'), 0.1)));
    };
    ride(0, () => {
      wheels(0.5);
      f.box(0, 0.06, 0, 0.24, 0.05, 0.5, paint('stucco', '#17301f', 0.5), '', 0.1);
      f.in(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.2, 0.06), () => f.turned(0, 0, [[0, -0.2], [0.1, -0.2], [0.1, 0.18], [0, 0.2]], 12, paint('brushed', '#1f6b42'), -0.5));
      f.turned(0, 0.17, [[0.035, 0.28], [0.03, 0.38], [0.055, 0.43], [0, 0.43]], 9, paint('brushed', '#d9ae55'), POLISHED);
      f.box(0, 0.1, -0.17, 0.25, 0.27, 0.16, paint('stucco', '#b3262c', 0.5), 'u', 0.12);
      f.box(0, 0.37, -0.17, 0.3, 0.025, 0.22, paint('stucco', '#17301f', 0.5), '');
      f.ball(0, 0.2, 0.26, 0.03, paint('plain', '#fff0c0'), 4);
    });
    (['mouse', 'bear', 'rabbit'] as const).forEach((s, i) => ride(i + 1, () => {
      wheels(0.42);
      f.box(0, 0.07, 0, 0.27, 0.13, 0.42, paint('wood', ['#c8862e', '#2f5f9a', '#b3262c'][i]!), 'u', 0.12);
      animal(f, s, 0, 0.08, -0.02, 0, 0.4, r, 50 + i * 8, { still: true, wear: 'scarf', cloth: ['#b3262c', '#e8c24a', '#2f6f4a'][i]!, right: [0, 1, 1.6] });
    }));
    // the station with its clock, and the giraffe who keeps it
    f.at(-w * 0.31, 0.12, -1.95, 0.35, () => {
      f.box(0, 0, 0, 1.0, 0.85, 0.5, paint('brick', '#d0815c'), 'u', 0.12);
      f.block(-0.58, 0.58, -0.32, 0.36, [0.85, 0.85], [0.9, 0.9], paint('wood', '#6b4426'), '');
      for (const k of [-1, 1]) f.quad([-0.6 * k, 0.88, 0.4 * k], [0.6 * k, 0.88, 0.4 * k], [0.6 * k, 1.3, 0], [-0.6 * k, 1.3, 0], paint('snow', SNOW), 0.35);
      for (const x of [-0.32, 0.32]) f.quad([x - 0.12, 0.3, 0.255], [x + 0.12, 0.3, 0.255], [x + 0.12, 0.65, 0.255], [x - 0.12, 0.65, 0.255], paint('plain', '#ffdf94'), 1.6);
      f.turned(0, 0.26, [[0.1, 0.56], [0, 0.57]], 14, paint('plain', '#f7f3e6'), 1.2);
    });
    animal(f, 'giraffe', -w * 0.36, 0.06, -0.72, 0.45, 0.95, r, 80, { stands: true, wear: 'vest', cloth: '#1c2d55', hat: 'cap', look: 1, nod: 0.3, right: [0.35, 1.7, 1.75], holds: () => {
      f.box(0, -0.12, 0, 0.09, 0.13, 0.09, paint('plain', '#ffd27a'), '', 2.6);
      f.bow(0, 0.01, 0, 0.045, 0.008, paint('brushed', '#3a3a3a'));
    } });
    animal(f, 'elephant', w * 0.36, 0.05, -1.85, -0.4, 1.12, r, 90, { wear: 'scarf', cloth: '#b3262c', nod: 0.16, right: [0.1, 3, 0.4] });
    parcel(f, w * 0.3, 0.08, -0.45, 0.32, 0.24, '#2f6f4a');
    parcel(f, w * 0.38, 0.08, -0.55, 0.24, 0.34, '#b3262c', -0.4);
    animal(f, 'panda', cx, 0.12, cz, 0.1, 0.62, r, 100, { wear: 'scarf', cloth: '#e8a02e', look: 1, nod: 0.5, right: [0.3, 1.4, 1.9] });
    tree(f, w * 0.18, -2.2, 1.7, true);
    tree(f, -w * 0.06, -2.3, 1.25, false);
  },

  wood: (f, w, h, d, r) => {
    backdrop(f, w, h, d, 0, 0.85);
    snow(f, w, d, r);
    for (const [x, z, t, lit] of [[-0.35, -1.9, 2.1, true], [-0.27, -2.25, 1.6, false], [0.36, -2.0, 1.9, false], [0.27, -2.3, 2.3, true], [0.42, -0.8, 1.0, false]] as const) tree(f, x * w, z, t, lit);
    // a pond where two of them skate round each other
    f.turned(-w * 0.04, -1.25, [[0.85, 0.16], [0.8, 0.165], [0, 0.165]], 26, paint('marble', '#a9c9e6'), -0.6);
    for (const [i, s] of (['penguin', 'white'] as const).entries()) f.round({ x: -w * 0.04, z: -1.25, seconds: 9 }, () => animal(f, s, -w * 0.04 + (i ? -0.45 : 0.45), 0.17, -1.25, i ? Math.PI : 0, 0.66, r, 10 + i * 8, { still: true, stands: true, wear: 'scarf', cloth: ['#b3262c', '#2f5f9a'][i]!, hat: 'knit', right: [0, 1, 0.8], left: [0, 1, 0.8] }));
    animal(f, 'deer', w * 0.3, 0.1, -1.35, -0.45, 1.25, r, 30, { stands: true, wear: 'scarf', cloth: '#b3262c', nod: 0.17 });
    animal(f, 'fox', -w * 0.36, 0.07, -0.75, 0.4, 0.78, r, 38, { look: 1, nod: 0.35, wear: 'scarf', cloth: '#2f6f4a', right: [0.35, 1.6, 1.9] });
    animal(f, 'hedgehog', w * 0.14, 0.05, -0.42, -0.1, 0.46, r, 46, { nod: 0.22, hat: 'knit', cloth: '#b3262c' });
    animal(f, 'mouse', -w * 0.15, 0.04, -0.38, 0.2, 0.36, r, 54, { nod: 0.28, wear: 'scarf', cloth: '#e8a02e' });
    // a bear pulls the rabbit on the sledge, to and fro
    f.swing({ pivot: [w * 0.36, 0.1, -0.5], axis: 0, angle: 0.07, seconds: 3.4 }, () => {
      for (const k of [-0.13, 0.13]) f.rod([w * 0.36 + k, 0.12, -0.75], [w * 0.36 + k, 0.12, -0.2], 0.014, paint('wood', '#a8602a'), 5, 0.1);
      f.box(w * 0.36, 0.2, -0.47, 0.32, 0.03, 0.55, paint('wood', '#c8862e'), '', 0.12);
    });
    animal(f, 'rabbit', w * 0.36, 0.23, -0.5, -0.2, 0.56, r, 62, { look: 2, nod: 0.18, wear: 'scarf', cloth: '#2f5f9a' });
    // a snowman
    const [x, z] = [-w * 0.24, -1.65];
    for (const [y, q] of [[0.32, 0.27], [0.7, 0.2], [0.98, 0.14]] as const) f.ball(x, y, z, q, paint('snow', SNOW, 0.6), 0.36, [1, 0.95, 1], 12);
    f.rod([x, 0.98, z + 0.12], [x + 0.02, 0.96, z + 0.32], 0.022, paint('plain', '#e8762a'), 6, 0.2);
    for (const [a, b, c] of [[-0.05, 1.03, 0.125], [0.05, 1.03, 0.125], [0, 0.76, 0.2], [0, 0.66, 0.2]] as const) f.ball(x + a, b, z + c, 0.017, paint('plain', '#151515'), 0, [1, 1, 1], 5);
    f.turned(x, z, [[0.17, 1.08], [0.17, 1.095], [0.1, 1.095], [0.11, 1.27], [0, 1.27]], 12, paint('stucco', '#1b1b20', 0.4));
  },

  orchestra: (f, w, h, d, r) => {
    backdrop(f, w, h, d, 2, 0.6);
    for (let s = 0; s < 3; s++) f.block(-w / 2, w / 2, -d + 0.1, -0.85 - s * 0.5, [0, 0], [0.12 + s * 0.24, 0.12 + s * 0.24], paint('parquet', '#b06a3a'), 'ub', 0.14);
    f.quad([-w / 2, 0.01, 0], [w / 2, 0.01, 0], [w / 2, 0.01, -1.2], [-w / 2, 0.01, -1.2], paint('parquet', '#b06a3a'), 0.12);
    // the conductor on his box, seen from the side
    f.box(-w * 0.02, 0, -0.45, 0.5, 0.2, 0.4, paint('stucco', '#7a1c28', 0.5), 'u', 0.14);
    animal(f, 'lion', -w * 0.02, 0.2, -0.45, 2.3, 0.72, r, 1, { stands: true, wear: 'tails', cloth: '#18181d', look: 1, nod: 0.25, right: [0.65, 1.3, 1.5], left: [0.5, 1.3, 1.3], holds: () => f.rod([0, 0, 0], [0.05, 0.3, 0.12], 0.007, paint('plain', '#ffffff'), 4, 0.4) });
    const fiddle = (s: number) => () => {
      const p = paint('wood', '#9a4a1c');
      f.ball(0, 0.02, 0.03, 0.09 * s, p, -0.5, [0.8, 1, 0.35], 9), f.ball(0, 0.02 + 0.13 * s, 0.03, 0.07 * s, p, -0.5, [0.8, 1, 0.35], 9);
      f.rod([0, 0.1 * s, 0.04], [0, 0.42 * s, 0.04], 0.013 * s, paint('plain', '#1a1210'), 5);
    };
    (['fox', 'cat', 'rabbit'] as const).forEach((s, i) => animal(f, s, -w * (0.4 - i * 0.12), 0.12 + (i % 2) * 0.24, -1.05 - (i % 2) * 0.5, 0.45, 0.68, r, 10 + i * 8, { wear: 'tails', cloth: '#18181d', look: 2, nod: 0.12, right: [0.35, 0.9 + 0.1 * i, 0.9], holds: fiddle(1) }));
    // cello, trumpet, horn
    animal(f, 'bear', w * 0.17, 0.12, -1.1, -0.35, 0.92, r, 40, { wear: 'tails', cloth: '#18181d', nod: 0.1, right: [0.3, 1.8, 0.35], holds: fiddle(2.3) });
    for (const [i, s] of (['elephant', 'mouse'] as const).entries()) animal(f, s, w * (0.33 + 0.08 * i), 0.36 - i * 0.24, -1.6 + i * 0.75, -0.5, i ? 0.5 : 0.86, r, 50 + i * 8, { wear: 'vest', cloth: i ? '#7a1c28' : '#18181d', nod: 0.14, right: [0.12, 1.3, 1.25], holds: () => {
      f.in(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.25), () => f.turned(0, 0, [[0.012, -0.12], [0.014, 0.2], [0.04, 0.29], [0.1, 0.34]], 10, paint('brushed', '#e0b04a'), POLISHED));
    } });
    // the drums on the highest step
    animal(f, 'panda', w * 0.02, 0.6, -2.15, 0, 0.8, r, 70, { wear: 'vest', cloth: '#7a1c28', nod: 0.18, right: [0.5, 0.65, 0.7], left: [0.5, 0.65, 0.7], holds: () => f.rod([0, 0, 0], [0, 0.04, 0.22], 0.012, paint('wood', '#e3c48f'), 5) });
    for (const k of [-1, 1]) f.turned(w * 0.02 + k * 0.26, -1.78, [[0.09, 0.6], [0.2, 0.72], [0.21, 0.92], [0, 0.93]], 14, (i) => paint('brushed', i === 2 ? '#f3ead6' : '#c9762e'), -0.5);
    animal(f, 'white', -w * 0.24, 0.6, -2.1, 0.2, 0.74, r, 80, { wear: 'tails', cloth: '#18181d', nod: 0.1, right: [0.2, 2.2, 0.9], holds: fiddle(1.7) });
    for (const x of [-0.44, 0.44]) f.rod([x * w, 0, -0.7], [x * w, 1.25, -0.7], 0.02, paint('brushed', '#d9ae55'), 6, POLISHED), f.ball(x * w, 1.32, -0.7, 0.085, paint('plain', '#fff0c8'), 2.6);
  },

  carousel: (f, w, h, d, r) => {
    backdrop(f, w, h, d, 1, 0.9);
    snow(f, w, d, r);
    const [cx, cz, R] = [0, -1.28, 1.0];
    f.turned(cx, cz, [[R + 0.16, 0.1], [R + 0.16, 0.26], [0, 0.27]], 28, paint('wood', '#b3262c'), 0.14);
    f.turned(cx, cz, [[0.14, 0.27], [0.14, 2.0]], 12, (_, k) => paint('brushed', k % 2 ? '#e8c26a' : '#f7f1e2'), 0.35);
    const all = { x: cx, z: cz, seconds: 21 };
    f.round(all, () => {
      f.turned(cx, cz, [[R + 0.22, 1.86], [R + 0.22, 2.06], [0.12, 2.62], [0, 2.62]], 24, (_, k) => paint('drape', k % 2 ? '#f7f1e2' : '#c5303a', 0.8), 0.45);
      for (let k = 0; k < 24; k++) f.ball(cx + Math.sin((k * Math.PI) / 12) * (R + 0.23), 1.86, cz + Math.cos((k * Math.PI) / 12) * (R + 0.23), 0.026, paint('plain', '#ffe2a0'), 3.4, [1, 1, 1], 5);
      star(f, cx, 2.7, cz, 0.13);
    });
    (['bear', 'rabbit', 'elephant', 'fox', 'panda', 'lion'] as const).forEach((s, i) => {
      const t = (i / 6) * 2 * Math.PI;
      const [x, z] = [cx + Math.sin(t) * 0.78, cz + Math.cos(t) * 0.78];
      f.round({ ...all, bob: 0.07, from: i / 6 }, () => {
        f.rod([x, 0.28, z], [x, 1.9, z], 0.014, paint('brushed', '#e8c26a'), 5, 0.3);
        animal(f, s, x, 0.55, z, t + Math.PI / 2, 0.66, r, i * 8, { still: true, wear: 'scarf', cloth: ['#b3262c', '#2f6f4a', '#e8a02e'][i % 3]!, right: [0, 1, 1.5] });
      });
    });
    animal(f, 'giraffe', w * 0.4, 0.05, -0.55, -0.4, 0.75, r, 60, { wear: 'scarf', cloth: '#2f5f9a', look: 1, nod: 0.3 });
    animal(f, 'mouse', -w * 0.39, 0.05, -0.45, 0.4, 0.45, r, 68, { nod: 0.25, right: [0.4, 1.3, 1.9] });
  },

  bedroom: (f, w, h, d, r) => {
    backdrop(f, w, h, d, 1, 0.8);
    f.quad([-w / 2, 0.01, 0], [w / 2, 0.01, 0], [w / 2, 0.01, -d], [-w / 2, 0.01, -d], paint('parquet', '#a8744a'), 0.12);
    // the long bed with a chequered cover, four in a row under it
    f.at(-w * 0.08, 0, -1.55, 0, () => {
      f.box(0, 0.12, 0.1, 2.5, 0.25, 1.25, paint('wood', '#b9824c'), 'u', 0.12);
      f.box(0, 0.1, -0.56, 2.6, 1.0, 0.08, paint('wood', '#8a5a34'), 'u', 0.12);
      f.block(-1.18, 1.18, -0.15, 0.7, [0.36, 0.36], [0.62, 0.62], paint('drape', '#c5303a', 1.4), 'u', 0.2);
      for (let i = 0; i < 9; i++) f.box(-1.05 + i * 0.262, 0.625, 0.275, 0.1, 0.004, 0.85, paint('stucco', '#f6efe2', 0.5), 'u', 0.25);
      f.block(-1.18, 1.18, -0.3, -0.12, [0.36, 0.36], [0.65, 0.65], paint('stucco', '#ffffff', 0.5), 'u', 0.3);
      (['bear', 'rabbit', 'panda', 'fox'] as const).forEach((s, i) => {
        f.ball(-0.87 + i * 0.58, 0.55, -0.42, 0.24, paint('stucco', '#ffffff', 0.5), 0.3, [1.15, 0.7, 0.5], 9);
        animal(f, s, -0.87 + i * 0.58, 0.3, -0.3, 0, 0.72, r, i * 8, { hat: 'night', cloth: ['#2f5f9a', '#2f6f4a', '#7a3a7a', '#e8a02e'][i]!, wear: 'gown', look: 2, nod: 0.16 + 0.05 * i });
      });
    });
    // the elephant reads to them from the armchair
    f.at(w * 0.35, 0, -0.95, -0.75, () => {
      f.box(0, 0.1, 0, 0.95, 0.3, 0.8, paint('stucco', '#2f6f4a', 0.4), 'u', 0.14);
      f.box(0, 0.1, -0.36, 0.95, 1.1, 0.2, paint('stucco', '#2f6f4a', 0.4), 'u', 0.14);
      for (const k of [-1, 1]) f.box(k * 0.44, 0.1, 0.02, 0.17, 0.55, 0.8, paint('stucco', '#2f6f4a', 0.4), 'u', 0.14);
      animal(f, 'elephant', 0, 0.4, -0.02, 0, 0.92, r, 40, { wear: 'vest', cloth: '#7a3a2a', nod: 0.14, right: [0.06, 3, 0.75], left: [0.06, 3, 0.75] });
      for (const k of [-1, 1]) f.quad([0, 0.72, 0.33], [k * 0.24, 0.76, 0.3], [k * 0.24, 1.0, 0.2], [0, 0.97, 0.22], paint('stucco', '#fbf6ea', 0.4), 0.35);
    });
    f.rod([w * 0.43, 0, -1.7], [w * 0.43, 1.5, -1.7], 0.02, paint('brushed', '#d9ae55'), 6, POLISHED);
    f.turned(w * 0.43, -1.7, [[0.24, 1.45], [0.13, 1.75]], 14, paint('drape', '#ffdf9a', 0.5), 1.9);
    tree(f, -w * 0.36, -1.9, 1.9, true);
    parcel(f, -w * 0.4, 0, -1.2, 0.36, 0.28, '#b3262c');
    parcel(f, -w * 0.32, 0, -1.0, 0.26, 0.2, '#2f5f9a', -0.3);
    animal(f, 'mouse', -w * 0.24, 0, -0.45, 0.3, 0.42, r, 60, { hat: 'night', cloth: '#b3262c', nod: 0.25, right: [0.3, 2, 1.2], holds: () => (f.rod([0, 0, 0], [0, 0.12, 0], 0.02, paint('plain', '#fbf6ea'), 6, 0.5), f.ball(0, 0.16, 0, 0.022, paint('plain', '#ffd27a'), 4, [1, 1.8, 1], 5)) });
    animal(f, 'cat', w * 0.08, 0, -0.42, -0.2, 0.44, r, 68, { nod: 0.1, look: 2 });
    plinth(f, w * 0.18, -1.95, 0.34, 0.5, 0.3, '#b9824c', 'wood');
    chair(f, w * 0.14, 0, -0.5, 2.6, '#b9824c');
  },
};

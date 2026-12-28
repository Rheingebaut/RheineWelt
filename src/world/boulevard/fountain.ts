// The Triton fountain at the head of the moat: the group anew, over the walls and balustrades of the world's own model
// (landmark `triton`), rocks, and the water, which moves in the shader. Frame: metres from ORIGIN (cut.ts), x east, y up, z south.
import * as THREE from 'three';
import { sculpt, type Lump, type Skin } from '../../game/events/shared/sculpt';
import { rnd } from '../riverside/look';
import type { V } from '../riverside/shape';
import { CORNERS, ORIGIN } from './cut';
import type { Form } from './form';
import { paint } from './look';

const STONE = { stone: '#8f897c', deep: '#5f5b52', dark: '#1b1a18', moss: '#6a6d55', light: '#a39c8d' };

function group(): Skin {
  const l: Lump[] = [
    // the fish: body, head, open mouth
    { as: 'limb', a: [0.1, 0.75, -2.9], b: [0, 0.75, 0.2], r: [0.6, 0.98], paint: 'stone' },
    { as: 'limb', a: [0, 0.75, 0.2], b: [0, 0.8, 1.9], r: [0.98, 1.0], paint: 'stone' },
    { as: 'ball', at: [0, 0.85, 2.3], r: [0.98, 0.95, 1.0], paint: 'stone' },
    { as: 'limb', a: [-0.55, 1.35, 2.75], b: [0.55, 1.35, 2.75], r: [0.3, 0.3], paint: 'light' },
    { as: 'limb', a: [0, 1.5, 2.6], b: [0, 1.62, 3.35], r: [0.42, 0.24], paint: 'light' },
    { as: 'limb', a: [0, 0.1, 2.4], b: [0, -0.02, 3.5], r: [0.62, 0.4], paint: 'stone' },
    { as: 'limb', a: [0.5, 0.35, 2.7], b: [0.62, 1.2, 2.9], r: [0.2, 0.22], paint: 'stone', twice: true },
    { as: 'ball', at: [0, 0.72, 3.2], r: [0.5, 0.52, 0.95], paint: 'dark', how: 'cut', soft: 0.05 },
    // eyes under heavy brows, gills, whiskers
    { as: 'ball', at: [0.76, 1.38, 2.35], r: [0.2, 0.22, 0.22], paint: 'light', twice: true, soft: 0.03 },
    { as: 'ball', at: [0.9, 1.38, 2.42], r: [0.09, 0.1, 0.1], paint: 'dark', twice: true, soft: 0.01 },
    { as: 'limb', a: [0.55, 1.68, 2.1], b: [0.92, 1.6, 2.6], r: [0.12, 0.08], paint: 'stone', twice: true, soft: 0.05 },
    { as: 'limb', a: [0.92, 0.15, 1.35], b: [0.9, 1.35, 1.25], r: [0.1, 0.12], paint: 'deep', twice: true, soft: 0.04 },
    { as: 'limb', a: [0.7, 0.4, 3.1], b: [1.15, -0.1, 3.5], r: [0.1, 0.04], paint: 'light', twice: true, soft: 0.04 },
    // fins at the sides, a comb along the back
    ...[0, 1, 2, 3].map((k): Lump => ({ as: 'limb', a: [0.85, 0.6, 0.8 - k * 0.1], b: [1.75 - k * 0.1, 0.25 + k * 0.28, 0.35 - k * 0.42], r: [0.16, 0.06], paint: k % 2 ? 'stone' : 'light', twice: true, soft: 0.08 })),
    ...[0, 1, 2, 3, 4].map((k): Lump => ({ as: 'limb', a: [0, 1.4 - k * 0.06, -0.5 - k * 0.5], b: [0.04, 2.0 - k * 0.1, -0.85 - k * 0.5], r: [0.16, 0.05], paint: 'light', soft: 0.1 })),
    // the tail rises in a bow and ends in two lobes
    { as: 'limb', a: [0.1, 0.75, -2.7], b: [0.25, 1.9, -3.35], r: [0.62, 0.48], paint: 'stone' },
    { as: 'limb', a: [0.25, 1.9, -3.35], b: [0.2, 3.1, -3.2], r: [0.48, 0.33], paint: 'stone' },
    { as: 'limb', a: [0.2, 3.1, -3.2], b: [0.05, 4.1, -2.65], r: [0.33, 0.2], paint: 'stone' },
    { as: 'limb', a: [0.05, 4.05, -2.65], b: [0.75, 4.95, -2.5], r: [0.2, 0.07], paint: 'light', soft: 0.12 },
    { as: 'limb', a: [0.05, 4.05, -2.65], b: [-0.45, 5.2, -2.2], r: [0.2, 0.07], paint: 'light', soft: 0.12 },
    { as: 'limb', a: [0.05, 4.15, -2.65], b: [0.15, 4.95, -2.35], r: [0.18, 0.08], paint: 'light', soft: 0.16 },
    // the Triton kneels over its neck: hips, belly, chest, back, shoulders
    { as: 'ball', at: [0, 1.95, 1.0], r: [0.5, 0.42, 0.42], paint: 'stone' },
    { as: 'limb', a: [0, 2.15, 1.05], b: [0.03, 2.75, 1.25], r: [0.39, 0.42], paint: 'stone' },
    { as: 'ball', at: [0.04, 3.12, 1.3], r: [0.58, 0.44, 0.38], paint: 'stone' },
    { as: 'ball', at: [0.23, 3.2, 1.58], r: [0.24, 0.19, 0.13], paint: 'light', soft: 0.05 }, { as: 'ball', at: [-0.17, 3.2, 1.58], r: [0.24, 0.19, 0.13], paint: 'light', soft: 0.05 },
    ...[0, 1, 2].flatMap((k) => [-1, 1].map((e): Lump => ({ as: 'ball', at: [0.03 + e * 0.11, 2.88 - k * 0.21, 1.62 - k * 0.05], r: [0.1, 0.085, 0.06], paint: 'light', soft: 0.04 }))),
    { as: 'ball', at: [0.62, 3.4, 1.25], r: [0.25, 0.23, 0.24], paint: 'stone', soft: 0.08 }, { as: 'ball', at: [-0.56, 3.45, 1.2], r: [0.25, 0.23, 0.24], paint: 'stone', soft: 0.08 },
    // the neck; head and right hand are cut finer, below
    { as: 'limb', a: [0.04, 3.45, 1.32], b: [0.09, 3.8, 1.45], r: [0.22, 0.17], paint: 'stone', soft: 0.06 },
    // his left hand holds the fish's jaw; the right arm, bent, carries the trident behind his shoulder
    { as: 'limb', a: [0.64, 3.38, 1.28], b: [1.02, 2.65, 1.65], r: [0.2, 0.15], paint: 'stone', soft: 0.06 },
    { as: 'limb', a: [1.02, 2.65, 1.65], b: [0.62, 1.85, 2.75], r: [0.155, 0.1], paint: 'stone', soft: 0.05 },
    ...[0, 1, 2, 3].map((k): Lump => ({ as: 'limb', a: [0.62 - k * 0.05, 1.86, 2.76], b: [0.62 - k * 0.12, 1.6, 3.12], r: [0.055, 0.035], paint: 'light', soft: 0.03 })),
    { as: 'limb', a: [-0.6, 3.42, 1.22], b: [-1.2, 3.12, 0.95], r: [0.2, 0.15], paint: 'stone', soft: 0.06 },
    { as: 'limb', a: [-1.2, 3.12, 0.95], b: [-1.18, 3.76, 1.0], r: [0.15, 0.1], paint: 'stone', soft: 0.05 },
    // legs forward over the fish's cheeks, webbed feet
    { as: 'limb', a: [-0.35, 1.95, 1.05], b: [-1.25, 2.0, 2.0], r: [0.34, 0.24], paint: 'stone' },
    { as: 'limb', a: [-1.25, 2.0, 2.0], b: [-1.5, 0.75, 2.7], r: [0.24, 0.13], paint: 'stone', soft: 0.06 },
    { as: 'limb', a: [0.38, 1.95, 1.0], b: [1.3, 1.6, 1.55], r: [0.34, 0.24], paint: 'stone' },
    { as: 'limb', a: [1.3, 1.6, 1.55], b: [1.55, 0.45, 2.2], r: [0.24, 0.13], paint: 'stone', soft: 0.06 },
    ...[-1, 0, 1, 2].flatMap((k): Lump[] => [
      { as: 'limb', a: [-1.5, 0.72, 2.72], b: [-1.62 + k * 0.2, 0.42, 3.55 - Math.abs(k) * 0.08], r: [0.11, 0.045], paint: 'light', soft: 0.09 },
      { as: 'limb', a: [1.55, 0.42, 2.22], b: [1.62 + k * 0.2, 0.12, 3.0 - Math.abs(k) * 0.08], r: [0.11, 0.045], paint: 'light', soft: 0.09 },
    ]),
    // a child lies on the fish's back and holds on
    { as: 'limb', a: [0.62, 1.62, -0.35], b: [0.55, 1.7, 0.2], r: [0.25, 0.23], paint: 'light', soft: 0.06 },
    { as: 'ball', at: [0.6, 1.98, 0.48], r: [0.19, 0.21, 0.2], paint: 'light', soft: 0.04 },
    ...Array.from({ length: 7 }, (_, k): Lump => ({ as: 'ball', at: [0.6 + 0.15 * Math.sin(k * 2.4), 2.1 + 0.015 * k, 0.43 + 0.14 * Math.cos(k * 2.4)], r: [0.08, 0.07, 0.08], paint: 'stone', soft: 0.02 })),
    { as: 'limb', a: [0.75, 1.75, 0.2], b: [1.05, 1.45, 0.75], r: [0.1, 0.07], paint: 'light', soft: 0.04 },
    { as: 'limb', a: [0.7, 1.58, -0.45], b: [0.95, 1.95, -0.95], r: [0.16, 0.1], paint: 'light', soft: 0.05 }, { as: 'limb', a: [0.95, 1.95, -0.95], b: [0.85, 2.35, -1.25], r: [0.1, 0.055], paint: 'light', soft: 0.04 },
    { as: 'limb', a: [0.5, 1.58, -0.45], b: [0.55, 1.6, -1.15], r: [0.16, 0.09], paint: 'light', soft: 0.05 },
    // weed where stone and water meet
    ...Array.from({ length: 10 }, (_, k): Lump => ({ as: 'ball', at: [(k % 2 ? 1 : -1) * (0.95 + 0.25 * rnd(k, 1)), 0.05 + 0.3 * rnd(k, 2), -2.4 + k * 0.42], r: [0.34, 0.24, 0.32], paint: 'moss', soft: 0.12 })),
  ];
  return sculpt({ palette: STONE, lumps: l }, 0.08);
}

/** The head from its middle, looking along z: curls to the neck, heavy brows, open mouth in a long beard. */
function head(): Skin {
  const curl = (t: number, y: number, r: number, out: number, k: number): Lump => ({ as: 'ball', at: [Math.sin(t) * out, y, -0.05 + Math.cos(t) * out], r: [r, r * 0.85, r], paint: k % 3 ? 'stone' : 'deep', soft: 0.018 });
  return sculpt({ palette: STONE, lumps: [
    { as: 'ball', at: [0, 0.03, 0], r: [0.225, 0.3, 0.255], paint: 'light', soft: 0.03 },
    // cheeks, nose, brows, eyes
    { as: 'ball', at: [0.115, -0.045, 0.17], r: [0.075, 0.06, 0.06], paint: 'light', twice: true, soft: 0.03 },
    { as: 'ball', at: [0.092, 0.045, 0.262], r: [0.062, 0.036, 0.05], paint: 'deep', how: 'cut', twice: true, soft: 0.025 },
    { as: 'ball', at: [0.09, 0.04, 0.215], r: [0.036, 0.028, 0.026], paint: 'light', twice: true, soft: 0.006 },
    { as: 'limb', a: [0.035, 0.1, 0.258], b: [0.17, 0.115, 0.2], r: [0.036, 0.026], paint: 'light', twice: true, soft: 0.02 },
    { as: 'limb', a: [0, 0.09, 0.255], b: [0, -0.035, 0.31], r: [0.028, 0.044], paint: 'light', soft: 0.018 },
    { as: 'ball', at: [0.035, -0.045, 0.283], r: [0.028, 0.024, 0.026], paint: 'light', twice: true, soft: 0.012 },
    // the beard: a mass with locks laid over it, moustache, mouth
    { as: 'limb', a: [0, -0.17, 0.12], b: [0, -0.42, 0.19], r: [0.17, 0.1], paint: 'stone', soft: 0.04 },
    ...Array.from({ length: 11 }, (_, k): Lump => { const e = (k - 5) / 5; return { as: 'limb', a: [e * 0.205, -0.1 - 0.05 * (1 - e * e), 0.1 + 0.17 * (1 - e * e)], b: [e * 0.13 + 0.03 * Math.sin(k * 2), -0.6 + 0.2 * e * e, 0.18 + 0.09 * (1 - e * e)], r: [0.05, 0.026], paint: k % 2 ? 'stone' : 'light', soft: 0.014 }; }),
    { as: 'limb', a: [0.02, -0.09, 0.285], b: [0.17, -0.2, 0.2], r: [0.038, 0.024], paint: 'stone', twice: true, soft: 0.012 },
    { as: 'ball', at: [0, -0.135, 0.29], r: [0.058, 0.03, 0.06], paint: 'dark', how: 'cut', soft: 0.012 },
    // hair: a cap with three rows of curls, the lowest reaching the shoulders behind
    { as: 'ball', at: [0, 0.1, -0.06], r: [0.265, 0.27, 0.26], paint: 'stone', soft: 0.02 },
    ...Array.from({ length: 13 }, (_, k) => curl((k / 13) * 6.283, 0.265, 0.085, 0.2, k)),
    ...Array.from({ length: 7 }, (_, k) => curl((k / 7) * 6.283 + 0.4, 0.355, 0.085, 0.1, k + 1)),
    ...Array.from({ length: 11 }, (_, k) => curl(1.35 + (k / 10) * 3.58, 0.13, 0.085, 0.255, k)),
    ...Array.from({ length: 10 }, (_, k) => curl(1.55 + (k / 9) * 3.18, -0.02, 0.085, 0.265, k + 2)),
    ...Array.from({ length: 8 }, (_, k) => curl(1.85 + (k / 7) * 2.58, -0.17, 0.08, 0.25, k)),
  ] }, 0.036);
}

/** The hand round a shaft along z. */
function fist(): Skin {
  return sculpt({ palette: STONE, lumps: [
    { as: 'ball', at: [-0.09, -0.02, 0], r: [0.075, 0.1, 0.13], paint: 'light', soft: 0.04 }, { as: 'limb', a: [-0.09, -0.06, 0], b: [-0.02, -0.2, 0], r: [0.09, 0.095], paint: 'stone', soft: 0.05 },
    ...[0, 1, 2, 3].flatMap((k): Lump[] => { const z = -0.1 + k * 0.066; return [{ as: 'limb', a: [-0.08, 0.06, z], b: [0.055, 0.075, z], r: [0.036, 0.034], paint: 'light', soft: 0.008 }, { as: 'limb', a: [0.055, 0.075, z], b: [0.06, -0.04, z], r: [0.034, 0.03], paint: 'light', soft: 0.008 }]; }),
  ] }, 0.032);
}

/** Two children with a fish, as on the corner fountains. */
function children(): Skin {
  const child = (x: number, z: number, lean: number, e: number): Lump[] => [
    { as: 'limb', a: [x, 0.42, z], b: [x + lean, 0.95, z + 0.03], r: [0.2, 0.19], paint: 'light', soft: 0.06 },
    { as: 'ball', at: [x + lean * 1.4, 1.32, z + 0.06], r: [0.165, 0.185, 0.17], paint: 'light', soft: 0.03 },
    ...Array.from({ length: 7 }, (_, k): Lump => ({ as: 'ball', at: [x + lean * 1.4 + 0.13 * Math.sin(k * 2.4), 1.43 + 0.012 * k, z + 0.02 + 0.12 * Math.cos(k * 2.4)], r: [0.07, 0.06, 0.07], paint: 'stone', soft: 0.02 })),
    { as: 'limb', a: [x, 0.4, z + 0.05], b: [x + e * 0.38, 0.45, z + 0.38], r: [0.15, 0.11], paint: 'light', soft: 0.05 },
    { as: 'limb', a: [x + e * 0.38, 0.45, z + 0.38], b: [x + e * 0.42, 0.08, z + 0.46], r: [0.11, 0.06], paint: 'light', soft: 0.04 },
    { as: 'limb', a: [x + lean + e * 0.15, 1.03, z], b: [x + lean + e * 0.38, 0.8, z + 0.2], r: [0.075, 0.06], paint: 'light', soft: 0.04 },
    { as: 'limb', a: [x + lean + e * 0.38, 0.8, z + 0.2], b: [x + lean + e * 0.1, 0.72, z + 0.36], r: [0.06, 0.045], paint: 'light', soft: 0.03 },
  ];
  return sculpt({ palette: STONE, lumps: [
    { as: 'ball', at: [0, 0.1, 0], r: [1.05, 0.22, 0.52], paint: 'stone' },
    { as: 'limb', a: [-0.7, 0.35, 0.05], b: [0.15, 0.5, 0.1], r: [0.3, 0.24], paint: 'stone' }, { as: 'limb', a: [0.15, 0.5, 0.0], b: [0.62, 1.15, -0.12], r: [0.22, 0.14], paint: 'stone' }, { as: 'limb', a: [0.62, 1.15, -0.12], b: [0.45, 1.85, -0.1], r: [0.14, 0.05], paint: 'stone' },
    { as: 'limb', a: [0.47, 1.8, -0.1], b: [0.8, 2.05, -0.05], r: [0.08, 0.04], paint: 'light' }, { as: 'limb', a: [0.47, 1.8, -0.1], b: [0.2, 2.1, -0.05], r: [0.08, 0.04], paint: 'light' },
    ...child(-0.28, 0.12, -0.07, -1), ...child(0.24, 0.16, 0.05, 1),
  ] }, 0.068);
}

/** Figures, trident and rocks. */
export function buildFigures(f: Form): void {
  const stone = paint('rock', '#ffffff', 1.4);
  f.at(0, 0, 0, 0.12, () => {
    f.skin(group(), stone);
    f.at(0.1, 4.08, 1.5, 0.3, () => f.skin(head(), stone), 1.08);
    // where the shaft is at the height of the hand; it leans 0.18 to the side and 0.5 upwards
    f.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.52, 0.185, 0, 'YXZ')).setPosition(-1.18, 3.86, 0.995), () => f.skin(fist(), stone));
    const [a, b]: [V, V] = [[-1.62, 2.5, -1.35], [-0.86, 4.85, 2.7]];
    const iron = paint('brushed', '#4c5550');
    f.rod(a, b, 0.038, iron, 7);
    for (const e of [-1, 0, 1]) {
      const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const on = (t: number, x: number): V => [b[0] + d[0] * t + x, b[1] + d[1] * t, b[2] + d[2] * t];
      f.rod(on(0, 0), on(0.03, e * 0.2), 0.03, iron, 5), f.rod(on(0.03, e * 0.2), on(0.15, e * 0.2), 0.026, iron, 5), f.rod(on(0.15, e * 0.2), on(0.18, e * 0.2), 0.045, iron, 4);
    }
  });
  const kids = children();
  for (const [x, z, turn] of CORNERS) f.at(x - ORIGIN[0], 39 - ORIGIN[1], z - ORIGIN[2], turn, () => f.skin(kids, stone), 1.12);
  // boulders between the bank and the fish
  for (let i = 0; i < 46; i++) {
    const [t, d] = [rnd(i, 3), rnd(i, 4)];
    const x = (t - 0.5) * 9.5;
    const z = -6.0 + d * 4.4 * (1 - Math.abs(x) / 9);
    if (Math.abs(x - 0.1) < 0.7 && z > -3.6) continue;
    boulder(f, x, 0.35 + (1 - d) * 1.35 * (1 - Math.abs(x) / 8) - 0.35, z, 0.5 + 0.55 * rnd(i, 6), i);
  }
}

function boulder(f: Form, x: number, y: number, z: number, r: number, seed: number): void {
  const [rows, sides] = [5, 7];
  const at = (j: number, i: number): V => {
    const a = (j / rows) * Math.PI;
    const k = i % sides;
    const s = j === 0 || j === rows ? 0.75 : 0.72 + 0.5 * rnd(seed, j * 10 + k, 8);
    const t = (k / sides) * 2 * Math.PI + seed;
    return [x + Math.sin(a) * Math.cos(t) * r * s * 1.2, y - Math.cos(a) * r * s * 0.8, z + Math.sin(a) * Math.sin(t) * r * s];
  };
  const p = paint('rock', ['#8d8a83', '#77746d', '#9a9588', '#6d6e62'][seed % 4]!, 1.7);
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) f.quad(at(j, i + 1), at(j, i), at(j + 1, i), at(j + 1, i + 1), p);
}

/** Water: a fan out of the fish's mouth, sheets from the shells, foam where it falls. Place in the picture: u = along the
 * flow (0..1), v = across, third = 0 a jet, 1 foam from the middle outwards (u), 2 a thin sheet. */
export function buildWater(f: Form): void {
  const layer = (n: number): { layer: number; size: number; colour: [number, number, number] } => ({ layer: n, size: 1, colour: [1, 1, 1] });
  const G = 9.81;
  f.at(0, 0, 0, 0.12, () => {
    // three shells of the fan, one inside the other
    for (let s = 0; s < 4; s++) {
      const [speed, rise] = [5.6 + s * 0.65, 2.6 + s * 0.42];
      const y0 = 0.95 + s * 0.07;
      const end = (rise + Math.sqrt(rise * rise + 2 * G * y0)) / G;
      const at = (i: number, k: number): V => {
        const [t, a] = [(i / 16) * end, ((k / 14) * 2 - 1) * (0.42 - s * 0.03)];
        const side = Math.sin(a) * speed * t;
        const edge = 1 - 0.16 * (a / 0.42) ** 2;
        return [side + a * 0.5, y0 + rise * edge * t - (G * t * t) / 2, 3.05 + Math.cos(a) * speed * t];
      };
      for (let i = 0; i < 16; i++) for (let k = 0; k < 14; k++) {
        const uv = (di: number, dk: number): [number, number] => [(i + di) / 16, (k + dk) / 14 + s * 0.31];
        const [a, b, c, d] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
        f.tri(a, b, c, layer(0), 0.75, [...uv(0, 0), ...uv(0, 1), ...uv(1, 1)]), f.tri(a, c, d, layer(0), 0.75, [...uv(0, 0), ...uv(1, 1), ...uv(1, 0)]);
      }
    }
    foam(f, 0, 7.9, 3.4, 1.9);
  });
  for (const [cx, cz, turn] of CORNERS) f.at(cx - ORIGIN[0], 0, cz - ORIGIN[2], turn, () => {
    // out of the mask into the shell, over its edge into the basin
    const sheet = (r0: number, r1: number, ya: number, yb: number, a0: number, a1: number, n: number, z0: number): void => {
      for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) {
        const p = (u: number, v: number): V => {
          const a = a0 + (a1 - a0) * v;
          const r = r0 + (r1 - r0) * Math.sqrt(u);
          return [Math.sin(a) * r, ya + (yb - ya) * u * u, z0 + Math.cos(a) * r];
        };
        const [u0, u1, v0, v1] = [i / 6, (i + 1) / 6, k / n, (k + 1) / n];
        const w = (a1 - a0) * r1;
        f.tri(p(u0, v0), p(u0, v1), p(u1, v1), layer(2), 0.6, [u0, v0 * w, u0, v1 * w, u1, v1 * w]), f.tri(p(u0, v0), p(u1, v1), p(u1, v0), layer(2), 0.6, [u0, v0 * w, u1, v1 * w, u1, v0 * w]);
      }
    };
    sheet(0.05, 0.45, 37.75 - ORIGIN[1], 35.7 - ORIGIN[1], -0.4, 0.4, 3, 0.75);
    sheet(1.72, 2.05, 35.72 - ORIGIN[1], 0.05, -1.45, 1.45, 18, 0.5);
    foam(f, 0, 2.7, 1.5, 0.8);
  });
}
function foam(f: Form, x: number, z: number, rx: number, rz: number): void {
  const N = 20;
  const p = { layer: 1, size: 1, colour: [1, 1, 1] as [number, number, number] };
  for (let i = 0; i < 4; i++) for (let k = 0; k < N; k++) {
    const at = (u: number, v: number): V => [x + Math.sin(v * 2 * Math.PI) * rx * u, 0.05, z + Math.cos(v * 2 * Math.PI) * rz * u];
    const [u0, u1, v0, v1] = [i / 4, (i + 1) / 4, k / N, (k + 1) / N];
    f.tri(at(u0, v0), at(u1, v0), at(u1, v1), p, 0.85, [u0, v0 * 8, u1, v0 * 8, u1, v1 * 8]), f.tri(at(u0, v0), at(u1, v1), at(u0, v1), p, 0.85, [u0, v0 * 8, u1, v1 * 8, u0, v1 * 8]);
  }
}

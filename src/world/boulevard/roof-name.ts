// The letters on the roof of the department store. The baked model carries the real name in its glass; it is taken out in
// every build (covers.ts, `withoutPanes`) and this one is set there, whatever the switch `boulevard` says.
// Plain capitals from strokes, never a house's own lettering.
import * as THREE from 'three';
import { glowMaterial } from '../market/look';
import { ROOF_NAME, STORE_FRONTS, storeName } from './plan';

type Line = readonly (readonly [number, number])[];
const O: Line = [[0.2, 0], [0, 0.24], [0, 0.76], [0.2, 1], [0.44, 1], [0.64, 0.76], [0.64, 0.24], [0.44, 0], [0.2, 0]];
const U: Line = [[0, 1], [0, 0.24], [0.2, 0], [0.38, 0], [0.58, 0.24], [0.58, 1]];
const A: Line[] = [[[0, 0], [0.32, 1], [0.64, 0]], [[0.12, 0.36], [0.52, 0.36]]];
const P: Line = [[0, 0], [0, 1], [0.36, 1], [0.52, 0.86], [0.52, 0.62], [0.36, 0.48], [0, 0.48]];
/** Strokes in a field one high, and the width. */
const CAPITALS: Record<string, [Line[], number]> = {
  A: [A, 0.64], B: [[[[0, 0], [0, 1], [0.34, 1], [0.48, 0.88], [0.48, 0.64], [0.34, 0.53], [0, 0.53]], [[0.34, 0.53], [0.54, 0.4], [0.54, 0.14], [0.38, 0], [0, 0]]], 0.54],
  C: [[[[0.58, 0.8], [0.4, 1], [0.2, 1], [0, 0.76], [0, 0.24], [0.2, 0], [0.4, 0], [0.58, 0.2]]], 0.58], D: [[[[0, 0], [0, 1], [0.3, 1], [0.56, 0.74], [0.56, 0.26], [0.3, 0], [0, 0]]], 0.56],
  E: [[[[0.46, 1], [0, 1], [0, 0], [0.46, 0]], [[0, 0.52], [0.4, 0.52]]], 0.46], F: [[[[0.46, 1], [0, 1], [0, 0]], [[0, 0.52], [0.4, 0.52]]], 0.46],
  G: [[[[0.58, 0.8], [0.4, 1], [0.2, 1], [0, 0.76], [0, 0.24], [0.2, 0], [0.4, 0], [0.58, 0.18], [0.58, 0.46], [0.34, 0.46]]], 0.58], H: [[[[0, 0], [0, 1]], [[0.54, 0], [0.54, 1]], [[0, 0.52], [0.54, 0.52]]], 0.54],
  I: [[[[0.05, 0], [0.05, 1]]], 0.1], J: [[[[0.4, 1], [0.4, 0.2], [0.26, 0], [0.12, 0], [0, 0.16]]], 0.4], K: [[[[0, 0], [0, 1]], [[0.52, 1], [0, 0.42]], [[0.17, 0.61], [0.56, 0]]], 0.56], L: [[[[0, 1], [0, 0], [0.44, 0]]], 0.44],
  M: [[[[0, 0], [0, 1], [0.35, 0.35], [0.7, 1], [0.7, 0]]], 0.7], N: [[[[0, 0], [0, 1], [0.54, 0], [0.54, 1]]], 0.54], O: [[O], 0.64], P: [[P], 0.52], R: [[P, [[0.3, 0.48], [0.56, 0]]], 0.56],
  S: [[[[0.5, 0.84], [0.36, 1], [0.14, 1], [0, 0.86], [0, 0.66], [0.12, 0.54], [0.4, 0.46], [0.52, 0.34], [0.52, 0.14], [0.38, 0], [0.14, 0], [0, 0.16]]], 0.52], T: [[[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]], 0.6], U: [[U], 0.58],
  V: [[[[0, 1], [0.3, 0], [0.6, 1]]], 0.6], W: [[[[0, 1], [0.2, 0], [0.42, 0.8], [0.64, 0], [0.84, 1]]], 0.84], X: [[[[0, 0], [0.56, 1]], [[0, 1], [0.56, 0]]], 0.56], Y: [[[[0, 1], [0.29, 0.48], [0.58, 1]], [[0.29, 0.48], [0.29, 0]]], 0.58],
  Z: [[[[0, 1], [0.52, 1], [0, 0], [0.52, 0]]], 0.52], '-': [[[[0.02, 0.48], [0.3, 0.48]]], 0.32],
};
const DOTTED: Record<string, string> = { Ä: 'A', Ö: 'O', Ü: 'U' };
const HALF = 0.075;

/** Flat triangles of a word, x from its middle, y from its foot; `known` = every sign could be written. */
export function capitals(text: string, high: number, widest: number): { at: number[]; wide: number; known: boolean } {
  const quads: (readonly [number, number])[][] = [];
  let [x, known] = [0, true];
  for (const sign of text) {
    if (sign === ' ') { x += 0.45; continue; }
    const letter = CAPITALS[DOTTED[sign] ?? sign];
    if (!letter) { known = false; continue; }
    for (const line of letter[0]) for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i]!, line[i + 1]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uy] = [((b[0] - a[0]) / l) * HALF, ((b[1] - a[1]) / l) * HALF];
      // a little longer at the bends, so that they close
      const [s, e] = [i > 0 ? 0.55 : 0, i + 2 < line.length ? 0.55 : 0];
      quads.push([[x + a[0] - ux * s + uy, a[1] - uy * s - ux], [x + b[0] + ux * e + uy, b[1] + uy * e - ux], [x + b[0] + ux * e - uy, b[1] + uy * e + ux], [x + a[0] - ux * s - uy, a[1] - uy * s + ux]]);
    }
    if (DOTTED[sign]) for (const d of [letter[1] / 2 - 0.15, letter[1] / 2 + 0.15]) quads.push([[x + d - 0.075, 1.15], [x + d + 0.075, 1.15], [x + d + 0.075, 1.3], [x + d - 0.075, 1.3]]);
    x += letter[1] + 0.26;
  }
  const long = Math.max(0.01, x - 0.26);
  const k = Math.min(high, widest / long);
  const p = ([a, b]: readonly [number, number]): number[] => [(a - long / 2) * k, b * k, 0];
  return { at: quads.flatMap(([a, b, c, d]) => [a!, b!, c!, a!, c!, d!].flatMap(p)), wide: long * k, known };
}

/** The word in the frame of the landmark, whose origin is `anchor`. Same shader program as the Christmas markets. */
export function roofName(anchor: THREE.Vector3, night: { value: number }): THREE.Mesh {
  const { frame } = STORE_FRONTS.find((f) => f.id === 's-east')!;
  const { at } = capitals(storeName('store').toUpperCase(), ROOF_NAME.h, ROOF_NAME.w);
  const n = at.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 0, 1]).flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0.8, 0.82, 0.79]).flat(), 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(n).fill(0.35), 1));
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.colorSpace = THREE.SRGBColorSpace;
  white.needsUpdate = true;
  const mesh = new THREE.Mesh(g, glowMaterial('roof name', white, night));
  const p = frame.at(ROOF_NAME.t, ROOF_NAME.out);
  mesh.matrixAutoUpdate = false;
  mesh.matrix.makeBasis(new THREE.Vector3(frame.u[0], 0, frame.u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(frame.n[0], 0, frame.n[1])).setPosition(p.x - anchor.x, ROOF_NAME.y - anchor.y, p.z - anchor.z);
  mesh.name = 'roof name';
  mesh.userData.shadow = 'none';
  return mesh;
}

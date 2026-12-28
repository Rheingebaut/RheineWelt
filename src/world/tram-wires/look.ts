// What the overhead line looks like: the shapes of the mast for the street kit's own lists and material, and the wires of a
// tile as one mesh of strips that turn to the camera (../power.ts). Nothing here runs per picture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { warmLater } from '../../core/warm';
import { stripMaterial, strips, type Bar } from '../power';
import { LAMP_MAST, MAST, MAST_HIGH, MAST_RADIUS } from './mast-model';

/** Metres from where on the wires are folded up. */
const SEEN = 260;
/** Dark green paint, linear; and what the ageing of the kit's posts knows a shaft by (../finer/posts.ts). */
const PAINT = [0.03, 0.058, 0.045] as const;
const SHAFT = 0.06;
/** From here up the tall lamp is arm and head. */
const HEAD = 7.2;

type Meshes = Map<string, THREE.BufferGeometry>;

/** A tube round the y axis through (radius, height), with flat ends left out; `cap` closes the top. */
function tube(profile: readonly (readonly [number, number])[], sides: number, cap: boolean): { p: number[]; n: number[] } {
  const [p, n]: [number[], number[]] = [[], []];
  const at = (k: number, i: number): [number, number, number] => {
    const [r, y] = profile[k]!;
    const a = ((i % sides) / sides) * 2 * Math.PI;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  const out = (i: number): [number, number, number] => {
    const a = ((i % sides) / sides) * 2 * Math.PI;
    return [Math.cos(a), 0, Math.sin(a)];
  };
  for (let i = 0; i < sides; i++) {
    for (let k = 0; k + 1 < profile.length; k++) {
      for (const [a, b] of [[k, i], [k + 1, i], [k, i + 1], [k, i + 1], [k + 1, i], [k + 1, i + 1]] as const) {
        p.push(...at(a, b));
        n.push(...(profile[k]![1] === profile[k + 1]![1] ? [0, 1, 0] : out(b)));
      }
    }
    if (!cap) continue;
    const top = profile.length - 1;
    p.push(0, profile[top]![1] + 0.02, 0, ...at(top, i + 1), ...at(top, i));
    n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  return { p, n };
}

/** The kit's paint lies in one cell of its picture: every point takes the spot of a painted post of the kit. */
function mast(near: boolean, uv: readonly [number, number]): THREE.BufferGeometry {
  const R = MAST_RADIUS;
  // a collar at the ground, then the shaft, one width up to its flat top
  const { p, n } = near
    ? tube([[R + 0.045, -0.3], [R + 0.045, 0.05], [R, 0.05], [R, MAST_HIGH]], 12, true)
    : tube([[R, -0.3], [R, MAST_HIGH]], 5, true);
  const count = p.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => uv).flat(), 2));
  g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(Array.from({ length: count }, () => [...PAINT, SHAFT]).flat().map((v) => Math.round(v * 255))), 4, true));
  return sized(g);
}
function sized(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** Arm and head of the tall street lamp, painted like the mast. */
function headOf(lamp: THREE.BufferGeometry, part: 'opaque' | 'glass'): THREE.BufferGeometry | null {
  const [P, I] = [lamp.getAttribute('position'), lamp.index];
  const count = I ? I.count : P.count;
  const keep: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const t = [0, 1, 2].map((k) => (I ? I.getX(i + k) : i + k));
    if (t.every((v) => P.getY(v) > HEAD)) keep.push(...t);
  }
  if (!keep.length) return null;
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const a = lamp.getAttribute(name);
    if (!a) continue;
    const size = a.itemSize;
    const values = new Float32Array(keep.length * size);
    keep.forEach((v, i) => {
      for (let c = 0; c < size; c++) values[i * size + c] = a.getComponent(v, c);
    });
    if (name === 'color') {
      if (part === 'opaque') for (let i = 0; i < keep.length; i++) if (values[i * size + 3]! < 0.12) values.set(PAINT, i * size);
      g.setAttribute(name, new THREE.BufferAttribute(Uint8Array.from(values, (v) => Math.round(v * 255)), size, true));
    } else g.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  return g;
}

/** Adds the masts to the meshes of the kit, named as its own are. */
export function addMasts(kit: Meshes): void {
  const painted = kit.get('lamp-park.near.opaque')?.getAttribute('uv');
  const uv: [number, number] = painted ? [painted.getX(0), painted.getY(0)] : [0.25, 0.4];
  for (const level of ['near', 'far'] as const) {
    const plain = mast(level === 'near', uv);
    kit.set(`${MAST}.${level}.opaque`, plain);
    const lamp = kit.get(`lamp-led-street.${level}.opaque`);
    const head = lamp && headOf(lamp, 'opaque');
    kit.set(`${LAMP_MAST}.${level}.opaque`, (head && sized(mergeGeometries([plain, head])!)) || plain);
    const glass = kit.get(`lamp-led-street.${level}.glass`);
    const pane = glass && headOf(glass, 'glass');
    if (pane) kit.set(`${LAMP_MAST}.${level}.glass`, sized(pane));
  }
}

let look: THREE.MeshStandardMaterial | null = null;
const material = (): THREE.MeshStandardMaterial => {
  if (look) return look;
  look = stripMaterial(0x23292a, 0.00045, true, SEEN);
  look.name = 'tram wires';
  look.forceSinglePass = true; // a strip has no back to draw first
  return look;
};
export const warmTramWires = (): void => warmLater('tram wires', () => wireMesh(new Float32Array(7), 0, 0));

/** All wires of a tile, from the list of plan.ts. */
export function wireMesh(list: Float32Array, x0: number, z0: number): THREE.Mesh {
  const bars: Bar[] = [];
  for (let i = 0; i < list.length; i += 7) bars.push([list[i]! - x0, list[i + 1]!, list[i + 2]! - z0, list[i + 3]! - x0, list[i + 4]!, list[i + 5]! - z0, list[i + 6]! * 2]);
  const mesh = new THREE.Mesh(strips(bars), material());
  mesh.name = 'tram wires';
  mesh.userData.shadow = 'none';
  mesh.position.set(x0, 0, z0);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

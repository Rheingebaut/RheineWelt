// The solo bus of the street from its finer body (switch `ruhrsideCars`), in the pieces the street draws every bus with. So
// the bus that comes along looks like the one he drives; the bus with a joint keeps its body made in code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bodyUrl, hasBody } from '../../vehicles/bodies';
import { LETTERS, SIGNS, SILVER } from '../../vehicles/bodies/bus';
import type { Shape, Surface } from './maker';

const MODEL = 'bus_12m';
/** How much the tint of its windows covers. */
const PANE = 0.42;

/** Material of the file to piece of the street. */
function surfaceOf(name: string): Surface | null {
  if (name === 'contact_shadow') return null;
  if (name.startsWith('glass')) return 'glass';
  if (name === 'light_head') return 'lamp';
  if (name === 'light_tail' || name === 'light_brake') return 'tail';
  if (name === 'interior') return 'inside';
  return name === 'tyre' ? 'wheel' : 'paint';
}
/** Paint and windows have four numbers a colour, the others three: as the materials of the street know them. */
const FOUR: ReadonlySet<Surface> = new Set(['paint', 'glass']);

/** One upright or lying rectangle with the picture on it. */
function board(at: readonly [number, number, number], size: readonly [number, number], turn: number, lean: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(...size).toNonIndexed();
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(-lean, turn, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.85), 3));
  return g;
}

export function fineBusShape(file: THREE.Object3D, near: boolean): Shape {
  file.updateMatrixWorld(true);
  const bags: Partial<Record<Surface, THREE.BufferGeometry[]>> = {};
  file.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    const wheel = /^wheel_/.test(mesh.name) || /^wheel_/.test(mesh.parent?.name ?? '');
    const surface = wheel ? 'wheel' : surfaceOf(m.name);
    if (!surface || (!near && surface === 'inside')) return;
    const from = mesh.geometry;
    const [p, n, c] = [from.getAttribute('position'), from.getAttribute('normal'), from.getAttribute('color')];
    const [at, normal, wide] = [new Float32Array(p.count * 3), new Float32Array(p.count * 3), FOUR.has(surface) ? 4 : 3];
    const colour = new Float32Array(p.count * wide);
    // the hubs are bright for metal, and here no wheel is metal
    const base = wheel && m.name !== 'tyre' ? new THREE.Color(0.32, 0.32, 0.33) : /^light_(ind|marker)/.test(m.name) ? new THREE.Color('#d9780f') : m.name === 'paint' ? new THREE.Color(SILVER) : surface === 'glass' ? new THREE.Color('#0d1215') : surface === 'lamp' ? new THREE.Color(1, 1, 1) : surface === 'tail' ? new THREE.Color('#ff2010') : m.color;
    const plain = surface === 'glass' || surface === 'lamp' || surface === 'tail' || !c;
    const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, i * 3);
      colour[i * wide] = base.r * (plain ? 1 : c!.getX(i));
      colour[i * wide + 1] = base.g * (plain ? 1 : c!.getY(i));
      colour[i * wide + 2] = base.b * (plain ? 1 : c!.getZ(i));
      if (wide === 4) colour[i * 4 + 3] = surface === 'glass' && near ? PANE : 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colour, wide));
    g.setIndex(from.index ? [...from.index.array] : [...Array(p.count).keys()]);
    (bags[surface] ??= []).push(g);
  });
  const out: Shape = Object.fromEntries(Object.entries(bags).map(([k, list]) => [k, mergeGeometries(list)]));
  // the sign in front shows line and destination; the small ones at the sides would need a text of their own
  out.display = mergeGeometries(SIGNS.filter((s) => s.whole).slice(0, near ? 2 : 1).map((s) => board(s.at, s.size, s.turn, s.lean)));
  if (near) {
    out.number = mergeGeometries(LETTERS.numbers.map((l) => board(l.at, l.size, l.turn, l.lean)));
    out.name = mergeGeometries(LETTERS.names.map((l) => board(l.at, l.size, l.turn, l.lean)));
  }
  return out;
}

/** Near and far shape; null without the switch or its files. */
export async function fineBus(): Promise<{ near: Shape; far: Shape } | null> {
  if (!hasBody(MODEL) || typeof document === 'undefined') return null;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  try {
    const [near, far] = await Promise.all((['near', 'far'] as const).map(async (l) => (await loader.loadAsync(bodyUrl(`bodies/${MODEL}.${l}.glb`))).scene));
    return { near: fineBusShape(near!, true), far: fineBusShape(far!, false) };
  } catch (err) {
    console.warn('traffic: no finer body for the bus', err);
    return null;
  }
}

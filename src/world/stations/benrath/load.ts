// Reads the models of Benrath station, made with Blender by script (tools/assets/station-benrath/), and makes one mesh per
// platform of them. They wear the material of all stations: no shader program of their own.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dataUrl } from '../../../core/base';
import { CarGlass } from '../../../vehicles/paint';
import { PICTURE } from '../look';
import { SCREEN } from './machines';

const FILES = ['canopy', 'openings', 'lifts', 'entrance', 'building', 'kiosk', 'seats'];
export type Models = Map<string, THREE.BufferGeometry>;

/** The panes of the lifts wear the window glass of the cars, whose program is always there: it mirrors the sky over a street and
 *  covers the more the flatter one looks. */
let panes: THREE.Material | null = null;
export const paneMaterial = (): THREE.Material => (panes ??= new CarGlass({ name: 'glass', color: 0xffffff, roughness: 0.03, depthWrite: false }));

/** The file is small (kit.py): places as whole numbers, the roots of the colours, and as their fourth part how strongly the
 *  point shines at night, how much a pane covers, or how far below its eaves brickwork lies. */
function open(g: THREE.BufferGeometry, scale: number, from: readonly number[], four: boolean): THREE.BufferGeometry {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  const each = four ? 4 : 3;
  const [place, colour, glow] = [new Float32Array(c.count * 3), new Uint16Array(c.count * each), new Uint16Array(c.count)];
  for (let i = 0; i < c.count; i++) {
    for (let k = 0; k < 3; k++) place[i * 3 + k] = p.getComponent(i, k) * scale + from[k]!;
    for (let k = 0; k < each; k++) colour[i * each + k] = Math.round(c.getComponent(i, k) ** 2 * 65535);
    glow[i] = Math.round(c.getW(i) ** 2 * 65535);
  }
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colour, each, true));
  g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1, true));
  return g;
}

/** Brickwork wears the clinker of the houses, whose places in the picture are 1/256 m; the file has 1/64 (shell.py). Windows wear
 *  the glass of the landmarks, 1/4096 of a window. */
function dressed(name: string, g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (name === SCREEN) {
    // 0 … 1 over each screen: kept as `uv1` for a picture of its own, `uv` is its place in the stations' picture
    const whole = g.getAttribute('uv');
    const [u0, v0, u1, v1] = PICTURE.screen;
    g.setAttribute('uv1', whole);
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: whole.count * 2 }, (_, i) => (i % 2 ? v0 + whole.getY(i >> 1) * (v1 - v0) : u0 + whole.getX(i >> 1) * (u1 - u0))), 2));
    return g;
  }
  const uv = g.getAttribute('uv');
  const [to, times] = name.startsWith('brick') ? ['uv', 64 * 256] as const : name.startsWith('window') ? ['pane', 4096] as const : [null, 0] as const;
  if (to) g.setAttribute(to, new THREE.BufferAttribute(Float32Array.from({ length: uv.count * 2 }, (_, i) => uv.getComponent(i >> 1, i % 2) * times), 2));
  return g;
}

async function read(): Promise<Models> {
  const found = new Map<string, THREE.BufferGeometry[]>();
  for (const file of FILES) {
    const gltf = await new GLTFLoader().loadAsync(dataUrl(`/models/station-benrath/${file}.glb`));
    // one node for each mesh, in the same order
    const { nodes } = gltf.parser.json as { nodes: { name: string; scale: number[]; translation: number[] }[] };
    for (const [i, { name, scale, translation }] of nodes.entries()) {
      const g = open(((await gltf.parser.getDependency('mesh', i)) as THREE.Mesh).geometry, scale[0]!, translation, /^(pane|brick|window)/.test(name));
      found.set(name, [...(found.get(name) ?? []), dressed(name, g)]);
    }
  }
  return new Map([...found].map(([name, list]) => {
    const g = list.length > 1 ? mergeGeometries(list) : list[0]!;
    g.computeBoundingSphere();
    return [name, g];
  }));
}

/** `null` until they are there; empty if they could not be read. */
let models: Models | null = null;
let asked = false;
export function modelsNow(): Models | null {
  if (!asked) {
    asked = true;
    read().then((m) => (models = m), (e: unknown) => {
      console.warn('Benrath station: no models', e);
      models = new Map();
    });
  }
  return models;
}

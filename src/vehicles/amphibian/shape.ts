// How the amphibious car looks. Its body comes from ruhrside.com (public/vendor/ruhrside/amphibie, made into plain parts by
// tools/vendor/ruhrside_car.py); paint, glass, chrome, lamps and plates are the game's own, so that it shines, bends and
// blinks as all cars do. Bow wave and wake are drawn by src/water/wash/. y = 0 is the ground its wheels stand on.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../../core/base';
import type { Car } from '../../player/car';
import { PROP } from '../../vendor/ruhrside/water/swim';
import { afloat } from '../../water/wash/report';
import { warmUp } from '../../world/night/dark';
import { lampSet, plates } from '../models/car-parts';
import { CarMetal } from '../paint';
import { MAT, Sketch, paint } from '../sketch';
import { drawn, type VehicleView } from '../view';
import { AFLOAT, AMPHIBIAN, HULL_AFLOAT } from './numbers';
import type { Amphibian } from './index';

const FILE = dataUrl('/vendor/ruhrside/amphibie/amphibie.glb');
const COLOUR = 0x2f8f9a;
/** Parts that throw a shadow. */
const SHADES = new Set(['paint', 'matte', 'gloss', 'metal']);
/** Metres from the eye at which the simple body takes over. */
const FAR = 45;
/** Where the two propellers turn, metres to each side, up and back. */
const PROPS = [0.3, 0.27, 1.95] as const;

type Shapes = ReadonlyMap<string, THREE.BufferGeometry>;
let shapes: Shapes | null = null;

/** Real metres again: dents reach into the points of a body and move them. */
function inMetres(mesh: THREE.Mesh): THREE.BufferGeometry {
  const g = mesh.geometry;
  const from = g.getAttribute('position');
  const at = new Float32Array(from.count * 3);
  const p = new THREE.Vector3();
  mesh.updateMatrix();
  for (let i = 0; i < from.count; i++) p.fromBufferAttribute(from, i).applyMatrix4(mesh.matrix).toArray(at, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.computeBoundingBox(); // that of the file is in its own units
  g.computeBoundingSphere();
  return g;
}

/** From the bytes of the file: its parts by name, `body-paint`, `wheel_far-matte` … */
export async function readAmphibian(bytes: ArrayBuffer): Promise<void> {
  const file = await new GLTFLoader().parseAsync(bytes, '');
  const found = new Map<string, THREE.BufferGeometry>();
  for (const o of file.scene.children) found.set(o.name, inMetres(o as THREE.Mesh));
  shapes = found;
}

/** Before the first vehicle is made. Without the file a plain tub drives and swims. */
export async function loadAmphibian(): Promise<void> {
  try {
    const r = await fetch(FILE);
    if (!r.ok || (r.headers.get('content-type') ?? '').includes('html')) throw new Error(`status ${r.status}`);
    await readAmphibian(await r.arrayBuffer());
  } catch (err) {
    console.warn('amphibious car: no body in', FILE, err);
  }
}

const coloured = (name: string, roughness: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness });
const bright = (name: string, roughness: number, metalness: number): CarMetal => new CarMetal({ name, vertexColors: true, roughness, metalness });
/** The colour of these is in the points. */
const LOOKS = { matte: coloured('amphibian matte', 0.8), gloss: coloured('amphibian gloss', 0.35), chrome: bright('amphibian chrome', 0.1, 0.95), metal: bright('amphibian metal', 0.36, 0.9) };

function white(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(g.getAttribute('position').count * 4).fill(255), 4, true));
  return g;
}

/** One part of the file, `group` as there; paint gets points of its own, they are bent and scratched car by car. */
function part(from: Shapes, group: string, looks: Readonly<Record<string, THREE.Material>>): THREE.Group {
  const out = new THREE.Group();
  for (const [name, g] of from) {
    const [own, kind] = name.split('-') as [string, string];
    const look = looks[kind];
    if (own !== group || !look) continue;
    const mesh = new THREE.Mesh(look.vertexColors && !(kind in LOOKS) ? white(g.clone()) : g, look);
    if (kind === 'glass' || kind === 'lens') mesh.renderOrder = 1;
    // too small to miss, and the shader of their shadow would be built when the car comes into sight
    if (!SHADES.has(kind)) mesh.userData['shadow'] = 'receive';
    out.add(mesh);
  }
  return out;
}

/** What drives and swims without the file: a plain tub, with the lamps every vehicle needs. */
function tub(s: Sketch, looks: Readonly<Record<'paint' | 'head' | 'tail' | 'brake' | 'amber', THREE.Material>>): void {
  s.box(looks.paint, [1.6, 0.6, 4.2], [0, 0.66, 0], undefined, 0.2);
  for (const x of [-1, 1]) {
    s.box(looks.head, [0.16, 0.12, 0.04], [x * 0.45, 0.74, -2.1]).box(looks.amber, [0.08, 0.06, 0.04], [x * 0.62, 0.74, -2.1]);
    s.box(looks.tail, [0.08, 0.06, 0.04], [x * 0.42, 0.74, 2.1]).box(looks.brake, [0.08, 0.06, 0.04], [x * 0.52, 0.74, 2.1]).box(looks.amber, [0.08, 0.06, 0.04], [x * 0.62, 0.74, 2.1]);
  }
}

const levels = (near: THREE.Object3D, far: THREE.Object3D): THREE.LOD => new THREE.LOD().addLevel(near, 0).addLevel(far, FAR);

export function amphibianView(): VehicleView {
  const lamps = lampSet();
  const looks = { ...LOOKS, paint: paint(COLOUR, 0), glass: MAT.glass, lens: MAT.glass, amber: MAT.lampAmber, ...lamps };
  const s = new Sketch();
  plates(s, [0, 0.507, -2.112], [0, 0.665, 2.178]);
  if (!shapes) tub(s, looks);
  const body = s.build(AMPHIBIAN);
  if (shapes) for (const o of body.children) o.userData['shadow'] = 'receive'; // the plates, see part()
  const wheels: THREE.Object3D[] = [];
  const props: THREE.Object3D[] = [];
  if (shapes) {
    body.add(levels(part(shapes, 'body', looks), part(shapes, 'body_far', looks)));
    for (const side of [-1, 1, -1, 1]) {
      const w = levels(part(shapes, 'wheel', looks), part(shapes, 'wheel_far', looks));
      w.rotation.y = side < 0 ? 0 : Math.PI; // the cap looks outwards
      wheels.push(new THREE.Group().add(w));
    }
    for (const side of [-1, 1]) {
      const o = part(shapes, 'prop', looks);
      o.position.set(side * PROPS[0], PROPS[1], PROPS[2]);
      body.add(o);
      props.push(o);
    }
  }
  const v: VehicleView = drawn(
    { body, ...(wheels.length && { wheels }), lamps: { ...lamps } },
    {
      animate(car: Car, dt: number) {
        const a = car as Amphibian;
        const at = v.root.position;
        // their heading counts from the other end
        if (afloat.wanted && a.swim > 0) afloat.now.set(a, { hull: HULL_AFLOAT, drive: AFLOAT.drive, x: at.x, y: at.y + a.sunk, z: at.z, heading: a.heading() + Math.PI, v: a.wash, omega: a.body.angvel().y, power: Math.abs(a.effort), entered: a.takeEntry(), swims: a.swim });
        props.forEach((o, i) => (o.rotation.z += (i ? -1 : 1) * (a.effort ?? 0) * PROP * dt));
      },
    },
  );
  return v;
}

/** A whole one, drawn once and unseen while the game loads: all its parts, near and far, have their shaders then. */
export function firstAmphibian(): THREE.Object3D {
  const { root } = amphibianView();
  root.name = 'once while loading';
  root.position.y = -500;
  root.traverse((o) => {
    if ((o as THREE.LOD).isLOD) (o as THREE.LOD).autoUpdate = false;
    if ((o as THREE.Mesh).isMesh) warmUp(o);
    else o.visible = true;
  });
  return root;
}

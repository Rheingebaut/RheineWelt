// For sheet.mjs: a vehicle of the game as plain lists of numbers.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { kindOf } from '../../../src/vehicles/kinds';
import { repaint } from '../../../src/game/street/view';
import { dressVehicle } from '../../../src/vehicles/paint';
import { SHAPES } from '../../../src/traffic/stock/view';
import { LENGTH, type PartId } from '../../../src/traffic/stock/parts';
import { Interior } from '../../../src/traffic/rails/cabin';
import { CABS } from '../../../src/traffic/rails/cabin/plan';
import { roomOf } from '../../../src/traffic/rails/ride/coach';
import { refit, withCabin } from '../../../src/vehicles/file-cabins';

export { THREE };

export function modelOf(id: string, colour?: number) {
  const { profile, view } = kindOf(id);
  const v = view(null as never);
  if (colour !== undefined) repaint(v.root, `#${colour.toString(16).padStart(6, '0')}`);
  profile.wheels.forEach((w, i) => v.wheels[i]?.position.set(w.x, profile.wheelRadius, w.z));
  return plain(v.root, id, profile.seat, { ...profile.wheels[0]!, y: profile.wheelRadius });
}

function plain(root: THREE.Object3D, _id: string, seat = { x: -0.37, y: 0.48, z: 0.1 }, wheel?: { x: number; y: number; z: number }) {
  root.updateMatrixWorld(true);
  const meshes: unknown[] = [];
  const box = new THREE.Box3();
  let tris = 0;
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshPhysicalMaterial;
    if (m.type === 'MeshBasicMaterial' || !mesh.geometry.getAttribute('normal')) return;
    // files hold short whole numbers: as real numbers first, or the place in the car would be cut off
    const g = new THREE.BufferGeometry().setIndex(mesh.geometry.index);
    for (const key of ['position', 'normal']) {
      const from = mesh.geometry.getAttribute(key);
      g.setAttribute(key, new THREE.BufferAttribute(Float32Array.from({ length: from.count * 3 }, (_, i) => from.getComponent(Math.floor(i / 3), i % 3)), 3));
    }
    const c = mesh.geometry.getAttribute('color');
    g.applyMatrix4(mesh.matrixWorld);
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    tris += (g.index ?? g.getAttribute('position')).count / 3;
    meshes.push({
      name: m.name, pos: g.getAttribute('position').array, nor: g.getAttribute('normal').array, index: g.index?.array ?? null,
      col: m.vertexColors && c ? Array.from({ length: c.count * 4 }, (_, i) => c.getComponent(Math.floor(i / 4), i % 4)) : null,
      color: m.color.toArray(), metal: m.metalness ?? 0, rough: m.roughness ?? 1, alpha: m.transparent ? m.opacity : 1, coat: (m.clearcoat ?? 0) > 0, double: m.side === THREE.DoubleSide,
      glow: m.emissive ? m.emissive.clone().multiplyScalar(m.emissiveIntensity * 0.4).toArray() : [0, 0, 0],
      indoor: false,
    });
  });
  const size = box.getSize(new THREE.Vector3());
  return { meshes, size, mid: (box.min.z + box.max.z) / 2, tris: Math.round(tris), seat, wheel: wheel ?? root.getObjectByName('wheel_fl')?.getWorldPosition(new THREE.Vector3()) ?? { x: -0.75, y: 0.3, z: -1.3 } };
}

/** The driver's cab of a tram or train from inside, with the coach behind it. Dials and screens are plain: there is no page to draw them on. */
export function cabOf(id: PartId) {
  const plan = CABS[id]!;
  const kit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const cab = new Interior(plan, kit);
  cab.root.visible = true;
  cab.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const m = mesh.material as THREE.MeshBasicMaterial | undefined;
    if (m?.type !== 'MeshBasicMaterial') return;
    mesh.geometry.computeVertexNormals();
    mesh.material = new THREE.MeshStandardMaterial({ color: m.color, vertexColors: m.vertexColors, emissive: m.color, emissiveIntensity: 0.6 });
  });
  const coach = roomOf(id, true);
  if (coach) cab.root.add(new THREE.Mesh(coach.geometry, kit));
  return { ...plain(cab.root, id), eye: plan.eye };
}

/** Triangles by part, for `COUNT=1`. */
export function countOf(id: string): string {
  const v = kindOf(id).view(null as never);
  const n = (o: THREE.Object3D): number => { let t = 0; o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (g) t += (g.index ?? g.getAttribute('position')).count / 3; }); return Math.round(t); };
  const by: string[] = [];
  v.body.traverse((m) => { const q = (m as THREE.Mesh); if (q.isMesh) { const c = q.material as THREE.MeshStandardMaterial; by.push(`${c.name || `#${c.color.getHexString()}`} ${n(q)}`); } });
  const w: string[] = [];
  v.wheels[0]!.traverse((m) => { const q = (m as THREE.Mesh); if (q.isMesh) w.push(`#${(q.material as THREE.MeshStandardMaterial).color.getHexString()} ${n(q)}`); });
  return `  body ${n(v.body)}: ${by.join(', ')}\n  one wheel ${v.wheels[0] ? n(v.wheels[0]) : 0}: ${w.join(', ')}`;
}

/** A file of public/models/vehicles in the game's materials, without its pictures. */
export async function fileOf(id: string, bytes: ArrayBuffer, colour?: number) {
  const n = new DataView(bytes).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, n)));
  for (const m of json.materials ?? []) {
    delete m.extensions;
    for (const [o, keys] of [[m, ['normalTexture', 'occlusionTexture', 'emissiveTexture']], [m.pbrMetallicRoughness ?? {}, ['baseColorTexture', 'metallicRoughnessTexture']]] as const) for (const k of keys) delete o[k];
  }
  for (const k of ['images', 'textures', 'samplers']) delete json[k];
  json.extensionsRequired = ['KHR_mesh_quantization'];
  json.extensionsUsed = ['KHR_mesh_quantization'];
  const text = new TextEncoder().encode(JSON.stringify(json).padEnd(n, ' ').slice(0, Math.max(n, 0)));
  const all = new Uint8Array(bytes.slice(0));
  all.set(text, 20);
  const file = refit(`vehicles/${id}.glb`, dressVehicle(`vehicles/${id}.glb`, await new GLTFLoader().parseAsync(all.buffer, '')));
  if (colour !== undefined) repaint(file.scene, `#${colour.toString(16).padStart(6, '0')}`);
  return plain(withCabin(`vehicles/${id}.glb`, file.scene), id);
}

/** Bodies of trams and trains coupled in a row, `<` behind an id = the other way round: loco+coach+control<. Signs are plain fields. */
export function stockOf(row: string) {
  const root = new THREE.Group();
  let z = 0;
  for (const word of row.split('+')) {
    const id = word.replace('<', '') as PartId;
    const body = new THREE.Group();
    for (const [surface, g] of Object.entries(SHAPES[id](!!process.env.FAR))) {
      const sign = { display: 0xd9e02a, rollsign: 0xc9ccc8 }[surface as string];
      const shiny = surface === 'glass' || surface === 'paint';
      body.add(new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({
        name: surface, color: sign ?? 0xffffff, vertexColors: sign === undefined, roughness: surface === 'glass' ? 0.04 : shiny ? 0.35 : 0.6, clearcoat: shiny ? 1 : 0,
        ...(surface === 'lamp' ? { emissive: 0xffffff, emissiveIntensity: 1 } : {}), transparent: surface === 'name' || surface === 'number', opacity: surface === 'name' || surface === 'number' ? 0.5 : 1,
      })));
    }
    body.position.z = z + LENGTH[id] / 2;
    if (word.endsWith('<')) body.rotation.y = Math.PI;
    z += LENGTH[id];
    root.add(body);
  }
  return plain(root, row);
}

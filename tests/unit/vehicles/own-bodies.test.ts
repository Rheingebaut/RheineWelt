// Bodies of our own (src/vehicles/own-bodies): the files as they lie in public/, against the driving values and the old file.
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { afterAll, describe, expect, it } from 'vitest';
import { setSwitch } from '../../../src/core/switches';
import { repaint } from '../../../src/game/street/view';
import { profileFor } from '../../../src/player/profiles';
import { OWN, ownFile } from '../../../src/vehicles/own-bodies';
import { renewWheels } from '../../../src/vehicles/rims';

const KNOWN = /^(paint|trim|plastic|chrome|rim|rim_dark|interior|tyre|glass|lamp_glass|plate|contact_shadow|light_(head|tail|brake|reverse|ind_l|ind_r))$/;

/** The file without its pictures, which node cannot open. */
function read(path: string): Promise<GLTF> {
  const b = readFileSync(path);
  const length = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + length).toString('utf8'));
  for (const k of ['textures', 'images']) delete json[k];
  json.extensionsUsed = json.extensionsUsed?.filter((e: string) => !e.includes('texture'));
  for (const m of json.materials ?? []) for (const o of [m, m.pbrMetallicRoughness ?? {}]) for (const k of Object.keys(o)) if (k.endsWith('Texture')) delete o[k];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = b.subarray(20 + length);
  const head = Buffer.alloc(20);
  [0x46546c67, 2, 20 + text.length + rest.length, text.length, 0x4e4f534a].forEach((n, i) => head.writeUInt32LE(n, i * 4));
  const all = Buffer.concat([head, text, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer, '');
}
const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  root.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  root.traverse((o) => void ((o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh)));
  return out;
};
const nameOf = (m: THREE.Mesh): string => (m.material as THREE.Material).name;
const boxOf = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o, true);

afterAll(() => setSwitch('ownBodies', false));

it('fetches our file only when it is switched on, and only the near one', () => {
  setSwitch('ownBodies', false);
  expect(ownFile('vehicles/car_player.near.glb')).toBe('vehicles/car_player.near.glb');
  setSwitch('ownBodies', true);
  expect(ownFile('vehicles/car_player.near.glb')).toBe('vehicles/own/car_player.glb');
  for (const other of ['vehicles/car_estate_a.near.glb', 'bodies/car_hatch_b.fine.glb', 'people/car_player.near.glb']) expect(ownFile(other)).toBe(other);
});

describe.each([...OWN])('%s', (id) => {
  const path = `public/models/vehicles/own/${id}.glb`;

  it('has the parts the game knows and stays within its size', async () => {
    expect(existsSync(path)).toBe(true);
    const { scene } = await read(path);
    expect(scene.userData['ownLamps']).toBe(1);
    const meshes = meshesOf(scene);
    expect(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBeLessThan(140_000);
    for (const m of meshes) {
      expect(nameOf(m)).toMatch(KNOWN);
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) throw new Error(`${m.name}: no number`);
    }
    const lamps = meshes.filter((m) => /^light_/.test(nameOf(m)));
    expect(new Set(lamps.map((m) => (m.material as THREE.Material).userData['night']))).toEqual(new Set(['head', 'tail', 'brake', 'reverse', 'ind_l', 'ind_r']));
    for (const m of lamps) expect((m.material as THREE.MeshStandardMaterial).emissiveIntensity).toBe(0);
    const at = (material: string): THREE.Vector3 => boxOf(meshes.find((m) => nameOf(m) === material)!).getCenter(new THREE.Vector3());
    expect(at('light_head').z).toBeLessThan(-1.5);
    expect(at('light_tail').z).toBeGreaterThan(1.5);
    expect(at('light_ind_l').x).toBeLessThan(-0.3);
    expect(at('light_ind_r').x).toBeGreaterThan(0.3);
    expect(repaint(scene, '#ff0000')).toBeGreaterThan(0);
  });

  it('stands on its wheels where the driving values have them, and gets the wheels of the game', async () => {
    const file = await read(path);
    const p = profileFor('estate');
    expect(p.model).toBe(id);
    ['fl', 'fr', 'rl', 'rr'].forEach((s, i) => {
      const wheel = file.scene.getObjectByName(`wheel_${s}`)!;
      expect(wheel.position.x).toBeCloseTo(p.wheels[i]!.x, 3);
      expect(wheel.position.z).toBeCloseTo(p.wheels[i]!.z, 3);
      expect(wheel.position.y).toBeCloseTo(p.wheelRadius, 3);
    });
    setSwitch('carRims', true);
    const count = (): number => meshesOf(file.scene.getObjectByName('wheel_fl')!).reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0);
    const before = count();
    renewWheels(`vehicles/${id}.near.glb`, file);
    expect(count()).toBeGreaterThan(before * 2);
    const box = boxOf(file.scene.getObjectByName('wheel_fl')!);
    expect(Math.abs(box.min.y)).toBeLessThan(0.01);
  });

  it('keeps the outline of the car before it, for the hull and the dents are measured on that', async () => {
    const outline = async (file: string): Promise<THREE.Box3> => {
      const box = new THREE.Box3();
      for (const m of meshesOf((await read(file)).scene)) if (nameOf(m) === 'paint') box.union(boxOf(m));
      return box;
    };
    const [now, was] = [await outline(path), await outline(`public/models/vehicles/${id}.near.glb`)];
    for (const end of ['min', 'max'] as const) for (const axis of ['x', 'z'] as const) expect(Math.abs(now[end][axis] - was[end][axis]), `${end} ${axis}`).toBeLessThan(0.045);
    expect(Math.abs(now.max.y - was.max.y)).toBeLessThan(0.045);
  });
});

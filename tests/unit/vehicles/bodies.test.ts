// The finer bodies (src/vehicles/bodies): the files as they lie in public/, against the driving values and the parked cars.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import { setSwitch } from '../../../src/core/switches';
import { bodyFile, exhaustOf, FineBodies, IN_LIVERY, type Level } from '../../../src/vehicles/bodies';
import BOOK from '../../../src/vehicles/bodies/book.json';
import { parkedShapes, spotsIn } from '../../../src/vehicles/bodies/parked';
import { KINDS } from '../../../src/vehicles/kinds';
import { repaint, repaintRims } from '../../../src/game/street/view';
import { fineBusShape } from '../../../src/traffic/stock/fine-bus';
import { FINE_SEATS } from '../../../src/vehicles/bodies/bus';
import { profileFor } from '../../../src/player/profiles';

const names = Object.keys(BOOK) as (keyof typeof BOOK)[];
const KNOWN = /^(paint|livery|trim|plastic|chrome|rim|screen|interior|tyre|far|glass_far|glass|lamp_glass|plate|contact_shadow|light_(head|tail|brake|reverse|ind_l|ind_r|blue_l|blue_r|roof))$/;
/** Most triangles of a level. */
const MOST: Record<Level, number> = { fine: 140_000, near: 12_500, far: 2_200 };
/** Lorry, fire engine and ambulance: seldom in a street, more on them, the exhaust under the side. */
const TRUCKS = new Set(['lorry', 'loeschfahrzeug', 'rettungswagen', 'tow_truck', 'tanker', 'sweeper', 'beer_bike', 'sausage_van', 'camper_bus', 'motorhome', 'motorhome_alcove', 'panel_van', 'crew_van', 'parcel_van']);
/** One of its kind, never in traffic. */
const GIANT = 'dump_truck';

/** The file without its pictures, which node cannot open; the packed points stay readable. */
function read(path: string): Promise<GLTF> {
  const b = readFileSync(path);
  const length = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + length).toString('utf8'));
  for (const k of ['textures', 'images']) delete json[k];
  json.extensionsUsed = json.extensionsUsed?.filter((e: string) => !e.includes('texture'));
  for (const m of json.materials ?? []) {
    for (const k of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete m[k];
    delete m.pbrMetallicRoughness?.baseColorTexture;
  }
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = b.subarray(20 + length);
  const head = Buffer.alloc(20);
  [0x46546c67, 2, 20 + text.length + rest.length, text.length, 0x4e4f534a].forEach((n, i) => head.writeUInt32LE(n, i * 4));
  const all = Buffer.concat([head, text, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer, '');
}
const fileOf = (name: string, level: Level): Promise<GLTF> => read(`public/vendor/ruhrside/cars/${name}.${level}.glb`);
const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  root.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  root.traverse((o) => void ((o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh)));
  return out;
};
const boxOf = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o, true);

/** A profile the player drives this body with. */
const profileOf = (model: string) => [...['hatch'].map(profileFor), ...[...KINDS.values()].map((k) => k.profile)].find((p) => p.model === model);

describe.each(names)('%s', (name) => {
  it.each(['fine', 'near', 'far'] as const)('%s has the parts the game knows, on its wheels', async (level) => {
    const { scene } = await fileOf(name, level);
    const meshes = meshesOf(scene);
    const triangles = meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0);
    expect(triangles).toBeLessThan(MOST[level] * (name === GIANT ? 6.3 : TRUCKS.has(name) ? 1.55 : name === 'old_bus' ? 1.1 : 1));
    for (const m of meshes) {
      expect((m.material as THREE.Material).name).toMatch(KNOWN);
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) throw new Error(`${m.name}: no number`);
    }
    // the ground is under the tyres, the front looks along −z
    for (const [spot, x, z] of [['fl', -1, -1], ['fr', 1, -1], ['rl', -1, 1], ['rr', 1, 1]] as const) {
      const wheel = scene.getObjectByName(`wheel_${spot}`)!;
      expect(Math.sign(wheel.position.x)).toBe(x);
      expect(Math.sign(wheel.position.z)).toBe(z);
      const box = boxOf(wheel);
      expect(Math.abs(box.min.y)).toBeLessThan(0.02);
      expect(Math.abs(box.max.y - 2 * wheel.position.y)).toBeLessThan(0.02);
    }
    if (level === 'far') return;
    // what the workshop can change
    const other = scene.clone();
    if (!IN_LIVERY.has(name)) expect(repaint(other, '#ff0000'), 'paint').toBeGreaterThan(0);
    if (name !== 'bus_12m') for (const spot of ['fl', 'fr', 'rl', 'rr']) expect(repaintRims(other.getObjectByName(`wheel_${spot}`)!, '#ff0000'), 'rims').toBeGreaterThan(0);
    const at = (material: string): THREE.Vector3 => boxOf(meshes.find((m) => (m.material as THREE.Material).name === material)!).getCenter(new THREE.Vector3());
    if (name !== 'beer_bike') expect(at('light_head').z).toBeLessThan(-1); // its garlands shine with the headlights
    expect(at('light_tail').z).toBeGreaterThan(1);
    expect(at('light_ind_l').x).toBeLessThan(-0.3);
    expect(at('light_ind_r').x).toBeGreaterThan(0.3);
    // a lamp the game switches, dark as long as nobody does
    const lamp = meshes.find((m) => (m.material as THREE.Material).name === 'light_head')!.material as THREE.MeshStandardMaterial;
    expect(lamp.userData['night']).toBe('head');
    expect(lamp.emissiveIntensity).toBe(0);
    expect(meshes.filter((m) => (m.material as THREE.Material).name === 'plate')).toHaveLength(name === 'beer_bike' ? 0 : 2);
    const wheel = scene.getObjectByName('steering_wheel'); // three are drawn without one
    if (level === 'fine' && !['sausage_van', 'beer_bike', GIANT].includes(name)) expect(wheel!.position.toArray().map((v) => +v.toFixed(3))).toEqual(BOOK[name].steering);
  });

  it('the lighter form has no badge left', async () => {
    // a badge is a small bright piece by itself, upright in the middle of the bonnet's edge or the boot lid
    const { scene } = await fileOf(name, 'near');
    for (const m of meshesOf(scene)) {
      if (!/^(chrome|rim|trim|screen)$/.test((m.material as THREE.Material).name) || /wheel/.test(m.name)) continue;
      const [p, index, c] = [m.geometry.getAttribute('position'), m.geometry.index!, m.geometry.getAttribute('color')];
      let bright = 0;
      for (let i = 0; i < index.count; i++) {
        const k = index.getX(i);
        if (Math.abs(p.getX(k)) < 0.07 && Math.abs(p.getZ(k)) > 1.4 && p.getY(k) > 0.55 && p.getY(k) < 1.1 && c.getX(k) > 0.8) bright++;
      }
      expect(bright, m.name).toBeLessThan(31);
    }
  });

  it('stands where the driving values have its wheels', async () => {
    const p = profileOf(name);
    if (!p) return; // only parked and in traffic
    const { scene } = await fileOf(name, 'near');
    const at = ['fl', 'fr', 'rl', 'rr'].map((s) => scene.getObjectByName(`wheel_${s}`)!.position);
    p.wheels.forEach((w, i) => {
      expect(Math.abs(w.x - at[i]!.x)).toBeLessThan(0.06);
      expect(Math.abs(w.z - at[i]!.z)).toBeLessThan(0.06);
    });
    expect(Math.abs(at[0]!.y - p.wheelRadius)).toBeLessThan(0.02);
  });

  it('has its exhaust at the rear, low', () => {
    setSwitch('ruhrsideCars', true);
    for (const [x, y, z] of exhaustOf(name)!) {
      if (name === GIANT) continue; // its pipe stands on the bonnet's side
      expect(Math.abs(x!)).toBeLessThan(0.9);
      expect(y!).toBeGreaterThan(0.1);
      expect(y!).toBeLessThan(0.6);
      expect(z!).toBeGreaterThan(TRUCKS.has(name) ? 0.5 : 1.5);
    }
  });
});

it('the bus of the street is the same one, in the pieces of the street, with a seat under everybody', async () => {
  const near = fineBusShape((await fileOf('bus_12m', 'near')).scene, true);
  expect(Object.keys(near).sort()).toEqual(['display', 'glass', 'inside', 'lamp', 'name', 'number', 'paint', 'tail', 'wheel']);
  for (const [k, g] of Object.entries(near)) {
    expect([k, g.getAttribute('color').itemSize]).toEqual([k, k === 'paint' || k === 'glass' ? 4 : 3]);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.z).toBeGreaterThan(-6.2);
    expect(g.boundingBox!.max.z).toBeLessThan(6.2);
  }
  // a cushion under each of them: something of the room some 40 cm above the feet
  const p = near.inside!.getAttribute('position');
  for (const s of FINE_SEATS) {
    let under = false;
    for (let i = 0; i < p.count && !under; i++) under = Math.abs(p.getX(i) - s.x) < 0.3 && Math.abs(p.getZ(i) - s.z) < 0.35 && Math.abs(p.getY(i) - s.y - 0.42) < 0.08;
    expect(under, JSON.stringify(s)).toBe(true);
  }
  const far = fineBusShape((await fileOf('bus_12m', 'far')).scene, false);
  expect(far.inside).toBeUndefined();
  expect(Object.values(far).reduce((n, g) => n + (g.index?.count ?? g.getAttribute('position').count) / 3, 0)).toBeLessThan(2400);
});

it('a parked car gets one shape with the colour of its paint left open', async () => {
  const old = await read('public/models/vehicles/parked.glb');
  const list = (old.parser.json as { meshes: { name: string }[] }).meshes.map((m) => m.name);
  const shape = async (part: string): Promise<THREE.BufferGeometry> => ((await old.parser.getDependency('mesh', list.indexOf(part))) as THREE.Mesh).geometry;
  const spots = spotsIn(await shape('car_hatch_b.near.opaque'), await shape('car_hatch_b.near.glass'));
  expect(spots.plate[2] - spots.plate[0]).toBeGreaterThan(0.05);
  const { opaque, glass } = parkedShapes((await fileOf('car_hatch_b', 'near')).scene, spots);
  const colour = opaque.getAttribute('color');
  const parts = new Set(Array.from({ length: colour.count }, (_, i) => Math.floor(colour.getW(i) * 4 + 0.5)));
  expect([...parts].sort()).toEqual([0, 1, 2, 3]);
  expect(Object.keys(opaque.attributes).sort()).toEqual(['_surf', 'color', 'normal', 'position', 'uv']);
  expect(glass!.getAttribute('color').getW(0) * 4).toBeCloseTo(0.42, 1);
});

it('gives the fine shape to the nearest two, one change a picture', () => {
  const scene = new THREE.Scene();
  const near = new FineBodies();
  const cars = [2, 6, 9, 40].map((x) => {
    const root = new THREE.Group();
    root.position.x = x;
    scene.add(root);
    const car = { root, fine: false, ready: () => true, show(on: boolean) { this.fine = on; } };
    near.add(car);
    return car;
  });
  const eye = new THREE.Vector3();
  near.update(eye);
  expect(cars.map((c) => c.fine)).toEqual([true, false, false, false]);
  for (let i = 0; i < 5; i++) near.update(eye);
  expect(cars.map((c) => c.fine)).toEqual([true, true, false, false]);
  eye.x = 40;
  for (let i = 0; i < 5; i++) near.update(eye);
  expect(cars.map((c) => c.fine)).toEqual([false, false, false, true]);
});

it('without the switch the files of the pack stay', () => {
  setSwitch('ruhrsideCars', false);
  expect(bodyFile('vehicles/car_hatch_b.near.glb', 'fine')).toBe('vehicles/car_hatch_b.near.glb');
  setSwitch('ruhrsideCars', true);
  expect(bodyFile('vehicles/car_hatch_b.near.glb', 'fine')).toBe('bodies/car_hatch_b.fine.glb');
  expect(bodyFile('vehicles/car_estate_a.near.glb', 'near')).toBe('vehicles/car_estate_a.near.glb');
});

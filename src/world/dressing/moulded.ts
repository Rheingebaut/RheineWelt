// Reads the street things modelled with Blender by script (tools/assets/props/ -> public/models/props/*.glb) and makes them ready
// for an InstanceLayer. Mesh names are `<look>.<level>`; all are drawn with the opaque material of the parked cars.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../../core/base';
import type { LayerModel } from './layer';

/** All meshes of a file by name; null when it is missing. */
export async function mouldedShapes(file: string): Promise<Map<string, THREE.BufferGeometry> | null> {
  try {
    const gltf = await new GLTFLoader().loadAsync(dataUrl(`/models/props/${file}`));
    const names = (gltf.parser.json as { meshes: { name: string }[] }).meshes.map((m) => m.name);
    const found = new Map(await Promise.all(names.map(async (name, i) => [name, ((await gltf.parser.getDependency('mesh', i)) as THREE.Mesh).geometry] as const)));
    for (const g of found.values()) g.computeBoundingSphere();
    return found;
  } catch (e) {
    console.warn(`world: ${file} not loaded, the simple shapes are drawn`, e);
    return null;
  }
}

/** `to` = metres up to which each level is drawn, the finest first. Null when the file is missing: the street kit's own things are drawn then. */
export async function mouldedModels(file: string, material: THREE.Material, to: Readonly<Record<string, number>>, radius: number): Promise<Map<string, LayerModel> | null> {
  const found = await mouldedShapes(file);
  if (!found) return null;
  const looks = [...new Set([...found.keys()].map((n) => n.slice(0, n.lastIndexOf('.'))))];
  return new Map(looks.map((look) => [look, { levels: Object.entries(to).map(([level, metres]) => ({ parts: [{ geometry: found.get(`${look}.${level}`)!, material }], to: metres, shadow: 'both' as const })), radius }]));
}

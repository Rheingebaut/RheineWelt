// The bins at the houses, modelled with Blender (tools/assets/props/bins.py) in place of the kit's plain ones; switch `mouldedBins`.
// Where they stand and which kind they are is decided elsewhere and does not change, nor does their body for physics: size, wear
// and a lid that does not close come from the place of the bin, the same on every visit. The body is glossy black for every kind,
// the lid tells the kind and is a colour per copy, so that all kinds share one mesh per look. They are drawn with the material of
// the parked cars, which mirrors sky, street and lamps; no shader program comes with them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../../core/base';
import type { Placed } from './catalogue';
import { hash } from './geometry';
import type { LayerModel } from './layer';

export type BinKind = 'rest' | 'paper' | 'bio' | 'yellow';
const LIDS: Record<BinKind, string> = { rest: '#1d1f20', paper: '#1d5ba6', bio: '#63452c', yellow: '#f0b400' };
/** Share of the 240 litre size among the bins of a kind: paper and packaging fill faster than the rest. */
const LARGE: Record<BinKind, number> = { rest: 0.2, paper: 0.65, bio: 0.12, yellow: 0.6 };
/** Shares of the bins that are full to the brim, and of those that are old. */
const FULL = 0.16;
const WORN = 0.36;

export interface BinLook {
  /** Name in bins.glb. */
  look: string;
  /** Lid, sRGB hex before fading, and how far the sun has bleached it, 0 … 1. */
  lid: string;
  faded: number;
}

export const isBin = (model: string): boolean => model.startsWith('wheelie-');

/** Shut and sound: with a label of some size and place, or with none. */
const shut = (h: number, large: boolean): string => (h < 0.4 ? '-plain' : h < 0.7 && !large ? '-small' : '');

/** How the bin that stands at a place looks. Pure. */
export function binLook(model: string, x: number, z: number): BinLook {
  const kind = model.slice('wheelie-'.length) as BinKind;
  const large = hash(x + 3.1, z) < LARGE[kind];
  const h = hash(x, z + 5.7);
  // organic waste is carried in loose: its lid closes. Cardboard is what holds a paper lid open, a tied bag the others
  const full = h < FULL && kind !== 'bio' && (kind !== 'paper' || large);
  const end = full ? (kind === 'paper' ? '-card' : '-sack') : h < FULL + WORN ? '-worn' : shut(hash(x + 1.7, z - 4.3), large);
  // the large bag is the pale yellow one for packaging, the small one is dark
  const size = full && kind !== 'paper' ? (kind === 'yellow' ? 240 : 120) : large ? 240 : 120;
  return { look: `${size}${end}`, lid: LIDS[kind], faded: hash(x - 8.3, z + 2.9) ** 2 };
}

const PALE = new THREE.Color('#a9a7a0');
/** What the copy carries for the material: colour of the lid in linear light; no plate, no metal flake. */
export function binPaint(o: Pick<Placed, 'model' | 'x' | 'z'>): [string, [number, number, number, number]] {
  const { look, lid, faded } = binLook(o.model, o.x, o.z);
  const c = new THREE.Color(lid).lerp(PALE, 0.16 * faded);
  return [look, [c.r, c.g, c.b, 0]];
}

/** Metres to which the full and the simple shape are drawn. */
const [NEAR, FAR] = [15, 90];

/** Null when the file is missing: the kit's own bins are drawn then. */
export async function binModels(material: THREE.Material): Promise<Map<string, LayerModel> | null> {
  try {
    const gltf = await new GLTFLoader().loadAsync(dataUrl('/models/props/bins.glb'));
    const names = (gltf.parser.json as { meshes: { name: string }[] }).meshes.map((m) => m.name);
    const found = new Map(await Promise.all(names.map(async (name, i) => [name, ((await gltf.parser.getDependency('mesh', i)) as THREE.Mesh).geometry] as const)));
    const models = new Map<string, LayerModel>();
    for (const [name, near] of found) {
      const look = /^(.*)\.near$/.exec(name)?.[1];
      if (!look) continue;
      for (const g of [near, found.get(`${look}.far`)!]) g.computeBoundingSphere();
      models.set(look, { levels: [{ parts: [{ geometry: near, material }], to: NEAR, shadow: 'both' }, { parts: [{ geometry: found.get(`${look}.far`)!, material }], to: FAR, shadow: 'both' }], radius: 1.35 });
    }
    return models;
  } catch (e) {
    console.warn('world: moulded bins not loaded, the simple ones are drawn', e);
    return null;
  }
}

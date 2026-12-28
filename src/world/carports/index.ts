// Carports as models (switch `carports`): loads the parts, builds each carport for its plot and hands it to the street
// kit's drawing. Which roofs are carports and of which kind: choose.ts. What they are made of: fit.ts, build.ts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../../core/base';
import type { GroundAt } from '../../core/types';
import { InstanceLayer, type LayerItem, type LayerModel } from '../dressing/layer';
import type { KitMaterials } from '../dressing/materials';
import { breathe } from '../tiles/pace';
import { assemble, type Parts } from './build';
import type { Carport } from './choose';
import { fitCarport } from './fit';
import { standing } from './place';

const FILES = dataUrl('/models/carports');
/** Metres up to which every board is drawn, and up to which the plain form is: the houses' own simple form begins at 220. */
const NEAR = 48;
const FAR = 300;

export interface CarportLook {
  parts: Parts;
  material: THREE.Material;
}

export async function loadCarports(kit: KitMaterials): Promise<CarportLook> {
  const [gltf, material] = await Promise.all([new GLTFLoader().loadAsync(`${FILES}/parts.glb`), kit.repaint(FILES)]);
  const parts = new Map<string, THREE.BufferGeometry>();
  for (const o of gltf.scene.children) if ((o as THREE.Mesh).isMesh) parts.set(o.name, (o as THREE.Mesh).geometry);
  return { parts, material };
}

const rotated = (c: Carport, y: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(c.rotation).setPosition(c.x, y, c.z);

/** The carports of a tile, one mesh each. `free` gives their points back. */
export class CarportLayer {
  readonly models = new Map<string, LayerModel>();
  readonly layer = new InstanceLayer('carports', this.models);
  readonly stats = { carports: 0, near: 0, far: 0 };
  private made: THREE.BufferGeometry[] = [];

  constructor(private look: CarportLook) {}

  /** Builds them, giving way to the picture after each. */
  async add(name: string, list: readonly Carport[], groundAt: GroundAt): Promise<void> {
    for (const c of list) {
      const s = standing(c, groundAt);
      if (!s) continue;
      const [near, far] = [false, true].map((plain) => assemble(fitCarport(c, s.ground, plain).parts, this.look.parts, c.wear, c.seed));
      this.made.push(near!, far!);
      const { material } = this.look;
      this.models.set(c.id, {
        levels: [{ parts: [{ geometry: near!, material }], to: NEAR, shadow: 'both' }, { parts: [{ geometry: far!, material }], to: FAR, shadow: 'receive' }],
        caster: far!,
        radius: near!.boundingSphere!.center.length() + near!.boundingSphere!.radius,
      });
      const item: LayerItem = { id: c.id, model: c.id, matrix: rotated(c, s.y) };
      this.layer.add(name, [item]);
      this.stats.carports++;
      this.stats.near += near!.index!.count / 3;
      this.stats.far += far!.index!.count / 3;
      await breathe();
    }
  }

  free(): void {
    this.layer.dispose();
    for (const g of this.made) g.dispose();
    this.made = [];
    this.models.clear();
  }
}

// What a speed camera looks like when it stands, and when it flashes: no light and no shader of its own (docs/dev/speed-cameras.md).
import * as THREE from 'three';
import type { Dressing } from '../../world/dressing';
import { InstanceLayer } from '../../world/dressing/layer';
import { mouldedModels } from '../../world/dressing/moulded';
import { LAYER_DETAIL } from '../../world/look';
import { fireLight } from '../../world/night/fire-light';
import type { SpeedCamera } from './rules';

/** Metres up to which each level is drawn. */
const LEVELS = { near: 16, mid: 55, far: 260 } as const;
/** Middle of the flash window on each model: height over its origin, and metres before it. */
const EYE = { column: [2.16, 0.24], box: [2.37, 0.3], tunnel: [-1.02, 0.3] } as const;
/** Seconds the flash is seen. */
export const FLASH = 0.15;
/** Deep red, as the lamps of real ones that take the face of the driver: colour of the glow, and its share of green and blue against red. */
const RED = [1, 0.035, 0.02] as const;
/** The light it throws on car and road (full sun = 3, and it falls off on the way), and the metres it reaches. */
const THROWN = { strength: 26, reach: 34 };

/** A disc that is bright in the middle and fades to nothing at its rim. */
function glow(): THREE.BufferGeometry {
  const rings = [[0, 9], [0.08, 9], [0.16, 1.6], [0.3, 0.3], [0.55, 0.05], [0.8, 0.008], [1, 0]] as const;
  const n = 28;
  const [position, color, index]: number[][] = [[], [], []];
  rings.forEach(([r, light], ring) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      position!.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      color!.push(light * RED[0], light * RED[1], light * RED[2]);
      const [p, q] = [ring * n + i, ring * n + ((i + 1) % n)];
      if (ring + 1 < rings.length) index!.push(p, p + n, q, q, p + n, q + n);
    }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position!, 3)).setAttribute('color', new THREE.Float32BufferAttribute(color!, 3)).setIndex(index!);
}

export class CameraView {
  private layer: InstanceLayer | null = null;
  private flashMesh: THREE.Mesh;
  private left = 0;
  private M = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    const m = new THREE.Mesh(glow(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.name = 'speed camera flash';
    m.userData.shadow = 'none';
    m.layers.set(LAYER_DETAIL);
    m.scale.setScalar(1.2);
    m.renderOrder = 50; // after leaves and hedges behind it, or they are cut out of the glow
    // in the scene from the start: the game builds the shader of what hangs there, seen or hidden, when loading ends
    m.visible = false;
    // turned to whoever looks, also in the picture in which it begins
    m.onBeforeRender = (_r, _s, camera) => {
      m.quaternion.setFromRotationMatrix(camera.matrixWorld);
      m.updateMatrixWorld();
    };
    scene.add(m);
    this.flashMesh = m;
  }

  /** Makes the list of all cameras, none of them shown; false without the material of the parked cars or the file. */
  async load(dressing: Dressing, cameras: readonly SpeedCamera[]): Promise<boolean> {
    const models = dressing.paint && (await mouldedModels('speed-cameras.glb', dressing.paint, LEVELS, 3.4));
    if (!models) return false;
    const layer = new InstanceLayer('speed cameras', models, { name: 'iPaint', size: 4 });
    // at their places from the start: the layer sorts its copies by where they are then
    layer.add('all', cameras.map((c) => ({ id: c.id, model: c.kind, matrix: new THREE.Matrix4().setPosition(c.x, 0, c.z), data: [0.05, 0.055, 0.065, 0] })));
    for (const c of cameras) layer.show(c.id, false);
    layer.reveal('all');
    dressing.addLayer(layer);
    this.layer = layer;
    return true;
  }

  put(c: SpeedCamera, y: number): void {
    this.layer?.move(c.id, this.M.makeRotationY(c.turn).setPosition(c.x, y, c.z));
    this.layer?.show(c.id, true);
  }

  flash(c: SpeedCamera, y: number): void {
    const [up, before] = EYE[c.kind];
    this.flashMesh.position.set(c.x - Math.sin(c.turn) * before, y + up, c.z - Math.cos(c.turn) * before);
    this.flashMesh.visible = true;
    this.left = FLASH;
    this.shine(1);
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    this.shine(Math.max(0, this.left / FLASH));
    if (this.left <= 0) this.flashMesh.visible = false;
  }

  /** What it throws on everything round it: a light the materials know already (world/night/fire-light.ts). */
  private shine(share: number): void {
    const { x, y, z } = this.flashMesh.position;
    const s = THROWN.strength * Math.sqrt(share);
    fireLight.flash(x, y, z, s * RED[0], s * RED[1], s * RED[2], THROWN.reach);
  }

  /** Where the flash is. */
  get eye(): Readonly<THREE.Vector3> {
    return this.flashMesh.position;
  }

  get flashing(): boolean {
    return this.flashMesh.visible;
  }
}

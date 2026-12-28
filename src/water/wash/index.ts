// The white water round the amphibious car (switch `amphibian`): spray and bow wave, the wake that stays on the river for
// ten seconds, and the splash when it drives in. What is drawn comes from src/vendor/ruhrside/water/; here it gets its
// place in the game. Three meshes, three materials, made and drawn once while the game loads.
import * as THREE from 'three';
import { ENTRY, ENTRY_FROM, ENTRY_MOST, ENTRY_SIDE } from '../../vendor/ruhrside/water/swim';
import { Splashes, Spray, Wake, pixelSize, type UnderWay } from '../../vendor/ruhrside/water/white-water';
import { warmUp } from '../../world/night/dark';
import type { Water } from '../../vehicles/water';
import { afloat } from './report';

interface Options {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  water: () => Water;
}

/** A splash that is still to come: seconds, metres ahead of the middle, m/s. */
interface Coming {
  t: number;
  ahead: number;
  v: number;
}

const STILL = { x: 0, z: 0 };
const size = new THREE.Vector2();

export class Wash {
  private spray = new Spray();
  private splashes = new Splashes();
  private wake = new Wake();
  private coming: Coming[] = [];
  private thrown = 0;

  constructor(private o: Options) {
    const group = new THREE.Group();
    group.name = 'white water';
    for (const { mesh } of [this.spray, this.splashes, this.wake]) {
      const once = warmUp(new THREE.Mesh(mesh.geometry, mesh.material));
      once.userData.shadow = mesh.userData.shadow;
      group.add(mesh, once);
    }
    o.scene.add(group);
    afloat.wanted = true;
  }

  /** Once per picture, after the vehicles were placed. */
  update(dt: number): void {
    const { camera, renderer } = this.o;
    const pixel = pixelSize(camera.fov, renderer.getDrawingBufferSize(size).y);
    const list = [...afloat.now.values()];
    afloat.now.clear();
    // one wake: that of the car under way
    const first = list.filter((b) => b.v > 0.4 && b.swims > 0.5).sort((a, b) => b.v - a.v)[0] ?? null;
    this.spray.start();
    for (const b of list) this.spray.add(b, camera.position);
    this.spray.done(dt, pixel);
    this.wake.update(dt, first, first ? this.o.water().current(first.x, first.z) : STILL);
    for (const b of list) if (b.entered > ENTRY_FROM) this.coming = ENTRY.map(([t, ahead, share]) => ({ t, ahead, v: Math.min(ENTRY_MOST, b.entered * share) }));
    if (this.coming.length) this.throwUp(list[0] ?? null, dt);
    this.splashes.update(dt, pixel);
  }

  private throwUp(b: UnderWay | null, dt: number): void {
    if (!b) return void (this.coming.length = 0);
    const [fx, fz] = [Math.sin(b.heading), Math.cos(b.heading)];
    const water = this.o.water();
    for (const c of this.coming) {
      if ((c.t -= dt) > 0) continue;
      for (const side of [ENTRY_SIDE, -ENTRY_SIDE]) {
        const [x, z] = [b.x + fx * c.ahead + fz * side, b.z + fz * c.ahead - fx * side];
        if (water.depth(x, z) <= 0.1) continue;
        this.splashes.add({ x, y: b.y, z }, c.v, 'boat', 'flat', { x: fx * b.v * 0.5 + fz * side * 2, z: fz * b.v * 0.5 - fx * side * 2 }, water.current(x, z));
        this.thrown++;
      }
    }
    this.coming = this.coming.filter((c) => c.t > 0);
  }

  state(): { marks: number; seen: boolean; spray: boolean; splashes: number } {
    return { ...this.wake.state(), spray: this.spray.mesh.visible, splashes: this.thrown };
  }
}

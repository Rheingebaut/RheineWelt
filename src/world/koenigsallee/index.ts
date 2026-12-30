// The avenue itself (switch `koenigsallee`, docs/dev/koenigsallee.md): banks and bridges of the moat, and houses beside it
// that have a model of their own. What it changes in the world's files is in tile.ts and ground.ts. A few meshes with the
// boulevard's material, each built while its ground is there.
import * as THREE from 'three';
import type { BoxCollision } from '../../core/types';
import type { Physics } from '../../player/physics';
import { Form } from '../boulevard/form';
import { looks, word, type Looks } from '../boulevard/look';
import type { World } from '../world';
import { allWords } from '../boulevard/make'; // first: the avenue's words have their places in the picture of letters
import { buildArcades } from './arcades';
import { ARCADES, arcadesName } from './walls';
import { buildFootbridge, buildRoadBridge } from './bridges';
import { FOOT, ROAD, type XZ } from './plan';
import { buildBanks } from './street';

allWords();
word(arcadesName().toUpperCase());

/** Metres at which a part is built. */
const NEAR = 700;

interface Part {
  name: string;
  at: XZ;
  /** Places whose ground it stands on. */
  needs: XZ[];
  build(f: Form): BoxCollision[];
  mesh: THREE.Mesh | null;
}

export class Koenigsallee {
  private readonly group = new THREE.Group();
  private readonly parts: Part[] = [];
  private readonly paint: Looks;

  constructor(scene: THREE.Scene, private readonly world: World, private readonly physics: Physics) {
    this.paint = looks(world.night);
    this.group.name = 'koenigsallee';
    const ground = (x: number, z: number): number => world.stream?.roughAt(x, z) ?? world.standAt(x, z, 60) ?? 36;
    const banks = (name: string, z0: number, z1: number): void => {
      const mid = (z0 + z1) / 2;
      this.part(name, [-6097, mid], [[-6090, z0 + 2], [-6090, z1 - 2]], (f) => buildBanks(f, z0, z1, ground));
    };
    banks('bank north', -8232, -8110);
    banks('bank middle', -8110, -7960);
    banks('bank south', -7960, -7800);
    banks('bank end', -7800, -7636);
    this.part('footbridge', FOOT.middle, [FOOT.middle], buildFootbridge);
    this.part('road bridge', ROAD.middle, [ROAD.middle], buildRoadBridge);
    this.part('arcades', ARCADES.tower, [[-5996, -8244], [-5960, -8205], [-5945, -8181]], buildArcades);
    scene.add(this.group);
  }

  private part(name: string, at: XZ, needs: XZ[], build: Part['build']): void {
    this.parts.push({ name, at, needs, build, mesh: null });
  }

  /** Once per picture; builds at most one part. */
  update(eye: THREE.Vector3): void {
    for (const p of this.parts) {
      const there = Math.hypot(eye.x - p.at[0], eye.z - p.at[1]) < NEAR && p.needs.every(([x, z]) => this.world.isLoaded(x, z));
      if (there && !p.mesh) {
        const o = [p.at[0], 36, p.at[1]] as const;
        const f = new Form(o);
        const solids = p.build(f);
        const mesh = (p.mesh = new THREE.Mesh(f.geometry(), this.paint.still));
        mesh.name = `koenigsallee ${p.name}`;
        mesh.userData.shadow = 'both';
        mesh.position.set(...o);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        this.group.add(mesh);
        this.physics.addObstacles(mesh.name, solids);
        return;
      }
      if (!there && p.mesh) {
        this.group.remove(p.mesh);
        p.mesh.geometry.dispose();
        this.physics.addObstacles(p.mesh.name, []);
        p.mesh = null;
      }
    }
  }

  state(): { parts: { name: string; built: boolean; triangles: number }[] } {
    return { parts: this.parts.map((p) => ({ name: p.name, built: !!p.mesh, triangles: p.mesh ? p.mesh.geometry.getAttribute('position').count / 3 : 0 })) };
  }
}

// The square behind the main station (switch `suttnerPlatz`): Bertha-von-Suttner-Platz with its houses, gates, glass arcade, basins
// and figures of steel. The houses of the building model there give way to these. Houses and paving stay once they are built; all else
// is built when the player comes near, one piece in a picture, and thrown away when he leaves.
import * as THREE from 'three';
import type { FigureLibrary } from '../../people/library';
import type { Physics } from '../../player/physics';
import { lampLightMaterial } from '../dressing/materials';
import { minuteOfDay } from '../light-clock';
import type { Openings } from '../openings';
import { Waiters } from '../underground/people';
import { setTrodden } from '../vegetation/trodden';
import { worldOf } from '../underground/plan';
import type { World } from '../world';
import { buildGlass, buildHands, buildHouses, buildLight, buildNear, buildWater, paving, roofs } from './build';
import { materials } from './look';
import { bare, FRAME, gone, people, solids, strips, tunnels, upsolid } from './plan';

export { keepFree } from './plan';

/** Metres from the middle at which the houses are seen, and at which all else comes and goes. */
const SEEN = 1800;
const COMES = 300;
const GOES = 350;
/** So near people stand there. */
const LIVELY = 170;
const ID = 'suttner platz';
const MIDDLE = worldOf(FRAME, -145, -3);

/** The houses of the building model that are built anew here go, and the tunnels through them. */
export function clearHouses(into: Openings): void {
  into.add([], gone(), [], tunnels());
}

/** The paving as solid ground. */
function ground(): { vertices: Float32Array; indices: Uint32Array } {
  const v = [...paving().map((f) => f.p), ...strips().flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]])].flat().flatMap(([t, y, u]) => {
    const { x, z } = worldOf(FRAME, t!, u!);
    return [x, y!, z];
  });
  // every triangle is to look up
  for (let i = 0; i < v.length; i += 9) {
    const ny = (v[i + 5]! - v[i + 2]!) * (v[i + 6]! - v[i]!) - (v[i + 3]! - v[i]!) * (v[i + 8]! - v[i + 2]!);
    if (ny < 0) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k]!, v[i + 3 + k]!];
  }
  return { vertices: Float32Array.from(v), indices: Uint32Array.from({ length: v.length / 3 }, (_, i) => i) };
}

interface Near {
  root: THREE.Group;
  hands: THREE.Mesh;
  minute: number;
  light: THREE.Mesh;
}

export class SuttnerPlatz {
  readonly group = new THREE.Group();
  private houses: THREE.Mesh | null = null;
  private solid = false;
  private half: { root: THREE.Group; step: number } | null = null;
  private near: Near | null = null;
  private lamp: THREE.Material;
  private waiters: Waiters | null;
  private readonly here = {};

  constructor(scene: THREE.Scene, private world: World, private physics: Physics, private anisotropy = 4, figures: FigureLibrary | null = null) {
    this.group.name = ID;
    this.group.position.set(FRAME.x, 0, FRAME.z);
    this.group.rotation.y = Math.atan2(-FRAME.dz, FRAME.dx);
    this.lamp = lampLightMaterial(world.night);
    scene.add(this.group);
    const folk = new THREE.Group();
    folk.name = `${ID} people`;
    scene.add(folk);
    this.waiters = figures && new Waiters(folk, figures, world.night);
  }

  private mesh(into: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, shadow: string): THREE.Mesh {
    const it = new THREE.Mesh(g, m);
    it.userData.shadow = shadow;
    into.add(it);
    return it;
  }

  update(eye: { x: number; y: number; z: number }): void {
    const away = Math.hypot(eye.x - MIDDLE.x, eye.z - MIDDLE.z);
    const { solid, glass, water } = materials(this.world.night, this.anisotropy);
    if (!this.houses) {
      // where the world has no ground yet, nothing of the map stands there either
      if (away > SEEN || this.world.groundAt(MIDDLE.x, MIDDLE.z) === null) return;
      this.houses = this.mesh(this.group, buildHouses(), solid, 'both');
      this.group.updateMatrixWorld(true);
      return;
    }
    this.houses.visible = away < SEEN;
    if (away > GOES) {
      if (this.solid || this.half) this.leave();
      return;
    }
    if (!this.near) {
      if (away < COMES || this.half) this.build(solid, glass, water);
      return;
    }
    this.near.light.visible = this.world.night.value > 0;
    this.waiters?.show(away < LIVELY && eye.y > FRAME.floor - 1 ? this.here : null, people);
    const minute = Math.floor(minuteOfDay());
    if (minute === this.near.minute) return;
    this.near.minute = minute;
    this.near.hands.geometry.dispose();
    this.near.hands.geometry = buildHands(minute);
  }

  private build(solid: THREE.Material, glass: THREE.Material, water: THREE.Material): void {
    this.half ??= { root: new THREE.Group(), step: 0 };
    const { root } = this.half;
    const step = this.half.step++;
    if (step === 0) {
      // the ground first: he may be on his way there
      const floor = ground();
      this.physics.openTile(ID);
      this.physics.addMesh(ID, { ...floor, kind: 'kerb' });
      this.physics.addMesh(ID, { ...upsolid(roofs()), kind: 'building' });
      this.physics.addObjects(ID, [], solids());
      this.world.raise(ID, floor);
      setTrodden(ID, bare());
      this.solid = true;
    } else if (step === 1) this.mesh(root, buildNear(), solid, 'both');
    else {
      for (const [g, m, order] of [[buildWater(), water, 1], [buildGlass(), glass, 2]] as const) {
        // as one copy of many: so are the panes of the shelters, whose shader program this is
        const it = new THREE.InstancedMesh(g, m, 1);
        it.setMatrixAt(0, new THREE.Matrix4());
        it.userData.shadow = 'none';
        it.renderOrder = order;
        root.add(it);
      }
      this.near = { root, hands: this.mesh(root, buildHands(0), solid, 'none'), minute: 0, light: this.mesh(root, buildLight(), this.lamp, 'none') };
      this.half = null;
      this.group.add(root);
      root.updateMatrixWorld(true);
    }
  }

  private leave(): void {
    const root = this.near?.root ?? this.half?.root;
    if (root) {
      this.group.remove(root);
      root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    if (this.solid) {
      this.physics.discard(this.physics.detachTile(ID));
      this.world.raise(ID, null);
      setTrodden(ID, []);
    }
    this.solid = false;
    this.near = this.half = null;
    this.waiters?.show(null, () => []);
  }

  /** For tests: what is built, and who is there. */
  state(): { houses: boolean; near: boolean; people: number } {
    return { houses: this.houses !== null, near: this.near !== null, people: this.waiters?.count ?? 0 };
  }
}

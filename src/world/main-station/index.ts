// The main station (switch `mainStation`): the roofs over the tracks, what stands on the platforms, and the hall and the shops of the
// passage. Its rooms and stairs are those of src/world/underground/, its platforms those of src/world/stations/. The roofs stay;
// all else is built when the player comes near, one piece in a picture, and thrown away when he leaves.
import * as THREE from 'three';
import type { Physics } from '../../player/physics';
import type { FigureLibrary } from '../../people/library';
import type { Departure } from '../../traffic/rails/departures';
import type { Stock } from '../../traffic/stock/parts';
import { lampLightMaterial } from '../dressing/materials';
import { minuteOfDay } from '../light-clock';
import type { Openings } from '../openings';
import { Waiters } from '../underground/people';
import { setTrodden } from '../vegetation/trodden';
import type { World } from '../world';
import { rowOf, rows } from './boards';
import { buildBelow, buildBoards, buildGreat, buildLight, buildPlatforms, buildRoofs, buildSteps } from './build';
import { mainStationMaterials } from './look';
import { apronSolid, bare, DATA, PARKED, PASSAGE, PLATFORMS, people, ROOFS, scraps, solids } from './plan';
import { Walkers } from './walkers';

export { keepFree } from './plan';

/** Metres from the middle at which the roofs are seen, and at which all else comes and goes. */
const SEEN = 1600;
const COMES = 330;
const GOES = 390;
/** So near the boards change and the escalators run. */
const LIVELY = 190;
/** Higher than this he is up at the trains, metres above the floor of the passage. */
const UP = 3.4;
/** Steps of an escalator in a second. */
const STEPS = 1.6;
const ID = 'main station';
const PASSAGE_EYE = { x: 0, y: 0, z: 0 };

/** The big flat roof of the map gives way to the ones that are built here, and scraps of walls between the tracks go. */
export function clearRoof(into: Openings): void {
  into.add([], ROOFS.gone, [], scraps());
}

interface Near {
  root: THREE.Group;
  /** Letters over the platforms and in the hall. */
  boards: THREE.Mesh;
  great: THREE.Mesh;
  text: string;
  light: THREE.Mesh;
  steps: { mesh: THREE.Mesh; at: Float32Array; moves: Float32Array };
}
type Piece = 'platforms' | 'below' | 'rest';

export class MainStation {
  readonly group = new THREE.Group();
  private roofs: THREE.Mesh | null = null;
  private half: { root: THREE.Group; todo: Piece[] } | null = null;
  private near: Near | null = null;
  private lamp: THREE.Material;
  private waiters: Waiters | null;
  private walkers: Walkers | null;
  private pictures = 0;
  private phase = 0;
  /** The trains the game runs, by the name of the stop; set by main.ts. */
  trains: ((stop: string) => readonly Departure[]) | null = null;
  readonly parked: readonly Stock[] = PARKED;
  private readonly up = { where: 'up' } as const;
  private readonly down = { where: 'down' } as const;

  constructor(scene: THREE.Scene, private world: World, private physics: Physics, private anisotropy = 4, figures: FigureLibrary | null = null) {
    this.group.name = ID;
    this.group.position.set(PASSAGE.x, 0, PASSAGE.z);
    this.group.rotation.y = Math.atan2(-PASSAGE.dz, PASSAGE.dx);
    this.lamp = lampLightMaterial(world.night);
    scene.add(this.group);
    const folk = new THREE.Group();
    folk.name = `${ID} people`;
    scene.add(folk);
    this.waiters = figures && new Waiters(folk, figures, world.night);
    this.walkers = figures && new Walkers(folk, figures);
  }

  private mesh(into: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, shadow: string): THREE.Mesh {
    const it = new THREE.Mesh(g, m);
    it.userData.shadow = shadow;
    into.add(it);
    return it;
  }

  update(eye: { x: number; y: number; z: number }, dt: number): void {
    if (!PLATFORMS.length) return;
    const away = Math.hypot(eye.x - PASSAGE.x, eye.z - PASSAGE.z);
    const { up, down } = mainStationMaterials(this.world.night, this.anisotropy);
    if (!this.roofs) {
      // where the world has no ground yet, nothing of the map stands there either
      if (away > SEEN || this.world.groundAt(PASSAGE.x, PASSAGE.z) === null) return;
      this.roofs = this.mesh(this.group, buildRoofs(), up, 'both');
      this.group.updateMatrixWorld(true);
      return;
    }
    this.roofs.visible = away < SEEN;
    if (away > GOES) {
      if (this.near || this.half) this.leave();
      return;
    }
    if (!this.near) {
      if (away < COMES || this.half) this.build(up, down);
      return;
    }
    const upstairs = eye.y > PASSAGE.floor + UP;
    this.near.light.visible = this.world.night.value > 0;
    const lively = away < LIVELY;
    this.waiters?.show(lively ? (upstairs ? this.up : this.down) : null, (o) => people(o.where));
    this.walkers?.update(lively && !upstairs, eye, dt);
    if (!lively) return;
    this.phase = (this.phase + dt * STEPS) % 1;
    const { mesh, at, moves } = this.near.steps;
    const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < at.length; i++) p.array[i] = at[i]! + moves[i]! * this.phase;
    p.needsUpdate = true;
    if (this.pictures++ % 30 === 0) this.read();
  }

  /** The boards are read again, and written when they say something else. */
  private read(): void {
    const minute = Math.floor(minuteOfDay());
    const trains = this.trains?.(DATA.railway) ?? [];
    const all = rows(trains, minute, 9);
    const text = `${minute} ${all.map((r) => `${r.when} ${r.ref} ${r.to} ${r.track}`).join('|')}`;
    const { near } = this;
    if (!near || text === near.text) return;
    near.text = text;
    near.great.geometry.dispose();
    near.great.geometry = buildGreat(all);
    near.boards.geometry.dispose();
    near.boards.geometry = buildBoards((track) => rowOf(track, trains, minute));
  }

  private build(up: THREE.Material, down: THREE.Material): void {
    this.half ??= { root: new THREE.Group(), todo: ['platforms', 'below', 'rest'] };
    const { root, todo } = this.half;
    const next = todo.shift();
    if (next === 'platforms') this.mesh(root, buildPlatforms(), up, 'both');
    else if (next === 'below') this.mesh(root, buildBelow(), down, 'none');
    else {
      const { geometry, moves } = buildSteps();
      const steps = this.mesh(root, geometry, down, 'none');
      steps.frustumCulled = false; // its corners move
      this.near = {
        root, text: '', light: this.mesh(root, buildLight(), this.lamp, 'none'), boards: this.mesh(root, buildBoards(() => null), up, 'none'), great: this.mesh(root, buildGreat([]), down, 'none'),
        steps: { mesh: steps, at: Float32Array.from(geometry.getAttribute('position').array), moves },
      };
      this.half = null;
      this.group.add(root);
      root.updateMatrixWorld(true);
      this.physics.openTile(ID);
      this.physics.addMesh(ID, { ...apronSolid(), kind: 'kerb' });
      this.physics.addObjects(ID, [], solids());
      this.world.raise(ID, apronSolid());
      setTrodden(ID, bare());
    }
  }

  private leave(): void {
    const root = this.near?.root ?? this.half!.root;
    this.group.remove(root);
    root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    if (this.near) {
      this.physics.discard(this.physics.detachTile(ID));
      this.world.raise(ID, null);
    }
    this.near = this.half = null;
    this.waiters?.show(null, () => []);
    this.walkers?.update(false, PASSAGE_EYE, 0);
    setTrodden(ID, []);
  }

  /** For tests: what is built, what the boards say, who waits. */
  state(): { roofs: boolean; near: boolean; text: string; waiting: number; walking: number; parked: number } {
    return { roofs: this.roofs !== null, near: this.near !== null, text: this.near?.text ?? '', waiting: this.waiters?.count ?? 0, walking: this.walkers?.count ?? 0, parked: PARKED.length };
  }
}

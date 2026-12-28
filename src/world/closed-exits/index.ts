// The closed exits in the game: draws the barriers, beacons and crosses near the camera, puts the solid ones into the physics and tells
// traffic and route finder. docs/dev/closed-exits.md
import * as THREE from 'three';
import data from '@region/content/traffic/closed-exits.json';
import type { BoxCollision, ObjectCollision, RoadApi } from '../../core/types';
import type { ClosedStreets } from '../../traffic/closure';
import { dark } from '../night/dark';
import { makeMaterial, SHAPES, type Shape } from './look';
import { beaconId, beside, closedStreets, looseThings, noticeId, pieces, solidOf, type ClosedExit } from './rules';

export const CLOSED_EXITS = data.closed as unknown as readonly ClosedExit[];

/** Metres within which a closure is drawn, and after how many the list is made anew. */
const SEEN = 900;
const AGAIN = 40;
/** So many of each shape at once: the thickest interchange has eleven closures within `SEEN`. */
const MOST: Record<Shape, number> = { barrier: 160, light: 160, beacon: 320, beaconLeft: 320, sign: 32, cross: 40, notice: 16, noticeLeft: 16, notice800: 8, notice400: 8, notice200: 8 };
/** The crosses hang so far before the face of the board. */
const BEFORE = 0.02;

const UP = new THREE.Vector3(0, 1, 0);
const pose = (x: number, y: number, z: number, turn: number, w = 1, h = 1): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(w, h, 1));

interface Solids {
  addObstacles(id: string, boxes: readonly BoxCollision[]): void;
  openTile(id: string): void;
  addThings(id: string, objects: readonly ObjectCollision[]): void;
}

export class ClosedExits {
  private readonly meshes: Record<Shape, THREE.InstancedMesh>;
  private readonly material = makeMaterial();
  /** Those whose road this world has. */
  private here: readonly ClosedExit[] = [];
  /** Beacons that were knocked over, where they lie. */
  private fallen = new Map<string, THREE.Matrix4>();
  private from = new THREE.Vector3(Infinity, 0, 0);

  constructor(scene: THREE.Scene, private readonly all: readonly ClosedExit[] = CLOSED_EXITS) {
    this.meshes = Object.fromEntries((Object.keys(SHAPES) as Shape[]).map((k) => {
      const m = new THREE.InstancedMesh(SHAPES[k](), this.material, MOST[k]);
      m.name = `closed exits ${k}`;
      m.userData.shadow = 'both';
      m.frustumCulled = false; // the list holds only what is near
      m.visible = false;
      m.count = 0;
      scene.add(m);
      return [k, m];
    })) as unknown as Record<Shape, THREE.InstancedMesh>;
  }

  /** When the world is there: an older or smaller one has not all of these roads. */
  begin(roads: Pick<RoadApi, 'nearestRoad'> | null, physics: Solids, close: (id: string, streets: ClosedStreets) => void): void {
    this.here = this.all.filter((c) => (c.kind === 'carriageway' ? /^(motorway|trunk)$/ : /_link$/).test(roads?.nearestRoad(c.at[0], c.at[2], { for: 'car', maxDistance: c.kind === 'carriageway' ? 12 : 6 })?.class ?? ''));
    if (!this.here.length) return;
    const name = 'closed exits';
    physics.addObstacles(name, this.here.map(solidOf));
    physics.openTile(name);
    physics.addThings(name, this.here.flatMap(looseThings));
    close(name, closedStreets(this.here));
  }

  /** A beacon was knocked over (src/player/knock.ts). False when it is none of ours. */
  moved(id: string, p: { x: number; y: number; z: number }, r: { x: number; y: number; z: number; w: number }): boolean {
    if (!id.startsWith('closed ')) return false;
    this.fallen.set(id, new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).setPosition(p.x, p.y, p.z));
    this.from.setX(Infinity);
    return true;
  }

  update(camera: THREE.Camera): void {
    if (!this.here.length) return;
    this.material.emissiveIntensity = 2.2 * Math.min(1, dark.value * 2);
    const { x, z } = camera.position;
    if (Math.hypot(x - this.from.x, z - this.from.z) < AGAIN) return;
    this.from.copy(camera.position);
    // the first board of a closed carriageway stands far before its barrier
    const near = this.here.filter((c) => Math.hypot(c.at[0] - x, c.at[2] - z) < SEEN || c.notices?.some((n) => Math.hypot(n[0] - x, n[2] - z) < SEEN)).sort((a, b) => Math.hypot(a.at[0] - x, a.at[2] - z) - Math.hypot(b.at[0] - x, b.at[2] - z));
    const count = Object.fromEntries(Object.keys(SHAPES).map((k) => [k, 0])) as Record<Shape, number>;
    const put = (k: Shape, m: THREE.Matrix4): void => {
      if (count[k] < MOST[k]) this.meshes[k].setMatrixAt(count[k]++, m);
    };
    for (const c of near) {
      for (const { side, width } of pieces(c)) {
        const p = beside(c, side);
        put('barrier', pose(p.x, c.at[1], p.z, c.turn, width * 0.98));
        put('light', pose(p.x, c.at[1], p.z, c.turn));
      }
      const s = beside(c, (c.right - c.left) / 2, 0.5);
      put('sign', pose(s.x, c.at[1], s.z, c.turn));
      for (const [nx, ny, nz, turn, metres] of c.notices ?? []) put(`notice${metres}` as Shape, pose(nx, ny, nz, turn));
      c.beacons.forEach(([bx, by, bz, turn], k) => put((c.leaves ? -c.leaves : (c.notice?.[4] ?? 1)) > 0 ? 'beacon' : 'beaconLeft', this.fallen.get(beaconId(c, k)) ?? pose(bx, by, bz, turn)));
      if (c.notice) {
        const [nx, ny, nz, turn, side] = c.notice;
        put(side > 0 ? 'notice' : 'noticeLeft', this.fallen.get(noticeId(c)) ?? pose(nx, ny, nz, turn));
      }
      for (const [bx, by, bz, turn, w, h, front] of c.boards) put('cross', pose(bx - Math.sin(turn) * (front + BEFORE), by, bz - Math.cos(turn) * (front + BEFORE), turn, w, h));
    }
    for (const k of Object.keys(SHAPES) as Shape[]) {
      const m = this.meshes[k];
      m.count = count[k];
      m.visible = count[k] > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  /** For the debug hook. */
  state(): Record<string, unknown> {
    return { here: this.here.length, of: this.all.length, drawn: Object.fromEntries(Object.entries(this.meshes).map(([k, m]) => [k, m.count])), fallen: this.fallen.size };
  }
}

// Speed cameras (switch `speedCameras`, docs/dev/speed-cameras.md): they stand at their real places and flash whoever
// comes towards them faster than the limit.
import type * as THREE from 'three';
import list from '@region/content/speed-cameras.json';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { G_BUILDING } from '../../player/physics';
import type { Player } from '../../player/player';
import { kindOf } from '../../vehicles/kinds';
import type { World } from '../../world/world';
import { CameraNote } from './note';
import { caught, footOf, hangAt, TRAP, type Drive, type Shot, type SpeedCamera } from './rules';
import { CameraView } from './view';

const CAMERAS = list.cameras as SpeedCamera[];
/** Metres at which a camera is put up; it then stays. */
const COMES = 260;

export interface SpeedCamerasContext {
  scene: THREE.Scene;
  world: World;
  player: Player;
  root: HTMLElement;
}

export class SpeedCameras {
  private view: CameraView;
  private note: CameraNote;
  /** Those that stand, with the height of their road and of their own origin. */
  private up = new Map<string, { c: SpeedCamera; foot: number; y: number; rest: number }>();
  private ready = false;
  private search = 0;
  private was: (Drive & { car: string }) | null = null;
  last: (Shot & { id: string }) | null = null;

  constructor(private c: SpeedCamerasContext) {
    this.view = new CameraView(c.scene);
    this.note = new CameraNote(c.root);
  }

  /** While the game loads, once the streets have their materials. */
  async load(): Promise<void> {
    const { dressing } = this.c.world;
    this.ready = dressing !== null && (await this.view.load(dressing, CAMERAS));
  }

  /** Once per picture, in the time of the game. */
  update(dt: number): void {
    this.view.update(dt);
    this.note.update(dt);
    if (!this.ready) return;
    if ((this.search -= dt) <= 0) {
      this.search = 0.4;
      const me = this.c.player.getPosition();
      for (const c of CAMERAS) if (!this.up.has(c.id) && Math.hypot(c.x - me.x, c.z - me.z) < COMES && this.c.world.isSolid(c.x, c.z)) this.raise(c);
    }
    this.watch(dt);
  }

  private watch(dt: number): void {
    for (const u of this.up.values()) u.rest -= dt;
    const { player } = this.c;
    const mine = player.mode === 'car' ? player.cars()[0] : undefined;
    const group = mine && kindOf(mine.kind).group;
    const was = this.was;
    this.was = null;
    if (!mine || group === 'boat' || group === 'air') return;
    const [p, v] = [mine.car.position(), mine.car.body.linvel()];
    const now = (this.was = { car: mine.id, x: p.x, y: p.y - mine.car.rideHeight, z: p.z, vx: v.x, vz: v.z });
    // another car, or put somewhere else: that was no drive
    if (!was || was.car !== now.car || Math.hypot(now.x - was.x, now.z - was.z) > Math.hypot(v.x, v.z) * dt * 2 + 2) return;
    for (const u of this.up.values()) {
      const shot = u.rest <= 0 ? caught(u.c, u.foot, was, now) : null;
      if (shot) this.flash(u.c.id, shot);
    }
  }

  private raise(c: SpeedCamera): void {
    const { world, player } = this.c;
    const foot = footOf(c, world);
    if (foot === null) return;
    let y = foot;
    if (c.kind === 'tunnel') {
      const room = player.physics.castRay(c.x, foot + 1, c.z, 0, 1, 0, 12, G_BUILDING);
      if (room === null) return; // no ceiling there (yet)
      y = hangAt(foot, foot + 1 + room);
    }
    this.up.set(c.id, { c, foot, y, rest: 0 });
    this.view.put(c, y);
    const box = (y0: number, y1: number, hx: number, hz: number): BoxCollision => ({ x: c.x, z: c.z, y0: y + y0, y1: y + y1, hx, hz, rotation: c.turn });
    player.addObstacles(`speed camera ${c.id}`, c.kind === 'column' ? [box(0, 3.1, 0.17, 0.17)] : c.kind === 'box' ? [box(0, 2.2, 0.08, 0.08), box(2.18, 2.82, 0.22, 0.23)] : [box(-1.21, 0, 0.22, 0.23)]);
  }

  /** `shot` is missing when only the picture is wanted (tests). */
  flash(id: string, shot?: Shot): boolean {
    const u = this.up.get(id);
    if (!u) return false;
    u.rest = TRAP.rest;
    this.view.flash(u.c, u.y);
    if (shot) {
      this.last = { ...shot, id };
      this.note.put(shot);
    }
    return true;
  }

  debugState(): Record<string, unknown> {
    return { ready: this.ready, flashing: this.view.flashing, last: this.last, up: [...this.up.values()].map(({ c, foot, y }) => ({ id: c.id, kind: c.kind, road: c.road, foot, y })) };
  }
}

export const createSpeedCameras = (c: SpeedCamerasContext): SpeedCameras | null => (isOn('speedCameras') ? new SpeedCameras(c) : null);

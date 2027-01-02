// Speed cameras (switch `speedCameras`, docs/dev/speed-cameras.md): they stand at their real places and flash whoever
// comes towards them faster than the limit.
import * as THREE from 'three';
import list from '@region/content/speed-cameras.json';
import type { Events, GameEvents } from '../../core/events';
import type { SaveService } from '../../core/save';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { G_BUILDING } from '../../player/physics';
import type { Player } from '../../player/player';
import { kindOf } from '../../vehicles/kinds';
import type { World } from '../../world/world';
import type { MenuItem, MenuSpec } from '../menu';
import { CameraNote, type Seen } from './note';
import { nameOf, noteShot, readCameras, tally, type CameraRecord } from './record';
import { caught, footOf, hangAt, TRAP, type Drive, type Shot, type SpeedCamera } from './rules';
import { CameraView } from './view';

const CAMERAS = list.cameras as SpeedCamera[];
/** Metres at which a camera is put up; it then stays. */
const COMES = 260;
/** … and at which one has found it: it is on the map from then on. */
const FOUND = 45;

export interface SpeedCamerasContext {
  scene: THREE.Scene;
  camera: THREE.Camera;
  world: World;
  player: Player;
  root: HTMLElement;
  events: Events;
  save: SaveService;
  tellMarks(): void;
}

export class SpeedCameras {
  private view: CameraView;
  private note: CameraNote;
  /** Those that stand, with the height of their road and of their own origin. */
  private up = new Map<string, { c: SpeedCamera; foot: number; y: number; rest: number }>();
  private ready = false;
  private search = 0;
  private was: (Drive & { car: string }) | null = null;
  private record: CameraRecord = readCameras(null);
  /** Those of the loaded world. */
  private here: SpeedCamera[] = [];
  last: (Shot & { id: string }) | null = null;

  constructor(private c: SpeedCamerasContext) {
    this.view = new CameraView(c.scene);
    this.note = new CameraNote(c.root);
    c.events.on('game.start', () => {
      this.record = readCameras(c.save.get('speedCameras'));
      c.tellMarks();
    });
  }

  /** While the game loads, once the streets have their materials. */
  async load(): Promise<void> {
    const { dressing } = this.c.world;
    this.here = CAMERAS.filter((c) => this.c.world.groundAt(c.x, c.z) !== null);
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
      for (const c of this.here) {
        const away = Math.hypot(c.x - me.x, c.z - me.z);
        const u = this.up.get(c.id);
        if (!u && away < COMES && this.c.world.isSolid(c.x, c.z)) this.raise(c);
        else if (u && away < FOUND && Math.abs(me.y - u.foot) < TRAP.storey && !this.record.found.includes(c.id)) {
          this.record.found.push(c.id);
          this.keep();
        }
      }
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
      if (!shot) continue;
      this.flash(u.c.id, shot);
      this.c.events.emit('speed.flash', { camera: u.c.id, ...shot, x: now.x, z: now.z, vx: now.vx, vz: now.vz });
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
      const { before, better } = noteShot(this.record, id, shot.kmh);
      const { done, of, sum } = tally(this.record, this.here);
      const here = before === null ? 'Zum ersten Mal hier' : better ? `Neuer Bestwert, bisher ${before}` : `Bestwert hier: ${before}`;
      this.note.put(shot, `${here} · ${done} von ${of} Blitzern, zusammen ${sum} km/h`, better && before !== null, this.seen());
      this.keep();
    }
    return true;
  }

  /** How the one who is flashed looks at it. */
  private seen(): Seen {
    const { camera } = this.c;
    camera.updateMatrixWorld();
    const to = this.view.eye.clone().sub(new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)).normalize();
    const facing = camera.getWorldDirection(new THREE.Vector3()).dot(to);
    const p = this.view.eye.clone().project(camera);
    return { facing, at: facing > 0 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2 ? { x: (p.x + 1) / 2, y: (1 - p.y) / 2 } : null };
  }

  private keep(): void {
    this.c.save.set('speedCameras', { found: [...this.record.found], best: { ...this.record.best } });
    this.c.tellMarks();
  }

  marks(): GameEvents['map.marks']['marks'] {
    return this.here.filter((c) => this.record.found.includes(c.id)).map((c) => {
      const best = this.record.best[c.id];
      return { id: `blitzer-${c.id}`, kind: 'camera', name: `${nameOf(c)}${best ? ` · Bestwert ${best} km/h` : c.limit ? ` · erlaubt sind ${c.limit}` : ''}`, x: c.x, z: c.z };
    });
  }

  /** Row in the phone; `list` shows a list in its case. */
  phoneRow(list: (spec: MenuSpec) => void): MenuItem {
    const { done, of, sum } = tally(this.record, this.here);
    return { id: 'phone-speed-cameras', label: 'Blitzer', detail: `${done} von ${of} · zusammen ${sum} km/h`, enabled: true, run: () => this.all(list) };
  }

  private all(list: (spec: MenuSpec) => void): void {
    const { best, found } = this.record;
    const mine = this.here.filter((c) => c.watches !== 'red' && found.includes(c.id)).sort((a, b) => (best[b.id] ?? 0) - (best[a.id] ?? 0));
    list({ id: 'phone-speed-cameras-all', title: 'Blitzer', note: mine.length ? 'Die besten Geschwindigkeiten zählen zusammen.' : 'Noch keinen gefunden. Sie stehen dort, wo sie auch in Wirklichkeit stehen.', verb: 'Wegpunkt setzen', rows: () => mine.map((c) => ({ id: c.id, label: c.road, detail: best[c.id] ? `${best[c.id]} km/h, erlaubt sind ${c.limit}` : 'noch nicht geblitzt', enabled: true, run: () => this.c.events.emit('waypoint.ask', { x: c.x, z: c.z }) })) });
  }

  debugState(): Record<string, unknown> {
    return { ready: this.ready, flashing: this.view.flashing, last: this.last, record: this.record, up: [...this.up.values()].map(({ c, foot, y }) => ({ id: c.id, kind: c.kind, road: c.road, foot, y })) };
  }
}

export const createSpeedCameras = (c: SpeedCamerasContext): SpeedCameras | null => (isOn('speedCameras') ? new SpeedCameras(c) : null);

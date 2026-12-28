// Out of the plane in the air (switch `parachute`): the key jumps, {jump} opens the canopy, and lower down it opens by
// itself. The plane flies on alone; out of sight it stands again where it took off. The sums are in rules.ts, the way
// through the world in jump.ts, the picture in view.ts.
import type * as THREE from 'three';
import type { Land } from '../../../cheats/spots';
import type { Events } from '../../../core/events';
import { G_BUILDING, G_GROUND, G_KERB } from '../../../player/physics';
import type { Player } from '../../../player/player';
import { Plane } from '../plane';
import { Jump, type Down } from './jump';
import { JUMP } from './rules';
import { JumpView } from './view';

/** The empty plane goes home: metres from him, seconds alone, or metres above the ground, whichever comes first. */
const HOME = { far: 500, after: 45, low: 18 };
/** Where he gets out: left of the fuselage and behind the wing, metres. */
const DOOR = { left: 1.5, back: 1.6, down: 0.9 };
/** Metres of the camera behind him under the canopy, and on foot again. */
const [WIDE, NEAR] = [10, 5.5];

interface Options {
  scene: THREE.Scene;
  events: Events;
  player: Player;
  land: Land;
}

export class Jumps {
  jump: Jump | null = null;
  private view: JumpView;
  private empty: { plane: Plane; t: number } | null = null;
  private last: (Down & { at: { x: number; y: number; z: number } }) | null = null;
  private count = 0;
  private heading = 0;
  /** He has been told that the lines are twisted. */
  private twisted = false;

  constructor(private o: Options) {
    this.view = new JumpView(o.scene);
  }

  /** The plane he sits in, if one can jump out of it now. */
  private plane(): Plane | null {
    const { player } = this.o;
    const car = player.mode === 'car' && !player.frozen && !player.mover ? player.car : null;
    return car instanceof Plane && car.airborne() && car.height >= JUMP.least ? car : null;
  }

  action(e: string): { hint: string; run: () => void } | null {
    return this.plane() ? { hint: `${e} – mit dem Fallschirm abspringen`, run: () => void this.out() } : null;
  }

  out(): boolean {
    const { player, events, land } = this.o;
    const plane = this.plane();
    const { walker } = player;
    if (!plane || !walker) return false;
    const p = plane.position();
    const v = plane.body.linvel();
    const f = plane.forward();
    const flat = Math.hypot(f.x, f.z) || 1;
    const [fx, fz] = [f.x / flat, f.z / flat];
    const from = { x: p.x + fz * DOOR.left - fx * DOOR.back, y: p.y - DOOR.down, z: p.z - fx * DOOR.left - fz * DOOR.back };
    this.heading = plane.heading();
    const jump: Jump = new Jump(land, walker, from, { x: v.x, y: v.y, z: v.z }, this.heading, {
      wish: (still) => {
        const c = player.input.controls();
        return still ? { ahead: 0, right: 0, dive: false, view: player.cam.yaw, pull: false } : { ahead: c.forward, right: c.right, dive: c.run, view: player.cam.yaw, pull: c.jump };
      },
      floats: (x, z) => player.wet.floats(x, z),
      opened: () => {
        this.twisted = false;
        events.emit('sound.play', { name: 'cloth', gain: 1 });
        if (!player.cam.firstPerson()) player.cam.distance = WIDE;
        events.emit('toast', { text: '{steer} lenken · {brake} bremsen · {accelerate} schneller runter', seconds: 5 });
      },
      touched: (how) => this.touched(jump, how),
      ended: (how) => this.ended(jump, how),
      pose: (person) => this.view.lay(person),
      draw: (figure, dt, j) => {
        // the camera turns with the canopy, as behind a car
        if (j.open && !player.cam.firstPerson()) player.cam.yaw += Math.atan2(Math.sin(j.fall.heading - this.heading), Math.cos(j.fall.heading - this.heading));
        this.heading = j.fall.heading;
        this.view.draw(figure, dt, j, player.cam.yaw);
        if (j.open && !this.twisted && Math.abs(j.fall.twist) > 0.5) {
          this.twisted = true;
          events.emit('toast', { text: 'Die Leinen sind verdreht! Abwechselnd links und rechts ziehen.', seconds: 4 });
        }
      },
    });
    this.jump = jump;
    this.view.begin();
    this.count++;
    plane.alone = true;
    this.empty = { plane, t: 0 };
    player.stepOut(jump);
    events.emit('toast', { text: '{jump}: Schirm auf · {sprint}: kopfüber. Wer es vergisst: Er geht auch von allein auf. Das Flugzeug fliegt derweil allein nach Hause.', seconds: 6 });
    return true;
  }

  private touched(jump: Jump, how: Down): void {
    const at = { ...this.o.player.walker!.curr };
    this.view.landed(jump, at, how.on === 'water' ? (x, z) => this.o.land.groundAt(x, z) ?? at.y : this.floor);
    if (how.on !== 'water') this.o.events.emit('sound.play', { name: 'landing', gain: 0.8 });
  }

  /** The height the cloth lies on: roof, bridge or ground. */
  private floor = (x: number, z: number, y: number): number => {
    const { physics, groundAt } = this.o.land;
    const d = physics.castRay(x, y + 0.6, z, 0, -1, 0, 60, G_GROUND | G_BUILDING | G_KERB);
    return Math.max(d === null ? -Infinity : y + 0.6 - d, groundAt(x, z) ?? -Infinity, y - 60);
  };

  private ended(jump: Jump, how: Down): void {
    const { player, events } = this.o;
    if (how.cut) this.view.landed(null, jump.at(), this.floor);
    if (this.jump === jump) this.jump = null;
    if (player.mover === jump) player.mover = null;
    if (!player.cam.firstPerson()) player.cam.distance = NEAR;
    if (how.cut) return;
    this.last = { ...how, at: { ...player.walker!.curr } };
    if (Math.hypot(how.sink, how.vx, how.vz) > JUMP.hard) {
      player.sitDown(3, how.vx * 0.5, how.vz * 0.5);
      events.emit('toast', { text: 'Uff. Auf dem Hosenboden, aber unten. Nichts passiert.', seconds: 3 });
    } else if (how.on === 'roof') events.emit('toast', { text: 'Auch eine Landung. Über die Kante geht es runter.', seconds: 4 });
  }

  /** Every fixed step, before the physics. */
  before(dt: number): void {
    const e = this.empty;
    if (!e) return;
    const { player } = this.o;
    if (!e.plane.alone || !player.cars().some(({ car }) => car === e.plane)) return void (this.empty = null);
    e.t += dt;
    const [p, me] = [e.plane.position(), player.getPosition()];
    if (Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) < HOME.far && e.t < HOME.after && e.plane.height > HOME.low) return;
    this.empty = null;
    e.plane.goHome();
  }

  /** Once per picture. */
  update(dt: number): void {
    const { player } = this.o;
    this.view.update(dt, player.walker?.curr ?? player.getPosition(), player.mode !== 'foot');
  }

  /** A game begins or goes on: nothing is in the air. */
  reset(): void {
    this.empty = null;
    this.jump = null;
  }

  state(): Record<string, unknown> {
    const j = this.jump;
    return { jumps: this.count, may: this.plane() !== null, phase: j ? (j.open ? 'canopy' : 'fall') : null, open: j?.fall.open ?? 0, height: j?.height ?? null, sink: j ? -j.fall.v.y : null, canopy: this.view.parachute.shown, cloth: this.view.parachute.state, speed: j?.fall.speed() ?? null, twist: j?.fall.twist ?? 0, planeAlone: this.empty !== null, last: this.last };
  }
}

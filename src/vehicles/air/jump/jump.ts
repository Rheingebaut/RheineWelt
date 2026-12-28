// The jumper in the world: he moves the figure instead of the legs (Player.mover) from the plane's door to the ground.
// Walls, roofs, bridges and the ground stop him; trees, lamp posts and vehicles do not. Nobody is hurt.
import type * as THREE from 'three';
import { standSpot, type Land } from '../../../cheats/spots';
import type { Vec3 } from '../../../core/types';
import { G_ALL, G_BUILDING, G_GROUND, G_KERB, G_KERB_FACE, G_WALKER, G_WALL, RAPIER, groups } from '../../../player/physics';
import type { Mover } from '../../../player/player';
import { FEET, WALKER, type Walker } from '../../../player/walker';
import { Fall, JUMP, type JumpWish } from './rules';

const SOLID = G_GROUND | G_BUILDING | G_KERB | G_KERB_FACE | G_WALL;

export interface Down {
  /** m/s downwards at the touch, and over the ground. */
  sink: number;
  vx: number;
  vz: number;
  /** Into water one can swim in, on a roof or a bridge, or on the ground. */
  on: 'water' | 'roof' | 'ground';
  /** Put down before he was there (another part of the game moved him). */
  cut: boolean;
}

export interface JumpHooks {
  /** `still`: the game has the input. */
  wish(still: boolean): JumpWish & { pull: boolean };
  /** Can one swim there? */
  floats(x: number, z: number): boolean;
  opened(byHand: boolean): void;
  /** His feet are down; and when he is on his legs again (a moment later, or with `cut` at once). */
  touched(how: Down): void;
  ended(how: Down): void;
  draw?(figure: THREE.Group, dt: number, jump: Jump): void;
  pose?(person: THREE.Object3D): void;
}

export class Jump implements Mover {
  readonly fall: Fall;
  /** Metres to whatever is below. */
  height = Infinity;
  over = false;
  private controller: RAPIER.KinematicCharacterController;
  /** The key was down already as he jumped: the plane's nose goes up with the same one. */
  private held = true;
  private stuck = 0;
  /** Down: how, and the seconds he stands there while the brake is still held. It would make him walk backwards at once. */
  private stands: { how: Down; left: number } | null = null;

  constructor(private world: Land, private walker: Walker, from: Vec3, v: Vec3, heading: number, private hooks: JumpHooks) {
    this.fall = new Fall({ x: v.x, y: Math.min(v.y, 2), z: v.z }, heading);
    const c = world.physics.world.createCharacterController(WALKER.skin);
    c.setUp({ x: 0, y: 1, z: 0 });
    c.setSlideEnabled(true);
    c.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    c.setMinSlopeSlideAngle((50 * Math.PI) / 180);
    c.setApplyImpulsesToDynamicBodies(false);
    this.controller = c;
    walker.collider.setCollisionGroups(groups(G_WALKER, 0)); // not against the plane he comes from
    this.moveTo(from);
    walker.prev = { ...from };
    world.physics.world.propagateModifiedBodyPositionsToColliders(); // else the first step still feels the ground where he got in
    walker.heading = heading;
    this.height = this.below();
  }

  get open(): boolean {
    return this.fall.pulled && !this.stands;
  }

  private below(): number {
    const { x, y, z } = this.walker.curr;
    const d = this.world.physics.castRay(x, y + 0.5, z, 0, -1, 0, 900, G_GROUND | G_BUILDING | G_KERB);
    const g = this.world.groundAt(x, z);
    return Math.max(0, Math.min(d === null ? Infinity : d - 0.5, g === null ? Infinity : y - g));
  }

  fixedUpdate(still: boolean, dt: number): void {
    if (this.over) return;
    const { walker, fall, world: land } = this;
    const w = this.hooks.wish(still);
    if (this.stands) {
      this.moveTo({ ...walker.curr });
      if ((this.stands.left -= dt) > 0 && w.ahead < 0) return;
      return this.finish(this.stands.how);
    }
    if (w.pull && !this.held) this.pull(true);
    this.held = w.pull;
    fall.clear = this.height;
    if (fall.forgotten()) this.pull(false);
    fall.go(w, dt);

    const { v } = fall;
    this.controller.computeColliderMovement(walker.collider, { x: v.x * dt, y: v.y * dt, z: v.z * dt }, undefined, groups(G_WALKER, SOLID));
    const m = this.controller.computedMovement();
    const touches = this.controller.computedGrounded();
    const b = land.bounds();
    const at = walker.curr;
    let x = Math.min(b.x1 - 3, Math.max(b.x0 + 3, at.x + m.x));
    let z = Math.min(b.z1 - 3, Math.max(b.z0 + 3, at.z + m.z));
    let ground = land.groundAt(x, z);
    if (ground === null) {
      // the built world ends here: he comes down along its edge
      [x, z] = [at.x, at.z];
      ground = land.groundAt(x, z);
      v.x = v.z = 0;
    }
    const y = Math.max(at.y + m.y, ground ?? at.y);
    // a wall takes the speed away
    if (Math.hypot(m.x, m.z) < Math.hypot(v.x, v.z) * dt * 0.3) [v.x, v.z] = [v.x * 0.9, v.z * 0.9];
    this.moveTo({ x, y, z });
    walker.heading = fall.heading;
    this.height = this.below();
    if (ground === null) return;

    const hit = { sink: -v.y, vx: v.x, vz: v.z };
    const wet = y - ground < 1.2 && this.height > y - ground - 0.3 && this.hooks.floats(x, z);
    if (wet || touches || y - ground < 0.03) {
      const how: Down = { ...hit, on: wet ? 'water' : y - ground > 1.5 ? 'roof' : 'ground', cut: false };
      this.hooks.touched(how);
      if (wet || w.ahead >= 0) return this.finish(how);
      this.stands = { how, left: 0.8 };
      return;
    }
    // caught between two walls
    this.stuck = Math.hypot(x - at.x, y - at.y, z - at.z) < 0.3 * dt ? this.stuck + dt : 0;
    if (this.stuck > 1.5) this.down();
  }

  private pull(byHand: boolean): void {
    if (this.fall.pull(!byHand)) this.hooks.opened(byHand);
  }

  private moveTo(p: Vec3): void {
    const { walker } = this;
    walker.grounded = false;
    walker.prev = walker.curr;
    walker.curr = p;
    const middle = { x: p.x, y: p.y + FEET, z: p.z };
    walker.body.setTranslation(middle, true);
    walker.body.setNextKinematicTranslation(middle);
  }

  private finish(how: Down): void {
    const { walker, world: land } = this;
    this.release();
    if (how.on !== 'water') {
      // a car, a post or a hedge just where he comes down: beside it
      const { x, y, z } = walker.curr;
      const shape = new RAPIER.Capsule(WALKER.halfHeight, WALKER.radius);
      const taken = land.physics.world.intersectionWithShape({ x, y: y + FEET + 0.1, z }, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, groups(G_WALKER, G_ALL & ~G_WALKER & ~SOLID));
      const free = taken ? standSpot(land, x, z, 40) : null;
      if (free) walker.place(free.x, free.z, undefined, free.y);
      walker.grounded = true;
    } else walker.grounded = false; // the last metre he falls: a splash
    walker.push(how.vx * 0.6, how.vz * 0.6);
    this.hooks.ended(how);
  }

  private release(): void {
    this.over = true;
    this.walker.collider.setCollisionGroups(groups(G_WALKER, G_ALL & ~G_WALKER));
    this.world.physics.world.removeCharacterController(this.controller);
  }

  /** At once onto the nearest free ground. */
  private down(): void {
    const at = this.landingSpot();
    this.stop();
    this.walker.place(at.x, at.z, undefined, at.y);
  }

  /** Where his feet are. */
  at(): Vec3 {
    return this.walker.curr;
  }

  // ---- as the player's mover
  /** The key "put me right": opens the canopy; under it, he is put down. */
  land(): void {
    if (this.over) return;
    if (this.fall.pulled) this.down();
    else this.pull(true);
  }

  stop(): void {
    if (this.over) return;
    this.release();
    this.walker.grounded = true;
    this.hooks.ended({ sink: 0, vx: 0, vz: 0, on: 'ground', cut: true });
  }

  landingSpot(): Vec3 {
    const { x, y, z } = this.walker.curr;
    const { safe } = this.walker;
    return standSpot(this.world, x, z) ?? { x: safe.x, y: this.world.groundAt(safe.x, safe.z) ?? y, z: safe.z };
  }

  saveSpot(): { x: number; z: number } {
    const { x, z } = this.landingSpot();
    return { x, z };
  }

  /** With the way down: it is what he hears and what draws the camera back. */
  speed(): number {
    const { v } = this.fall;
    return Math.hypot(v.x, v.y, v.z);
  }

  pace(): number {
    return Math.min(1, this.speed() / JUMP.fastest);
  }

  render(figure: THREE.Group, dt: number): void {
    if (!this.stands) this.hooks.draw?.(figure, dt, this);
  }

  pose(person: THREE.Object3D): void {
    if (!this.stands) this.hooks.pose?.(person);
  }
}

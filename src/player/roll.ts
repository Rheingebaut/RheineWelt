// Rolling a wheelie bin by hand (switch `rollBins`): who stands before one takes it by the handle, it tilts on its two
// wheels and goes where the hand goes, behind him or ahead of him, and stands where he lets go. While it is held it is no
// solid of the world: nobody drives against it or is shut in by it, but it keeps clear of walls, cars and posts itself.
// No three.js in here; the hands are in roll-hands.ts.
import type { ObjectCollision, Vec3 } from '../core/types';
import { type Knocks, type Pose, turned } from './knock';
import { G_ALL, G_CAR, G_GROUND, G_KERB, G_KERB_FACE, G_WALKER, type Physics, RAPIER, groups, objectCollider, objectRotation } from './physics';

/** What the player has hold of while he goes on foot; it follows his steps. */
export interface Held {
  /** What it is; null = his hands are free. */
  readonly holding: string | null;
  /** His step as far as the thing lets him: direction, and the share of his usual speed. */
  lead(x: number, z: number): { x: number; z: number; pace: number };
  /** Once per fixed step, after his own. */
  step(dt: number): void;
  /** He has no hand free any more: into a car, down, into the water. */
  stop(): void;
}

export const ROLL = {
  /** Metres from him to the middle of a bin he can take. */
  reach: 1.3,
  /** It must lie within this of where he looks (cosine), unless he stands right at it. */
  ahead: 0.3,
  /** Metres from him to the handle, and how high above his feet he carries it. */
  hand: 0.28,
  carry: 0.825,
  /** So much farther and the handle slips out of his hand. */
  slips: 0.6,
  /** Radians it leans back at least and at most: on a slope it leans so that the handle stays in his hand. */
  tilt: [0.2, 1.1] as const,
  /** Share of his usual speed. */
  pace: 0.5,
  /** Seconds to take it, and to set it down. */
  takes: 0.7,
  sets: 0.3,
};
/** The wheels, from the foot of the bin, whose front is −z; and the ends of the handle. */
const AXLE = { x: 0, y: 0.1, z: 0.25 };
const GRIP = { x: 0.17, y: 0.98, z: 0.29 };
/** From the wheels to the handle: metres, and radians off the upright. */
const POLE = { long: Math.hypot(GRIP.y - AXLE.y, GRIP.z - AXLE.z), off: Math.atan2(GRIP.z - AXLE.z, GRIP.y - AXLE.y) };
/** How far it leans with its wheels `below` metres under his feet, and how far from him they run then. */
export const leanFor = (below: number): number => Math.min(ROLL.tilt[1], Math.max(ROLL.tilt[0], Math.acos(Math.min(1, Math.max(-1, (ROLL.carry - AXLE.y + below) / POLE.long))) - POLE.off));
const armFor = (tilt: number): number => ROLL.hand + POLE.long * Math.sin(tilt + POLE.off);
/** What it keeps clear with: a post round the wheels. */
const ROUND = { radius: 0.26, half: 0.4, skin: 0.03 };
/** m/s: a vehicle this fast beside it takes it out of his hand, and Knocks does the rest. */
const HIT_BY = 1.5;

export const canRoll = (id: string): boolean => id.startsWith('doorbin:') || id.startsWith('bin:');

const smooth = (t: number): number => t * t * (3 - 2 * t);

function between(a: Pose, b: Pose, k: number): Pose {
  const [p, q, u, v] = [a.rotation, b.rotation, a.position, b.position];
  const s = p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w < 0 ? -1 : 1;
  const mix = (m: number, n: number): number => m + (n - m) * k;
  const r = { x: mix(p.x, s * q.x), y: mix(p.y, s * q.y), z: mix(p.z, s * q.z), w: mix(p.w, s * q.w) };
  const n = Math.hypot(r.x, r.y, r.z, r.w) || 1;
  return { position: { x: mix(u.x, v.x), y: mix(u.y, v.y), z: mix(u.z, v.z) }, rotation: { x: r.x / n, y: r.y / n, z: r.z / n, w: r.w / n } };
}

export interface RollWorld {
  physics: Physics;
  /** His feet and the way he looks; null when he is not free to take anything. */
  walker(): { at: Vec3; heading: number } | null;
  knocks(): Knocks | null;
  /** Draws the thing at a pose of its foot. */
  moved(id: string, pose: Pose): void;
}

export class BinRoller implements Held {
  /** What he holds; `t` = seconds since he took it, or since he began to set it down. */
  private now: { id: string; object: ObjectCollision; tile: string; phase: 'roll' | 'set'; t: number; from: Pose; pose: Pose; way: { x: number; z: number }; blocked: boolean; tilt: number } | null = null;
  private post: RAPIER.Collider | null = null;
  private legs: RAPIER.KinematicCharacterController | null = null;
  private fall = 0;

  constructor(private w: RollWorld) {}

  get holding(): string | null {
    return this.now?.phase === 'roll' ? this.now.id : null;
  }

  get busy(): boolean {
    return this.now !== null;
  }

  /** The bin he can take, standing or lying. */
  inReach(): { id: string; lies: boolean } | null {
    const me = this.now ? null : this.w.walker();
    if (!me) return null;
    const { at, heading } = me;
    const knocks = this.w.knocks();
    const found = [
      ...this.w.physics.objectsIn({ x: at.x, y: at.y + 0.6, z: at.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: ROLL.reach, y: 0.7, z: ROLL.reach }).map((o) => ({ id: o.id, x: o.x, y: o.y, z: o.z, lies: false })),
      ...(knocks?.resting() ?? []).map(({ id, middle }) => ({ id, ...middle, lies: true })),
    ];
    let best: { id: string; lies: boolean } | null = null;
    let least = ROLL.reach;
    for (const o of found) {
      if (!canRoll(o.id) || Math.abs(o.y - at.y) > 1) continue;
      const [dx, dz] = [o.x - at.x, o.z - at.z];
      const d = Math.hypot(dx, dz);
      if (d >= least || (d > 0.75 && (-dx * Math.sin(heading) - dz * Math.cos(heading)) / d < ROLL.ahead)) continue;
      least = d;
      best = { id: o.id, lies: o.lies };
    }
    return best;
  }

  take(id: string): boolean {
    const me = this.now ? null : this.w.walker();
    if (!me) return false;
    const { physics } = this.w;
    const fallen = this.w.knocks()?.lift(id);
    const object = fallen?.object ?? physics.object(id);
    const tile = fallen ? fallen.tile : physics.tileOf(id);
    if (!object || tile === null) return false;
    const from = fallen?.pose ?? { position: { x: object.x, y: object.y, z: object.z }, rotation: objectRotation(object) };
    if (!fallen) physics.removeObject(id);
    // from the middle of the bin: its wheels are too near to the wall for the post
    const c = turned({ x: 0, y: fallen ? 0.5 : 0, z: 0 }, from.rotation);
    const [x, z] = [from.position.x + c.x, from.position.z + c.z];
    const d = Math.hypot(x - me.at.x, z - me.at.z);
    const way = d > 0.05 ? { x: (x - me.at.x) / d, z: (z - me.at.z) / d } : { x: -Math.sin(me.heading), z: -Math.cos(me.heading) };
    this.post = physics.world.createCollider(RAPIER.ColliderDesc.cylinder(ROUND.half, ROUND.radius).setTranslation(x, me.at.y + ROUND.half + 0.12, z).setCollisionGroups(0));
    const legs = (this.legs = physics.world.createCharacterController(ROUND.skin));
    legs.setUp({ x: 0, y: 1, z: 0 });
    legs.enableSnapToGround(0.3);
    legs.enableAutostep(0.22, 0.1, false);
    legs.setNormalNudgeFactor(0.001);
    this.fall = 0;
    this.now = { id, object, tile, phase: 'roll', t: 0, from, pose: from, way, blocked: false, tilt: leanFor(0) };
    return true;
  }

  lead(x: number, z: number): { x: number; z: number; pace: number } {
    const { now } = this;
    if (now?.phase !== 'roll') return { x, z, pace: 1 };
    // it stands against something: he does not walk into it
    const into = now.blocked ? Math.max(0, x * now.way.x + z * now.way.z) : 0;
    return { x: x - into * now.way.x, z: z - into * now.way.z, pace: ROLL.pace };
  }

  step(dt: number): void {
    const { now, post, legs } = this;
    if (!now) return;
    now.t += dt;
    if (now.phase === 'set') {
      this.show(between(now.from, now.pose, smooth(Math.min(1, now.t / ROLL.sets))));
      if (now.t >= ROLL.sets) this.now = null;
      return;
    }
    const me = this.w.walker();
    if (!me || !post || !legs) return this.stop();
    const at = post.translation();
    let [dx, dz] = [at.x - me.at.x, at.z - me.at.z];
    const d = Math.hypot(dx, dz);
    [dx, dz] = d > 0.05 ? [dx / d, dz / d] : [now.way.x, now.way.z];
    this.fall = Math.min(12, this.fall + 9.81 * dt);
    const arm = armFor(now.tilt);
    const [wx, wz] = [me.at.x + dx * arm - at.x, me.at.z + dz * arm - at.z];
    const far = Math.hypot(wx, wz);
    const k = far > 0 ? Math.min(1, (6 * dt) / far) : 0;
    // it goes where he can go on foot
    legs.computeColliderMovement(post, { x: wx * k, y: -this.fall * dt, z: wz * k }, undefined, groups(G_WALKER, G_ALL & ~G_WALKER));
    const m = legs.computedMovement();
    if (legs.computedGrounded()) this.fall = 1;
    const to = { x: at.x + m.x, y: at.y + m.y, z: at.z + m.z };
    post.setTranslation(to);
    [dx, dz] = [to.x - me.at.x, to.z - me.at.z];
    const left = Math.hypot(dx, dz);
    if (left > 0.05) now.way = { x: dx / left, z: dz / left };
    now.blocked = left < arm - 0.12;
    const ground = to.y - ROUND.half - ROUND.skin;
    now.tilt += (leanFor(me.at.y - ground) - now.tilt) * Math.min(1, 8 * dt);
    // the front turns away from him, the handle comes to him
    const turn = objectRotation({ rotation: Math.atan2(-now.way.x, -now.way.z), pitch: now.tilt });
    const a = turned(AXLE, turn);
    const pose: Pose = { position: { x: to.x - a.x, y: ground + AXLE.y - a.y, z: to.z - a.z }, rotation: turn };
    this.show(now.t < ROLL.takes ? between(now.from, pose, smooth(now.t / ROLL.takes)) : pose);
    if (left > arm + ROLL.slips || Math.abs(ground - me.at.y) > 1.2 || this.hit(to)) this.letGo();
  }

  /** Somebody drives at it. */
  private hit(at: RAPIER.Vector): boolean {
    let hit = false;
    this.w.physics.world.intersectionsWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Cuboid(0.9, 0.6, 0.9), (c) => {
      const v = c.parent()?.linvel();
      hit = !!v && Math.hypot(v.x, v.z) > HIT_BY;
      return !hit;
    }, undefined, groups(G_WALKER, G_CAR));
    return hit;
  }

  /** Ends of the handle in the world, by the drawn pose: [his left when he pushes it, his right]; null when he does not hold it. */
  grips(): [Vec3, Vec3] | null {
    const { now } = this;
    if (now?.phase !== 'roll' || now.t < ROLL.takes * 0.5) return null;
    const { position: p, rotation: q } = this.drawn;
    return [-1, 1].map((s) => {
      const g = turned({ ...GRIP, x: GRIP.x * s }, q);
      return { x: p.x + g.x, y: p.y + g.y, z: p.z + g.z };
    }) as [Vec3, Vec3];
  }

  /** Sets it down upright where it is, solid at once. */
  letGo(): void {
    const { now, post } = this;
    if (now?.phase !== 'roll' || !post) return;
    const { physics } = this.w;
    const at = post.translation();
    const rotation = Math.atan2(-now.way.x, -now.way.z);
    const y = at.y - ROUND.half - ROUND.skin;
    const stand = (ahead: number): ObjectCollision => ({ ...now.object, x: at.x + now.way.x * ahead, y, z: at.z + now.way.z * ahead, rotation });
    // on its wheels if there is room before them, else as far back as he can reach
    const object = [AXLE.z, 0.1].map(stand).find((o) => this.free(o)) ?? stand(0);
    Object.assign(now, { phase: 'set', t: 0, from: this.drawn, pose: { position: { x: object.x, y: object.y, z: object.z }, rotation: objectRotation(object) }, object });
    physics.addThings(now.tile, [object]);
    this.clear();
  }

  private free(o: ObjectCollision): boolean {
    const s = objectCollider(o, o);
    const at = { ...s.translation, y: s.translation.y + 0.12 };
    return this.w.physics.world.intersectionWithShape(at, s.rotation, s.shape, undefined, groups(G_WALKER, G_ALL & ~(G_GROUND | G_KERB | G_KERB_FACE | G_WALKER))) === null;
  }

  private drawn: Pose = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } };
  private show(pose: Pose): void {
    this.drawn = pose;
    this.w.moved(this.now!.id, pose);
  }

  private clear(): void {
    if (this.post) this.w.physics.world.removeCollider(this.post, false);
    if (this.legs) this.w.physics.world.removeCharacterController(this.legs);
    this.post = this.legs = null;
  }

  stop(): void {
    this.letGo();
    if (!this.now) return;
    this.show(this.now.pose);
    this.now = null;
  }
}

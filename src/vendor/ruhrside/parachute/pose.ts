// How the jumper holds himself, from ruhrside.com: out of the door, arched on his front, head down, reaching for the small
// chute, hanging in the harness, pulling the brakes, legs forward for the landing. Only directions of limbs are worked out
// here; the game's own figure takes them on. The frame of the body: +x is his left, y up, +z ahead.
import * as THREE from 'three';
import { between, clamp, ease, mix, soft, swing, type Spring } from '../sums';
import type { Flight } from './flight';

type V3 = [number, number, number];
/** Foot seen from the hip (x outwards), where the knee points, bend of the back, nod of the head. */
interface Body { f: V3; k: V3; bend: number; head: number }
const BODY = {
  exit: { f: [0.07, -0.55, 0.2], k: [0.3, 0, 1], bend: 0.35, head: 0.1 },
  arch: { f: [0.25, -0.6, -0.3], k: [0.5, 0, 1], bend: -0.42, head: 0.6 },
  track: { f: [0.09, -0.765, -0.06], k: [0.2, 0, 1], bend: -0.12, head: 0.8 },
  hang: { f: [0.045, -0.71, 0.19], k: [0.12, 0, 1], bend: 0.06, head: -0.05 },
  land: { f: [0.05, -0.735, 0.2], k: [0.15, 0, 1], bend: 0.14, head: -0.12 },
  dart: { f: [0.06, -0.785, -0.03], k: [0.1, 0, 1], bend: 0.04, head: 0.25 },
} satisfies Record<string, Body>;
/** Running on before the feet touch. */
const [STEP_L, STEP_R]: [V3, V3] = [[0.045, -0.79, 0.27], [0.05, -0.72, -0.2]];
/** Their leg from hip to ankle, metres: the feet above are meant for it. */
const LEG = 0.81;

/** Upper arm (x outwards), the elbow's turn about it, and its bend. */
interface Arm { u: THREE.Vector3; turn: number; bend: number }
const arm = (x: number, y: number, z: number, turn: number, bend: number): Arm => ({ u: new THREE.Vector3(x, y, z).normalize(), turn, bend });
const ARM = {
  exit: arm(0.6, -0.7, 0.4, 0, 1.2),
  box: arm(0.96, -0.1, -0.22, -1.42, 1.25),
  track: arm(0.5, -0.84, -0.22, -0.25, 0.28),
  dart: arm(0.34, -0.92, -0.2, -0.1, 0.12),
  past: arm(0.8, -0.5, -0.36, 0.5, 0.75),
  pack: arm(0.42, -0.68, -0.6, 1.45, 1.3),
  thrown: arm(0.95, -0.2, -0.22, -0.5, 0.4),
  over: arm(0.74, 0.56, 0.36, -0.65, 1.3),
  droop: arm(0.53, -0.65, 0.55, 0.2, 0.8),
  hang: arm(0.74, 0.5, 0.44, -0.82, 1.62),
  pull: arm(0.76, -0.32, 0.46, -0.6, 2.15),
  riser: arm(0.64, 0.43, 0.64, -0.5, 1.4),
  flare: arm(0.43, -0.88, 0.22, 0.4, 0.85),
};
/** Seconds after the pull: the hand reaches back, throws, comes home; both go up to the risers. */
const PULL = [0.28, 0.36, 0.52, 0.64, 0.9] as const;
const UP = [0.72, 1.2] as const;
/** … and he looks up whether it stands. */
const LOOKS = [1.15, 1.6, 2.1, 2.6] as const;
/** Harness above the feet of one who stands, and the hips below it. */
export const HARNESS = 1.35;
const HIPS = 0.455;

const LEFT = new THREE.Vector3(1, 0, 0);
const UPWARDS = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const axis = new THREE.Vector3();
const q = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

const toBody = (b: Body, to: Body, t: number): void => {
  if (t <= 0) return;
  for (let l = 0; l < 3; l++) {
    b.f[l] = mix(b.f[l]!, to.f[l]!, t);
    b.k[l] = mix(b.k[l]!, to.k[l]!, t);
  }
  b.bend = mix(b.bend, to.bend, t);
  b.head = mix(b.head, to.head, t);
};
const toArm = (a: Arm, to: Arm, t: number): void => {
  if (t <= 0) return;
  const far = a.u.angleTo(to.u);
  if (far > 0.001) a.u.applyAxisAngle(axis.crossVectors(a.u, to.u).normalize(), far * t).normalize();
  a.turn = mix(a.turn, to.turn, t);
  a.bend = mix(a.bend, to.bend, t);
};
const copy = (a: Arm): Arm => ({ ...a, u: a.u.clone() });
const body = (b: Body): Body => ({ f: [...b.f], k: [...b.k], bend: b.bend, head: b.head });

/** All in the frame of the body; index 0 = left, 1 = right. */
export interface Held {
  /** The whole body in the world. */
  turn: THREE.Quaternion;
  /** Radians: the back forwards, the head up, the look to the left, the toes down. */
  bend: number;
  nod: number;
  look: number;
  toes: [number, number];
  upper: [THREE.Vector3, THREE.Vector3];
  fore: [THREE.Vector3, THREE.Vector3];
  /** From the hip to the ankle, in lengths of a stretched leg, and where the knee points. */
  foot: [THREE.Vector3, THREE.Vector3];
  knee: [THREE.Vector3, THREE.Vector3];
}
const pair = (): [THREE.Vector3, THREE.Vector3] => [new THREE.Vector3(), new THREE.Vector3()];

export class Diver {
  /** What the canopy hangs by, and its brake lines 0 … 1. */
  readonly tilt = new THREE.Quaternion();
  left = 0;
  right = 0;
  flare = 0;
  readonly held: Held = { turn: new THREE.Quaternion(), bend: 0, nod: 0, look: 0, toes: [0, 0], upper: pair(), fore: pair(), foot: pair(), knee: pair() };
  private flat: Spring = { x: 0.1, v: 0.6 };
  private roll: Spring = { x: 0, v: 0 };
  private nod: Spring = { x: 0, v: 0 };
  private dive = 0;
  private track = 0;
  private along: number | null = null;
  private push = 0;
  private look = 0;
  private gaze = 0;
  private kick = 0;
  private arms: [Arm, Arm] | null = null;

  reset(): void {
    this.flat = { x: 0.1, v: 0.6 };
    this.roll = { x: 0, v: 0 };
    this.nod = { x: 0, v: 0 };
    this.left = this.right = this.flare = this.dive = this.track = this.push = this.look = this.gaze = this.kick = 0;
    this.along = this.arms = null;
  }

  /** `wish`: over the ground, as in `Flight.step`; `left` the key now. `gaze`: heading of the camera from his, to the left. */
  pose(dt: number, j: Flight, wish: { x: number; z: number; left: number }, gaze: number): Held {
    const { v, open, t, since, course } = j;
    const hangs = soft((open - 0.3) / 0.5);
    const ahead = v.x * Math.sin(course) + v.z * Math.cos(course);
    const pushed = this.along === null || dt <= 0 ? 0 : clamp((ahead - this.along) / dt, -9, 9);
    this.along = ahead;
    this.push += (pushed - this.push) * ease(6, dt);
    this.flare += (j.flare() - this.flare) * ease(14, dt);
    swing(this.nod, hangs * clamp(this.push * 0.055, -0.3, 0.3) - this.flare * 0.15, 2.6, 0.4, dt);
    swing(this.roll, hangs * clamp(-j.turn * 0.42, -0.5, 0.5), 3.4, 0.55, dt);
    this.tilt.setFromEuler(euler.set(this.nod.x, course, this.roll.x));

    const wing = j.wing;
    const k = ease(16, dt);
    const kicks = wing?.twist ? Math.sign(wish.left) : 0;
    this.left += (Math.max(wing?.left ?? 0, kicks > 0 ? 0.7 : 0) * hangs - this.left) * k;
    this.right += (Math.max(wing?.right ?? 0, kicks < 0 ? 0.7 : 0) * hangs - this.right) * k;
    this.dive += ((wing?.dive ?? 0) * hangs - this.dive) * k;
    this.kick += (kicks - this.kick) * ease(9, dt);
    const down = j.head * (1 - hangs);
    this.track += ((open ? 0 : Math.min(1, Math.hypot(wish.x, wish.z))) - this.track) * ease(3, dt);
    const falls = Math.atan2(Math.max(0, -v.y), Math.max(0, ahead)) / (Math.PI / 2);
    if (open < 0.25) swing(this.flat, mix(0.15, mix(1.28, 1.45, falls), soft(t / 0.9)) + this.track * 0.16 * (1 - down) + down * 1.15, 5.5, 0.85, dt);
    else swing(this.flat, 0.02 + (1 - hangs) * 0.7 - this.flare * 0.04, 5, 0.34, dt);

    const b = body(BODY.exit);
    const out = soft((t - 0.15) / 0.75);
    const when = (from: number, to: number): number => between(from, to, since);
    toBody(b, BODY.arch, out);
    toBody(b, BODY.track, this.track * out * 0.85);
    toBody(b, BODY.dart, down * out);
    toBody(b, BODY.hang, hangs);
    toBody(b, BODY.land, this.flare);
    b.head += 0.5 * when(LOOKS[0], LOOKS[1]) * (1 - when(LOOKS[2], LOOKS[3])) * (1 - this.flare) - 0.4 * when(0.45, 0.62) * (1 - when(0.7, 1.1));
    const turns = clamp(j.turn / 1.8, -1, 1) * (1 - when(0, 0.35));
    const up = when(...UP);
    const pulls = [this.left, this.right] as const;
    const want = [0, 1].map((side) => {
      const a = copy(ARM.exit);
      const into = side ? -turns : turns;
      toArm(a, ARM.box, out);
      toArm(a, ARM.track, this.track * out * 0.85 * (1 - 0.5 * Math.abs(turns)) * (1 - when(0, 0.15)));
      toArm(a, ARM.dart, down * out * (1 - when(0, 0.15)));
      if (into < 0) toArm(a, ARM.over, -into * 0.5 * out * (1 - down));
      else toArm(a, ARM.droop, into * 0.4 * out * (1 - down));
      if (since > 0) {
        if (side) {
          toArm(a, ARM.past, when(0, 0.14));
          toArm(a, ARM.pack, when(0.1, PULL[0]));
          toArm(a, ARM.thrown, when(PULL[1], PULL[2]));
        } else toArm(a, ARM.over, when(0.04, PULL[0]) * 0.85);
        toArm(a, ARM.droop, (side ? when(PULL[3], PULL[4]) : when(0.5, 0.8)) * 0.8);
        toArm(a, ARM.hang, up);
      }
      toArm(a, ARM.riser, this.dive * (1 - pulls[side]!) * up);
      toArm(a, ARM.pull, pulls[side]! * up);
      toArm(a, ARM.flare, Math.max(this.flare, Math.min(...pulls)) * up);
      return a;
    }) as [Arm, Arm];
    this.arms ??= [copy(want[0]), copy(want[1])];

    // ---- the wind tears at him, the harness swings, and he runs on before he is down
    const wind = clamp(j.speed() / 48, 0, 1) ** 2 * (1 - hangs);
    const sways = hangs * (1 - this.flare);
    const left = open ? j.clear / Math.max(1, -v.y) : Infinity;
    const runs = soft(1 - left / 0.36) * soft((ahead - 1.5) / 2);
    const { held } = this;
    held.bend = b.bend;
    for (const side of [0, 1] as const) {
      const r = side ? 1.7 : 0;
      const n = side ? -1 : 1;
      const wave = (e: number, f: number): number => Math.sin(t * e + r * 2.3) * 0.6 + Math.sin(t * f + r * 4.1) * 0.4;
      toArm(this.arms[side], want[side], ease(17, dt));
      const a = copy(this.arms[side]);
      a.u.z += wind * (0.018 * Math.sin(t * 27 + r * 3) + 0.07 * wave(1.9, 4.3));
      a.u.y += wind * 0.06 * wave(1.3, 3.1) + sways * 0.02 * Math.sin(t * 1.1 + r);
      a.u.normalize();
      a.turn += wind * (0.03 * Math.sin(t * 31 + r) + 0.13 * wave(2.4, 5.3));
      a.bend += wind * 0.1 * wave(1.7, 3.7) + sways * 0.03 * Math.sin(t * 1.7 + r);
      const f: V3 = [...b.f];
      f[2] += wind * (0.012 * Math.sin(t * 27 + r * 2) + 0.05 * wave(1.6, 3.9)) + sways * (clamp(-this.flat.v * 0.07 - this.nod.v * 0.12, -0.22, 0.22) + 0.035 * Math.sin(t * 1.5 + r));
      f[0] += wind * 0.03 * wave(1.2, 2.9) + sways * n * clamp(-this.roll.v * 0.12, -0.12, 0.12);
      f[1] += sways * 0.03 * side + Math.max(0, turns * n) * 0.1;
      if (runs > 0) for (let l = 0; l < 3; l++) f[l] = mix(f[l]!, (side ? STEP_R : STEP_L)[l]!, runs);
      held.foot[side].set(f[0] * n, f[1], f[2]).divideScalar(LEG);
      held.knee[side].set(b.k[0] * n, b.k[1], b.k[2]);
      held.toes[side] = mix(0.55, 0.3, hangs) * (1 - this.flare) * out - runs * (side ? -0.35 : 0.25);
      // the elbow's hinge is on the inside of the arm that hangs down
      const hinge = axis.set(-1, 0, 0).applyQuaternion(q.setFromUnitVectors(DOWN, a.u)).applyAxisAngle(a.u, a.turn);
      const fore = held.fore[side].copy(a.u).applyAxisAngle(hinge, a.bend);
      held.upper[side].copy(a.u);
      // arms go with the chest
      for (const d of [held.upper[side], fore]) {
        d.x *= n;
        d.applyAxisAngle(LEFT, b.bend);
      }
    }
    held.turn.copy(this.tilt).multiply(q.setFromEuler(euler.set(this.flat.x, 0, mix(-turns * 0.5 + wind * 0.035 * Math.sin(t * 1.4), this.roll.x * 0.25, hangs))));
    if (j.twist) held.turn.multiply(q.setFromAxisAngle(UPWARDS, j.twist * Math.PI * 2 + this.kick * 0.1));
    const to = clamp(clamp(gaze, -0.8, 0.8) + clamp(j.turn * 0.35, -0.4, 0.4) * (1 - this.flare), -0.95, 0.95);
    this.look += (to - this.look) * ease(5, dt);
    this.gaze += (b.head - this.gaze) * ease(11, dt);
    held.look = this.look;
    held.nod = this.gaze + this.flat.x * 0.09 * (1 - hangs);
    return held;
  }

  /** Where his soles would be if he stood, for one whose harness is at (x, y + HARNESS, z). `hips`: their height standing. */
  stand(out: THREE.Vector3, x: number, y: number, z: number, hips: number): THREE.Vector3 {
    return out.set(0, -(HIPS + hips), 0).applyQuaternion(this.held.turn).add(axis.set(x, y + HARNESS, z));
  }
}

/** Knee and ankle of a leg: its two directions from the hip, for the lengths of this figure. */
export function bendLeg(foot: THREE.Vector3, knee: THREE.Vector3, thigh: number, calf: number, out: [THREE.Vector3, THREE.Vector3]): void {
  const long = clamp(foot.length() * (thigh + calf), Math.abs(thigh - calf) + 0.01, (thigh + calf) * 0.999);
  const [up, low] = out;
  low.copy(foot).normalize();
  const cos = clamp((thigh ** 2 + long ** 2 - calf ** 2) / (2 * thigh * long), -1, 1);
  up.copy(knee).addScaledVector(low, -knee.dot(low)).normalize().multiplyScalar(Math.sqrt(1 - cos * cos)).addScaledVector(low, cos);
  low.multiplyScalar(long).addScaledVector(up, -thigh).normalize();
}

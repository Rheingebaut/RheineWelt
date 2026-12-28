// The amphibious car afloat, from ruhrside.com (see ../README.md): how its propellers push it, how the water holds it, how
// it lies and sways. Plain numbers, no drawing and no physics engine.
import { clamp, mix, near, type Drive } from './hulls';

/** Their amphibious car in the water. */
export const AMPHIBIE: Drive = { top: 11.5, back: 2.6, acc: 3.4, turn: 1.05, grip: 1.5, plane: 0.08, engine: 'outboard' };

const DRAG = 0.07;
const OVER = 0.16;
/** The pulled brake lever in the water, against `acc`. */
const HOLD = 1.5;
/** What a turn leaves of the speed that went into the drift. */
const KEEPS = 0.6;
const LIFT = 0.06;
/** Radians per second its propellers turn at full power. */
export const PROP = 46;

export interface Way {
  /** m/s through the water: ahead, and to the left. */
  ahead: number;
  left: number;
  /** 0 … 1: how hard the propellers work. */
  power: number;
}

/**
 * One step. `wet`: 0 = on its wheels … 1 = it swims; `engine`: share of the engine's power that is left.
 * Changes `way` and gives back the radians per second it wants to turn with, to the left.
 */
export function push(way: Way, T: Drive, k: { throttle: number; steer: number; handbrake: boolean }, wet: number, engine: number, dt: number): number {
  const c = clamp(k.throttle, -1, 1);
  let { ahead: n, left: r } = way;
  const f = n < 0 ? T.back : T.top;
  const p = ((n < 0 ? T.acc * 0.7 : T.acc) - DRAG * f) / f ** 2;
  way.power += ((k.handbrake ? 0.3 : Math.abs(c)) * engine - way.power) * near(3, dt);
  if (k.handbrake) n -= clamp(n, -T.acc * HOLD * dt * wet, T.acc * HOLD * dt * wet);
  else n += (c < 0 ? T.acc * 0.7 : T.acc) * c * wet * engine * dt;
  const over = Math.max(0, Math.abs(n) - T.top);
  n -= (p * n * Math.abs(n) + DRAG * n + OVER * over * Math.sign(n)) * dt * wet;
  const all = n * n + r * r;
  r *= Math.exp(-(k.handbrake ? T.grip * 1.5 : T.grip) * dt * wet);
  if (!k.handbrake) n += Math.sign(n) * KEEPS * (Math.sqrt(all) - Math.sqrt(n * n + r * r));
  way.ahead = n;
  way.left = r;
  const share = Math.abs(n) / f;
  // theirs turns on the spot as well (0.4 at rest); here a rudder needs way on or the propellers' stream
  const bite = Math.max(clamp(share * 3, 0, 1), Math.abs(c) * 0.75, 0.4 * clamp(n * n, 0, 1)) / (1 + share * 0.35);
  return clamp(k.steer, -1, 1) * T.turn * bite * (n < -0.3 && c <= 0 ? -1 : 1);
}

/** Undamped frequency (1/s) and damping of its springs, on the road and afloat. */
const ROAD = { y: [13, 0.42], pitch: [10, 0.36], roll: [10.5, 0.36] } as const;
const WATER = { y: [3.3, 0.3], pitch: [2.9, 0.26], roll: [3.1, 0.24] } as const;
type Axis = keyof typeof WATER;

/** How it lies: metres up, radians nose down, radians left side up. */
export class Sway {
  y = 0;
  pitch = 0;
  roll = 0;
  private rate = { y: 0, pitch: 0, roll: 0 };
  private t = 0;

  /** `ahead` m/s, `ax` m/s² ahead, `omega` radians per second to the left. */
  step(T: Drive, wet: number, ahead: number, ax: number, omega: number, dt: number): void {
    const t = (this.t += dt);
    const i = clamp(Math.abs(ahead) / T.top, 0, 1.3);
    const goal = {
      y: wet * (LIFT * i * i + (Math.sin(t * 0.95) + 0.6 * Math.sin(t * 1.5)) * 0.016),
      pitch: -wet * (T.plane * (i * i * 0.6 + clamp(ax / T.acc, -1, 1.2) * 0.6) + Math.sin(t * 1.2) * 0.008),
      roll: wet * (-clamp(omega * ahead, -9, 9) * 0.017 + Math.sin(t * 1.4 + 1) * 0.013),
    };
    const soft = clamp((wet - 0.1) / 0.8, 0, 1);
    for (const k of ['y', 'pitch', 'roll'] as Axis[]) {
      const [w, z] = [mix(ROAD[k][0], WATER[k][0], soft), mix(ROAD[k][1], WATER[k][1], soft)];
      this.rate[k] += (w * w * (goal[k] - this[k]) - 2 * z * w * this.rate[k]) * dt;
      this[k] += this.rate[k] * dt;
    }
  }

  /** It runs into the water with `v` m/s: the nose digs in and comes up again. */
  ploughs(v: number): void {
    this.rate.pitch += clamp(v * 0.028, 0, 0.42);
    this.rate.y -= clamp(v * 0.07, 0, 1.1);
  }

  rest(): void {
    this.y = this.pitch = this.roll = 0;
    this.rate = { y: 0, pitch: 0, roll: 0 };
  }
}

/** On the way out the wheels bite and it loses up to this share of its speed. */
export const ashore = (speed: number): number => 1 - 0.22 * clamp((speed - 3) / 9, 0, 1);

/** Splashes of a car that drives in fast: after so many seconds, metres ahead of its middle, share of its speed. */
export const ENTRY = [[0.12, 0.9, 0.5], [0.3, -0.1, 0.34]] as const;
export const ENTRY_FROM = 5;
export const ENTRY_MOST = 9;
/** Metres to the left and right of its middle. */
export const ENTRY_SIDE = 1.05;

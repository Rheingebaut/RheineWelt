// The jet's own numbers, taken over with its shape (see ../README.md): where its lamps and its nozzle are and how its
// surfaces, gear and doors swing. In this game's frame: facing -z, x to the right, y = 0 under the tyres. The shape itself is
// public/vendor/ruhrside/jet/jet.glb; each moving part there carries its pivot, axis and full swing.

export const AIRFRAME = {
  /** Half the span, and length from nose to nozzle, metres. */
  span: 4.65,
  length: 14.1,
  /** Under the two main wheels: metres to the side and behind the middle; the nose wheel ahead of it. */
  main: { x: 1.2, z: 1 },
  nose: { z: -3.7 },
  /** The pilot's eyes. */
  eye: [0, 2.7, -3.13],
  nozzle: { at: [0, 1.84, 6.55], r: 0.5 },
} as const;

export type Lamp = 'red' | 'green' | 'strobe' | 'beacon' | 'landing' | 'tail';

export const LAMPS: readonly (readonly [x: number, y: number, z: number, kind: Lamp])[] = [
  [-4.63, 1.64, 3.1, 'red'],
  [-4.63, 1.64, 3.2, 'strobe'],
  [4.63, 1.64, 3.1, 'green'],
  [4.63, 1.64, 3.2, 'strobe'],
  [0, 2.95, -0.3, 'beacon'],
  [0, 0.86, -3.83, 'landing'],
  [-1.5, 4.12, 5.9, 'tail'],
];

/** What the pilot and the machine do, each −1..1 or 0..1: nose up, roll to the left, nose to the right, flaps out, gear up. */
export interface Controls {
  pitch: number;
  roll: number;
  yaw: number;
  flaps: number;
  folded: number;
}

/** The control that moves a part of that name. */
export const MOVED_BY: Readonly<Record<string, keyof Controls>> = { elevator: 'pitch', aileron: 'roll', fin: 'yaw', flap: 'flaps', leg: 'folded', door: 'folded' };

/** Blinking of the lamps, `t` in seconds: on or off. */
export function lit(kind: Lamp, t: number): boolean {
  const o = (t / 1.25) % 1;
  if (kind === 'strobe') return (o > 0.55 && o < 0.6) || (o > 0.68 && o < 0.73);
  if (kind === 'beacon') return Math.abs(o - 0.12) < 0.12;
  return true;
}

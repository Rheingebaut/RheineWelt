// A horse in code: its shape as a list of lumps (sculpt.ts draws the skin), its joints, and how it walks. It looks towards
// −z, stands on y = 0 and is 1.6 m high at the withers. Without three.js, so that a test can walk it.
import type { Lump, P3, Sculpture } from '../shared/sculpt';

export type Coat = 'white' | 'bay' | 'black';
export type Tack = 'saddle' | 'harness' | 'bare';

const COATS: Record<Coat, Record<string, string>> = {
  white: { coat: '#c9c4b8', legs: '#a39d92', mane: '#dedad0', nose: '#77706c', hoof: '#6a6058' },
  bay: { coat: '#6b3a1e', legs: '#1d1715', mane: '#17120f', nose: '#2a1d17', hoof: '#2b2521' },
  black: { coat: '#211d1c', legs: '#171413', mane: '#110f0e', nose: '#2c2725', hoof: '#26211e' },
};

/** Where each joint sits in the standing horse: y, z (x is the middle, or ±0.15 for the legs). */
export const REST = {
  neck: [1.33, -0.55], head: [1.95, -1.03], tail: [1.42, 0.92],
  elbow: [1.06, -0.5], knee: [0.54, -0.52], pastern: [0.17, -0.52],
  hip: [1.2, 0.6], stifle: [0.88, 0.47], hock: [0.55, 0.77], ankle: [0.17, 0.72],
} as const;
const SIDE = 0.15;
/** Softer joints than this, metres, tear small holes into the skin: sculpt.ts looks no further for what melts in (tests/unit/feasts/horse.test.ts). */
const SOFTEST = 0.1;
/** Where somebody sits, his hips. */
export const SADDLE: P3 = [0, 1.71, -0.08];

export function horseSculpture(coat: Coat, tack: Tack): Sculpture {
  const ball = (at: P3, r: number[], paint: string, more: Partial<Lump> = {}): Lump => ({ as: 'ball', at, r, paint, ...more });
  const limb = (a: P3, b: P3, r: number[], paint: string, more: Partial<Lump> = {}): Lump => ({ as: 'limb', a, b, r, paint, ...more });
  const two = { twice: true } as const;
  const lumps: Lump[] = [
    limb([0, 1.2, -0.36], [0, 1.18, 0.42], [0.285, 0.29], 'coat'),
    ball([0, 1.19, -0.46], [0.235, 0.31, 0.32], 'coat', { soft: 0.14 }),
    ball([0.09, 1.3, 0.6], [0.2, 0.28, 0.35], 'coat', { ...two, soft: 0.14 }),
    ball([0, 1.45, -0.3], [0.09, 0.15, 0.3], 'coat', { soft: 0.16 }),
    // neck and head
    limb([0, 1.3, -0.56], [0, 1.84, -0.96], [0.2, 0.105], 'coat', { soft: 0.18 }),
    limb([0, 1.2, -0.62], [0, 1.66, -0.95], [0.16, 0.085], 'coat', { soft: 0.16 }),
    limb([0, 1.94, -1.05], [0, 1.68, -1.4], [0.105, 0.066], 'coat', { soft: 0.08 }),
    ball([0.035, 1.84, -1.09], [0.065, 0.125, 0.12], 'coat', { ...two, soft: 0.06 }),
    ball([0, 1.65, -1.43], [0.064, 0.07, 0.075], 'nose', { soft: 0.07 }),
    ball([0.05, 1.945, -1.15], [0.03, 0.022, 0.035], 'coat', { ...two, soft: 0.05 }),
    limb([0.05, 2.03, -1.01], [0.062, 2.17, -1.02], [0.034, 0.008], 'coat', { ...two, soft: 0.02 }),
    ball([0.089, 1.918, -1.155], [0.017, 0.02, 0.024], 'eye', { ...two, soft: 0.005 }),
    ball([0.045, 1.655, -1.475], [0.018, 0.022, 0.02], 'eye', { ...two, how: 'dye' }),
    // forelegs
    limb([SIDE, 1.14, -0.47], [SIDE, 0.56, -0.52], [0.125, 0.056], 'coat', { ...two, soft: 0.1 }),
    ball([SIDE, 0.54, -0.525], [0.056, 0.07, 0.06], 'legs', { ...two, soft: 0.04 }),
    limb([SIDE, 0.52, -0.52], [SIDE, 0.2, -0.52], [0.043, 0.036], 'legs', { ...two, soft: 0.03 }),
    ball([SIDE, 0.175, -0.515], [0.046, 0.052, 0.054], 'legs', { ...two, soft: 0.03 }),
    limb([SIDE, 0.16, -0.525], [SIDE, 0.09, -0.57], [0.04, 0.045], 'legs', { ...two, soft: 0.02 }),
    limb([SIDE, 0.075, -0.575], [SIDE, 0.055, -0.59], [0.05, 0.06], 'hoof', { ...two, soft: 0.01 }),
    // hind legs
    limb([SIDE, 1.2, 0.62], [SIDE, 0.88, 0.5], [0.21, 0.13], 'coat', { ...two, soft: 0.12 }),
    limb([SIDE, 0.92, 0.5], [SIDE, 0.57, 0.75], [0.125, 0.056], 'coat', { ...two, soft: 0.08 }),
    ball([SIDE, 0.56, 0.775], [0.05, 0.075, 0.065], 'legs', { ...two, soft: 0.04 }),
    limb([SIDE, 0.54, 0.77], [SIDE, 0.2, 0.73], [0.048, 0.038], 'legs', { ...two, soft: 0.03 }),
    ball([SIDE, 0.175, 0.73], [0.047, 0.052, 0.055], 'legs', { ...two, soft: 0.03 }),
    limb([SIDE, 0.16, 0.72], [SIDE, 0.09, 0.675], [0.041, 0.046], 'legs', { ...two, soft: 0.02 }),
    limb([SIDE, 0.075, 0.67], [SIDE, 0.055, 0.655], [0.05, 0.06], 'hoof', { ...two, soft: 0.01 }),
    // tail
    limb([0, 1.42, 0.9], [0, 1.24, 1.06], [0.05, 0.07], 'mane', { soft: 0.05 }),
    limb([0, 1.24, 1.06], [0, 0.72, 1.08], [0.075, 0.06], 'mane', { soft: 0.04 }),
    limb([0.02, 0.74, 1.08], [-0.01, 0.5, 1.05], [0.058, 0.014], 'mane', { soft: 0.04 }),
  ];
  // the mane falls to the right side of the neck, in strands
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const [y, z] = [1.55 + 0.47 * t, -0.42 - 0.57 * t];
    lumps.push(limb([0.02, y, z], [0.1 + 0.05 * (1 - t), y - 0.24 + 0.03 * Math.sin(i * 2.7), z - 0.05], [0.042, 0.012], 'mane', { soft: 0.02 }));
  }
  lumps.push(limb([0, 2.05, -1.03], [0.01, 1.92, -1.17], [0.032, 0.014], 'mane', { soft: 0.02 }));
  const strap = (at: P3, r: number[], turn: P3, paint = 'strap'): Lump => ({ as: 'ring', at, r, turn, paint, soft: 0.006 });
  if (tack === 'saddle') {
    lumps.push({ as: 'box', at: [0, 1.48, -0.02], r: [0.34, 0.07, 0.5], round: 0.035, paint: 'leather', soft: 0.05 });
    lumps.push(ball([0, 1.55, -0.24], [0.1, 0.07, 0.05], 'leather', { soft: 0.05 }), ball([0, 1.55, 0.2], [0.15, 0.075, 0.06], 'leather', { soft: 0.05 }));
  }
  if (tack === 'harness') {
    lumps.push({ as: 'ring', at: [0, 1.3, -0.56], r: [0.225, 0.042], turn: [58, 0, 0], paint: 'strap', soft: 0.01 });
    lumps.push(strap([0, 1.2, -0.12], [0.292, 0.018], [90, 0, 0]));
    lumps.push(limb([0.28, 1.17, -0.5], [0.285, 1.08, 0.75], [0.017, 0.017], 'strap', { ...two, soft: 0.004 }));
    lumps.push({ as: 'ring', at: [0, 1.17, 0.5], r: [0.31, 0.016], turn: [78, 0, 0], paint: 'strap', soft: 0.004 });
    lumps.push(limb([0, 2.08, -1.03], [0, 2.3, -1.03], [0.012, 0.03], 'plume', { soft: 0.01 }), ball([0, 2.33, -1.02], [0.045, 0.075, 0.05], 'plume', { soft: 0.02 }));
  }
  return { palette: { ...COATS[coat], eye: '#120e0c', strap: tack === 'harness' ? '#16130f' : '#3a2214', leather: '#4a2c18', plume: '#f0ede2' }, lumps: lumps.map((l) => ((l.soft ?? 0) > SOFTEST ? { ...l, soft: SOFTEST } : l)) };
}

/** Joints in the order of the table that `walkPose` fills. */
export const JOINTS = ['body', 'neck', 'head', 'tail', 'FL1', 'FL2', 'FL3', 'FR1', 'FR2', 'FR3', 'HL1', 'HL2', 'HL3', 'HL4', 'HR1', 'HR2', 'HR3', 'HR4'] as const;
const FORE = [REST.elbow, REST.knee, REST.pastern] as const;
const HIND = [REST.hip, REST.stifle, REST.hock, REST.ankle] as const;
/** y, z of every joint at rest. */
export const PIVOTS: readonly (readonly [number, number])[] = [[1.2, 0], REST.neck, REST.head, REST.tail, ...FORE, ...FORE, ...HIND, ...HIND];

/** The bones as lines with a thickness, for binding the skin: joint, from, to, radius. */
const BONES: readonly (readonly [number, P3, P3, number])[] = [
  [0, [0, 1.22, -0.45], [0, 1.24, 0.62], 0.3], [1, [0, 1.38, -0.62], [0, 1.82, -0.95], 0.14], [2, [0, 1.96, -1.06], [0, 1.66, -1.42], 0.09], [3, [0, 1.36, 0.98], [0, 0.6, 1.08], 0.07],
  ...[-1, 1].flatMap((k, i) => {
    const x = k * SIDE;
    const [f, h] = [4 + 3 * i, 10 + 4 * i];
    const line = (j: number, a: readonly [number, number], b: readonly [number, number], r: number): readonly [number, P3, P3, number] => [j, [x, a[0], a[1]], [x, b[0], b[1]], r];
    return [line(f, [0.98, -0.5], FORE[1], 0.08), line(f + 1, FORE[1], FORE[2], 0.045), line(f + 2, FORE[2], [0.05, -0.59], 0.05), line(h, [1.12, 0.58], HIND[1], 0.15), line(h + 1, HIND[1], HIND[2], 0.085), line(h + 2, HIND[2], HIND[3], 0.05), line(h + 3, HIND[3], [0.05, 0.66], 0.05)];
  }),
];

/** The four joints that move a point of the skin, and their shares. */
export function weightsAt(x: number, y: number, z: number): { joints: number[]; shares: number[] } {
  const list = BONES.map(([j, a, b, r]) => {
    // the legs of one side never pull at the other
    if (j >= 4 && a[0] * x < 0 && Math.abs(x) > 0.02) return { j, d: 9 };
    const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * v[0]! + (y - a[1]) * v[1]! + (z - a[2]) * v[2]!) / (v[0]! ** 2 + v[1]! ** 2 + v[2]! ** 2)));
    return { j, d: Math.max(0, Math.hypot(x - a[0] - v[0]! * t, y - a[1] - v[1]! * t, z - a[2] - v[2]! * t) - r) };
  }).sort((p, q) => p.d - q.d).slice(0, 4);
  const w = list.map(({ d }) => Math.exp(-(d - list[0]!.d) / 0.035));
  const sum = w.reduce((s, v) => s + v, 0);
  return { joints: list.map(({ j }) => j), shares: w.map((v) => v / sum) };
}

/** Metres one round of the four feet covers, and the share of it a hoof is on the ground. */
export const STRIDE = 1.3;
const GROUND = 0.64;
/** When each foot begins to carry: left hind, left fore, right hind, right fore. */
const BEAT = { FL: 0.25, FR: 0.75, HL: 0, HR: 0.5 } as const;

const angle = (y: number, z: number): number => Math.atan2(z, y);
const between = (a: readonly number[], b: readonly number[]): [number, number] => [b[0]! - a[0]!, b[1]! - a[1]!];

export interface Pose {
  /** Per joint: y, z of its pivot and the turn about x. */
  list: Float32Array;
}
export const newPose = (): Pose => ({ list: new Float32Array(JOINTS.length * 3) });

/** Two bones from `from` so that their end lies at `to`; the middle bends towards `bend` (−1 = forwards). */
function reach(from: readonly [number, number], to: readonly [number, number], l1: number, l2: number, bend: number): [[number, number], [number, number]] {
  let [dy, dz] = between(from, to);
  const far = Math.hypot(dy, dz);
  const d = Math.min(far, (l1 + l2) * 0.9995);
  [dy, dz] = [dy / far, dz / far];
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  // across: a quarter turn from "down" to "back"
  return [[from[0] + dy * along + dz * off, from[1] + dz * along - dy * off], [from[0] + dy * d, from[1] + dz * d]];
}

/**
 * The horse at `phase` (rounds of its four feet; it grows with the way: metres / STRIDE). `go` 0 = stands, 1 = walks;
 * `t` seconds, for tail, breath and ears.
 */
export function walkPose(out: Pose, phase: number, go: number, t: number): void {
  const { list } = out;
  const set = (j: number, y: number, z: number, turn: number): void => void list.set([y, z, Math.atan2(Math.sin(turn), Math.cos(turn))], j * 3);
  const round = 2 * Math.PI;
  const sway = Math.sin(phase * 2 * round);
  const lift = 0.018 * go * sway;
  set(0, 1.2 + lift, 0, 0.012 * go * Math.sin(phase * 2 * round + 1));
  // head and neck nod twice a round
  const nod = go * 0.055 * Math.sin(phase * 2 * round + 0.6) + (1 - go) * 0.03 * Math.sin(t * 0.7);
  const [ny, nz] = REST.neck;
  set(1, ny + lift, nz, nod);
  const [hy, hz] = between(REST.neck, REST.head);
  set(2, ny + lift + hy * Math.cos(nod) - hz * Math.sin(nod), nz + hy * Math.sin(nod) + hz * Math.cos(nod), -nod * 0.6 + (1 - go) * 0.04 * Math.sin(t * 0.43 + 1));
  set(3, REST.tail[0] + lift, REST.tail[1], 0.07 * Math.sin(t * 1.3) + 0.05 * go * sway);

  const foot = (beat: number): { z: number; y: number; pitch: number } => {
    const u = (((phase - beat) % 1) + 1) % 1;
    const half = (STRIDE * GROUND) / 2;
    if (u < GROUND) {
      const s = u / GROUND;
      // the heel comes up at the end of the step
      return { z: (2 * s - 1) * half * go, y: 0, pitch: go * 0.75 * Math.max(0, s - 0.72) };
    }
    const s = (u - GROUND) / (1 - GROUND);
    const e = s * s * (3 - 2 * s);
    return { z: (1 - 2 * e) * half * go, y: 0.09 * go * Math.sin(Math.PI * s) ** 0.8, pitch: go * (0.21 + 0.55 * Math.sin(Math.PI * Math.min(1, s * 1.25)) * (1 - s) - 0.21 * s) };
  };
  for (const [k, j] of [['FL', 4], ['FR', 7]] as const) {
    const f = foot(BEAT[k]);
    const [e, n, p] = FORE;
    // the shoulder blade glides along with the leg
    const top: [number, number] = [e[0] + lift, e[1] + f.z * 0.2];
    const goal: [number, number] = [p[0] + f.y + 0.1 * f.pitch, p[1] + f.z];
    const [mid, end] = reach(top, goal, Math.hypot(...between(e, n)), Math.hypot(...between(n, p)), -1);
    set(j, ...top, angle(...between(top, mid)) - angle(...between(e, n)));
    set(j + 1, ...mid, angle(...between(mid, end)) - angle(...between(n, p)));
    set(j + 2, ...end, f.pitch);
  }
  for (const [k, j] of [['HL', 10], ['HR', 14]] as const) {
    const f = foot(BEAT[k]);
    const [h, s, o, p] = HIND;
    const top: [number, number] = [h[0] + lift, h[1]];
    const thigh = f.z * 0.55 - f.y * 0.8;
    const [ty, tz] = between(h, s);
    const knee: [number, number] = [top[0] + ty * Math.cos(-thigh) - tz * Math.sin(-thigh), top[1] + ty * Math.sin(-thigh) + tz * Math.cos(-thigh)];
    const goal: [number, number] = [p[0] + f.y + 0.1 * f.pitch, p[1] + f.z];
    const [mid, end] = reach(knee, goal, Math.hypot(...between(s, o)), Math.hypot(...between(o, p)), 1);
    set(j, ...top, -thigh);
    set(j + 1, ...knee, angle(...between(knee, mid)) - angle(...between(s, o)));
    set(j + 2, ...mid, angle(...between(mid, end)) - angle(...between(o, p)));
    set(j + 3, ...end, f.pitch);
  }
}

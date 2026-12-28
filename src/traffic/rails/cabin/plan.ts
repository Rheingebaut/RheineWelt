// The driver's cabs by numbers: how each front body is shaped from inside, where its glass is, where he sits and what is on
// his desk. The openings are those of the bodies outside (src/traffic/stock/). Which cab looked how, and what is only
// concluded: regions/de-0211-duesseldorf/docs/trains-2005.md, "The driver's cabs". Pure numbers.
import { LENGTH, type PartId } from '../../stock/parts';

/** x0, x1, y0, y1 of an opening. */
export type Hole = readonly [number, number, number, number];

export interface CabPlan {
  desk: 'engine' | 'light' | 'low' | 'new' | 'old';
  /** From the front to behind the driver's window: z, half width outside, and metres it leans back for a metre above `waist`. */
  nose: readonly (readonly [z: number, half: number, lean: number])[];
  waist: number;
  /** Panes of the windscreen. */
  glass: readonly Hole[];
  /** Windows on both sides: from z to z, and their heights. */
  side: { at: readonly (readonly [number, number])[]; y0: number; y1: number };
  floor: number;
  ceiling: number;
  /** The wall behind him, and the openings in it: the window of the door, and one beside it. */
  back: number;
  holes: readonly Hole[];
  /** His eyes, and the middle of his desk. */
  eye: readonly [number, number, number];
  /** Radians he looks down when he sits down: the desk is in the picture. */
  down: number;
  /** The housing of the sign for line and destination over the glass. */
  sign: { y0: number; y1: number; half: number; cloth: boolean };
}

/** Metres at the front of a body that belong to the driver. */
export const CAB: Partial<Record<PartId, number>> = { control: 3, low_head: 1.9, new_head: 1.9, old_front: 1.9, u_front: 1.9, u_rear: 1.9, loco: 2.35, bus: 2.6, bus_front: 2.6 };
const back = (id: PartId): number => -LENGTH[id] / 2 + CAB[id]!;

export const CABS: Partial<Record<PartId, CabPlan>> = {
  u_front: {
    desk: 'light', waist: 1.3,
    nose: [[-6.75, 1.16, 0.075], [-6.61, 1.206, 0.07], [-6.33, 1.232, 0.055], [-5.43, 1.305, 0.01], [-5.18, 1.325, 0]],
    glass: [[-1.05, 1.05, 1.9, 2.74]], side: { at: [[-6.33, -5.43]], y0: 1.9, y1: 2.76 },
    floor: 1, ceiling: 3.1, back: back('u_front'), holes: [[-0.3, 0.3, 1.95, 2.75], [0.55, 1.1, 1.95, 2.75]],
    eye: [-0.42, 2.36, -5.62], down: 0.33, sign: { y0: 2.76, y1: 3.05, half: 1, cloth: true },
  },
  low_head: {
    desk: 'low', waist: 1.2,
    nose: [[-3.83, 1.032, 0.13], [-3.65, 1.164, 0.091], [-3.38, 1.2, 0.039], [-2.4, 1.2, 0]],
    glass: [[-0.98, 0.98, 1.26, 2.6]], side: { at: [[-3.28, -2.43]], y0: 1.32, y1: 2.55 },
    floor: 0.5, ceiling: 2.98, back: back('low_head'), holes: [[-0.34, 0.34, 1.25, 2.3], [0.5, 1.05, 1.25, 2.3]],
    eye: [0, 1.88, -2.7], down: 0.41, sign: { y0: 2.62, y1: 2.94, half: 0.86, cloth: false },
  },
  new_head: {
    desk: 'new', waist: 1.2,
    nose: [[-3.78, 0.936, 0.2], [-3.58, 1.104, 0.16], [-3.18, 1.2, 0.06], [-2.24, 1.2, 0]],
    glass: [[-0.88, 0.88, 1.26, 2.6]], side: { at: [[-3.08, -2.23]], y0: 1.32, y1: 2.55 },
    floor: 0.5, ceiling: 2.98, back: back('new_head'), holes: [[-0.34, 0.34, 1.2, 2.3], [0.5, 1.05, 1.2, 2.3]],
    eye: [0, 1.88, -2.62], down: 0.39, sign: { y0: 2.62, y1: 2.94, half: 0.76, cloth: false },
  },
  old_front: {
    desk: 'old', waist: 1.7,
    nose: [[-4.8, 0.702, 0.16], [-4.68, 0.913, 0.14], [-4.45, 1.076, 0.1], [-4, 1.17, 0.03], [-3.4, 1.17, 0]],
    glass: [[-0.68, -0.025, 1.78, 2.5], [0.025, 0.68, 1.78, 2.5]], side: { at: [[-4.77, -4.32], [-3.9, -2.93]], y0: 1.78, y1: 2.5 },
    floor: 0.86, ceiling: 2.8, back: back('old_front'), holes: [[-0.28, 0.28, 1.7, 2.45]],
    eye: [-0.12, 2.12, -3.62], down: 0.22, sign: { y0: 2.55, y1: 2.78, half: 0.5, cloth: true },
  },
  control: {
    desk: 'engine', waist: 1.72,
    nose: [[-12.33, 1.29, 0.33], [-12.11, 1.4, 0.29], [-11.73, 1.435, 0.17], [-11.28, 1.435, 0]],
    glass: [[-1.12, -0.075, 2.065, 2.855], [0.075, 1.12, 2.065, 2.855]], side: { at: [[-11.2, -10.56]], y0: 1.92, y1: 2.84 },
    floor: 1.06, ceiling: 3.18, back: back('control'), holes: [[-0.3, 0.3, 1.95, 2.8]],
    eye: [0.6, 2.47, -10.98], down: 0.19, sign: { y0: 3, y1: 3.17, half: 0.64, cloth: false },
  },
  loco: {
    desk: 'engine', waist: 2.35,
    nose: [[-7.67, 1.36, 0.14], [-7.51, 1.45, 0.12], [-7.12, 1.48, 0], [-6.2, 1.48, 0]],
    glass: [[-1.165, -0.06, 2.465, 3.115], [0.06, 1.165, 2.465, 3.115]], side: { at: [[-6.77, -6.27]], y0: 2.5, y1: 3.08 },
    floor: 1.42, ceiling: 3.5, back: back('loco'), holes: [],
    eye: [0.6, 2.84, -6.38], down: 0.19, sign: { y0: 3.2, y1: 3.36, half: 0.4, cloth: false },
  },
};

const T = 0.05;
/** Half width inside, and how far the wall leans, at a place. */
export function noseAt(p: CabPlan, z: number): { half: number; lean: number } {
  const { nose } = p;
  const k = nose.findIndex((n) => n[0] >= z);
  if (k <= 0) {
    const n = k ? nose.at(-1)! : nose[0]!;
    return { half: n[1] - T, lean: n[2] };
  }
  const [a, b] = [nose[k - 1]!, nose[k]!];
  const f = (z - a[0]) / (b[0] - a[0]);
  return { half: a[1] + (b[1] - a[1]) * f - T, lean: a[2] + (b[2] - a[2]) * f };
}
/** A point of the glass at the front, a little inside. */
export const onFront = (p: CabPlan, x: number, y: number, off = 0.03): [number, number, number] => [x, y, p.nose[0]![0] + off + p.nose[0]![2] * Math.max(0, y - p.waist)];

// What a train's sound follows, worked out from its track and its bodies: where its axles and motors are, how tight the curve is,
// where the rail has joints, how loud it arrives and through what. No audio in here, so that it can be tested alone.
import { LENGTH, type PartId } from '../../stock/parts';
import type { RailPath } from '../path';

/** Axles of a body, metres before and behind its middle; `motor`: those its motors turn. A joint of a tram rests on a bogie of one of the two bodies. */
const WHEELS: Partial<Record<PartId, { at: readonly number[]; motor?: readonly number[] }>> = {
  low_head: { at: [-1.6, 0.2], motor: [-0.7] }, low_long: { at: [-0.9, 0.9], motor: [0] }, low_tail: { at: [-1.6, 0.2], motor: [-0.7] },
  new_head: { at: [-1.6, 0.2], motor: [-0.7] }, new_long: { at: [-0.9, 0.9] },
  old_front: { at: [-2.4, -0.6, 3.9], motor: [-1.5] }, old_middle: { at: [-2.4, 2.4] }, old_rear: { at: [-2.4, -0.6, 3.9], motor: [-1.5] },
  // the bogie at the joint has no motor
  u_front: { at: [-4.05, -1.95, 5.95], motor: [-3] }, u_rear: { at: [-4.05, -1.95, 5.95], motor: [-3] },
  loco: { at: [-5.9, -2.6, 2.6, 5.9], motor: [-4.25, 4.25] }, coach: { at: [-10, -7.5, 7.5, 10] }, control: { at: [-10, -7.5, 7.5, 10] },
};

/** Metres behind the front end: all axles, and the middles of the bogies with motors. */
export function wheelsOf(bodies: readonly { id: PartId; back?: boolean }[]): { axles: number[]; motors: number[] } {
  const [axles, motors]: [number[], number[]] = [[], []];
  let front = 0;
  for (const b of bodies) {
    const mid = front + LENGTH[b.id] / 2;
    const w = WHEELS[b.id];
    const turned = b.back ? -1 : 1;
    axles.push(...(w?.at ?? []).map((d) => mid + d * turned));
    motors.push(...(w?.motor ?? []).map((d) => mid + d * turned));
    front += LENGTH[b.id];
  }
  return { axles: axles.sort((a, b) => a - b), motors: motors.sort((a, b) => a - b) };
}

/** Half the length over which a bend is looked at, metres: single corners of the line's points are none. */
const OVER = 7;
/** 1 / radius of the track at `s`, 1/m. */
export function curveAt(path: RailPath, s: number, half = OVER): number {
  if (s < half || s > path.length - half) return 0;
  const [a, b, c] = [path.spot(s - half), path.spot(s), path.spot(s + half)];
  const turn = Math.atan2((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z));
  return Number.isFinite(turn) ? Math.abs(turn) / half : 0;
}

/** Two joints nearer to each other than this sound as one, metres. */
const APART = 1.5;
/** Joints of a track: at its signals, and where another track joins or crosses it. */
export function jointsOf(path: RailPath, signals: readonly { s: number }[], shared: readonly { from: number; to: number }[]): number[] {
  const all = [...signals.map((q) => q.s), ...shared.flatMap((q) => [q.from + 3, q.to - 3])].filter((s) => s > 0 && s < path.length).sort((a, b) => a - b);
  return all.filter((s, i) => !i || s - all[i - 1]! > APART);
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How its motors and its brakes work, from the change of speed. `most` = m/s² its motors do at best. */
export function workOf(v: number, a: number, most: number): { pull: number; rub: number } {
  if (v < 0.05 && a <= 0) return { pull: 0, rub: 0.6 };
  if (a >= -0.05) return { pull: Math.min(1, a / most + (a > 0.03 ? 0.12 : 0.04)), rub: 0 };
  // the motors brake as long as it is fast enough; below that, and where they are not enough, something rubs
  const motors = clamp01((v - 1.2) / 2);
  const need = -a / most;
  return { pull: -Math.min(1, need) * motors, rub: clamp01(need * (1 - motors) + Math.max(0, need - 1.15)) };
}

/** 0 in the open, 1 where the train is below the ground. */
export const below = (path: RailPath, s: number): boolean => !!path.line.under && s > path.line.under[0]! && s < path.line.under[1]!;

/** Between its walls a platform is a hall: metres before and behind the train that stands there. */
export function hallAt(marks: readonly { s: number }[], length: number, s: number): number {
  let near = 0;
  for (const m of marks) near = Math.max(near, clamp01((m.s + 25 - s) / 20) * clamp01((s - (m.s - length - 25)) / 20));
  return near;
}

/** Metres at which a train can no longer be heard. */
export const REACH = { tram: 120, sbahn: 280 } as const;
/** How loud a train `d` metres away is beside one right here. */
export function railLevel(d: number, kind: keyof typeof REACH): number {
  const reach = REACH[kind];
  return d >= reach ? 0 : (7 / (7 + d)) * Math.min(1, (reach - d) / (0.4 * reach));
}

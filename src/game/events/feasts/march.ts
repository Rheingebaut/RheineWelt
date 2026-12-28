// Who walks where in a procession: ranks behind its head, each at so many metres back and to the side. Pure rules; the
// people are drawn by the crowd (shared/crowd).
import type { Reveller } from '../shared/crowd';
import type { Way } from './way';

export interface Marcher extends Omit<Reveller, 'x' | 'y' | 'z' | 'heading'> {
  /** Metres behind the head of the procession, and to the right of the middle. */
  back: number;
  side: number;
  /** What he does when it stands. */
  rest: Reveller['move'];
  /** Walks in step with everybody of the same name (a band). */
  step?: string;
}

/** Slower than this it stands, m/s. */
export const STANDS = 0.15;

/**
 * Places for everybody when the head is `s` metres along the way and goes `v` m/s. Writes into `out` (same order).
 * `stride` = metres one round of steps covers for a figure of size 1: the legs follow the way walked, at any speed.
 */
export function march(way: Way, list: readonly Marcher[], s: number, v: number, stride: (kind: string) => number, ground: (x: number, z: number) => number, out: Reveller[]): void {
  const walks = Math.abs(v) > STANDS;
  const steps = new Map<string, number>();
  list.forEach((m, i) => {
    const at = way.spot(s - m.back, m.side);
    const o = (out[i] ??= { kind: m.kind, costume: m.costume, move: m.move, size: m.size, star: m.star, chance: m.chance, x: 0, y: 0, z: 0, heading: 0 });
    o.x = at.x;
    o.z = at.z;
    o.y = ground(at.x, at.z);
    o.heading = at.heading;
    o.move = walks ? m.move : m.rest;
    if (!walks) {
      o.pace = 0.85 + 0.3 * ((m.chance * 7) % 1);
      o.chance = m.chance;
      return;
    }
    let long = stride(m.kind) * (m.size ?? 1);
    if (m.step) {
      if (!steps.has(m.step)) steps.set(m.step, long);
      long = steps.get(m.step)!;
    }
    o.pace = 0;
    o.chance = (((s / long + (m.step ? 0 : m.chance)) % 1) + 1) % 1;
  });
}

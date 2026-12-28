// The ground of the pitches: lawn, and gravel under the caravan. The measured ground wears an old picture from the air, with the pale
// roofs of caravans that stood elsewhere; this lies over it, bent as the ground is.
import { layer } from '../riverside/look';
import type { Paint, Shape, V } from '../riverside/shape';
import { DEEP, placed, WIDE, type Pitch, type Site } from './rules';

/** How far the lawn goes on past the pitch's own edge: to the back, to the left (−x), to the right. */
export interface Reach {
  back: number;
  left: number;
  right: number;
}
const FAR = 4.5;
const STEP = 0.1;
/** Half a lane and its edge. */
const LANE = 2;
/** Metres over the ground; each pitch a little otherwise, so that two that touch do not flicker. */
const LIFT = 0.015;

const LAWN: Paint = { layer: layer('lawn'), size: 3.1, colour: [0.98, 0.99, 0.92] };
const GRAVEL: Paint = { layer: layer('asphalt'), size: 2.6, colour: [1.25, 1.12, 0.92] };

function within(p: Pitch, x: number, z: number): boolean {
  const [dx, dz, s, c] = [x - p.x, z - p.z, Math.sin(p.heading), Math.cos(p.heading)];
  const w = s * dx + c * dz;
  return Math.abs(c * dx - s * dz) < WIDE / 2 && w > 0 && w < DEEP;
}
function toLanes(site: Site, x: number, z: number): number {
  let least = Infinity;
  for (const line of site.ways) for (let i = 1; i < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return least;
}

/** The lawn goes on to the neighbours' edge, `FAR` at most, and stays off the lanes. Two may lie on one another in the strip between them: they look the same. */
export function reachOf(site: Site, p: Pitch): Reach {
  const others = site.pitches.filter((q) => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 40);
  const free = (at: (e: number) => readonly (readonly [number, number])[]): number => {
    let e = 0;
    for (; e < FAR; e += STEP) {
      const edge = at(e + STEP).map(([u, w]) => placed(p, u, w));
      if (edge.some((q) => toLanes(site, q.x, q.z) < LANE || others.some((o) => within(o, q.x, q.z)))) break;
    }
    return e;
  };
  const deep = [0.3, DEEP / 2, DEEP - 0.3];
  const wide = [-WIDE / 2 + 0.3, 0, WIDE / 2 - 0.3];
  return { back: free((e) => wide.map((u) => [u, DEEP + e] as const)), left: free((e) => deep.map((w) => [-WIDE / 2 - e, w] as const)), right: free((e) => deep.map((w) => [WIDE / 2 + e, w] as const)) };
}

/** In the frame of the pitch; `ground` = height there over the pitch's own, so that it follows every dip. */
export function layTurf(m: Shape, p: Pitch, r: Reach, ground: (u: number, w: number) => number): void {
  const steps = (a: number, b: number, inner: readonly number[]): number[] => [a, ...inner.filter((v) => v > a + 0.05 && v < b - 0.05), b];
  const across = steps(-WIDE / 2 - r.left, WIDE / 2 + r.right, [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8]);
  // gravel lies from 7.1 to 9.7: porch steps and wheels
  const along = steps(0, DEEP + r.back, [1.6, 3.2, 4.8, 6, 7.1, 8.4, 9.7, 11.2, 12.9]);
  const up = LIFT + 0.01 * p.chance;
  const y = across.map((u) => along.map((w) => ground(u, w) + up));
  for (let i = 0; i + 1 < across.length; i++) for (let j = 0; j + 1 < along.length; j++) {
    const [u0, u1, w0, w1] = [across[i]!, across[i + 1]!, along[j]!, along[j + 1]!];
    const at = (a: 0 | 1, b: 0 | 1): V => [a ? u1 : u0, y[i + a]![j + b]!, b ? w1 : w0];
    const stones = w0 > 7 && w1 < 9.8 && u0 > -3.3 && u1 < 3.3;
    m.quad(at(0, 1), at(1, 1), at(1, 0), at(0, 0), stones ? GRAVEL : LAWN);
  }
}

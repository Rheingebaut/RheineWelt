// The plain steps and footbridges to platforms that have no way of their own (content/traffic/rails/access.json of the
// region, made by tools/traffic/access.py); switch `railNetwork`. In a file of its own: the platforms ask it too.
import data from '@region/content/traffic/rails/access.json';
import { isOn } from '../../core/switches';
import { inside, type Outline } from '../openings';
import type { Way } from './ways';

export const ACCESS = (data as unknown as { ways: Way[] }).ways;

/** Do such steps stand here? Then what stood on the platform makes room. */
export function underSteps(x: number, z: number): boolean {
  if (!isOn('railNetwork')) return false;
  return ACCESS.some((w) => Math.abs(w.x - x) < 80 && Math.abs(w.z - z) < 80 && w.parts.some((p) => {
    const ring = p.u ? Array.from({ length: p.ring.length / 2 }, (_, i) => [p.ring[i * 2]!, p.ring[i * 2 + 1]!]) as unknown as Outline : null;
    return ring !== null && [-0.7, 0, 0.7].some((dx) => [-0.7, 0, 0.7].some((dz) => inside(ring, x + dx, z + dz)));
  }));
}

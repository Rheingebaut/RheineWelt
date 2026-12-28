// The fountain's place, and what of the old one is not drawn. Pure.
import type { Carve } from '../passages';

type V = readonly [number, number, number];
/** Under the group, on the water. */
export const ORIGIN: V = [-6089.7, 34.15, -8231.6];
/** The figures on the two corner fountains: x, z, and which way they look (radians, 0 = south). */
export const CORNERS: readonly (readonly [number, number, number])[] = [[-6103.6, -8239.2, Math.PI / 4], [-6076, -8237.9, -Math.PI / 4]];

/** The old figures are not drawn. */
export function carves(): Carve[] {
  const [x, , z] = ORIGIN;
  return [
    { structure: 'boulevard triton', centre: [x, z + 0.75], along: [1, 0], half: [3.1, 4.6], y: [33.2, 41] },
    ...CORNERS.map(([cx, cz], i): Carve => ({ structure: `boulevard putti ${i}`, centre: [cx, cz], along: [1, 0], half: [1.9, 1.9], y: [39.02, 41.8] })),
  ];
}

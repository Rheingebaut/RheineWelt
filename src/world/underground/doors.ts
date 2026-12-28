// Where one walks into a house on the way down (the main railway station): what is open in its walls, and which panes go.
import type * as THREE from 'three';
import { isOn } from '../../core/switches';
import { cutGeometry, type Outline } from '../openings';
import type { Carve } from '../passages';
import { STATIONS, type Station } from './plan';

const boxOf = (s: Station, [x, z, ux, uz, a, b, y0, y1]: readonly number[]): Carve => ({ structure: s.name, centre: [x!, z!], along: [ux!, uz!], half: [a!, b!], y: [y0!, y1!] });
export const carvesOf = (): Carve[] => STATIONS.flatMap((s) => (s.carves ?? []).map((c) => boxOf(s, c)));

/** The glass of a model is not drawn through the passages (passages.ts): its panes are cut out of the front doors. `world`: from the mesh to the world. */
export function openPanes(g: THREE.BufferGeometry, world: THREE.Matrix4): void {
  if (!isOn('underground')) return;
  const back = world.clone().invert().elements;
  for (const s of STATIONS) {
    const door = s.carves?.at(-1);
    if (!door) continue;
    const { centre: [x, z], along: [ux, uz], half: [a, b], y } = boxOf(s, door);
    const outline: Outline = ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([p, q]) => {
      const [wx, wz] = [x + ux * a * p - uz * b * q, z + uz * a * p + ux * b * q];
      return [back[0]! * wx + back[8]! * wz + back[12]!, back[2]! * wx + back[10]! * wz + back[14]!] as const;
    });
    cutGeometry(g, [outline], back[5]! * y[1] + back[13]!);
  }
}

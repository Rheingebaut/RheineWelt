// What the rest of the world asks of the boulevard while it is loaded: which parts of the old walls, fittings and panes
// are not drawn. Light, so that nobody who only loads houses has to load the shops too.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import type { Carve } from '../passages';
import { carves as fountain } from './cut';
import { carves, paneGone, roofLetter } from './plan';

export { covered, STORE, worldHas } from './plan';
export const boulevardCarves = (): Carve[] => (isOn('boulevard') ? [...carves(), ...fountain()] : []);
export const NONE = new THREE.Vector3(0, 0, 0);

/** Takes the baked letters out of the store's glass, in every build, and with the switch `boulevard` also the panes that have a room behind them now. */
export function withoutPanes(g: THREE.BufferGeometry, world: THREE.Matrix4): void {
  const rooms = isOn('boulevard');
  const at = g.getAttribute('position');
  const old = g.index ? [...(g.index.array as Uint32Array)] : Array.from({ length: at.count }, (_, i) => i);
  const [v, mid] = [new THREE.Vector3(), new THREE.Vector3()];
  const kept: number[] = [];
  for (let i = 0; i < old.length; i += 3) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(at, old[i + k]!));
    mid.divideScalar(3).applyMatrix4(world);
    if (!roofLetter(mid.x, mid.y, mid.z) && !(rooms && paneGone(mid.x, mid.y, mid.z))) kept.push(old[i]!, old[i + 1]!, old[i + 2]!);
  }
  if (kept.length < old.length) g.setIndex(kept);
}

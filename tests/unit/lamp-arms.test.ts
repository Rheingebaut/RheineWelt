import * as THREE from 'three';
import { expect, it } from 'vitest';
import { lampArms } from '../../src/world/lamp-arms';
import { atOnce } from '../../src/world/tiles/pace';

const box = (wide: number, high: number, deep: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(wide, high, deep).translate(x, y, z);
const mast = box(0.2, 9, 0.2, 0, 4.5, 0);
const head = box(0.5, 0.12, 0.3, 2.2, 8.95, 0);

it('a head that hangs free gets an arm from the mast, its faces outwards', () => {
  const arm = atOnce(lampArms([mast], [head]))!;
  arm.computeBoundingBox();
  const { min, max } = arm.boundingBox!;
  expect([min.x, max.x, max.y].map((v) => Math.round(v * 100) / 100)).toEqual([0, 1.95, 8.99]);
  const [P, N, I] = [arm.getAttribute('position'), arm.getAttribute('normal'), arm.index!];
  for (let k = 0; k < I.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(P, I.getX(k + q))) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    expect(new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3()).dot(new THREE.Vector3().fromBufferAttribute(N, I.getX(k)))).toBeGreaterThan(0.99);
  }
});

it('a mast with its own arm, and a head far from any mast, get none', () => {
  expect(atOnce(lampArms([mast, box(2.2, 0.1, 0.08, 1.1, 8.94, 0)], [head]))).toBeNull();
  expect(atOnce(lampArms([mast], [box(0.5, 0.12, 0.3, 6, 8.95, 0)]))).toBeNull();
  expect(atOnce(lampArms([], [head]))).toBeNull();
});

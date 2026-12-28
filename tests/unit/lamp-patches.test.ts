// What the light of lamps on the ground leaves out (src/world/night/beams.ts): things on the road, never the paving.
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { overThePatches } from '../../src/world/night/beams';

const marked = (group: string, material: string): boolean => {
  const [scene, top, mesh, m] = [new THREE.Scene(), new THREE.Group(), new THREE.Mesh(), new THREE.MeshStandardMaterial()];
  top.name = group;
  m.name = material;
  scene.add(top.add(mesh));
  overThePatches(mesh, [m]);
  return m.stencilWrite;
};

it('marks what stands on the road, and not the place itself', () => {
  expect(marked('people', 'coat')).toBe(true);
  expect(marked('world', 'parked car')).toBe(true);
  expect(marked('world', 'street-solid')).toBe(false);
});

it('never marks the paving of squares and quays, wherever its material is used', () => {
  expect(marked('fish market', 'riverside')).toBe(false);
  expect(marked('', 'market')).toBe(false);
});

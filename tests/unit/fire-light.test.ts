// The one light of a fire, and the flash that borrows its place (src/world/night/fire-light.ts).
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { fireLight, fireShader } from '../../src/world/night/fire-light';

it('lends the place of the fire to a flash, and gives it back', () => {
  const shader = { uniforms: {} as Record<string, { value: THREE.Color & THREE.Vector2 & THREE.Vector3 }>, fragmentShader: '' };
  fireShader(shader as never);
  const { flAt, flLight, flReach } = shader.uniforms;
  const camera = new THREE.PerspectiveCamera();
  fireLight.set(1, 2, 3, 1, 20);
  fireLight.aim(camera);
  const fire = [flLight!.value.toArray(), flReach!.value.toArray(), flAt!.value.toArray()];
  fireLight.flash(7, 8, 9, 20, 1, 0.5, 30);
  fireLight.set(1, 2, 3, 1, 20); // the fire goes on burning meanwhile
  fireLight.aim(camera);
  expect(flLight!.value.toArray()).toEqual([20, 1, 0.5]);
  expect(flAt!.value.toArray()).toEqual([7, 8, 9]);
  fireLight.flash(0, 0, 0, 0, 0, 0, 1);
  fireLight.aim(camera);
  expect([flLight!.value.toArray(), flReach!.value.toArray(), flAt!.value.toArray()]).toEqual(fire);
});

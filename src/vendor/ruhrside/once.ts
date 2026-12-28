// Draws a mesh and its shadow once, unseen, while the game loads: their shaders are there before it comes into sight.
import type * as THREE from 'three';
import { warmUp } from '../../world/night/dark';

export function drawOnce(scene: THREE.Object3D, mesh: THREE.Mesh): void {
  warmUp(mesh);
  mesh.position.y = -500;
  let [drawn, left] = [false, 600]; // pictures it waits for its shadow; there may be none
  mesh.onAfterShadow = () => void (drawn = true);
  mesh.onAfterRender = () => void ((drawn || --left < 0) && (mesh.visible = false));
  scene.add(mesh);
}

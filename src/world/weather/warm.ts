import * as THREE from 'three';
import { warmUp } from '../night/dark';

/**
 * A twin with the same geometry and material that is drawn once while the game loads, and unseen: or the first rain, snow or
 * lightning stops the picture while its shader is built. (The mesh itself cannot do it: its own part hides it in every picture.)
 */
export function warmTwin(m: THREE.Mesh, geometry = m.geometry): THREE.Mesh {
  const twin = new THREE.Mesh(geometry, m.material);
  twin.name = 'once while loading';
  twin.userData.shadow = 'none';
  return warmUp(twin);
}
/** Has the place of a triangle and no size. `more`: further attributes and their numbers per corner; three.js picks the shader by them too. */
export function nowhere(more: Record<string, number> = {}): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries({ position: 3, ...more })) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * size), size));
  return g;
}

// A figure that does not move any more: for many of the same look in one draw call.
import * as THREE from 'three';

/** The shape of a figure as its joints hold it now. */
export function frozen(mesh: THREE.SkinnedMesh): THREE.BufferGeometry {
  const g = mesh.geometry.clone();
  const was = g.getAttribute('position');
  const [at, data] = [new THREE.Vector3(), new Float32Array(was.count * 3)];
  for (let i = 0; i < was.count; i++) mesh.applyBoneTransform(i, at.fromBufferAttribute(was, i)).applyMatrix4(mesh.matrixWorld).toArray(data, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(data, 3));
  for (const name of ['skinIndex', 'skinWeight', 'tangent']) g.deleteAttribute(name);
  g.morphAttributes = {};
  g.computeVertexNormals();
  return g;
}

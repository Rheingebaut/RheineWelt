// The people of the pack come while one plays, from more than fifty files, but with three kinds of material only: the detailed
// body, its gear, and the simple body, whose hair is cut out of the picture. One of each for the warm-up at the end of loading
// (src/core/warm.ts), without a file. A fourth kind in the pack needs a line here.
import * as THREE from 'three';
import { nowhere } from '../world/weather/warm';
import { dressMaterial } from './cloth';

export function peopleExamples(): THREE.Object3D[] {
  const picture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  picture.colorSpace = THREE.SRGBColorSpace;
  const plain = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const cloth = (name: string, more: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => dressMaterial(new THREE.MeshStandardMaterial({ name, map: picture, ...more }), 0);
  const skin = (m: THREE.Material): THREE.Object3D => new THREE.SkinnedMesh(nowhere({ normal: 3, uv: 2, skinIndex: 4, skinWeight: 4 }), m);
  /** Passengers sit still in one pose and are drawn all at once (game/street/passengers). */
  const seated = (m: THREE.Material): THREE.Object3D => {
    const many = new THREE.InstancedMesh(nowhere({ normal: 3, uv: 2 }), m, 1);
    many.setColorAt(0, new THREE.Color());
    many.userData.shadow = 'none';
    return many;
  };
  const far = (): THREE.Material => cloth('far', { alphaTest: 0.5 });
  // walkers and passengers share the simple body, and whoever is seen first decides what the weather does to it: both ways
  const [walks, rides] = [far(), far()];
  return [
    skin(cloth('body', { normalMap: plain, roughnessMap: plain, metalnessMap: plain })), skin(cloth('gear', { side: THREE.DoubleSide })),
    skin(walks), seated(walks), seated(rides), skin(rides),
  ];
}

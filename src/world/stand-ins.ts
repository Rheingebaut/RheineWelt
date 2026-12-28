// One stand-in of no size for every different thing under some objects: the same material on the same kind of mesh and
// points, so that three.js picks the same shader for it. For the warm-up at the end of loading (look.ts, core/warm.ts).
import * as THREE from 'three';

type Drawn = THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isInstancedMesh?: boolean; isSkinnedMesh?: boolean; instanceColor?: THREE.InstancedBufferAttribute | null };
type Numbers = { new (n: number): THREE.TypedArray };

const short = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute => {
  const array = (a as THREE.InterleavedBufferAttribute).data?.array ?? a.array;
  const values = new (array.constructor as Numbers)(3 * a.itemSize);
  const own = (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(values, a.itemSize, a.normalized) : new THREE.BufferAttribute(values, a.itemSize, a.normalized);
  if ('gpuType' in a) own.gpuType = a.gpuType;
  return own;
};
const kindOf = (g: THREE.BufferGeometry): string => [
  ...Object.entries(g.attributes).map(([k, a]) => `${k}${a.itemSize}${((a as THREE.InterleavedBufferAttribute).data?.array ?? a.array).constructor.name}${a.normalized}${!!(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute}`).sort(),
  ...Object.entries(g.morphAttributes).map(([k, list]) => `${k}*${list.length}`),
].join();

export function standIns(roots: Iterable<THREE.Object3D>): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const known = new Set<string>();
  const shapes = new Map<string, THREE.BufferGeometry>();
  const bone = new THREE.Bone();
  let skeleton: THREE.Skeleton | null = null;
  const shapeLike = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const kind = kindOf(g);
    let s = shapes.get(kind);
    if (!s) {
      shapes.set(kind, (s = new THREE.BufferGeometry()));
      for (const [k, a] of Object.entries(g.attributes)) s.setAttribute(k, short(a));
      // a shape that is only filled later, as the arrows on the road
      if (!g.attributes.position) s.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
      for (const [k, list] of Object.entries(g.morphAttributes)) s.morphAttributes[k as 'position'] = list.map(short) as THREE.BufferAttribute[];
    }
    return s;
  };
  for (const root of roots) root.traverse((o) => {
    const m = o as Drawn;
    if (!(m.isMesh || m.isPoints || m.isLine || m.isSprite) || !m.material) return;
    for (const material of Array.isArray(m.material) ? m.material : [m.material]) {
      const key = [material.uuid, m.type, m.isInstancedMesh, !!m.instanceColor, m.isSkinnedMesh, m.castShadow, m.userData.shadow, m.customDepthMaterial?.uuid, m.isSprite ? '' : kindOf(m.geometry)].join('|');
      if (known.has(key)) continue;
      known.add(key);
      let s: THREE.Object3D;
      if (m.isSprite) s = new THREE.Sprite(material as THREE.SpriteMaterial);
      else if (m.isPoints) s = new THREE.Points(shapeLike(m.geometry), material);
      else if (m.isLine) s = new THREE.LineSegments(shapeLike(m.geometry), material);
      else if (m.isInstancedMesh) {
        const many = new THREE.InstancedMesh(shapeLike(m.geometry), material, 1);
        if (m.instanceColor) many.setColorAt(0, new THREE.Color());
        s = many;
      } else if (m.isSkinnedMesh) {
        const skin = new THREE.SkinnedMesh(shapeLike(m.geometry), material);
        skin.bind((skeleton ??= new THREE.Skeleton([bone])), new THREE.Matrix4());
        s = skin;
      } else s = new THREE.Mesh(shapeLike(m.geometry), material);
      s.name = `stand-in for ${m.name || m.type}`;
      s.castShadow = m.castShadow;
      s.receiveShadow = m.receiveShadow;
      if (m.userData.shadow !== undefined) s.userData.shadow = m.userData.shadow;
      if (m.customDepthMaterial) s.customDepthMaterial = m.customDepthMaterial;
      s.frustumCulled = false;
      out.push(s);
    }
  });
  return out;
}

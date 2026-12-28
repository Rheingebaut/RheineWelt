// The indicators of vehicles made in code: their amber glass, drawn as one material, is parted into left and right, each
// with a light of its own. Done while the vehicle is built: dents keep the shapes they find and give them back later.
import * as THREE from 'three';
import { layFields, type End, type Field, type Side } from './lamp-fields';
import { CarLens } from './paint';
import { MAT } from './sketch';

/** Vehicles whose glass has no amber part at that end, or none one sees from there (the body's name is the vehicle's id): a field of it is laid over the glass. */
const FIELDS: Readonly<Record<string, Partial<Record<End, Field>>>> = {
  gt_track: { rear: [0.62, 0.56, 0.78, 0.74] },
  hatch_turbo: { rear: [0.67, 0.78, 0.87, 0.85] },
  coupe_v6: { rear: [0.54, 0.55, 0.82, 0.655] },
  muscle_v8: { front: [0.35, 0.59, 0.76, 0.645], rear: [0.65, 0.71, 0.75, 0.94] },
  hatch_2000: { front: [0.645, 0.56, 0.73, 0.72], rear: [0.45, 0.68, 0.82, 0.752] },
  saloon_1997: { front: [0.665, 0.57, 0.75, 0.73], rear: [0.65, 0.69, 0.85, 0.8] },
  saloon_v8: { front: [0.33, 0.59, 0.66, 0.632], rear: [0.46, 0.64, 0.87, 0.71] },
  flat_twelve: { front: [0.57, 0.26, 0.76, 0.34], rear: [0.69, 0.63, 0.81, 0.69] },
  proto_silver: { front: [0.79, 0.53, 0.87, 0.7], rear: [0.69, 0.54, 0.82, 0.64] },
  wedge_v10: { front: [0.6, 0.46, 0.79, 0.51] },
  mini_retro: { front: [0.5, 0.62, 0.65, 0.67] },
  rettungswagen: { front: [0.78, 0.7, 0.88, 0.96] },
};

/** Only the triangles on one side of the vehicle's middle, seen in the space of `body`; left is where x is below nought. */
function half(from: THREE.BufferGeometry, place: THREE.Matrix4, left: boolean): THREE.BufferGeometry | null {
  const at = from.getAttribute('position');
  const count = from.index?.count ?? at.count;
  const corner = (i: number): number => from.index?.getX(i) ?? i;
  const p = new THREE.Vector3();
  const kept: number[] = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const three = [corner(i), corner(i + 1), corner(i + 2)];
    const x = three.reduce((sum, k) => sum + p.fromBufferAttribute(at, k).applyMatrix4(place).x, 0);
    if (x < 0 === left) kept.push(...three);
  }
  return kept.length ? from.clone().setIndex(kept) : null;
}

/** `behind`: a second body that blinks with the first. */
export function turnLamps(body: THREE.Object3D, behind?: THREE.Object3D): Partial<Record<Side, THREE.MeshStandardMaterial>> {
  const glass: { mesh: THREE.Mesh; back: THREE.Matrix4 }[] = [];
  for (const part of behind ? [body, behind] : [body]) {
    part.updateWorldMatrix(true, true);
    const back = part.matrixWorld.clone().invert();
    part.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === MAT.lampAmber && glass.push({ mesh: o as THREE.Mesh, back }));
  }
  const light = (): THREE.MeshStandardMaterial => {
    const m = MAT.lampAmber.clone();
    m.emissive.set(0xff8a10);
    m.emissiveIntensity = 0;
    Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); // it may lie on other glass
    return m;
  };
  const fields = Object.entries(FIELDS[body.name] ?? {}) as [End, Field][];
  if (!glass.length && !fields.length) return {};
  const lamps = { ind_l: light(), ind_r: light() };
  for (const [end, field] of fields) layFields(body, end, field, (m) => m instanceof CarLens && m !== MAT.lampAmber && m !== lamps.ind_l && m !== lamps.ind_r, lamps);
  for (const { mesh, back } of glass) {
    const place = back.clone().multiply(mesh.matrixWorld);
    const [left, right] = [half(mesh.geometry, place, true), half(mesh.geometry, place, false)];
    if (left && right) {
      const other = mesh.clone(false);
      Object.assign(other, { geometry: right, material: lamps.ind_r });
      mesh.parent!.add(other);
    }
    Object.assign(mesh, { geometry: left ?? right ?? mesh.geometry, material: left ? lamps.ind_l : lamps.ind_r });
  }
  return lamps;
}

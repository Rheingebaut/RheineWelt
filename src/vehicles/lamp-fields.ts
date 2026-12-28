// Amber fields laid over the lamp glass of vehicles that have no indicator there: turn-lamps.ts, file-lamps.ts.
// Imports nothing that makes materials when it is loaded: paint.ts reaches it through file-lamps.ts.
import * as THREE from 'three';
import { whitePoints } from './paint';
import { cutSurface, mirrored, rect } from './shell';

export type Side = 'ind_l' | 'ind_r';
export type End = 'front' | 'rear';
/** A field on the lamp glass of the right side, seen along the car: x and y of two corners, metres. */
export type Field = readonly [number, number, number, number];

/** Lays the field and its mirror image over what glass there is, 2 mm in front of it, bent as the glass is. */
export function layFields(body: THREE.Object3D, end: End, field: Field, glass: (m: THREE.Material) => boolean, lamps: Record<Side, THREE.Material>): void {
  body.updateWorldMatrix(true, true);
  const back = body.matrixWorld.clone().invert();
  const shape = rect(...field);
  const [rest, way] = [new THREE.MeshBasicMaterial(), end === 'rear' ? 1 : -1];
  const found: THREE.Mesh[] = [];
  body.traverse((o) => (o as THREE.Mesh).isMesh && !Array.isArray((o as THREE.Mesh).material) && glass((o as THREE.Mesh).material as THREE.Material) && found.push(o as THREE.Mesh));
  for (const mesh of found) {
    // left is where x is below nought
    for (const [mat, g] of cutSurface(mesh.geometry, back.clone().multiply(mesh.matrixWorld), rest, [{ face: end, shape, mat: lamps.ind_r }, { face: end, shape: mirrored(shape), mat: lamps.ind_l }])) {
      if (mat === rest) continue;
      const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
      const kept: number[] = [];
      for (let i = 0; i < p.count; i += 3) if (p.getZ(i) * way > 0 && n.getZ(i) * way > 0.1) kept.push(i, i + 1, i + 2);
      if (!kept.length) continue;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.002, p.getY(i) + n.getY(i) * 0.002, p.getZ(i) + n.getZ(i) * 0.002);
      whitePoints(g);
      const over = new THREE.Mesh(g.setIndex(kept), mat);
      over.name = 'indicator';
      body.add(over);
    }
  }
}

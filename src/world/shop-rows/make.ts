// Builds a stretch of shop rows as plain arrays, in the worker (worker.ts) or in a test. No canvas, no scene.
import * as THREE from 'three';
import { Form } from '../boulevard/form';
import { buildRow, buildRowThing, type Forms } from './build';
import { ROWS, thingsOf } from './plan';

export interface Job {
  /** The stretch's middle, all arrays are measured from there. */
  at: [number, number, number];
  /** Number of the row in ROWS, pavement before it, and under each of its things. */
  rows: { row: number; base: number; feet: number[] }[];
}
export interface Made {
  part: keyof Forms;
  position: Float32Array;
  normal: Int8Array;
  aAt: Float32Array;
  color: Float32Array;
  aGlow: Float32Array;
  /** Middle and radius. */
  ball: [number, number, number, number];
}

export function make({ at, rows }: Job): Made[] {
  const forms: Forms = { front: new Form(at), goods: new Form(at), glass: new Form(at) };
  for (const { row: k, base, feet } of rows) {
    const row = ROWS[k]!;
    const { frame } = row;
    const turned = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeBasis(new THREE.Vector3(frame.u[0], 0, frame.u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(frame.n[0], 0, frame.n[1])).setPosition(x, y, z);
    const mid = frame.at(frame.long / 2);
    const m = turned(mid.x, base, mid.z);
    // all three forms stand in the row's frame
    forms.front.in(m, () => forms.goods.in(m, () => forms.glass.in(m, () => buildRow(forms, row))));
    thingsOf(row).forEach((t, i) => {
      const p = frame.at(t.x, t.out);
      forms.goods.in(turned(p.x, feet[i] ?? base, p.z), () => buildRowThing(forms.goods, t));
    });
  }
  return (Object.keys(forms) as (keyof Forms)[]).filter((k) => forms[k].triangles).map((part) => {
    const g = forms[part].geometry(false);
    const { center: c, radius } = g.boundingSphere!;
    const of = <T>(n: string): T => g.getAttribute(n).array as unknown as T;
    return { part, position: of('position'), normal: of('normal'), aAt: of('aAt'), color: of('color'), aGlow: of('aGlow'), ball: [c.x, c.y, c.z, radius] };
  });
}

// The part of a drawn mesh inside an outline, as a mesh of its own with heights and all: what is laid in place of a piece of ground. Pure.
import * as THREE from 'three';
import { boxOf, cutGeometry, type Outline } from './openings';

const FAR = 1000;

/** `o`: convex, either way round. Null = nothing of the mesh lies in it. */
export function partInside(g: THREE.BufferGeometry, o: Outline): THREE.BufferGeometry | null {
  const [P, I, { x0, x1, z0, z1 }] = [g.getAttribute('position'), g.index!, boxOf(o)];
  const near: number[] = [];
  for (let k = 0; k < I.count; k += 3) {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
    if (a === b || b === c) continue;
    const [ax, bx, cx, az, bz, cz] = [P.getX(a), P.getX(b), P.getX(c), P.getZ(a), P.getZ(b), P.getZ(c)];
    if (Math.max(ax, bx, cx) > x0 && Math.min(ax, bx, cx) < x1 && Math.max(az, bz, cz) > z0 && Math.min(az, bz, cz) < z1) near.push(a, b, c);
  }
  if (!near.length) return null;
  const part = new THREE.BufferGeometry();
  // its own few corners: what is cut is copied corner by corner
  const used = [...new Set(near)];
  const place = new Map(used.map((v, i) => [v, i]));
  for (const [name, a] of Object.entries(g.attributes)) {
    const own = new THREE.BufferAttribute(new Float32Array(used.length * a.itemSize), a.itemSize);
    used.forEach((v, i) => {
      for (let q = 0; q < a.itemSize; q++) own.setComponent(i, q, a.getComponent(v, q));
    });
    part.setAttribute(name, own);
  }
  part.setIndex(near.map((v) => place.get(v)!));
  // all that lies beyond one of its sides goes
  const way = Math.sign(o.reduce((s, [x, z], i) => s + x * o[(i + 1) % o.length]![1] - o[(i + 1) % o.length]![0] * z, 0));
  const beyond = o.flatMap(([ax, az], i): Outline[] => {
    const [bx, bz] = o[(i + 1) % o.length]!;
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 1e-6) return [];
    const [ux, uz, nx, nz] = [(bx - ax) / l, (bz - az) / l, ((bz - az) / l) * way, (-(bx - ax) / l) * way];
    const at = (u: number, n: number): [number, number] => [ax + ux * u + nx * n, az + uz * u + nz * n];
    return [[at(-FAR, 0), at(FAR, 0), at(FAR, FAR), at(-FAR, FAR)]];
  });
  cutGeometry(part, beyond);
  const index = part.index!.array;
  const left: number[] = [];
  for (let k = 0; k < index.length; k += 3) if (index[k + 1] !== index[k + 2]) left.push(index[k]!, index[k + 1]!, index[k + 2]!);
  return left.length ? part.setIndex(left) : null;
}

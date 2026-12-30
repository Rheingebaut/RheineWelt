// The part of a drawn mesh inside an outline, as a mesh of its own with heights and all: what is laid in place of a piece of ground. Pure.
import * as THREE from 'three';
import { boxOf, cutGeometry, type Outline } from './openings';

const FAR = 1000;
/** Metres: side of the squares by which `Sheet` finds triangles. */
const SIDE = 8;

/**
 * The triangles of a mesh by the squares they reach into. Whoever asks for the parts of one mesh inside many outlines makes this
 * once: going through all triangles of a tile's pavement for each of hundreds of outlines took up to a second. It holds as long as
 * the mesh keeps its triangles and places.
 */
export class Sheet {
  private i0 = 0;
  private j0 = 0;
  private wide = 0;
  private deep = 0;
  /** Where the list of each square begins in `list`; the triangles in it as places of their first corner in the index, rising. */
  private from = new Uint32Array(1);
  private list = new Uint32Array(0);

  constructor(readonly geometry: THREE.BufferGeometry) {
    const [P, I] = [geometry.getAttribute('position'), geometry.index!];
    const n = P.count;
    const [col, row] = [new Int32Array(n), new Int32Array(n)];
    let [i0, i1, j0, j1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let v = 0; v < n; v++) {
      const i = (col[v] = Math.floor(P.getX(v) / SIDE));
      const j = (row[v] = Math.floor(P.getZ(v) / SIDE));
      if (i < i0) i0 = i;
      if (i > i1) i1 = i;
      if (j < j0) j0 = j;
      if (j > j1) j1 = j;
    }
    if (!n) return;
    [this.i0, this.j0, this.wide, this.deep] = [i0, j0, i1 - i0 + 1, j1 - j0 + 1];
    const { wide } = this;
    const from = (this.from = new Uint32Array(wide * this.deep + 1));
    const each = (what: (square: number, k: number) => void): void => {
      for (let k = 0; k < I.count; k += 3) {
        const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
        if (a === b || b === c) continue; // cut away
        const [u0, u1] = [Math.min(col[a]!, col[b]!, col[c]!) - i0, Math.max(col[a]!, col[b]!, col[c]!) - i0];
        const [v0, v1] = [Math.min(row[a]!, row[b]!, row[c]!) - j0, Math.max(row[a]!, row[b]!, row[c]!) - j0];
        for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) what(v * wide + u, k);
      }
    };
    each((s) => void from[s + 1]!++);
    for (let s = 0; s + 1 < from.length; s++) from[s + 1]! += from[s]!;
    const next = from.slice();
    const list = (this.list = new Uint32Array(from[from.length - 1]!));
    each((s, k) => void (list[next[s]!++] = k));
  }

  /** Triangles that may reach into the box, each once, in the order of the mesh. */
  near(x0: number, x1: number, z0: number, z1: number): number[] {
    const [u0, u1] = [Math.max(0, Math.floor(x0 / SIDE) - this.i0), Math.min(this.wide - 1, Math.floor(x1 / SIDE) - this.i0)];
    const [v0, v1] = [Math.max(0, Math.floor(z0 / SIDE) - this.j0), Math.min(this.deep - 1, Math.floor(z1 / SIDE) - this.j0)];
    const out: number[] = [];
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) for (let q = this.from[v * this.wide + u]!; q < this.from[v * this.wide + u + 1]!; q++) out.push(this.list[q]!);
    if (u0 === u1 && v0 === v1) return out;
    return out.sort((a, b) => a - b).filter((k, i) => !i || k !== out[i - 1]);
  }
}

/** `o`: convex, either way round. Null = nothing of the mesh lies in it. */
export function partInside(from: THREE.BufferGeometry | Sheet, o: Outline): THREE.BufferGeometry | null {
  const g = from instanceof Sheet ? from.geometry : from;
  const [P, I, { x0, x1, z0, z1 }] = [g.getAttribute('position'), g.index!, boxOf(o)];
  const near: number[] = [];
  const look = (k: number): void => {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
    if (a === b || b === c) return;
    const [ax, bx, cx, az, bz, cz] = [P.getX(a), P.getX(b), P.getX(c), P.getZ(a), P.getZ(b), P.getZ(c)];
    if (Math.max(ax, bx, cx) > x0 && Math.min(ax, bx, cx) < x1 && Math.max(az, bz, cz) > z0 && Math.min(az, bz, cz) < z1) near.push(a, b, c);
  };
  if (from instanceof Sheet) for (const k of from.near(x0, x1, z0, z1)) look(k);
  else for (let k = 0; k < I.count; k += 3) look(k);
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

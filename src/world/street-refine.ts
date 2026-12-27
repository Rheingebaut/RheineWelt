// More corners for the street mesh where it follows a kerb that was drawn round (kerb-line.ts): between its own corners the edge of
// the carriageway would stay straight. An edge is cut in its middle where the middle moves otherwise than its ends say; that asks
// the edge alone, so both triangles at it, in whatever mesh, cut it alike and no crack opens. Pure apart from three.
import * as THREE from 'three';

interface Moving {
  shift: (x: number, z: number) => [number, number];
  near: (ax: number, az: number, bx: number, bz: number) => boolean;
}
/** Off by so much an edge is cut, metres; shorter ones never. */
const OFF = 0.012;
const SHORT = 0.7;
const ROUNDS = 5;

/** Before the corners are moved. The same geometry comes back when there is nothing to cut. */
export function refine(g: THREE.BufferGeometry, { shift, near }: Moving): void {
  const index = g.index;
  if (!index) return;
  const names = Object.keys(g.attributes);
  const read = names.map((name) => g.getAttribute(name) as THREE.BufferAttribute);
  const at = read[names.indexOf('position')]!;
  const count = at.count;
  const more = read.map(() => [] as number[]);
  const [X, Z] = [[] as number[], [] as number[]];
  for (let k = 0; k < count; k++) [X[k], Z[k]] = [at.getX(k), at.getZ(k)];
  const moved: ([number, number] | undefined)[] = [];
  const by = (k: number): [number, number] => (moved[k] ??= shift(X[k]!, Z[k]!));
  const seen = new Map<number, number>();
  const value = (a: number, k: number, c: number): number => (k < count ? read[a]!.getComponent(k, c) : more[a]![(k - count) * read[a]!.itemSize + c]!);
  /** The corner in the middle of an edge, or -1 if it stays whole. */
  const middle = (p: number, q: number): number => {
    const key = Math.min(p, q) * 4194304 + Math.max(p, q);
    const known = seen.get(key);
    if (known !== undefined) return known;
    let made = -1;
    if (Math.hypot(X[p]! - X[q]!, Z[p]! - Z[q]!) > SHORT && near(X[p]!, Z[p]!, X[q]!, Z[q]!)) {
      const [x, z] = [(X[p]! + X[q]!) / 2, (Z[p]! + Z[q]!) / 2];
      const [m, a, b] = [shift(x, z), by(p), by(q)];
      // a move that begins and ends within the edge shows at the quarters
      const far = [0.25, 0.75].some((f) => {
        const [dx, dz] = shift(X[p]! + (X[q]! - X[p]!) * f, Z[p]! + (Z[q]! - Z[p]!) * f);
        return Math.hypot(dx - a[0] - (b[0] - a[0]) * f, dz - a[1] - (b[1] - a[1]) * f) > OFF;
      });
      if (far || Math.hypot(m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2) > OFF) {
        made = X.length;
        X.push(x);
        Z.push(z);
        moved[made] = m;
        for (let n = 0; n < read.length; n++) for (let c = 0; c < read[n]!.itemSize; c++) more[n]!.push((value(n, p, c) + value(n, q, c)) / 2);
      }
    }
    seen.set(key, made);
    return made;
  };
  let tris = Array.from(index.array as ArrayLike<number>);
  for (let round = 0; round < ROUNDS; round++) {
    const next: number[] = [];
    for (let k = 0; k < tris.length; k += 3) {
      const [a, b, c] = [tris[k]!, tris[k + 1]!, tris[k + 2]!];
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      const cuts = (ab >= 0 ? 1 : 0) + (bc >= 0 ? 1 : 0) + (ca >= 0 ? 1 : 0);
      if (!cuts) next.push(a, b, c);
      else if (cuts === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else {
        // turned so that the first edge is cut and, with two cuts, the second too
        const [p, q, r, pq, qr] = cuts === 1 ? (ab >= 0 ? [a, b, c, ab, -1] : bc >= 0 ? [b, c, a, bc, -1] : [c, a, b, ca, -1]) : ca < 0 ? [a, b, c, ab, bc] : ab < 0 ? [b, c, a, bc, ca] : [c, a, b, ca, ab];
        if (qr < 0) next.push(p, pq, r, pq, q, r);
        else next.push(pq, q, qr, p, pq, qr, p, qr, r);
      }
    }
    if (next.length === tris.length) break;
    tris = next;
  }
  if (X.length === count) return;
  names.forEach((name, n) => {
    const old = read[n]!;
    const Kind = old.array.constructor as new (size: number) => typeof old.array;
    const loose = (old as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute;
    const array = loose ? new Float32Array(X.length * old.itemSize) : new Kind(X.length * old.itemSize);
    const now = new THREE.BufferAttribute(array, old.itemSize, loose ? false : old.normalized);
    for (let k = 0; k < X.length; k++) for (let c = 0; c < old.itemSize; c++) now.setComponent(k, c, value(n, k, c));
    g.setAttribute(name, now);
  });
  g.setIndex(tris);
}

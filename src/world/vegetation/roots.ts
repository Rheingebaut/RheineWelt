// The foot of a trunk. The models end in a plain ring just under the ground, like a cut pipe; here the nearest level gets a
// skirt that widens towards the ground in a few root swellings and goes deep enough for a slope or a kerb. It is part of the
// bark's own geometry: no draw call, no material more.
import * as THREE from 'three';

/** Rows of the skirt as shares of its height, and how deep it goes, model metres. */
const ROWS = [0, 0.16, 0.36, 0.62, 1] as const;
const DEEP = 0.6;
/** Height and widening at the ground, in trunk radii; never higher than `TOP` (foliage.ts moves what is above it when a tree is pruned up). */
const HIGH = 1.8;
const WIDE = 0.62;
const TOP = 0.9;

interface Corner {
  low: number;
  up: number;
  u: number;
}

/** The same bark with a flared foot; unchanged when there is no plain ring at the bottom. */
export function withRoots(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, uv, index] = [src.getAttribute('position'), src.getAttribute('uv'), src.index];
  if (!p || !uv || !index) return src;
  let floor = Infinity;
  for (let i = 0; i < p.count; i++) floor = Math.min(floor, p.getY(i));
  const inRing = (i: number): boolean => p.getY(i) < floor + 0.02;
  // each corner of the ring and the one above it on the same line of the bark
  const above = new Map<number, number>();
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    for (const a of t) {
      if (!inRing(a)) continue;
      for (const b of t) if (!inRing(b) && (!above.has(a) || Math.abs(uv.getX(b) - uv.getX(a)) < Math.abs(uv.getX(above.get(a)!) - uv.getX(a)))) above.set(a, b);
    }
  }
  const ring: Corner[] = [...above].map(([low, up]) => ({ low, up, u: uv.getX(low) })).sort((a, b) => a.u - b.u);
  if (ring.length < 7) return src;
  let [cx, cz] = [0, 0];
  for (const c of ring) [cx, cz] = [cx + p.getX(c.low) / ring.length, cz + p.getZ(c.low) / ring.length];
  const radius = ring.reduce((s, c) => s + Math.hypot(p.getX(c.low) - cx, p.getZ(c.low) - cz), 0) / ring.length;
  if (!(radius > 0.03)) return src;
  const high = Math.min(TOP, HIGH * radius);

  const names = Object.keys(src.attributes);
  const out = new Map(names.map((n) => [n, [] as number[]]));
  const columns = (ring.length - 1) * 2 + 1;
  const swell = (angle: number): number => 0.55 + 0.3 * Math.sin(angle * 5 + 0.7) + 0.22 * Math.sin(angle * 3 + 2.1);
  const heights = [-DEEP, ...ROWS.map((r) => r * high)];
  for (const [row, y] of heights.entries()) {
    const share = row ? ROWS[row - 1]! : 0;
    const off = radius * WIDE * (row ? (1 - share) ** 2.2 : 1.25);
    for (let k = 0; k < columns; k++) {
      const [a, b, f] = [ring[k >> 1]!, ring[Math.min(ring.length - 1, (k + 1) >> 1)]!, (k % 2) / 2];
      for (const n of names) {
        const at = src.getAttribute(n);
        const list = out.get(n)!;
        const from = list.length;
        for (let c = 0; c < at.itemSize; c++) {
          const line = (q: Corner): number => {
            const [l, h] = [p.getY(q.low), p.getY(q.up)];
            const t = (y - l) / Math.max(0.05, h - l);
            const [v, w] = [at.getComponent(q.low, c), at.getComponent(q.up, c)];
            // only place and picture go on below the ring
            return v + (w - v) * (n === 'position' || n === 'uv' ? t : Math.max(0, t));
          };
          list.push(line(a) * (1 - f) + line(b) * f);
        }
        if (n !== 'position') continue;
        const [dx, dz] = [list[from]! - cx, list[from + 2]! - cz];
        const l = Math.hypot(dx, dz) || 1;
        // the last row lies in the trunk's own skin, a hair inside
        const more = row === heights.length - 1 ? -0.01 * radius : off * swell(Math.atan2(dz, dx)) + 0.004;
        list[from] = list[from]! + (dx / l) * more;
        list[from + 1] = y;
        list[from + 2] = list[from + 2]! + (dz / l) * more;
      }
    }
  }
  const at = out.get('position')!;
  const point = (i: number): THREE.Vector3 => new THREE.Vector3(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!);
  // which way round the ring runs
  const n0 = point(1).sub(point(0)).cross(point(columns).sub(point(0)));
  const outward = n0.x * (at[0]! - cx) + n0.z * (at[2]! - cz) > 0;
  const triangles: number[] = [];
  for (let r = 0; r + 1 < heights.length; r++) {
    for (let k = 0; k + 1 < columns; k++) {
      const [a, b, c, d] = [r * columns + k, r * columns + k + 1, (r + 1) * columns + k, (r + 1) * columns + k + 1];
      triangles.push(...(outward ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
    }
  }
  const skirt = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setIndex(triangles);
  skirt.computeVertexNormals();
  const normal = skirt.getAttribute('normal');
  for (let r = 0; r < heights.length; r++) {
    // where the bark's picture closes, both sides are lit alike
    const [a, b] = [r * columns, r * columns + columns - 1];
    const v = new THREE.Vector3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
    for (const i of [a, b]) normal.setXYZ(i, v.x, v.y, v.z);
  }
  if (out.has('normal')) out.set('normal', [...(normal.array as Float32Array)]);

  const g = new THREE.BufferGeometry();
  for (const n of names) {
    const a = src.getAttribute(n);
    const all = new Float32Array(a.count * a.itemSize + out.get(n)!.length);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) all[i * a.itemSize + c] = a.getComponent(i, c);
    all.set(out.get(n)!, a.count * a.itemSize);
    if (!all.every(Number.isFinite)) return src;
    g.setAttribute(n, new THREE.BufferAttribute(all, a.itemSize));
  }
  g.setIndex([...index.array, ...triangles.map((i) => i + p.count)]);
  g.computeBoundingSphere();
  return g;
}

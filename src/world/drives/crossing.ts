// Between many a street and its pavement, or behind it, lies a strip of grass: a drive goes on across it to the kerb, in its
// own stones between edging stones, as high as the grass was. The strip is cut out of the baked verge itself. Pure.
import * as THREE from 'three';
import { cutGeometry, type Outline } from '../openings';
import type { Surface } from '../seams';
import { DRIVE_KINDS, driveRows } from './mesh';
import { STRIP, type Drive } from './plan';

const VERGE = /^verge_/;
const EDGING = 0.08;
/** Metres: back over the end of the drive, and on beyond the pavement's depth, for kerbs that are met at a slant. */
const OVER = { back: 1.2, on: 1.5 };

interface Way {
  d: Drive;
  /** Middle of its near end. */
  x: number;
  z: number;
  long: number;
  half: number;
}

/** Where a drive crosses what belongs to the street; null = it runs onto a street without kerbs, or ends before. */
export function wayAcross(d: Drive): Way | null {
  if (d.pavement === null) return null;
  const most = Math.max(...d.lanes.map((l) => l.long));
  const lanes = d.lanes.filter((l) => l.long > most - 2.5);
  const [a, b] = [lanes[0]!, lanes[lanes.length - 1]!];
  const half = Math.hypot(b.x - a.x, b.z - a.z) / 2;
  if (half < STRIP) return null;
  const from = Math.max(0, Math.min(...lanes.map((l) => l.long)) - OVER.back);
  return { d, x: (a.x + b.x) / 2 + d.nx * from, z: (a.z + b.z) / 2 + d.nz * from, long: most - from + d.pavement + OVER.on, half };
}

/** An oblong along the way, from … to metres to its left. */
const oblong = ({ d, x, z, long }: Way, u0: number, u1: number, t0 = 0, t1 = long): Outline => {
  const at = (u: number, t: number): [number, number] => [x - d.nz * u + d.nx * t, z + d.nx * u + d.nz * t];
  return [at(u0, t0), at(u1, t0), at(u1, t1), at(u0, t1)];
};

/** The part of a mesh from u0 to u1 of the way, as a mesh of its own. */
function inside(g: THREE.BufferGeometry, w: Way, u0: number, u1: number): THREE.BufferGeometry | null {
  const [P, I] = [g.getAttribute('position'), g.index!];
  const o = oblong(w, u0, u1);
  const [xs, zs] = [o.map((p) => p[0]), o.map((p) => p[1])];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const near: number[] = [];
  for (let k = 0; k < I.count; k += 3) {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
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
  const far = 1000;
  cutGeometry(part, [oblong(w, -far, u0, -far, far), oblong(w, u1, far, -far, far), oblong(w, u0, u1, -far, 0), oblong(w, u0, u1, w.long, far)]);
  const index = part.index!.array;
  const left: number[] = [];
  for (let k = 0; k < index.length; k += 3) if (index[k + 1] !== index[k + 2]) left.push(index[k]!, index[k + 1]!, index[k + 2]!);
  return left.length ? part.setIndex(left) : null;
}

/** Cuts the ways of the drives out of the verges and gives what is laid there instead. */
export function crossVerges(surfaces: readonly Surface[], drives: readonly Drive[]): Surface[] {
  const ways = drives.flatMap((d) => wayAcross(d) ?? []);
  const verges = surfaces.filter((s) => VERGE.test(s.kind));
  if (!ways.length || !verges.length) return [];
  const out: Surface[] = [];
  const crossed = new Set<Way>();
  for (const { geometry } of verges.filter((s) => s.kind === 'verge_grass')) {
    for (const w of ways) {
      const { nx, nz } = w.d;
      const lay = (u0: number, u1: number, kind: string, uv: (x: number, z: number) => [number, number]): void => {
        const g = inside(geometry, w, u0, u1);
        if (!g) return;
        crossed.add(w);
        const [P, UV, M] = [g.getAttribute('position'), g.getAttribute('uv'), g.getAttribute('uv1')];
        for (let k = 0; k < P.count; k++) {
          UV?.setXY(k, ...uv(P.getX(k), P.getZ(k)));
          M?.setXY(k, 0.1, 1);
        }
        out.push({ geometry: g, kind });
      };
      lay(-w.half, w.half, DRIVE_KINDS[w.d.paving] ?? 'yard_paving', (x, z) => driveRows(nx, nz, x, z));
      const edge = (u0: number) => (x: number, z: number): [number, number] => [0.02 + ((z - w.z) * nx - (x - w.x) * nz - u0), (x - w.x) * nx + (z - w.z) * nz];
      for (const u of [-w.half - EDGING, w.half]) lay(u, u + EDGING, 'kerb', edge(u));
    }
  }
  const holes = [...crossed].map((w) => oblong(w, -w.half - EDGING, w.half + EDGING));
  for (const { geometry } of verges) cutGeometry(geometry, holes);
  return out;
}

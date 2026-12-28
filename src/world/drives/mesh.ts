// The paving of drives that have one of their own: many plots lay the way to the garage in other stones than the yard. The ground
// below is paved already (ground-plan.ts), so no earth or lawn shows at the edges; this lies on it with straight sides and a row
// of edging stones, runs under the pavement's back edge, and is drawn with the materials of the streets. Pure.
import type * as THREE from 'three';
import { geometryOf } from '../meshes';
import { slabsOf, type Drive, type Slab } from './plan';

/** Above the ground: the yard's paving that goes up to a pavement lies lower (seams.ts). */
const LEVEL = 0.018;
const STEP = 0.5;
const EDGING = 0.08;

/** Kind in streets.ts per sort of paving; null = the same stones as the yard. */
export const DRIVE_KINDS = { yard: null, clinker: 'drive_clinker', dark: 'drive_dark' } as const;

/** Where the stones of a drive lie: across and along its way. Set by the place alone, so that neighbouring surfaces agree. */
export const drivePattern = (nx: number, nz: number, x: number, z: number): [across: number, along: number] => [nx * z - nz * x, nx * x + nz * z];

/** The same for the stones of a drive: unbroken joints run across the way, or wheels would push the rows apart. */
export const driveRows = (nx: number, nz: number, x: number, z: number): [across: number, along: number] => [nx * x + nz * z, nz * x - nx * z];

const inside = (s: Slab, x: number, z: number): boolean => {
  const [dx, dz] = [x - s.x, z - s.z];
  const t = dx * s.nx + dz * s.nz;
  return t > 0 && t < s.long && Math.abs(dz * s.nx - dx * s.nz) < s.half;
};

/** Which drive with paving of its own covers a spot. */
export function pavedDrives(drives: readonly Drive[]): (x: number, z: number) => Drive | null {
  const cells = new Map<string, { s: Slab; d: Drive }[]>();
  for (const d of drives) {
    if (!DRIVE_KINDS[d.paving]) continue;
    for (const s of slabsOf(d)) {
      const [ex, ez, r] = [s.x + s.nx * s.long, s.z + s.nz * s.long, s.half];
      for (let i = Math.floor((Math.min(s.x, ex) - r) / 8); i <= Math.floor((Math.max(s.x, ex) + r) / 8); i++) {
        for (let j = Math.floor((Math.min(s.z, ez) - r) / 8); j <= Math.floor((Math.max(s.z, ez) + r) / 8); j++) {
          const name = `${i}_${j}`;
          cells.set(name, [...(cells.get(name) ?? []), { s, d }]);
        }
      }
    }
  }
  return (x, z) => cells.get(`${Math.floor(x / 8)}_${Math.floor(z / 8)}`)?.find(({ s }) => inside(s, x, z))?.d ?? null;
}

class Sheet {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private mask: number[] = [];
  private idx: number[] = [];

  /** A grid of corners, rows along the way; `at` gives place and pattern of a corner. */
  add(rows: number, columns: number, at: (r: number, c: number) => { p: [number, number, number]; uv: [number, number]; dirt: number }): void {
    const first = this.pos.length / 3;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= columns; c++) {
        const { p, uv, dirt } = at(r, c);
        this.pos.push(...p);
        this.nrm.push(0, 1, 0);
        this.uv.push(...uv);
        this.mask.push(dirt, 1);
        if (r && c) {
          const k = first + r * (columns + 1) + c;
          this.idx.push(k - columns - 2, k - columns - 1, k, k - columns - 2, k, k - 1);
        }
      }
    }
  }

  done(kind: string): { kind: string; geometry: THREE.BufferGeometry }[] {
    return this.idx.length ? [{ kind, geometry: geometryOf({ position: [this.pos, 3], normal: [this.nrm, 3], uv: [this.uv, 2], uv1: [this.mask, 2] }, this.idx) }] : [];
  }
}

export function driveMeshes(drives: readonly Drive[], heightAt: (x: number, z: number) => number | null): { kind: string; geometry: THREE.BufferGeometry }[] {
  const sheets = new Map<string, Sheet>();
  const edging = new Sheet();
  for (const d of drives) {
    const kind = DRIVE_KINDS[d.paving];
    if (!kind) continue;
    if (!sheets.has(kind)) sheets.set(kind, new Sheet());
    const slabs = slabsOf(d);
    for (const s of slabs) {
      // across: to the left of the way out, so that rows and columns turn upwards
      const [ax, az] = [-s.nz, s.nx];
      const spot = (t: number, u: number): [number, number] => [s.x + s.nx * t + ax * u, s.z + s.nz * t + az * u];
      const high = (x: number, z: number, up: number): [number, number, number] => [x, (heightAt(x, z) ?? 0) + up, z];
      const [rows, columns] = [Math.ceil(s.long / STEP), Math.ceil((2 * s.half) / STEP)];
      sheets.get(kind)!.add(rows, columns, (r, c) => {
        const [x, z] = spot((s.long * r) / rows, -s.half + (2 * s.half * c) / columns);
        return { p: high(x, z, LEVEL), uv: driveRows(d.nx, d.nz, x, z), dirt: r ? 0 : 0.35 };
      });
      for (const side of [-1, 1]) {
        // no stones where the paving goes on beside
        const free = (t: number): boolean => !slabs.some((o) => o !== s && inside(o, ...spot(t, side * (s.half + 0.1))));
        for (let r = 0; r < rows; ) {
          const from = r;
          while (r < rows && free((s.long * (r + 0.5)) / rows)) r++;
          if (r === from) {
            r++;
            continue;
          }
          const [u0, u1] = side < 0 ? [-s.half - EDGING, -s.half] : [s.half, s.half + EDGING];
          edging.add(r - from, 1, (q, c) => {
            const t = (s.long * (from + q)) / rows;
            const [x, z] = spot(t, c ? u1 : u0);
            return { p: high(x, z, LEVEL + 0.006), uv: [0.02 + c * EDGING, t], dirt: 0.1 };
          });
        }
      }
    }
  }
  return [...[...sheets].flatMap(([kind, s]) => s.done(kind)), ...edging.done('kerb')];
}

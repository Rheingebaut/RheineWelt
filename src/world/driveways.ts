// Where a driveway of the map crosses the pavement it is laid in small setts: one band as wide as the lowered kerb, with straight
// sides, along the driveway from the kerb to the back of the pavement or to the lane it leads to. A band and not the triangles that
// happen to lie near the lowered kerb: those made fans with saw teeth. The kerb round the end of a lane gets none of its own, the
// band from the street arrives there. Pure; `realPavements`.
import type { KerbLine, RoadLine } from '../core/types';
import { Sheet, partInside } from './clip';
import { boxOf, cutGeometry, meet, type Outline } from './openings';
import type { Surface } from './seams';
import type { Rest } from './tiles/pace';

/** Degrees that a kerb may turn along a lowered stretch: beyond it runs round the end of a lane. */
const ROUND = 35;
/** The driveway's line passes the middle of the lowered stretch so near, metres. */
const NEAR = 3;
/** A driveway meets the kerb at least so steeply (sine); one that runs along it says nothing. */
const STEEP = 0.5;
/** On over the end of the pavement, metres: a slanted band leaves no corner. */
const OVER = 0.8;

export function driveways(kerbs: readonly KerbLine[], roads: readonly Pick<RoadLine, 'class' | 'line'>[]): Outline[] {
  const out: Outline[] = [];
  for (const k of kerbs) {
    if (k.behind !== 'pavement') continue;
    const at = [0];
    for (let i = 2; i + 1 < k.line.length; i += 2) at.push(at[at.length - 1]! + Math.hypot(k.line[i]! - k.line[i - 2]!, k.line[i + 1]! - k.line[i - 1]!));
    const spot = (s: number): { x: number; z: number; ux: number; uz: number; deep: number } => {
      let i = 0;
      while (i < at.length - 2 && at[i + 1]! < s) i++;
      const [ax, az, dx, dz, l] = [k.line[i * 2]!, k.line[i * 2 + 1]!, k.line[i * 2 + 2]! - k.line[i * 2]!, k.line[i * 2 + 3]! - k.line[i * 2 + 1]!, at[i + 1]! - at[i]! || 1];
      const f = Math.min(1, Math.max(0, (s - at[i]!) / l));
      return { x: ax + dx * f, z: az + dz * f, ux: dx / l, uz: dz / l, deep: k.depth[i]! + (k.depth[i + 1]! - k.depth[i]!) * f };
    };
    for (const [from, to, why] of k.drops) {
      if (why !== 'driveway' || to - from < 1) continue;
      const [a, m, b] = [spot(from + 0.05), spot((from + to) / 2), spot(to - 0.05)];
      if (a.ux * b.ux + a.uz * b.uz < Math.cos((ROUND * Math.PI) / 180)) continue;
      const wide = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [ux, uz] = [(b.x - a.x) / wide, (b.z - a.z) / wide];
      let [nx, nz, best] = [-uz, ux, NEAR];
      for (const { class: kind, line } of roads) {
        if (kind !== 'service' && kind !== 'track') continue;
        for (let i = 0; i + 3 < line.length; i += 2) {
          const [ax, az, dx, dz] = [line[i]!, line[i + 1]!, line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!];
          const l = Math.hypot(dx, dz);
          if (l < 0.5) continue;
          const t = Math.min(1, Math.max(0, ((m.x - ax) * dx + (m.z - az) * dz) / (l * l)));
          const d = Math.hypot(ax + dx * t - m.x, az + dz * t - m.z);
          const steep = (dz * ux - dx * uz) / l;
          if (d >= best || Math.abs(steep) < STEEP) continue;
          best = d;
          [nx, nz] = [(dx / l) * Math.sign(steep), (dz / l) * Math.sign(steep)];
        }
      }
      const steep = nz * ux - nx * uz;
      const long = Math.max(a.deep, m.deep, b.deep) / steep + OVER;
      out.push([[a.x, a.z], [b.x, b.z], [b.x + nx * long, b.z + nz * long], [a.x + nx * long, a.z + nz * long]]);
    }
  }
  return out;
}

/** Lays the bands into pavements and verges, in place with rows along the street's kerb, one direction from end to end. `rest` lets a picture through in between, `into`: the kinds that give way. */
export async function layDriveways(surfaces: readonly Surface[], bands: readonly Outline[], rest: Rest = () => undefined, into = /^(pave_|verge_|bank_paved)/): Promise<Surface[]> {
  if (!bands.length) return [];
  const ground: { sheet: Sheet; kind: string }[] = [];
  for (const s of surfaces) {
    if (!into.test(s.kind) || s.kind.endsWith('_edge')) continue;
    ground.push({ sheet: new Sheet(s.geometry), kind: s.kind });
    await rest();
  }
  const made: Surface[] = [];
  for (const [i, o] of bands.entries()) {
    const box = boxOf(o);
    const before = bands.slice(0, i).filter((b) => meet(boxOf(b), box));
    const [[ax, az], [bx, bz]] = [o[0]!, o[1]!];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const [ux, uz] = [(bx - ax) / l, (bz - az) / l];
    for (const { sheet, kind } of ground) {
      const part = partInside(sheet, o);
      if (!part) continue;
      // where two bands meet the first one stays
      cutGeometry(part, before);
      const s = { geometry: part, kind: 'pave_drive' };
      if (kind.startsWith('verge_') || kind === 'bank_grass') {
        const M = part.getAttribute('uv1');
        for (let k = 0; M && k < M.count; k++) M.setXY(k, 0.1, 1);
      }
      const [P, U] = [part.getAttribute('position'), part.getAttribute('uv')];
      for (let k = 0; k < U.count; k++) {
        const [x, z] = [P.getX(k) - ax, P.getZ(k) - az];
        U.setXY(k, z * ux - x * uz, x * ux + z * uz);
      }
      made.push(s);
    }
    await rest();
  }
  for (const s of surfaces) {
    if (!into.test(s.kind)) continue;
    cutGeometry(s.geometry, bands);
    await rest();
  }
  return made;
}

// Between many a street and its pavement, or behind it, lies a strip of grass: a drive goes on across it to the kerb, in its
// own stones between edging stones, as high as the grass was. The strip is cut out of the baked verge itself. The path to a
// house door crosses the green slope behind the pavement in the same way. Pure.
import { Sheet, partInside } from '../clip';
import { cutGeometry, type Outline } from '../openings';
import type { Surface } from '../seams';
import type { Rest } from '../tiles/pace';
import { DRIVE_KINDS, driveRows } from './mesh';
import { STRIP, type Drive } from './plan';

const VERGE = /^verge_/;
/** The slope behind a pavement, where it grows. */
const SLOPE = /^bank_grass$/;
const EDGING = 0.08;
/** Metres: back over the end of the drive, and on beyond the pavement's depth, for kerbs that are met at a slant. */
const OVER = { back: 1.2, on: 1.5, walk: 0.3 };

interface Way {
  d: Drive;
  /** Middle of its near end. */
  x: number;
  z: number;
  long: number;
  half: number;
}

/** Where a drive crosses what belongs to the street; null = it runs onto a street without kerbs, or ends before, as a path to a house door does. */
export function wayAcross(d: Drive): Way | null {
  return d.pavement === null || d.walk ? null : wayTo(d, d.pavement + OVER.on);
}

/** Where the path to a house door comes to the pavement; null for a drive and for a path that ends elsewhere. */
export const wayIn = (d: Drive): Way | null => (d.walk && d.pavement !== null ? wayTo(d, OVER.walk) : null);

/** The end of a drive or path, and so many metres `on`. */
function wayTo(d: Drive, on: number): Way | null {
  const most = Math.max(...d.lanes.map((l) => l.long));
  const lanes = d.lanes.filter((l) => l.long > most - 2.5);
  const [a, b] = [lanes[0]!, lanes[lanes.length - 1]!];
  const half = Math.hypot(b.x - a.x, b.z - a.z) / 2;
  if (half < STRIP) return null;
  const from = Math.max(0, Math.min(...lanes.map((l) => l.long)) - OVER.back);
  return { d, x: (a.x + b.x) / 2 + d.nx * from, z: (a.z + b.z) / 2 + d.nz * from, long: most - from + on, half };
}

/** An oblong along the way, from … to metres to its left. */
const oblong = ({ d, x, z, long }: Way, u0: number, u1: number, t0 = 0, t1 = long): Outline => {
  const at = (u: number, t: number): [number, number] => [x - d.nz * u + d.nx * t, z + d.nx * u + d.nz * t];
  return [at(u0, t0), at(u1, t0), at(u1, t1), at(u0, t1)];
};

/**
 * Cuts the ways of the drives out of the verges, those of the paths to house doors out of the slopes, and gives what is laid there instead.
 * `rest` lets a picture through in between.
 */
export const crossVerges = async (surfaces: readonly Surface[], drives: readonly Drive[], rest: Rest = () => undefined): Promise<Surface[]> => [
  ...(await cross(surfaces.filter((s) => VERGE.test(s.kind)), drives.flatMap((d) => wayAcross(d) ?? []), rest)),
  ...(await cross(surfaces.filter((s) => SLOPE.test(s.kind)), drives.flatMap((d) => wayIn(d) ?? []), rest)),
];

async function cross(verges: readonly Surface[], ways: readonly Way[], rest: Rest): Promise<Surface[]> {
  if (!ways.length || !verges.length) return [];
  const out: Surface[] = [];
  const crossed = new Set<Way>();
  for (const { geometry } of verges.filter((s) => !s.kind.endsWith('_edge'))) {
    const sheet = new Sheet(geometry);
    for (const w of ways) {
      await rest();
      const { nx, nz } = w.d;
      const lay = (u0: number, u1: number, kind: string, uv: (x: number, z: number) => [number, number]): void => {
        const g = partInside(sheet, oblong(w, u0, u1));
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
  for (const { geometry } of verges) {
    await rest();
    cutGeometry(geometry, holes);
  }
  return out;
}

// The streets of a tile with their pavements mended (rows.ts), as files: whoever reads `roads.glb` reads this one. Pure.
import type { KerbLine } from '../../core/types';
import { townOf, type TownMap } from '../town';
import { sheetsOf, withSheets, type Sheet } from './glb';
import { MENDED, mendRows, READ, type Report } from './rows';

export interface StreetFiles {
  /** `roads.glb` and `terrain_hide.bin` of the tile. */
  file: ArrayBuffer;
  hide: Uint8Array;
}

/** The ways of a pedestrian zone are setts, not the small stones of a garden path. */
const PATHS = /^path_(paving|sett)$/;
function inSetts(file: ArrayBuffer, map: TownMap): ArrayBuffer {
  const town = townOf(map);
  if (!town) return file;
  const old = sheetsOf(file, PATHS);
  const sheets = old.flatMap((s): Sheet[] => {
    if (s.kind !== 'path_paving') return [s];
    const [setts, stay]: [number[], number[]] = [[], []];
    for (let k = 0; k < s.index.length; k += 3) {
      const c = [s.index[k]!, s.index[k + 1]!, s.index[k + 2]!];
      const mid = (of: number): number => c.reduce((sum, v) => sum + s.position[v * 3 + of]!, 0) / 3;
      (town(mid(0), mid(2)) ? setts : stay).push(...c);
    }
    return [{ ...s, kind: 'path_sett', index: Uint32Array.from(setts) }, { ...s, index: Uint32Array.from(stay) }];
  });
  const of = (kind: string): Sheet[] => {
    const parts = sheets.filter((s) => s.kind === kind && s.index.length);
    if (!parts.length) return [];
    const join = (k: 'position' | 'normal' | 'uv' | 'uv1'): Float32Array => Float32Array.from(parts.flatMap((s) => Array.from(s[k])));
    let from = 0;
    const index = Uint32Array.from(parts.flatMap((s) => {
      const list = Array.from(s.index, (v) => v + from);
      from += s.position.length / 3;
      return list;
    }));
    return [{ kind, position: join('position'), normal: join('normal'), uv: join('uv'), uv1: join('uv1'), index }];
  };
  const [setts, stay] = [of('path_sett'), of('path_paving')];
  // the file has places for as many meshes as it had
  return setts.length + stay.length > old.length ? file : withSheets(file, PATHS, [...setts, ...stay]);
}

/** Triangles of the open ground, two to a square of so many metres. */
const SQUARE = 2;

export function mended(streets: StreetFiles, kerbs: readonly KerbLine[], buildings: readonly { ring: number[] }[], tile: { x0: number; z0: number; size: number }, map?: TownMap): StreetFiles & { report?: Report } {
  if (map) streets = { ...streets, file: inSetts(streets.file, map) };
  const m = mendRows({ sheets: sheetsOf(streets.file, READ), kerbs, buildings });
  if (!m) return streets;
  // the open ground is left out where streets cover it: that has changed
  const hide = streets.hide.slice();
  const n = tile.size / SQUARE;
  const seen = new Set<number>();
  for (const o of m.touched) {
    const [X, Z] = [o.map((p) => (p[0] - tile.x0) / SQUARE), o.map((p) => (p[1] - tile.z0) / SQUARE)];
    for (let j = Math.max(0, Math.floor(Math.min(...Z))); j <= Math.min(n - 1, Math.floor(Math.max(...Z))); j++) {
      for (let i = Math.max(0, Math.floor(Math.min(...X))); i <= Math.min(n - 1, Math.floor(Math.max(...X))); i++) {
        if (seen.has(j * n + i)) continue;
        seen.add(j * n + i);
        for (const far of [0, 1]) {
          let whole = true;
          for (let a = 0; a <= 8 && whole; a++) {
            for (let b = 0; a + b <= 8 && whole; b++) {
              const [u, w] = [0.01 + (a / 8) * 0.97, 0.01 + (b / 8) * 0.97];
              whole = m.covered(tile.x0 + (i + (far ? 1 - u : u)) * SQUARE, tile.z0 + (j + (far ? 1 - w : w)) * SQUARE);
            }
          }
          const k = (j * n + i) * 2 + far;
          if (whole) hide[k >> 3]! |= 1 << (k & 7);
          else hide[k >> 3]! &= ~(1 << (k & 7));
        }
      }
    }
  }
  return { file: withSheets(streets.file, MENDED, m.sheets), hide, report: m.report };
}

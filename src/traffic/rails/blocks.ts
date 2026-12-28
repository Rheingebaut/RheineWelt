// The main signals along a railway track, at the places where the masts stand in the world (src/world/trackside), as
// the driver sees them: red as long as another train is in the piece of track behind the signal.
import data from '@region/content/traffic/rails/trackside.json';
import type { TrackLight } from '../sim';
import type { RailPath } from './path';

/** Metres from the middle of the track to the mast; farther off it belongs to the next track. */
const BESIDE = 3.2;
/** Two masts nearer to each other than this are one signal, metres. */
const ONE = 60;
/** So far behind the next signal the piece still counts as taken, metres. */
const BEYOND = 50;

export interface BlockSignal extends TrackLight {
  /** The mast: place, and the way the trains go that it is for. */
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** Place, the way the trains go that it is for, and what it is. */
export type Mast = readonly [number, number, number, number, string, ...unknown[]];

/** `taken`: is a train between these two places, metres of the track? */
export function blockSignals(path: RailPath, taken: (from: number, to: number) => boolean, masts = data.signals as unknown as readonly Mast[]): BlockSignal[] {
  const { points } = path;
  const found: Omit<BlockSignal, 'light'>[] = [];
  for (const [x, z, dx, dz, kind] of masts) {
    if (kind !== 'main') continue;
    let [s, least] = [-1, BESIDE];
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const len = b.s - a.s;
      if (Math.abs(a.x - x) > len + BESIDE || Math.abs(a.z - z) > len + BESIDE) continue;
      const [ux, uz] = [(b.x - a.x) / len, (b.z - a.z) / len];
      const k = (x - a.x) * ux + (z - a.z) * uz;
      const off = Math.abs((z - a.z) * ux - (x - a.x) * uz);
      if (k < -1 || k > len + 1 || off >= least || ux * dx + uz * dz < 0.9) continue;
      [s, least] = [a.s + k, off];
    }
    if (s >= 0) found.push({ s, x, z, dx, dz });
  }
  found.sort((a, b) => a.s - b.s);
  const own = found.filter((f, i) => !i || f.s - found[i - 1]!.s > ONE);
  return own.map((f, i) => {
    const to = (own[i + 1]?.s ?? path.length) + BEYOND;
    return { ...f, light: () => (taken(f.s, to) ? 'red' : 'green') };
  });
}

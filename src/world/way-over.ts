// Where a mapped lane or path crosses the slope behind a pavement. The slope is painted green where the ground under it grows
// (`banks` in streets.ts); without this a strip of lawn cuts the way between the pavement and a bridge or a drive. Pure.
import type { KerbLine, RoadLine } from '../core/types';
import { placeOn, Squares, type Segment } from './lines';

const SMALL = /^(service|track|pedestrian|path|footway|cycleway|bridleway|steps)$/;
/** The way crosses the kerb at least so steeply (sine); one along the street is the pavement itself. */
const STEEP = 0.5;
/** Kerbs further off say nothing about the slope, metres. */
const FAR = 15;
const CELL = 16;

type Piece = Segment & { long: number; half: number };

/** Pieces of line, by the squares they come near to. */
function pieces(lines: readonly { line: readonly number[]; half: number }[], near: (half: number) => number): Squares<Piece> {
  const squares = new Squares<Piece>(CELL);
  for (const { line, half } of lines) {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
      const [long, r] = [Math.hypot(bx - ax, bz - az), near(half)];
      if (long < 0.01) continue;
      squares.add(Math.min(ax, bx) - r, Math.max(ax, bx) + r, Math.min(az, bz) - r, Math.max(az, bz) + r, { ax, az, bx, bz, long, half });
    }
  }
  return squares;
}

function distance(p: Piece, x: number, z: number): number {
  const t = placeOn(p, x, z);
  return Math.hypot(p.ax + (p.bx - p.ax) * t - x, p.az + (p.bz - p.az) * t - z);
}

/** Sine of the angle between two pieces. */
const across = (a: Piece, b: Piece): number => Math.abs((a.bx - a.ax) * (b.bz - b.az) - (a.bz - a.az) * (b.bx - b.ax)) / (a.long * b.long);

export function wayOver(roads: readonly Pick<RoadLine, 'class' | 'line' | 'width'>[], kerbs: readonly Pick<KerbLine, 'line'>[]): (x: number, z: number) => boolean {
  const ways = pieces(roads.filter((r) => SMALL.test(r.class)).map((r) => ({ line: r.line, half: r.width / 2 })), (half) => half);
  const stones = pieces(kerbs.map((k) => ({ line: k.line, half: 0 })), () => FAR);
  return (x, z) => {
    const [i, j] = [ways.of(x), ways.of(z)];
    const over = ways.in(i, j).filter((w) => distance(w, x, z) < w.half);
    if (!over.length) return false;
    let [kerb, near]: [Piece | null, number] = [null, FAR];
    for (const k of stones.in(i, j)) {
      const off = distance(k, x, z);
      if (off < near) [kerb, near] = [k, off];
    }
    return !!kerb && over.some((w) => across(w, kerb) > STEEP);
  };
}

// A shopping arcade with two wings and a round glass tower over its entrance in the corner (switch `arcadeHouse`,
// docs/dev/arcade-house.md): where its fronts stand, and what of the baked houses is behind them. Numbers and colours in the
// region's content/arcade-house/. Pure, no three.js.
import data from '@region/content/arcade-house/house.json';
import { businessName } from '../../core/names';
import { Frame, type XZ } from '../boulevard/plan';

interface FrontData {
  id: string;
  a: XZ;
  b: XZ;
  bays: number;
  high: number;
}
type Pair = readonly [number, number];
export const HOUSE = data as unknown as {
  name: { invented: string; name: string };
  ground: number;
  tower: XZ;
  fronts: FrontData[];
  entrance: { from: XZ; to: XZ; r: number };
  /** Middle line of the way through the house, and how far to both sides no window may hang in it. */
  way: { line: [XZ, XZ]; clear: number };
  /** Where the plain lining of the baked way goes, drawn and solid. */
  clear: XZ[][];
  mall: Pair[][];
  colours: Record<'stone' | 'smooth' | 'shade' | 'panel' | 'visor' | 'pane' | 'cap', string>;
  /** Heights above the pavement: of the shop windows, the storeys, the beam over the pillars, the windows above it. */
  wing: { shop: number; first: Pair; second: Pair; beam: number; attic: Pair };
  /** The glass tower, radius and height: what hangs below it, its rings of panes (r, y, r, y, tint; null = a dark band), galleries, cap. */
  round: { cone: Pair[]; glass: [number, number, number, number, string | null][]; galleries: { y: number[]; r: Pair }; hoops: [Pair, Pair, Pair]; cap: Pair[]; mast: number };
  gone: number[][];
};
export const FRONTS = HOUSE.fronts.map((f) => ({ ...f, frame: new Frame(f.a, f.b) }));
export const houseName = (): string => businessName({ type: 'mall', ...HOUSE.name });
/** How far the pillars stand out before the baked wall. */
export const OUT = 1;

function inWay(x: number, z: number): boolean {
  const [[ax, az], [bx, bz]] = HOUSE.way.line;
  const l = Math.hypot(bx - ax, bz - az);
  const [t, off] = [((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, ((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l];
  return t > 0 && t < l + 2 && Math.abs(off) < HOUSE.way.clear;
}

/** Is a fitting of the baked house (window, door, sign, stain) covered by a front, in the round of the entrance or in the way through? */
export function hiddenByArcade(x: number, z: number, y = -Infinity): boolean {
  if (y > HOUSE.ground + 24) return false;
  if (Math.hypot(x - HOUSE.tower[0], z - HOUSE.tower[1]) < HOUSE.entrance.r + 1.2) return true;
  if (y > -Infinity && y < HOUSE.ground + 4.5 && inWay(x, z)) return true;
  return FRONTS.some(({ frame: f }) => {
    const [dx, dz] = [x - f.a[0], z - f.a[1]];
    const out = dx * f.n[0] + dz * f.n[1];
    const t = dx * f.u[0] + dz * f.u[1];
    return out > -0.75 && out < 2.4 && t > -0.3 && t < f.long + 0.3;
  });
}
/** Does a house outline (x, z, x, z …) have a wall behind one of these? */
export const behindArcade = (ring: readonly number[]): boolean =>
  ring.some((x, i) => i % 2 === 0 && hiddenByArcade((x + ring[(i + 2) % ring.length]!) / 2, (ring[i + 1]! + ring[(i + 3) % ring.length]!) / 2));

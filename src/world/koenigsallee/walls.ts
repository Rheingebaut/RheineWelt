// The fronts of the arcades: where they stand, and what of the baked houses is behind them. Pure, no three.js.
import data from '@region/content/koenigsallee/arcades.json';
import { businessName } from '../../core/names';
import { Frame, type XZ } from '../boulevard/plan';

interface FrontData {
  id: string;
  a: XZ;
  b: XZ;
  bays: number;
  high: number;
}
export const ARCADES = data as unknown as { name: { invented: string; name: string }; ground: number; tower: XZ; fronts: FrontData[]; entrance: { from: XZ; to: XZ; r: number }; gone: number[][] };
export const ARCADE_FRONTS = ARCADES.fronts.map((f) => ({ ...f, frame: new Frame(f.a, f.b) }));
export const arcadesName = (): string => businessName({ type: 'mall', ...ARCADES.name });
/** How far the pillars stand out before the baked wall. */
export const OUT = 1;

/** Middle line of the way through the house, after the map, and how far to both sides no window may hang in it. */
const WAY: readonly [XZ, XZ] = [[-5994.8, -8244.3], [-5939, -8223.9]];
const CLEAR = 3.6;
function inWay(x: number, z: number): boolean {
  const [[ax, az], [bx, bz]] = WAY;
  const l = Math.hypot(bx - ax, bz - az);
  const [t, off] = [((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, ((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l];
  return t > 0 && t < l + 2 && Math.abs(off) < CLEAR;
}

/** Is a fitting of the baked house (window, door, sign, stain) covered by a front, in the round of the entrance or in the way through? */
export function hiddenByArcades(x: number, z: number, y = -Infinity): boolean {
  if (y > ARCADES.ground + 24) return false;
  if (Math.hypot(x - ARCADES.tower[0], z - ARCADES.tower[1]) < ARCADES.entrance.r + 1.2) return true;
  if (y > -Infinity && y < ARCADES.ground + 4.5 && inWay(x, z)) return true;
  return ARCADE_FRONTS.some(({ frame: f }) => {
    const [dx, dz] = [x - f.a[0], z - f.a[1]];
    const out = dx * f.n[0] + dz * f.n[1];
    const t = dx * f.u[0] + dz * f.u[1];
    return out > -0.75 && out < 2.4 && t > -0.3 && t < f.long + 0.3;
  });
}
/** Does a house outline (x, z, x, z …) have a wall behind one of these? */
export const behindArcades = (ring: readonly number[]): boolean =>
  ring.some((x, i) => i % 2 === 0 && hiddenByArcades((x + ring[(i + 2) % ring.length]!) / 2, (ring[i + 1]! + ring[(i + 3) % ring.length]!) / 2));

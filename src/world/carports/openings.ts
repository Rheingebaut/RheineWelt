// Where cars drive in under the carports, for whoever lays the drives (as garage doors: point, way out, width).
import type { Area } from '../dressing/site';
import { chooseCarports, type Carport } from './choose';
import type { GroundTile } from './ground';

export interface CarportOpening {
  /** The carport's id. */
  id: string;
  /** Middle of the open side, at the edge of the roof, in world metres. */
  x: number;
  z: number;
  /** The way out, one metre long. */
  nx: number;
  nz: number;
  /** Metres between the posts. */
  wide: number;
}

/** Only carports a car gets to: one that is not in the list has no drive. */
export function openingsOf(carports: readonly Carport[]): CarportOpening[] {
  return carports.filter((c) => c.reached).map((c) => {
    const [nx, nz] = [-Math.sin(c.rotation), -Math.cos(c.rotation)];
    return { id: c.id, x: c.x + (nx * c.depth) / 2, z: c.z + (nz * c.depth) / 2, nx, nz, wide: Math.max(2.3, c.width - 0.6) };
  });
}

/** Straight from the map; `not` = outlines of stop shelters, `own` = only those in this square. */
export function carportOpenings(tiles: readonly (GroundTile & { id: string })[], not?: ReadonlySet<readonly number[]>, own?: Area): CarportOpening[] {
  return openingsOf(chooseCarports(tiles, not, own)).filter((o) => !own || (o.x >= own.x0 && o.x < own.x1 && o.z >= own.z0 && o.z < own.z1));
}

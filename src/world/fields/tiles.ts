// The fields of the tiles that are drawn now: the grass keeps off them, the plants (crops.ts) stand in them.
import type { Season } from '../weather/states';
import type { Field } from './data';
import { readMap } from './map';

interface Laid {
  map: Uint8Array;
  fields: readonly Field[];
  x0: number;
  z0: number;
}

/**
 * What stands on the fields is what stands there from autumn to the end of winter. For spring and summer there are no crops
 * yet: then the fields are not shown, and the ground is as it is without them.
 */
const SHOWN: ReadonlySet<Season> = new Set<Season>(['autumn', 'winter']);
let shown = true;
/** The season comes from the calendar (docs/contracts/calendar.md); without one it stays the winter of the story. */
export const setFieldSeason = (season: Season): void => void (shown = SHOWN.has(season));
export const fieldsShown = (): boolean => shown;

const SIZE = 500;
const laid = new Map<number, Laid>();
const keyOf = (x: number, z: number): number => (Math.floor(x / SIZE) + 5000) * 10007 + Math.floor(z / SIZE) + 5000;

export const layFields = (x0: number, z0: number, map: Uint8Array, fields: readonly Field[]): void => void laid.set(keyOf(x0, z0), { map, fields, x0, z0 });
export const liftFields = (x0: number, z0: number): boolean => laid.delete(keyOf(x0, z0));

/** The tilled field at a point and the metres to its edge (up to 1.75); null = none, not their season, or the tile is not drawn. */
export function fieldAt(x: number, z: number): { field: Field; edge: number } | null {
  if (!shown) return null;
  const t = laid.get(keyOf(x, z));
  if (!t) return null;
  const { field, edge } = readMap(t.map, t.x0, t.z0, SIZE, x, z);
  return field ? { field: t.fields[field - 1]!, edge } : null;
}

/** Does no wild grass grow here? */
export const tilledAt = (x: number, z: number): boolean => laid.size > 0 && (fieldAt(x, z)?.edge ?? 0) > 0.7;

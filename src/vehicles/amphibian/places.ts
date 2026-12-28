// Where one stands on the bank for anybody to take: content of the region.
import list from '@region/content/water/amphibians.json';
import type { Stand } from '../air/stands';
import { AMPHIBIAN } from './numbers';

/** What stands there is saved with the game under this and the id of the place. */
export const MARK = 'amphibie-';
export const PLACES: readonly Stand[] = list.map((p) => ({ ...p, kind: AMPHIBIAN }));

/** For the maps. */
export const amphibianMarks = (): { id: string; kind: 'amphibian'; name: string; x: number; z: number }[] => PLACES.map(({ id, name, x, z }) => ({ id: `${MARK}${id}`, kind: 'amphibian', name, x, z }));

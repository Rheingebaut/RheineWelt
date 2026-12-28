// What the boulevard leaves out of a tile as it is read (tiles/stream.ts). The files of the world stay as they are.
import { isOn } from '../../core/switches';
import type { NearFiles } from '../tiles/near';
import { STORE } from './plan';

/** Takes mapped walls out that stand before the store's windows: they belong to a stair down to the trains that is not there. */
export function clearWalls(tile: string, f: NearFiles): void {
  if (!isOn('boulevard') || tile !== STORE.gone.tile || !f.fences) return;
  f.fences = { ...f.fences, runs: f.fences.runs.filter((r) => !STORE.gone.walls.includes(r.id ?? '')) };
}

/** Outlines of houses that go. */
export const roofsGone = (tile: string): number[][] => (isOn('boulevard') && tile === STORE.gone.tile ? STORE.gone.roofs : []);

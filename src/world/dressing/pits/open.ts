// Which pits lie open round the player, tile by tile: the arrows of the way (src/game/route.ts) leave them out.
import type { Pit } from './place';

const tiles = new Map<string, readonly Pit[]>();
/** Counts up when pits come or go. */
export const openPits = { changes: 0 };

export function setPits(tile: string, pits: readonly Pit[]): void {
  if (!pits.length && !tiles.has(tile)) return;
  if (pits.length) tiles.set(tile, pits);
  else tiles.delete(tile);
  openPits.changes++;
}

/** Does a disc touch a pit? */
export function pitAt(x: number, z: number, r: number): boolean {
  for (const list of tiles.values()) for (const p of list) if (Math.hypot(p.x - x, p.z - z) < r + Math.max(p.hx, p.hz)) return true;
  return false;
}

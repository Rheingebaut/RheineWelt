// Whether room for a vehicle can be looked for at a place yet. Asking the door earlier (`Door.fits`) makes whole tiles solid
// at once, and the game stands still for it, up to two seconds.
import type { World } from '../../world/world';

/** Tiles nearer than this to the place are made solid (MARGIN in src/world/tiles/stream.ts), metres. */
const GROUND = 30;

/** Is the ground a vehicle needs here in the physics already? */
export const isReady = (world: { isSolid?: World['isSolid'] }, x: number, z: number): boolean => [-GROUND, GROUND].every((dx) => [-GROUND, GROUND].every((dz) => world.isSolid?.(x + dx, z + dz) ?? true));

/** Seconds somebody may stand near a place whose ground does not come (a tile that cannot be loaded) before it is taken as it is. */
export const PATIENCE = 60;
/** That near its ground is surely asked for, however short the sight is set, metres. */
const NEAR = 100;

/** Has it been waited for long enough? `waited` = seconds so far with somebody near; `d` = metres to the place, `dt` = seconds since it was last asked. */
export function waitOn(place: { waited?: number }, d: number, dt: number): boolean {
  if (d < NEAR) place.waited = (place.waited ?? 0) + dt;
  return (place.waited ?? 0) < PATIENCE;
}

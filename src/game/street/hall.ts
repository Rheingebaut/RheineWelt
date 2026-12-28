// The special cars by the old roundhouse (region's content/hall/cars.json): they stand there locked, come when
// the player is near and go when he is far. Taking one is a theft like any other (door.ts, `takeable`).
import cars from '@region/content/hall/cars.json';
import type { PlayerApi, WorldApi } from '../../core/types';
import type { Door } from './door';

export interface HallStand {
  id: string;
  /** Id in src/vehicles/kinds.ts. */
  kind: string;
  x: number;
  z: number;
  /** Compass degrees. */
  nose: number;
}
export const HALL_STANDS: readonly HallStand[] = cars.stands;

const COMES = 160;
const GOES = 280;

export function createHall(c: { player: PlayerApi; world: WorldApi; door(): Door | null }): { update(dt: number): void } {
  /** Those standing there; none comes again while the player is about. */
  const given = new Set<string>();
  let look = 0;
  return {
    update(dt) {
      if ((look -= dt) > 0) return;
      look = 0.5;
      const door = c.door();
      if (!door?.exhibit) return;
      const p = c.player.getPosition();
      for (const s of HALL_STANDS) {
        const id = `hall-${s.id}`;
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (d > GOES) {
          if (given.delete(id)) door.removeLocked?.(id);
        } else if (d < COMES && !given.has(id) && !door.has(id) && c.world.standAt(s.x, s.z) !== null && (c.world.isSolid?.(s.x, s.z) ?? true)) {
          if (!door.exhibit(id, s.kind, { x: s.x, z: s.z, heading: (-s.nose * Math.PI) / 180 })) continue;
          given.add(id);
          return; // one at a time: each has to be built
        }
      }
    },
  };
}

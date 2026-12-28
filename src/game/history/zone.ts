// Quiet zones round the remembrance boards (switch `quietPlaces`, docs/dev/history.md): inside one nothing scores or
// pays, no pick-up lies there, and the player's radio and horn fall silent.
import type { Events } from '../../core/events';
import { isOn } from '../../core/switches';
import { muteHorn } from '../../player/horn';
import { BOARDS } from './boards';
import { zoneAt } from './rules';

const QUIET = isOn('quietPlaces') ? BOARDS.filter((b) => b.quiet && !b.waits) : [];

export const quietAt = (x: number, z: number): boolean => zoneAt(QUIET, x, z) !== null;

/** Call once per step with where the player is: tells radio and horn when he crosses the edge. */
export function quietZones(events: Events): (x: number, z: number) => void {
  let inside = false;
  return (x, z) => {
    if (quietAt(x, z) === inside) return;
    inside = !inside;
    muteHorn(inside);
    events.emit('place.quiet', { on: inside });
  };
}

// The ticket machines of Benrath station (switch `stationBenrath`): where they stand, so that the game can find them. The model
// is made from the same list (`ticket_machines` in benrath.json, tools/assets/station-benrath/machines.py).
import { isOn } from '../../../core/switches';
import BENRATH from '@region/content/traffic/rails/benrath.json';

/** Name of the mesh that holds the lit screens of all machines. Its `uv1` runs 0 … 1 over each screen (u to the right, v up): a
 *  picture for it is a texture with `channel = 1`. */
export const SCREEN = 'ticketscreen';
/** Size of a screen in metres. */
export const SCREEN_SIZE = [0.417, 0.37] as const;
/** Metres from the wall behind a machine to the middle of whoever uses it, and within which he can. */
const STAND = 1.25;
const REACH = 1.1;

export interface TicketMachine {
  id: string;
  /** Middle of its back, on the floor. */
  x: number;
  y: number;
  z: number;
  /** Compass direction its front looks to, degrees. */
  facing: number;
  /** Where the player stands to use it, and the compass direction he looks to. */
  stand: { x: number; y: number; z: number; compass: number };
}

/** All of them; none with the switch off. */
export const ticketMachines = (): TicketMachine[] => (!isOn('stationBenrath') ? [] : BENRATH.ticket_machines.map(({ id, x, z, floor, facing }) => {
  const a = (facing * Math.PI) / 180;
  return { id, x, y: floor, z, facing, stand: { x: x + Math.sin(a) * STAND, y: floor, z: z - Math.cos(a) * STAND, compass: (facing + 180) % 360 } };
}));

/** The machine that somebody at this place can use, or null. */
export function ticketMachineAt(p: { x: number; y: number; z: number }): TicketMachine | null {
  const away = (m: TicketMachine): number => Math.hypot(m.stand.x - p.x, m.stand.z - p.z);
  const near = ticketMachines().filter((m) => away(m) < REACH && Math.abs(m.y - p.y) < 1.5);
  return near.sort((a, b) => away(a) - away(b))[0] ?? null;
}

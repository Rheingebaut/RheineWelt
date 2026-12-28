// Who is concerned by a siren, seen from above. Pure numbers; what the drivers do about it is in src/traffic/sim.ts,
// what the player switches in index.ts.

/** A vehicle on a call. `horn`: it is heard as well, and then people stop for it instead of only making room. */
export interface Siren {
  x: number;
  z: number;
  heading: number;
  horn?: boolean;
}

export const SIREN = {
  /** Metres ahead in which cars make room, with the blue light alone and with the horn. */
  seen: 70,
  heard: 110,
  /** Nearer than this, whoever has made room stands still. */
  stands: 60,
  /** Metres beside its line in which drivers of its own direction mind it, and those who come towards it. */
  beside: 5,
  towards: 7.5,
  /** Metres before it, and beside its line, in which nobody drives or walks across. */
  across: 60,
  wide: 13,
  /** Seconds after which one drives on all the same: it may stand there with its horn on and go nowhere.
   *  Counted in looks of a driver, which come up to a third less often than their 0.1 s: 10 are about 14 on the clock. */
  patience: 10,
} as const;

/** Metres a place lies ahead of the siren, and beside its line. */
export function fromSiren(a: Siren, x: number, z: number): { ahead: number; aside: number } {
  const [fx, fz] = [-Math.sin(a.heading), -Math.cos(a.heading)];
  const [dx, dz] = [x - a.x, z - a.z];
  return { ahead: dx * fx + dz * fz, aside: Math.abs(dx * fz - dz * fx) };
}

/** It is about to come through this place: nobody goes there now. */
export function comesThrough(a: Siren, x: number, z: number): boolean {
  const { ahead, aside } = fromSiren(a, x, z);
  return !!a.horn && ahead > -3 && ahead < SIREN.across && aside < SIREN.wide;
}

/** Has a driver at this place, heading that way, to make room for it? */
export function makesRoom(a: Siren, x: number, z: number, heading: number): boolean {
  const same = Math.cos(a.heading - heading);
  const { ahead, aside } = fromSiren(a, x, z);
  if (ahead < -4 || ahead > (a.horn ? SIREN.heard : SIREN.seen)) return false;
  return same >= 0.6 ? aside <= SIREN.beside : !!a.horn && same <= -0.8 && aside <= SIREN.towards;
}

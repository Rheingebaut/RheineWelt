// The next trains at a stop of the light rail or the railway, for the boards on its platforms (src/world/underground/, src/world/main-station/): by the timetable, and for a
// train that is on its way by where it is.
import { EVERY, type RailRuns } from './runs';

export interface Departure {
  ref: string;
  to: string;
  /** Where its middle stands. */
  x: number;
  y: number;
  z: number;
  /** Until it stops there. */
  seconds: number;
}
/** Nobody waits for one that comes later. */
const LONGEST = 1200;

export function departures(rails: Pick<RailRuns, 'tracks'>, stop: string): Departure[] {
  const out: Departure[] = [];
  for (const k of rails.tracks) {
    const plan = k.plans[0];
    if ((!k.line.under && k.line.kind !== 'sbahn') || !plan) continue;
    const { length } = plan.formation.kind;
    const mark = k.path.marks(length).find((m) => m.name === stop);
    if (!mark || (k.line.turns && k.line.stops.at(-1)!.name === stop)) continue; // where it ends, nobody gets on
    const { x, y, z } = k.path.spot(mark.s - length / 2);
    const at = plan.table.timeAt(mark.s);
    const add = (seconds: number): void => {
      if (seconds >= 0 && seconds < LONGEST) out.push({ ref: k.line.ref, to: k.line.to, x, y: y ?? 0, z, seconds });
    };
    for (const r of k.runs) {
      const front = r.train?.end ?? r.plan.table.placeAt(r.t);
      // it stands there: now
      if (front < mark.s + 2) add(Math.max(0, r.plan.table.timeAt(mark.s) - r.plan.table.timeAt(front)));
    }
    const every = k.line.every ?? EVERY[k.line.kind];
    for (let n = 0; n < 2; n++) add(k.next + n * every + at);
  }
  return out.sort((a, b) => a.seconds - b.seconds);
}

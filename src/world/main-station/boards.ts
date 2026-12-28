// What the boards of the main station say: the trains the game runs by where they are, all others by the timetable of the region.
// Pure.
import type { Departure } from '../../traffic/rails/departures';
import { localOf } from '../underground/plan';
import { DATA, isParked, PASSAGE, PLATFORMS, railAt, tracksOf } from './plan';

export interface Row {
  /** `14:05` by the timetable, `3 min` or `jetzt` for a train that is on its way. */
  when: string;
  ref: string;
  to: string;
  via: string;
  track: string;
}
const HOUR = 60;
const clockOf = (minute: number): string => `${String(Math.floor(minute / HOUR) % 24).padStart(2, '0')}:${String(minute % HOUR).padStart(2, '0')}`;
const waitOf = (seconds: number): string => (seconds < 30 ? 'jetzt' : `${Math.max(1, Math.round(seconds / 60))} min`);

/** The track a train of the game stops at: the nearest one. */
export function trackOf(d: Pick<Departure, 'x' | 'z'>): string {
  const [t, u] = localOf(PASSAGE, d.x, d.z);
  let [best, name] = [9, ''];
  for (const p of PLATFORMS) for (const k of tracksOf(p)) {
    const at = railAt(p, k.side, Math.max(-50, Math.min(80, u)));
    if (at !== null && Math.abs(at - t) < best) [best, name] = [Math.abs(at - t), k.name];
  }
  return name;
}

/** All departures from here on, the soonest first; `minute` = minutes since midnight. */
export function rows(trains: readonly Departure[], minute: number, most: number): Row[] {
  const live = trains.map((d): Row => ({ when: waitOf(d.seconds), ref: d.ref, to: d.to, via: DATA.via[`${d.ref} ${d.to}`] ?? '', track: trackOf(d) }));
  const planned: { at: number; row: Row }[] = [];
  for (const q of DATA.timetable) for (let at = q.minute % q.every; at < 2 * HOUR; at += q.every) {
    const wait = at - (minute % HOUR);
    if (wait >= 0 && wait < 75) planned.push({ at: wait, row: { when: clockOf(Math.floor(minute / HOUR) * HOUR + at), ref: q.ref, to: q.to, via: q.via, track: q.track } });
  }
  planned.sort((a, b) => a.at - b.at || a.row.track.localeCompare(b.row.track));
  return [...live.slice(0, 4), ...planned.map((q) => q.row)].slice(0, most);
}

/** What the board over one track says; null = a train stands there that takes nobody. */
export function rowOf(track: string, trains: readonly Departure[], minute: number): Row | null {
  if (isParked(track)) return null;
  const mine = trains.filter((d) => trackOf(d) === track);
  return rows(mine, minute, 99).find((r) => r.track === track) ?? { when: '', ref: '', to: '', via: '', track };
}

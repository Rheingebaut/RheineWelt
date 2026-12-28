// The tunes of the band as numbers: reads content/feasts/tunes.json. Pure.
import DEF from '@region/content/feasts/tunes.json';

export interface Tune {
  id: string;
  /** Beats per bar, beats per minute, and beats before the first bar. */
  beats: number;
  tempo: number;
  pickup: number;
  /** One per bar. */
  chords: string;
  notes: string;
}
export interface Note {
  /** MIDI number; 69 = 440 Hz. */
  key: number;
  /** Beats from the start, and how many. */
  at: number;
  long: number;
}
export const TUNES: readonly Tune[] = DEF.tunes;

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function keyOf(name: string): number {
  const m = /^([A-G])(b|#)?(\d)$/.exec(name);
  if (!m) throw new Error(`no note: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]!]! + (m[2] === 'b' ? -1 : m[2] ? 1 : 0);
}
export const hertz = (key: number): number => 440 * 2 ** ((key - 69) / 12);

export function read(tune: Tune): { notes: Note[]; long: number } {
  const notes: Note[] = [];
  let at = 0;
  for (const word of tune.notes.split(/[\s|]+/).filter(Boolean)) {
    const [name, beats] = word.split(':') as [string, string];
    const long = Number(beats);
    if (!(long > 0)) throw new Error(`${tune.id}: no length: ${word}`);
    if (name !== 'r') notes.push({ key: keyOf(name), at, long });
    at += long;
  }
  return { notes, long: at };
}

/** Major chord of a bar: root and the three keys within the octave from `low`. */
export function chord(name: string, low = 55): { root: number; keys: number[] } {
  const root = keyOf(`${name}1`) + (STEPS[name]! < 5 ? 12 : 0);
  return { root, keys: [0, 4, 7].map((k) => low + ((((root + k - low) % 12) + 12) % 12)).sort((a, b) => a - b) };
}

/** The second trumpet: the next note of the chord at least a third under the first. */
export function under(key: number, keys: readonly number[]): number {
  for (let k = key - 3; k > key - 15; k--) if (keys.some((c) => (((c - k) % 12) + 12) % 12 === 0)) return k;
  return key - 12;
}

// What the player has of the speed cameras: which were found, and the best speed at each. Pure.
import type { SpeedCamera } from './rules';

export interface CameraRecord {
  found: string[];
  /** Best speed by camera, km/h. */
  best: Record<string, number>;
}

/** From the saved game, whatever stands there. */
export function readCameras(raw: unknown): CameraRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { found?: unknown; best?: unknown };
  const best = r.best && typeof r.best === 'object' ? Object.entries(r.best).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0 && e[1] < 2000) : [];
  return { found: Array.isArray(r.found) ? [...new Set(r.found.filter((f): f is string => typeof f === 'string'))] : [], best: Object.fromEntries(best) };
}

/** Writes a flash down; the best speed here before it, null the first time. */
export function noteShot(r: CameraRecord, id: string, kmh: number): { before: number | null; better: boolean } {
  const before = r.best[id] ?? null;
  const better = before === null || kmh > before;
  if (better) r.best[id] = kmh;
  if (!r.found.includes(id)) r.found.push(id);
  return { before, better };
}

/** How many of those that measure speed have flashed, of how many, and all best speeds added up. */
export function tally(r: CameraRecord, cameras: readonly SpeedCamera[]): { done: number; of: number; sum: number } {
  const all = cameras.filter((c) => c.watches !== 'red');
  const done = all.filter((c) => r.best[c.id] !== undefined);
  return { done: done.length, of: all.length, sum: done.reduce((s, c) => s + r.best[c.id]!, 0) };
}

export const nameOf = (c: SpeedCamera): string => `${c.watches === 'red' ? 'Ampelblitzer' : 'Blitzer'}${c.road ? ` ${c.road}` : ''}`;

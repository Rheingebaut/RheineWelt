// From which zoom on (pixels per metre) a symbol shows on the website's map. Pure.
import type { MapMark } from '../../src/ui/map/data';
import { MANY_KINDS, RACE_KINDS, TOWN_KINDS } from '../../src/ui/map/symbols';

/** Of a symbol, CSS pixels. */
export const SIZE = 24;

/** The first view shows the whole city: only a few of what one drives to. Stops and shops are thousands. */
export function shownFrom({ kind, star }: Pick<MapMark, 'kind' | 'star'>): number {
  if (TOWN_KINDS.includes(kind)) return 0.9;
  if (kind === 'stop') return 0.45;
  if (MANY_KINDS.includes(kind)) return 0.35;
  if (RACE_KINDS.includes(kind)) return star ? 0.05 : 0.12;
  if (kind === 'jump') return 0.08;
  return kind === 'dealer' || kind === 'tuner' ? 0.05 : 0.022;
}

/** Those with room, the first of the list first: where symbols would lie on each other the rest come from closer by. */
export function withRoom<T extends { x: number; y: number }>(list: readonly T[], gap: number): T[] {
  const out: T[] = [];
  for (const m of list) if (!out.some((o) => Math.abs(o.x - m.x) < gap && Math.abs(o.y - m.y) < gap)) out.push(m);
  return out;
}

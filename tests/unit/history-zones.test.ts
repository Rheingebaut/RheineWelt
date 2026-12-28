// No race, jump or job in the quiet zone of a remembrance place. A failure lists them: moving one is a decision
// (courses: then tools/career/economy.mjs runs again).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { zoneAt, type Board } from '../../src/game/history/rules';
import { regionDir } from '../../tools/region.mjs';

const content = join(regionDir(join(import.meta.dirname, '../..')), 'content');
const read = <T>(file: string): T => JSON.parse(readFileSync(join(content, file), 'utf8')) as T;
const boards = readdirSync(join(content, 'history/boards')).map((f) => read<Board>(`history/boards/${f}`));

/** Name and position. */
type Place = [string, number, number];
const inZone = (places: Place[]): string[] => places.flatMap(([id, x, z]) => (zoneAt(boards, x, z) ? [`${id} at ${zoneAt(boards, x, z)!.id}`] : []));

it('no race passes through a quiet zone at its start, finish or a waypoint', () => {
  const places = ['candidates', 'hand', 'motorway'].flatMap((list) => read<{ id: string; via: number[][] }[]>(`races/${list}.json`).flatMap((c) => c.via.map((p, i): Place => [`${c.id} ${i === 0 ? 'start' : i === c.via.length - 1 ? 'finish' : `point ${i}`}`, p[0]!, p[1]!])));
  expect(places.length).toBeGreaterThan(0);
  expect(inZone(places)).toEqual([]);
});

it('no jump place lies in a quiet zone', () => {
  const places = read<{ id: string; x: number; z: number; heading: number; run: number }[]>('jumps/places.json').flatMap((p): Place[] => [[`${p.id} stand`, p.x, p.z], [`${p.id} take-off`, p.x - Math.sin(p.heading) * p.run, p.z - Math.cos(p.heading) * p.run]]);
  expect(inZone(places)).toEqual([]);
});

it('no job place lies in a quiet zone', () => {
  const places: Place[] = [];
  const walk = (v: unknown, path: string): void => {
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    if (typeof o.x === 'number' && typeof o.z === 'number') places.push([`${path} ${String(o.id ?? o.name ?? '')}`, o.x, o.z]);
    for (const [k, w] of Object.entries(o)) walk(w, Array.isArray(o) ? path : `${path}.${k}`);
  };
  walk(read('jobs/places.json'), 'places');
  walk(read('jobs/lines.json'), 'lines');
  expect(places.length).toBeGreaterThan(0);
  expect(inZone(places)).toEqual([]);
});

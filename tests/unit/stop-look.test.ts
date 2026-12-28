// The boards of the stops: every stop of the region has one, other posts keep their signs.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { Placed } from '../../src/world/dressing/catalogue';
import { printItems, stopName, type Flags } from '../../src/world/dressing/stop-look';

const flags = JSON.parse(readFileSync('public/models/signs/south/flags.json', 'utf8')) as Flags;
const post = (...cells: string[]): Placed => ({ id: 'p', model: 'x', x: 0, y: 0, z: 0, yaw: 0, signs: { faces: cells.map((cell) => ({ cell })) } }) as unknown as Placed;

test('every stop in the sign facts has a board, inside the picture, and there is a timetable', () => {
  const facts = readFileSync('public/models/signs/south/signs.json', 'utf8');
  const names = new Set([...facts.matchAll(/"stop:([^"]+)"/g)].map((m) => m[1]!));
  expect(names.size).toBeGreaterThan(20);
  for (const n of names) expect(flags.cells, n).toHaveProperty([n]);
  expect(flags.cells).toHaveProperty(['']);
  for (const [u0, v0, u1, v1] of Object.values(flags.cells)) expect(0 < u0 && u0 < u1 && u1 < 1 && 0 < v0 && v0 < v1 && v1 < 1).toBe(true);
});

test('only a post with nothing but the stop on it changes', () => {
  expect(stopName(post('224', 'stop:Orangerie'), flags)).toBe('Orangerie');
  expect(stopName(post('224', 'stop:Orangerie', '283'), flags)).toBeNull();
  expect(stopName(post('224', 'stop:Nowhere'), flags)).toBeNull();
  expect(stopName(post('224'), flags)).toBeNull();
  expect(stopName(post('224', 'stop:Orangerie'), null)).toBeNull();
});

test('board and timetable carry the names of the plates they replace', () => {
  const items = [...printItems([post('224', 'stop:Orangerie'), post('283')], flags, () => new THREE.Matrix4())];
  expect(items.map((i) => i.id)).toEqual(['p#sign0', 'p#sign1']);
});

test('a stop placed with a sign of its own gets the board where there is one for its name', () => {
  const list = JSON.parse(readFileSync('regions/de-0211-duesseldorf/content/traffic/stop-signs.json', 'utf8')) as { stops: Record<string, string[]> };
  const known = Object.entries(list.stops).find(([, v]) => v[0]! in flags.cells)!;
  const other = Object.entries(list.stops).find(([, v]) => !(v[0]! in flags.cells))!;
  const at = (id: string): Placed => ({ id, model: 'sign-stop-post', x: 0, y: 0, z: 0, stop: true }) as unknown as Placed;
  expect(stopName(at(known[0]), flags)).toBe(known[1][0]);
  expect(stopName(at(other[0]), flags)).toBeNull();
  expect(stopName(at('nothing'), flags)).toBeNull();
});

// The list of fixed speed cameras (tools/traffic/speed_cameras.py): what the game relies on.
import { expect, it } from 'vitest';
import data from '../../content/speed-cameras.json';

const apart = (a: number, b: number): number => Math.abs(((((a - b + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI);
const byId = new Map(data.cameras.map((c) => [c.id, c]));

it('keeps the ids that saved games know', () => {
  expect(byId.size).toBe(data.cameras.length);
  for (const id of ['n1017202828', 'n11498442555', 'n3385740659', 'n474397327', 'n5232579555']) expect(byId.has(id), id).toBe(true);
});

it('every camera looks at the cars it catches, not after them', () => {
  for (const c of data.cameras) {
    expect(c.catches.length, c.id).toBeGreaterThan(0);
    expect(Math.min(...c.catches.map((h) => apart(c.turn, h + Math.PI))), c.id).toBeLessThan(Math.PI / 3);
  }
});

it('has a limit wherever speed is measured, and none where only the red light is watched', () => {
  for (const c of data.cameras) {
    if (c.watches === 'red') expect(c.limit, c.id).toBeUndefined();
    else expect([30, 50, 60, 70, 80, 100, 120], c.id).toContain(c.limit);
  }
});

it('a twin stands by its partner, for the same cars and the same limit', () => {
  for (const c of data.cameras) {
    if (!c.twin) continue;
    const o = byId.get(c.twin)!;
    expect(Math.hypot(o.x - c.x, o.z - c.z), c.id).toBeLessThan(26);
    expect([o.limit, o.twin], c.id).toEqual([c.limit, undefined]);
  }
});

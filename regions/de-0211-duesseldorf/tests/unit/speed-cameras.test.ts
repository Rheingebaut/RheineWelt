// The list of fixed speed cameras (tools/traffic/speed_cameras.py): what the game relies on.
import { expect, it } from 'vitest';
import data from '../../content/speed-cameras.json';

const apart = (a: number, b: number): number => Math.abs(((((a - b + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI);
const ids = new Set(data.cameras.map((c) => c.id));

it('keeps the ids that saved games know', () => {
  expect(ids.size).toBe(data.cameras.length);
  for (const id of ['n1017202828', 'n11498442555', 'n3385740659', 'n474397327', 'n5232579555']) expect(ids.has(id), id).toBe(true);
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
    else expect([30, 40, 50, 60, 70, 80, 100, 120], c.id).toContain(c.limit);
  }
});

it('no two stand for the same cars at the same place', () => {
  for (const c of data.cameras) for (const o of data.cameras) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 26) expect(apart(o.catches[0]!, c.catches[0]!), `${c.id} ${o.id}`).toBeGreaterThan(0.8);
});

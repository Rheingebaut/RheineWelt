import { expect, it } from 'vitest';
import { isReady, PATIENCE, waitOn } from '../../../src/game/street/ready';

it('room is looked for only where every tile a vehicle would make solid is solid already', () => {
  const world = { isSolid: (x: number): boolean => x < 200 }; // the tile from x = 200 on is still on its way
  expect(isReady(world, 100, 50)).toBe(true);
  expect(isReady(world, 180, 50)).toBe(false); // 20 m before it: a vehicle there would force it
  expect(isReady(world, 260, 50)).toBe(false);
  expect(isReady({}, 0, 0)).toBe(true); // a world without tiles
});

it('ground that never comes is waited for a minute with somebody near, not for ever', () => {
  const place: { waited?: number } = {};
  for (let t = 0; t < 600; t += 0.5) expect(waitOn(place, 250, 0.5)).toBe(true); // far off nothing is lost yet
  let waited = 0;
  while (waitOn(place, 40, 0.5)) expect((waited += 0.5)).toBeLessThan(PATIENCE);
  expect(waitOn(place, 250, 0.5)).toBe(false); // and it stays so
});

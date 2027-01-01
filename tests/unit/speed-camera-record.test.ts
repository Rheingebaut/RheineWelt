// Speed cameras: what is kept in the saved game.
import { expect, it } from 'vitest';
import { nameOf, noteShot, readCameras, tally } from '../../src/game/speed-cameras/record';
import type { SpeedCamera } from '../../src/game/speed-cameras/rules';

const camera = (id: string, watches: SpeedCamera['watches'] = 'speed'): SpeedCamera => ({ id, x: 0, z: 0, road: 'Teststraße', kind: 'box', watches, catches: [0], turn: 0 });

it('keeps the best speed of each camera and adds them up', () => {
  const r = readCameras(null);
  expect(noteShot(r, 'a', 87)).toEqual({ before: null, better: true });
  expect(noteShot(r, 'a', 80)).toEqual({ before: 87, better: false });
  expect(noteShot(r, 'a', 120)).toEqual({ before: 87, better: true });
  noteShot(r, 'b', 60);
  expect(r).toEqual({ found: ['a', 'b'], best: { a: 120, b: 60 } });
  expect(tally(r, [camera('a'), camera('b', 'both'), camera('c'), camera('d', 'red')])).toEqual({ done: 2, of: 3, sum: 180 });
  expect(readCameras(JSON.parse(JSON.stringify(r)))).toEqual(r);
});

it('reads whatever stands in an old or broken save', () => {
  for (const raw of [undefined, 3, 'x', [], { found: 3, best: [1, 'x'] }, { best: { a: -4, b: 'x', c: null } }]) expect(tally(readCameras(raw), [camera('a')]).sum).toBe(0);
  expect(readCameras({ found: ['a', 'a', 4] }).found).toEqual(['a']);
});

it('names a red-light camera as one', () => {
  expect(nameOf(camera('a', 'red'))).toBe('Ampelblitzer Teststraße');
  expect(nameOf({ ...camera('a', 'both'), road: '' })).toBe('Blitzer');
});

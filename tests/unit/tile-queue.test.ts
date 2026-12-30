// What waits for a tile worker goes in the order it is needed (src/world/tiles/queue.ts).
import { expect, it } from 'vitest';
import { Waiting } from '../../src/world/tiles/queue';

it('sends what is needed first, a few at a time, and nobody is forgotten', () => {
  const sent: number[] = [];
  const w = new Waiting<number>((q) => sent.push(q), (q) => q);
  for (const q of [9, 8, 7, 1, 5]) w.add(q);
  expect(sent).toEqual([9, 8]);
  w.answered();
  expect(sent).toEqual([9, 8, 1]);
  for (let i = 0; i < 5; i++) w.answered();
  expect(sent).toEqual([9, 8, 1, 5, 7]);
  w.add(3);
  expect(sent.at(-1)).toBe(3);
});

it('starts anew with a new worker, and one without a rank goes all the same', () => {
  const sent: string[] = [];
  const w = new Waiting<string>((q) => sent.push(q), () => Infinity, 1);
  w.add('a');
  w.add('b');
  w.clear();
  w.add('c');
  w.answered();
  expect(sent).toEqual(['a', 'c']);
});

// The slice of loading work in a picture is shared by everybody who loads (src/world/tiles/pace.ts).
import { afterEach, expect, it, vi } from 'vitest';
import { breathe, hurry, nextPicture, picture, setStreaming, sliceBefore, tidy } from '../../src/world/tiles/pace';

let now = 0;
vi.spyOn(performance, 'now').mockImplementation(() => now);
const settle = async (): Promise<void> => {
  for (let i = 0; i < 24; i++) await new Promise((r) => setImmediate(r));
};
afterEach(async () => {
  setStreaming(false);
  await settle();
});

/** Loaders with steps of `ms`; the time each picture spends on them, until all are done. */
async function load(loaders: number, steps: number, ms: number, pause: typeof breathe): Promise<{ spent: number[]; done: number[] }> {
  setStreaming(true);
  now += 1000;
  const done = new Array<number>(loaders).fill(0);
  const all = done.map(async (_, k) => {
    for (let i = 0; i < steps; i++) {
      await pause();
      now += ms;
      done[k]!++;
    }
  });
  await settle();
  const spent: number[] = [];
  while (done.some((n) => n < steps) && spent.length < 1000) {
    now += 12; // the rest of the picture
    const t = now;
    picture();
    await settle();
    spent.push(now - t);
  }
  await Promise.all(all);
  return { spent, done };
}

it('ten loaders take no longer in a picture than one', async () => {
  for (const n of [1, 10]) {
    const { spent, done } = await load(n, 20, 1, breathe);
    expect(Math.max(...spent)).toBeLessThanOrEqual(6);
    expect(done).toEqual(new Array(n).fill(20));
    expect(spent.length, 'the time is used').toBeLessThanOrEqual(n * 5);
  }
});

it('when it presses, a picture gives more time to loading, and no more than that', async () => {
  hurry(true);
  const { spent } = await load(2, 30, 1, breathe);
  hurry(false);
  expect(Math.max(...spent)).toBeGreaterThan(6);
  expect(Math.max(...spent)).toBeLessThanOrEqual(19);
});

it('gives more time the sooner a gap comes', () => {
  expect([Infinity, 8, 3].map((s) => sliceBefore(s))).toEqual([5, 12, 18]);
  expect(sliceBefore(3, 12)).toBe(12);
});

it('taking a tile apart has a small slice of its own and always gets on', async () => {
  const { spent, done } = await load(1, 40, 0.2, tidy);
  expect(done).toEqual([40]);
  expect(Math.max(...spent)).toBeLessThanOrEqual(0.7);
  const big = await load(1, 5, 3, tidy);
  expect(big.done).toEqual([5]);
  expect(Math.max(...big.spent)).toBeLessThanOrEqual(3.1);
});

it('gives loading a share of a slow picture, so that the world still arrives', async () => {
  setStreaming(true);
  let steps = 0;
  const all = (async () => {
    for (let i = 0; i < 40; i++) {
      await breathe();
      now += 1;
      steps++;
    }
  })();
  await settle();
  const before = steps;
  for (let i = 0; i < 2; i++) {
    now += 66;
    picture();
    await settle();
  }
  expect(steps - before).toBeGreaterThanOrEqual(30);
  now += 66;
  picture();
  await all;
});

it('a big step has a picture for itself, and nobody is left out', async () => {
  const { spent, done } = await load(4, 5, 30, breathe);
  expect(Math.max(...spent)).toBe(30);
  expect(done).toEqual([5, 5, 5, 5]);
});

it('`nextPicture` never goes on in the same picture', async () => {
  const { spent } = await load(1, 7, 0.1, nextPicture);
  expect(spent.length).toBe(7);
});

it('behind the progress bar everything runs through', async () => {
  setStreaming(true);
  let steps = 0;
  const all = [0, 1, 2].map(async () => {
    for (let i = 0; i < 5; i++) {
      await nextPicture();
      now += 50;
      steps++;
    }
  });
  await settle();
  expect(steps).toBe(0);
  setStreaming(false);
  await Promise.all(all);
  expect(steps).toBe(15);
});

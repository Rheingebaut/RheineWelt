import { expect, it } from 'vitest';
import { limited } from '../../src/core/fetch-limit';

const later = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

it('keeps the rest waiting, and lets them all through', async () => {
  let open = 0;
  let most = 0;
  const ask = limited(async () => {
    most = Math.max(most, ++open);
    await later();
    open--;
    return new Response('ok');
  }, 3);
  const all = await Promise.all(Array.from({ length: 20 }, () => ask('x')));
  expect(all).toHaveLength(20);
  expect(most).toBe(3);
});

it('asks once more when the network drops a request, and gives the slot back when that fails too', async () => {
  let n = 0;
  const ask = limited(async (url) => {
    if (url === 'gone' || n++ === 0) throw new TypeError('Failed to fetch');
    return new Response('ok');
  }, 1, 1000, 0);
  expect((await ask('once')).ok).toBe(true);
  await expect(ask('gone')).rejects.toThrow('Failed to fetch');
  expect((await ask('after')).ok).toBe(true);
});

it('gives up on a request that is never answered', async () => {
  const ask = limited((_, init) => new Promise((_, no) => init!.signal!.addEventListener('abort', () => no(init!.signal!.reason))), 1, 10, 0);
  await expect(ask('x')).rejects.toThrow('no answer');
});

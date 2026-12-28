import { gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { bundled, partsOf } from '../../src/world/bundles';

function pack(files: Record<string, string>): Buffer {
  const head: Record<string, [number, number]> = {};
  let at = 0;
  for (const [k, v] of Object.entries(files)) head[k] = [at, ((at += v.length), v.length)];
  const h = Buffer.from(JSON.stringify({ files: head }));
  const n = Buffer.alloc(4);
  n.writeUInt32LE(h.length);
  return gzipSync(Buffer.concat([n, h, Buffer.from(Object.values(files).join(''))]));
}

it('knows the tile and the kind of a file', () => {
  expect(partsOf('tiles/3_-4/height.bin')).toEqual({ id: '3_-4', kind: 'tiles/height.bin' });
  expect(partsOf('barriers/-1_2.json')).toEqual({ id: '-1_2', kind: 'barriers.json' });
  expect(partsOf('houses/kit/kit.glb')).toBeNull();
});

it('answers from the start pack and the tile bundles, and asks for the file itself where they do not help', async () => {
  const asked: string[] = [];
  const served: Record<string, Buffer | string> = {
    'http://x/w/bundle/start.a': pack({ 'houses/kit/kit.glb': 'kit' }),
    'http://x/w/bundle/1_1.b': pack({ 'tiles/1_1/height.bin': 'high', 'barriers/1_1.json': '[]' }),
    'http://x/w/bundle/2_2.c': '<!doctype html>',
  };
  const ask = (async (u: RequestInfo | URL) => {
    asked.push(String(u));
    const file = served[String(u)];
    return new Response(typeof file === 'string' ? file : file ? new Uint8Array(file) : 'file');
  }) as typeof fetch;
  const spec = { path: 'bundle', holds: ['tiles/height.bin', 'barriers.json'], tiles: { '1_1': '1_1.b', '2_2': '2_2.c' }, start: 'start.a' };
  const get = bundled('/w', spec, ask, 'http://x/');
  const text = async (u: string): Promise<string> => (await get(u)).text();
  expect(await text('/w/houses/kit/kit.glb')).toBe('kit');
  expect(await text('/w/tiles/1_1/height.bin')).toBe('high');
  expect(await text('http://x/w/barriers/1_1.json')).toBe('[]');
  expect(asked).toEqual(['http://x/w/bundle/start.a', 'http://x/w/bundle/1_1.b']);
  expect(await text('/w/tiles/1_1/ground.webp')).toBe('file'); // not held
  expect(await text('/w/tiles/2_2/height.bin')).toBe('file'); // the bundle is no bundle
  expect(await text('/other/tiles/1_1/height.bin')).toBe('file');
});

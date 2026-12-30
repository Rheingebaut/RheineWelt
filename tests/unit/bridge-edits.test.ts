import { afterEach, expect, test, vi } from 'vitest';
import { readEdits, type BridgeEdit, type BridgesEntry } from '../../src/world/bridges';

const edit = (x: number): BridgeEdit => ({ carve: [], hideRoads: [[[x, 0]]], settle: { minDrop: 1, radius: 0, keep: [], drops: [] } });
const entry = (edits?: string): BridgesEntry => ({ path: 'bridges', tiles: ['a', 'b', 'c'].map((id) => ({ id, model: false })), bytes: 0, credit: '', ...(edits && { edits }) });

/** A world folder; what is not in it answers like the dev server: the page instead of an error. */
function serve(files: Record<string, unknown>): string[] {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return url in files ? new Response(JSON.stringify(files[url]), { headers: { 'content-type': 'application/json' } }) : new Response('<html>', { headers: { 'content-type': 'text/html' } });
  });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  return asked;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('one request where the world has the combined file', async () => {
  const asked = serve({ 'w/edits.json': { version: 1, tiles: { a: edit(1), b: null, c: edit(3) } } });
  const edits = await readEdits('w', entry('edits.json'));
  expect(asked).toEqual(['w/edits.json']);
  expect(edits.get('a')).toEqual(edit(1));
  expect(edits.get('b')!.hideRoads).toEqual([]);
  expect(edits.size).toBe(3);
});

test('a world without the combined file is asked tile by tile', async () => {
  const asked = serve({ 'w/a/edit.json': edit(1), 'w/b/edit.json': edit(2) });
  const edits = await readEdits('w', entry());
  expect(asked.sort()).toEqual(['w/a/edit.json', 'w/b/edit.json', 'w/c/edit.json']);
  expect(edits.get('b')).toEqual(edit(2));
  expect(edits.get('c')!.hideRoads).toEqual([]);
});

test('what the combined file does not hold, or a file that is missing, comes from the tiles', async () => {
  const asked = serve({ 'w/edits.json': { version: 1, tiles: { a: edit(1), b: edit(2) } }, 'w/c/edit.json': edit(3) });
  expect((await readEdits('w', entry('edits.json'))).get('c')).toEqual(edit(3));
  expect(asked).toEqual(['w/edits.json', 'w/c/edit.json']);
  serve({ 'w/a/edit.json': edit(1) });
  expect((await readEdits('w', entry('edits.json'))).get('a')).toEqual(edit(1));
});

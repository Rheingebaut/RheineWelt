// Many small files of a world as few (docs/contracts/world.md, "Bundles"): one bundle per tile with the
// files that say what is there and what holds a wheel, and one start pack with what is needed round the
// start. A bundle only repeats files of the world, so whatever is not in one, or a bundle that does not
// come, is asked for as the file itself. Pure: used by the page and by both workers.

/** `bundles` in the manifest (tools/world/bundle.py writes it). */
export interface BundleSpec {
  path: string;
  /** Which files of a tile are in its bundle: `tiles/height.bin`, `barriers.json`, `bridges/edit.json`, … */
  holds: string[];
  /** Tile id → file of its bundle. */
  tiles: Record<string, string>;
  /** File of the start pack. */
  start?: string;
}

import { until } from './give-up';

type Files = Map<string, Uint8Array<ArrayBuffer>>;

/** Unpacks a bundle: gzip of a header length (uint32), the header `{files: {path: [from, length]}}` and the files. */
export async function openBundle(packed: Response): Promise<Files> {
  if (!packed.ok || !packed.body) throw new Error(`bundle: ${packed.status}`);
  const all = new Uint8Array(await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = new DataView(all.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))) as { files: Record<string, [number, number]> };
  return new Map(Object.entries(head.files).map(([path, [from, length]]) => [path, all.subarray(4 + n + from, 4 + n + from + length)]));
}

/** `tiles/3_-4/height.bin` → tile `3_-4`, kind `tiles/height.bin`; `far/3_-4.bin` → kind `far.bin`. */
export function partsOf(path: string): { id: string; kind: string } | null {
  const m = /^([a-z]+)\/(-?\d+_-?\d+)(\/|(?=\.))(.+)$/.exec(path);
  return m && { id: m[2]!, kind: m[1]! + m[3]! + m[4]! };
}

const TYPES: Record<string, string> = { json: 'application/json', webp: 'image/webp', png: 'image/png' };
/** Tile bundles kept unpacked. */
const KEPT = 40;
/** The start pack is let go after this long, milliseconds: it has served its purpose. */
const START_KEPT = 180_000;

/** `fetch` that answers from the bundles of the world under `base` what they hold. */
export function bundled(base: string, spec: BundleSpec, ask: typeof fetch, here: string = globalThis.location?.href): typeof fetch {
  const root = new URL(`${base}/`, here).href;
  const holds = new Set(spec.holds);
  /** `users`: how many wait for it; when all of them have given up, it is not read to the end. */
  const kept = new Map<string, { files: Promise<Files | null>; users: number; stop: AbortController }>();
  const open = (file: string, signal?: AbortSignal): Promise<Files | null> =>
    ask(`${root}${spec.path}/${file}`, signal && { signal })
      .then(openBundle)
      .catch((e: unknown) => {
        if (signal?.aborted) return null;
        console.warn(`world: bundle ${file} not read, its files are asked for one by one: ${e instanceof Error ? e.message : String(e)}`);
        return null;
      });
  let start = spec.start ? open(spec.start) : null;
  if (start) setTimeout(() => (start = null), START_KEPT);
  const tileBundle = (file: string, signal?: AbortSignal | null): Promise<Files | null> => {
    let b = kept.get(file);
    if (b) kept.delete(file);
    else {
      const stop = new AbortController();
      const made = (b = { files: open(file, stop.signal), users: 0, stop });
      void made.files.then(() => (made.users = Infinity)); // there: nothing to end any more
    }
    kept.set(file, b);
    if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
    const mine = b;
    mine.users++;
    return until(mine.files, signal ?? undefined).catch((e: unknown) => {
      if (--mine.users === 0) {
        mine.stop.abort();
        if (kept.get(file) === mine) kept.delete(file);
      }
      throw e;
    });
  };
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), here).href;
    if (!url.startsWith(root) || (init?.method && init.method !== 'GET')) return ask(input, init);
    const path = url.slice(root.length);
    if (path.startsWith(`${spec.path}/`)) return ask(input, init);
    let found = (await start)?.get(path);
    init?.signal?.throwIfAborted();
    if (!found) {
      const p = partsOf(path);
      const file = p && holds.has(p.kind) ? spec.tiles[p.id] : undefined;
      if (file) found = (await tileBundle(file, init?.signal))?.get(path);
    }
    if (!found) return ask(input, init);
    // a copy: who reads it may hand the bytes on to a worker
    return new Response(found.slice(), { headers: { 'content-type': TYPES[path.slice(path.lastIndexOf('.') + 1)] ?? 'application/octet-stream' } });
  };
}

let installed = false;

/** Once in the page and in each worker, when the manifest is known. A world without bundles changes nothing. */
export function useBundles(base: string, spec: BundleSpec | undefined): void {
  if (!spec || installed) return;
  installed = true;
  globalThis.fetch = bundled(base, spec, globalThis.fetch.bind(globalThis));
}

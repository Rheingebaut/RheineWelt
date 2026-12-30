// Ending work that nobody needs any more: a tile somebody has passed stops being read, unpacked, built and sent. Each
// try to bring in a tile has a signal; whoever works on it looks at the signal between two steps. Pure: no three.js,
// used by the page and by the workers.
import { read } from './files';

/** The reason a signal gives when a tile is given up. It is no failure: nobody warns, and nothing is tried later because of it. */
export const LEFT_BEHIND = Symbol('left behind');

/** What `p` gives, or at once the reason of the signal: whoever only waits need not wait for what goes nowhere. */
export function until<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p;
  return new Promise((yes, no) => {
    const stop = (): void => no(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
    void p.then(yes, no).finally(() => signal.removeEventListener('abort', stop));
  });
}

type Rest = () => Promise<void> | undefined;

/** The pause between two steps of a loader (tiles/pace.ts), before and after which it ends when the signal says so. */
export function resting(rest: Rest, signal?: AbortSignal): Rest {
  if (!signal) return rest;
  return () => {
    signal.throwIfAborted();
    return rest()?.then(() => signal.throwIfAborted());
  };
}

/** One signal hands its end on to another. */
export function follow(signal: AbortSignal | undefined, stop: AbortController): void {
  if (signal?.aborted) stop.abort(signal.reason);
  else signal?.addEventListener('abort', () => stop.abort(signal.reason), { once: true });
}

/** In a worker: lets messages in, also the one that ends this work, before a long step. */
export async function turn(signal?: AbortSignal): Promise<void> {
  if (!signal) return;
  await new Promise((r) => setTimeout(r, 0));
  signal.throwIfAborted();
}

/** Reads a model and unpacks it; what is given up while it is read is not unpacked. */
export async function readModel<G>(loader: { parseAsync(file: ArrayBuffer, path: string): Promise<G> }, url: string, signal?: AbortSignal): Promise<G> {
  const file = await (await read(url, signal)).arrayBuffer();
  signal?.throwIfAborted();
  return loader.parseAsync(file, url.slice(0, url.lastIndexOf('/') + 1));
}

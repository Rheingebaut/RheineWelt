// One limit for the requests of the page, and of each worker: a browser refuses requests when very many are open
// (net::ERR_INSUFFICIENT_RESOURCES), and one that is never answered must not hold its asker for ever.

/** Requests that wait for their answer at the same time. */
export const OPEN_AT_ONCE = 32;
/** Milliseconds a request may wait for its answer to begin. */
export const STALL = 60_000;

/** `fetch` with the limit: the rest wait their turn, and one that the network drops is asked once more. */
export function limited(ask: typeof fetch, atOnce = OPEN_AT_ONCE, stall = STALL, pause = 500): typeof fetch {
  let open = 0;
  const waiting: (() => void)[] = [];
  const once: typeof fetch = async (input, init) => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(new Error(`no answer in ${stall / 1000} s`)), stall);
    try {
      return await ask(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, stop.signal]) : stop.signal });
    } finally {
      clearTimeout(timer); // the body may take as long as it takes
    }
  };
  return async (input, init) => {
    if (open >= atOnce) await new Promise<void>((r) => waiting.push(r));
    else open++;
    try {
      init?.signal?.throwIfAborted(); // given up while it waited
      try {
        return await once(input, init);
      } catch (e) {
        if (init?.signal?.aborted) throw e;
        await new Promise((r) => setTimeout(r, pause));
        return await once(input, init);
      }
    } finally {
      const next = waiting.shift();
      if (next) next();
      else open--;
    }
  };
}

/** Once at the start of the page and of each worker: from now on every `fetch` goes through the limit. */
export function limitFetch(): void {
  globalThis.fetch = limited(globalThis.fetch.bind(globalThis));
}

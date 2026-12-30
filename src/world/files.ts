// Reading files, and answering from a worker. Pure: no three.js.

export async function read(url: string, signal?: AbortSignal): Promise<Response> {
  const r = await fetch(url, signal && { signal });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r;
}

interface Answer {
  ticket: number;
  error?: string;
}

/** To a worker that answers by `serve`: nobody waits for this ticket any more. It is answered all the same, soon and with an error. */
export interface Cancel {
  cancel: number;
}

/** In a worker: answers every message with what `work` makes of it. The pictures and lists of numbers in `parts` are handed over, not copied. */
export function serve<Q extends { ticket: number }, A extends Answer>(work: (q: Q, signal: AbortSignal) => Promise<A>, parts: (a: Partial<A>) => unknown[]): void {
  const open = new Map<number, AbortController>();
  self.onmessage = (e: MessageEvent<Q | Cancel>) => {
    if ('cancel' in e.data) return open.get(e.data.cancel)?.abort(new Error('given up'));
    const q = e.data;
    const stop = new AbortController();
    open.set(q.ticket, stop);
    void work(q, stop.signal)
      .catch((err): Answer => ({ ticket: q.ticket, error: String(err) }))
      .then((a) => {
        open.delete(q.ticket);
        const move = parts(a as Partial<A>).flatMap((v) => (ArrayBuffer.isView(v) ? v.buffer : typeof v === 'object' && v ? v : []));
        (self as unknown as { postMessage(m: unknown, t: unknown[]): void }).postMessage(a, move);
      });
  };
}

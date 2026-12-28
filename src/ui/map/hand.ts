// Whoever paints for pictures.ts: the worker, or the same code beside the game where a browser cannot do that.
import { dataUrl } from '../../core/base';
import type { Line, MapData } from './data';
import { Drawer, type Job, type Picture } from './drawing';
import { buffersOf, packLines, packMap, unpackMap } from './pack';
import type { Order, Painted } from './worker';

export interface Hand {
  addHouses(houses: Line[]): void;
  /** Rejects when it cannot paint at all; then another hand has to do it. */
  paint(job: Job): Promise<Picture>;
}

/** Null where a worker cannot draw. */
export function workerHand(data: MapData): Hand | null {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !('transferToImageBitmap' in OffscreenCanvas.prototype)) return null;
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const open = new Map<number, { done: (p: Picture) => void; fail: (e: Error) => void }>();
  let ticket = 0;
  let broken: Error | null = null;
  const send = (o: Order): void => worker.postMessage(o, 'job' in o ? [] : buffersOf(o));
  worker.onmessage = ({ data: { ticket, picture } }: MessageEvent<Painted>) => {
    open.get(ticket)?.done(picture);
    open.delete(ticket);
  };
  worker.onerror = (e) => {
    broken = new Error(`map worker: ${e.message}`);
    worker.terminate();
    for (const o of open.values()) o.fail(broken);
    open.clear();
  };
  send({ map: packMap(data), face: new URL(dataUrl('/fonts/barlow-semi-condensed-latin-600-normal.woff2'), location.href).href });
  return {
    addHouses: (houses) => broken ?? send({ houses: packLines(houses) }),
    paint: (job) =>
      new Promise((done, fail) => {
        if (broken) return fail(broken);
        open.set(++ticket, { done, fail });
        send({ job, ticket });
      }),
  };
}

export function ownHand(data: MapData): Hand {
  const drawer = new Drawer(unpackMap(packMap(data))); // the same clean numbers as in the worker
  return {
    addHouses: (houses) => drawer.addHouses(houses),
    paint: (job) => new Promise((done, fail) => setTimeout(() => {
      try {
        done(drawer.paint(job));
      } catch (e) {
        fail(e as Error);
      }
    })),
  };
}

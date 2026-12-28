// Skins of papier-mâché figures (sculpt.ts), made in a worker. The worker starts with the first figure asked for.
import type { Sculpture, Skin } from './sculpt';

let worker: Worker | null = null;
let last = 0;
const waiting = new Map<number, (skin: Skin) => void>();

export function carve(figure: Sculpture, cell: number): Promise<Skin> {
  if (!worker) {
    worker = new Worker(new URL('./sculpt-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<{ id: number; skin: Skin }>) => {
      waiting.get(data.id)?.(data.skin);
      waiting.delete(data.id);
    };
    worker.onerror = (e) => console.warn('event: a figure could not be made', e.message);
  }
  const id = ++last;
  return new Promise((done) => {
    waiting.set(id, done);
    worker!.postMessage({ id, figure, cell });
  });
}

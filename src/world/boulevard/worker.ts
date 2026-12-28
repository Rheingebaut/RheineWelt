// Builds the parts of the boulevard beside the game, so that the picture never waits for a window full of toys.
import { make, type Job } from './make';

const here = self as unknown as { onmessage: ((e: MessageEvent<{ n: number; job: Job }>) => void) | null; postMessage(m: unknown, move: Transferable[]): void };
here.onmessage = ({ data: { n, job } }) => {
  const made = make(job);
  here.postMessage({ n, made }, made.flatMap((o) => [o.position, o.normal, o.aAt, o.color, o.aGlow, ...(o.moves ? [o.moves] : [])].map((a) => a.buffer as ArrayBuffer)));
};

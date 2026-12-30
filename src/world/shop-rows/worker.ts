// Builds the shop rows beside the game, so that the picture never waits for them.
import { make, type Job } from './make';

const here = self as unknown as { onmessage: ((e: MessageEvent<{ n: number; job: Job }>) => void) | null; postMessage(m: unknown, move: Transferable[]): void };
here.onmessage = ({ data: { n, job } }) => {
  const made = make(job);
  here.postMessage({ n, made }, made.flatMap((o) => [o.position, o.normal, o.aAt, o.color, o.aGlow].map((a) => a.buffer as ArrayBuffer)));
};

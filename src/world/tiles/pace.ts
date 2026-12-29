// Work that would stall the picture is cut into slices: long loaders call `await breathe()`
// between steps. While the world first loads (behind the progress bar) it lets them run through;
// once the game runs, each picture gets one slice of a few milliseconds, which all loaders share.

/** Milliseconds of loading work per picture, all loaders together. A single step can take longer: keep the steps small. */
const SLICE = 5;
/** The same while somebody is about to get where nothing stands yet: a missing road is worse than a slower picture. */
const HURRY = 18;
/** Where pictures come slowly, a share of each goes to loading, or the world arrives ever later; but at most this. */
const SHARE = 0.25;
const MOST = 20;
let least = SLICE;
let slice = SLICE;
let drawn = 0;

/** Called by the tile loader: is what comes in next needed within moments? */
export const hurry = (on: boolean, ms = HURRY): void => {
  least = on ? ms : SLICE;
  slice = Math.max(slice, least);
};

let streaming = false;
let began = 0;
/** Who waits for the next picture, and who waited for this one but had no turn yet. */
const waiting: (() => void)[] = [];
const turn: (() => void)[] = [];

const next = (): Promise<void> => new Promise<void>((r) => waiting.push(r));

/** What a loader's steps call in between: `breathe`, or nothing where nobody waits for a picture. */
export type Rest = () => Promise<void> | undefined;

/** Between two steps of a loader: goes on at once while there is time left in this picture. */
export function breathe(): Promise<void> | undefined {
  if (!streaming || performance.now() - began < slice) return undefined;
  return next();
}

/** Work in small steps with a result: for `paced` where a picture waits, for `atOnce` elsewhere. */
export type Steps<T> = Generator<void, T, void>;

/** Goes through the steps and lets pictures through in between. */
export async function paced<T>(steps: Steps<T>): Promise<T> {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
    const wait = breathe();
    if (wait) await wait;
  }
}

export function atOnce<T>(steps: Steps<T>): T {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}

/** Goes on with the next picture (at once behind the progress bar). */
export function nextPicture(): Promise<void> | undefined {
  return streaming ? next() : undefined;
}

export function setStreaming(on: boolean): void {
  streaming = on;
  if (!on) picture();
}

/** Counts the pictures: a word from the last one no longer counts. */
let round = 0;
let door: MessageChannel | null = null;

/** Calls `goOn` once everything that can run right now has run: the loader before has used its time, or waits for a file. */
function soon(): void {
  if (!door) {
    door = new MessageChannel();
    door.port1.onmessage = (e: MessageEvent<number>) => {
      if (e.data === round && (!streaming || performance.now() - began < slice)) goOn();
    };
  }
  door.port2.postMessage(round);
}

/** Lets one loader go on, and the next one after it if this picture has time left. */
function goOn(): void {
  turn.shift()?.();
  if (turn.length) soon();
}

/** Called once per picture by World. */
export function picture(): void {
  const now = performance.now();
  // a long gap is a pause or a tab that was away, not a slow picture
  slice = now - drawn > 500 ? least : Math.max(least, Math.min(MOST, (now - drawn) * SHARE));
  drawn = now;
  turn.push(...waiting.splice(0));
  if (!turn.length) return;
  round++;
  // the loaders go on after the picture has been drawn: the slice begins there
  void Promise.resolve().then(() => {
    began = performance.now();
    goOn();
  });
}

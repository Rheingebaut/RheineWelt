// How a gardener fills a bed (switch `gardenGroups`): not in rows but in groups. One evergreen shape every few metres holds the bed
// through the winter; between them groups of three to five of a kind, tall ones at the back, low ones as a patch in front that runs
// into the next; here and there bare soil. Pure: the same bed on every visit.
import { FLORA, Flora } from './species';

export interface Spot {
  what: Flora;
  /** Metres along the bed and from its back edge. */
  along: number;
  deep: number;
}

const LOW: ReadonlySet<Flora> = new Set([Flora.cover, Flora.heather]);
const GREEN: ReadonlySet<Flora> = new Set([Flora.ball, Flora.cone]);

/** The plants of a bed `long` by `deep` metres. `set`: what this garden is planted with, tall to low; `r`: 0 … 1 by number. */
export function bedGroups(long: number, deep: number, set: readonly [Flora, Flora, Flora], r: (k: number) => number): Spot[] {
  const out: Spot[] = [];
  let k = 0;
  const next = (a = 0, b = 1): number => a + (b - a) * r(k++);
  const put = (what: Flora, along: number, at: number): void => {
    const room = FLORA[what].apart;
    if (along < 0.15 || along > long - 0.15) return;
    const d = Math.min(deep - 0.12, Math.max(0.15, at));
    // plants of one kind may touch, others keep their room
    if (out.some((o) => Math.hypot(o.along - along, o.deep - d) < (o.what === what ? 0.55 * room : 0.36 * (room + FLORA[o.what].apart)))) return;
    out.push({ what, along, deep: d });
  };
  const tall = set.filter((f) => !LOW.has(f));
  const low = set.find((f) => LOW.has(f)) ?? Flora.cover;
  const frame = set.find((f) => GREEN.has(f)) ?? Flora.ball;
  // the evergreen frame first: single ones, sometimes two of a kind
  for (let s = next(0.5, 2); s < long; s += next(2.6, 4.6)) {
    put(frame, s, deep * next(0.35, 0.6));
    if (next() < 0.3) put(frame, s + FLORA[frame].apart * next(0.75, 1), deep * next(0.5, 0.75));
  }
  // groups at the back
  for (let s = next(0, 0.8); s < long; ) {
    const what = tall[Math.floor(next() * tall.length)] ?? Flora.perennial;
    const wide = next(0.9, 2.2);
    if (!GREEN.has(what) && next() > 0.25) {
      const n = Math.max(1, Math.round((wide * Math.max(0.6, deep)) / (0.75 * FLORA[what].apart ** 2)));
      for (let i = 0; i < Math.min(5, n) + 2; i++) put(what, s + wide * next(), deep * next(0.12, 0.6));
    }
    s += wide + next(0.2, 0.9);
  }
  // low patches in front; what is left between them is soil
  for (let s = next(-0.3, 0.6); s < long; ) {
    const wide = next(0.7, 2.4);
    const what = next() < 0.75 ? low : low === Flora.cover ? Flora.heather : Flora.cover;
    for (let i = 0; i < Math.ceil((wide * 2.4) / FLORA[what].apart); i++) put(what, s + wide * next(), deep * next(0.58, 1));
    s += wide + next(0.4, 1.6);
  }
  return out;
}

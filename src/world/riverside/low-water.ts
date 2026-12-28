// The bed under the stones before our quays. The survey of the bed has a point every ten metres, so sand would stand out of the stones, or
// the ground lie metres under them, when the river falls: where they lie, the bed follows them.
import { banks } from './bank';
import { lowStones } from './plan';
import { tips } from './tip';

/** In the narrow harbour the bed stays that deep for some metres past the last stone: boats lie there. */
const DEEP = 4.9;
const PAST = 9;
/** Metres before a steep row of stones at which the bed is deep already. */
const EARLY = 1;
/** Metres between the places looked at. */
const FINE = 0.4;

type Line = readonly (readonly [number, number])[];
const key = (i: number, j: number): number => (i + 50000) * 100000 + j + 50000;

/** Metres the ground lies under the surveyed water, `d` metres out on a line of stones [d, height]: just under them, more so on a steep part. */
function depthAt(line: Line, d: number): number {
  for (let k = 1; k < line.length; k++) {
    const [[a, p], [b, q]] = [line[k - 1]!, line[k]!];
    if (d > b) continue;
    const fall = Math.abs(q - p) / Math.max(0.1, b - a);
    return Math.max(0.1, 0.2 + Math.min(1, 0.95 * fall) - (d <= a ? p : p + ((q - p) * (d - a)) / (b - a)));
  }
  return DEEP;
}

/** Metres from the surveyed water down to the bed under our stones, for the points of the ground (every two metres); undefined elsewhere. */
export function bedUnder(): (x: number, z: number) => number | undefined {
  const all = new Map<number, number>();
  /** One row of stones: `n` steps along it, `at` = where a place is, out to `end`. For each point of the ground the nearest place counts. */
  const row = (n: number, at: (i: number, d: number) => readonly [number, number], lines: Line | ((i: number) => Line), from: number, end: number, deep = Infinity): void => {
    const own = new Map<number, [number, number, number]>();
    for (let i = 0; i <= n; i++) for (let d = from; d <= end; d += FINE) {
      const [x, z] = at(i, d);
      const [u, v] = [Math.round(x / 2), Math.round(z / 2)];
      const off = Math.hypot(x - u * 2, z - v * 2);
      if (!(off < 1)) continue;
      const k = key(u, v);
      if (off < (own.get(k)?.[0] ?? Infinity)) own.set(k, [off, d, i]);
    }
    // where two rows meet the lower one counts: the stones of the other lie over it
    for (const [k, [, d, i]] of own) all.set(k, Math.max(all.get(k) ?? 0, d > deep ? DEEP : depthAt(typeof lines === 'function' ? lines(i) : lines, d)));
  };
  for (const b of banks()) {
    const { rocks, quayWall, keeps, toe = 5.5 } = b.data;
    if (!rocks && !quayWall) continue;
    const line: [number, number][] = [[rocks || (keeps ? toe * 0.8 : 0), keeps || rocks ? 0.14 : 0.9], ...lowStones(b.data)];
    const n = Math.ceil(b.length / FINE);
    row(n, (i, d) => {
      const s = (b.length * i) / n;
      const p = b.at(s, b.wide(s) + d);
      return [p.x, p.z];
    }, line, rocks || keeps ? 0.5 : 0, line.at(-1)![0] + (keeps && toe < 10 ? PAST : 0));
  }
  for (const t of tips()) {
    const n = (t.data.crest.length - 1) * 8;
    const { stones } = t.outside(0);
    const own = Array.from({ length: n + 1 }, (_, i) => t.outside(i / 8).stones);
    // These stones fall steeply. Under water the ground is drawn at the water's surface, so a triangle from the last dry point would come
    // through them: the bed falls before they do.
    const steep = stones[1]![0] - EARLY;
    row(n, (i, d) => t.outside(i / 8).at(d), (i) => own[i]!, 0, stones.at(-1)![0] + PAST, steep);
  }
  return (x, z) => all.get(key(Math.round(x / 2), Math.round(z / 2)));
}

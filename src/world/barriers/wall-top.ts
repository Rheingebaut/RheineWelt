// The top of a wall that holds back a bank (switch `evenWalls`): one calm line over the ground behind it. The surveyed ground there
// jumps by decimetres from sample to sample, and a mason does not follow that. Pure maths.
import type { GroundAt } from '../../core/types';

/** Metres between two looks at the ground, and how far to each side it is evened out (twice: single peaks go, then the rest is rounded). */
const STEP = 1;
const EVEN = 6;
/** Of the wall over the ground it holds. */
const OVER = 0.12;
/** Where the higher ground is looked for, on both sides. */
const SIDES = [-1.2, 1.2] as const;

/** Height of the top at a distance along a line [x, z, x, z, …]; null where the ground is not known at all. */
export function evenTop(line: readonly number[], groundAt: GroundAt): (along: number) => number | null {
  const raw: number[] = [];
  const total: number[] = [0];
  for (let i = 0; i + 3 < line.length; i += 2) total.push(total.at(-1)! + Math.hypot(line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!));
  const n = Math.max(1, Math.round(total.at(-1)! / STEP));
  const step = total.at(-1)! / n;
  let i = 0;
  for (let k = 0; k <= n; k++) {
    const s = k * step;
    while (i < total.length - 2 && total[i + 1]! < s) i++;
    const l = total[i + 1]! - total[i]! || 1;
    const [ux, uz] = [(line[i * 2 + 2]! - line[i * 2]!) / l, (line[i * 2 + 3]! - line[i * 2 + 1]!) / l];
    const [x, z] = [line[i * 2]! + ux * (s - total[i]!), line[i * 2 + 1]! + uz * (s - total[i]!)];
    const all = [0, ...SIDES].map((d) => groundAt(x - uz * d, z + ux * d)).filter((g) => g !== null);
    raw.push(all.length ? Math.max(...all) : NaN);
  }
  const known = raw.filter((v) => !Number.isNaN(v));
  if (!known.length) return () => null;
  const each = (v: number[], f: (near: number[]) => number): number[] =>
    v.map((_, k) => {
      const near = v.slice(Math.max(0, k - EVEN), k + EVEN + 1).filter((y) => !Number.isNaN(y));
      return near.length ? f(near) : NaN;
    });
  const calm = each(each(raw, (near) => near.sort((a, b) => a - b)[near.length >> 1]!), (near) => near.reduce((a, b) => a + b) / near.length);
  return (along) => {
    const at = Math.min(n, Math.max(0, along / step));
    const k = Math.min(n - 1, Math.floor(at));
    const y = calm[k]! + (calm[k + 1]! - calm[k]!) * (at - k);
    return Number.isNaN(y) ? null : y + OVER;
  };
}

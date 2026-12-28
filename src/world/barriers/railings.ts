// Railings of one design in whole runs (switch `oneRailing`). The bake cuts a mapped railing where the pavement is drawn
// over it and sets railings by rule piece by piece; tools/bake/railings.py has laid them again, and its runs
// (content/railings.json of the region) take the place of the baked ones. Posts stand evenly, one at both ends and at
// every corner. The shapes are Blender models (tools/assets/finer/railings.py), drawn in layer.ts. Pure, no three.js.
import data from '@region/content/railings.json';
import type { GroundAt } from '../../core/types';
import { BOX, type BarrierFile, type BarrierPlan, type BarrierRun, type Panel, RISE, SORTS, THICK } from './plan';

/** Three rails between cast posts beside water; upright bars, 1 m or taller, elsewhere; the tubes of stairs. */
export type OneShape = 'bars' | 'tall' | 'rails' | 'tube';
/** Heights the shapes are built for. */
export const TALL: Record<OneShape, number> = { bars: 1, tall: 1.4, rails: 1, tube: 0.95 };

/** Metres from post to post, as near as the length of the run allows. */
const FIELD = 2;
/** A turn sharper than this has a post of its own, radians. */
const CORNER = 0.42;
/** Corners nearer than this to the last one do not count: the map's lines have double points. */
const NEAR = 0.7;

interface Laid {
  /** Number and metres of the baked railings these were made from. */
  was: number[];
  runs: BarrierRun[];
}
const laid = (data as unknown as { tiles: Record<string, Laid> }).tiles;

/** Front garden fences are not railings: runs.ts looks after them. */
export const isRailing = (r: BarrierRun): boolean => (r.t === 'rail' || r.t === 'pond' || r.t === 'tube') && !r.why.startsWith('front garden');

export const lengthOf = (l: readonly number[]): number => {
  let sum = 0;
  for (let i = 0; i + 3 < l.length; i += 2) sum += Math.hypot(l[i + 2]! - l[i]!, l[i + 3]! - l[i + 1]!);
  return sum;
};

/** The tile's file with its railings laid in whole runs; as it is if the world has other railings than expected. */
export function wholeRailings(id: string, file: BarrierFile, from: Record<string, Laid> = laid): BarrierFile {
  const mine = from[id];
  if (!mine) return file;
  const old = file.runs.filter(isRailing);
  if (old.length !== mine.was[0] || Math.abs(old.reduce((sum, r) => sum + lengthOf(r.line), 0) - mine.was[1]!) > 1) return file;
  return { ...file, runs: [...file.runs.filter((r) => !isRailing(r)), ...mine.runs] };
}

/** Where the posts of a line stand: [x, z, …], at both ends, at corners, and evenly between them. */
export function posts(line: readonly number[]): number[] {
  const p: [number, number][] = [];
  for (let i = 0; i + 1 < line.length; i += 2) {
    const last = p[p.length - 1];
    if (!last || Math.hypot(line[i]! - last[0], line[i + 1]! - last[1]) > 0.02) p.push([line[i]!, line[i + 1]!]);
  }
  if (p.length < 2) return [];
  const far = (a: readonly number[], b: readonly number[]): number => Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1]! + far(p[i - 1]!, p[i]!));
  const end = s[s.length - 1]!;
  const at = (d: number): [number, number] => {
    let i = 1;
    while (i < p.length - 1 && s[i]! < d) i++;
    const t = Math.max(0, Math.min(1, (d - s[i - 1]!) / (s[i]! - s[i - 1]!)));
    return [p[i - 1]![0] + (p[i]![0] - p[i - 1]![0]) * t, p[i - 1]![1] + (p[i]![1] - p[i - 1]![1]) * t];
  };
  const knots = [0];
  for (let i = 1; i < p.length - 1; i++) {
    // over a stretch, not from point to point: a bend of many small turns is no corner
    const [a, b, c] = [at(Math.max(0, s[i]! - 0.6)), p[i]!, at(Math.min(end, s[i]! + 0.6))];
    const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    if (turn > CORNER && s[i]! - knots[knots.length - 1]! >= NEAR && end - s[i]! >= NEAR) knots.push(s[i]!);
  }
  knots.push(end);
  const out = [...p[0]!];
  for (let k = 0; k + 1 < knots.length; k++) {
    const [from, long] = [knots[k]!, knots[k + 1]! - knots[k]!];
    const n = Math.max(1, Math.round(long / FIELD));
    for (let i = 1; i <= n; i++) out.push(...at(from + (long * i) / n));
  }
  return out;
}

export const shapeOf = (r: Pick<BarrierRun, 't' | 'h'>): OneShape => (r.t === 'pond' ? 'rails' : r.t === 'tube' ? 'tube' : r.h > 1.15 ? 'tall' : 'bars');

/** Paint of a run between 0 and 1, the same in every tile it goes through. */
function ageOf(run: BarrierRun): number {
  let h = 7;
  for (const c of run.id ?? `${Math.round(run.line[0]!)} ${Math.round(run.line[1]!)}`) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return (h % 101) / 100;
}

/** Panels from post to post that follow the ground, and solid boxes over straight stretches of them. */
export function planRailings(run: BarrierRun, groundAt: GroundAt, open: ((x: number, z: number) => boolean) | undefined, out: Pick<BarrierPlan, 'panels' | 'boxes'>): void {
  const p = posts(run.line);
  const [age, shape, sort] = [ageOf(run), shapeOf(run), SORTS[run.t]!];
  const mine: Panel[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!];
    const [ya, yb] = [groundAt(ax, az), groundAt(bx, bz)];
    if (ya === null || yb === null || (open && [0, 0.25, 0.5, 0.75, 1].some((f) => open(ax + (bx - ax) * f, az + (bz - az) * f)))) continue;
    mine.push({ sort: run.t, a: [ax, ya, az], b: [bx, yb, bz], h: run.h, colour: null, age });
  }
  mine.forEach((q, i) => {
    const [before, after] = [mine[i - 1], mine[i + 1]];
    const [starts, stops] = [before?.b[0] !== q.a[0] || before.b[2] !== q.a[2], after?.a[0] !== q.b[0] || after.a[2] !== q.b[2]];
    // where a run goes on in the next tile, that tile sets the post
    const border = stops && i === mine.length - 1 && run.whole![1] === 1;
    q.one = { shape, posts: [starts, !border], ends: [starts && !(i === 0 && run.whole![0] === 1), stops && !border] };
  });
  out.panels.push(...mine);
  for (let from = 0; from < mine.length; ) {
    let to = from;
    const a = mine[from]!.a;
    const fits = (n: number): boolean => {
      const [q, e] = [mine[n]!, mine[n]!.b];
      const long = Math.hypot(e[0] - a[0], e[2] - a[2]);
      const feet = mine.slice(from, n + 1).flatMap((m) => [m.a[1], m.b[1]]);
      return q.a[0] === mine[n - 1]!.b[0] && q.a[2] === mine[n - 1]!.b[2] && long <= BOX && Math.max(...feet) - Math.min(...feet) <= RISE
        && mine.slice(from, n).every((m) => Math.abs((m.b[0] - a[0]) * (e[2] - a[2]) - (m.b[2] - a[2]) * (e[0] - a[0])) / long < 0.05);
    };
    while (to + 1 < mine.length && fits(to + 1)) to++;
    const [e, feet] = [mine[to]!.b, mine.slice(from, to + 1).flatMap((m) => [m.a[1], m.b[1]])];
    const long = Math.hypot(e[0] - a[0], e[2] - a[2]);
    out.boxes.push({ x: (a[0] + e[0]) / 2, z: (a[2] + e[2]) / 2, y0: Math.min(...feet) - 0.3, y1: Math.max(...feet) + run.h, hx: long / 2, hz: Math.max(THICK, sort.half), rotation: Math.atan2(-(e[2] - a[2]), e[0] - a[0]), sort: run.t, step: long / (to - from + 1) });
    from = to + 1;
  }
}

/** Tint of a railing over the paint of the models. `state`: 0 = freshly painted, 1 = bleached; a place could be done up by it. */
export function paintOf(age: number, state = 0.3 + 0.25 * age): [number, number, number] {
  return [0.75 + 0.85 * state, 0.85 + 0.4 * state, 0.8 + 0.55 * state];
}

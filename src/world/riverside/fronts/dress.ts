// What lies before the walls of the houses at the river: plinths, cornices, frames and roofs over windows, doorways, signs and awnings.
// Drawn in the wall's own frame: x along it, y above sea level, z out to the river. Every piece keeps clear of the windows the world has.
import { plain, P } from '../build';
import { layer, rnd, signRect } from '../look';
import { stretches } from '../plan';
import { rgb, type Paint, type Rgb, type Shape, type V } from '../shape';
import { SIGNS, type Opening, type Wall } from './plan';

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb;
const tint = (p: Paint, colour: Rgb): Paint => ({ ...p, colour });
const CREAM = rgb('#f3eee0');
/** Smooth stucco or cast stone: the picture of rough plaster would look like rubble on a narrow band. */
const smooth = (colour: Rgb): Paint => tint(P.plain, colour);
const BRICK: Paint = { layer: layer('brick'), size: 2, colour: [1, 1, 1] };
const ZINC = plain('#8b9296');
const IRON = plain('#1d2224');
const BRONZE = plain('#4b3a28');
const GLASS = plain('#1e272c');
const LAMP = plain('#fff0cd');
const GREEN = plain('#3c5b34');
const BLUE = plain('#1d3f86');
const FLOWERS = ['#b3261e', '#d8607f', '#e9e4da'].map((c) => plain(c));

type Kind = 'window' | 'door' | 'shop' | 'balcony' | 'other';
const kindOf = (o: Opening): Kind =>
  o.kind.startsWith('win') ? 'window' : o.kind.startsWith('door') && o.kind !== 'doorplate' ? 'door' : o.kind === 'shop' ? 'shop' : o.kind.startsWith('balcony_') && o.kind !== 'balcony_set' ? 'balcony' : 'other';

/** One wall and what is known of its storeys. */
class Front {
  readonly windows: Opening[];
  readonly doors: Opening[];
  readonly shops: Opening[];
  readonly holes: Opening[];
  /** Windows by storey from below: rows with most of the windows; those of the staircase lie between them. */
  readonly rows: Opening[][] = [];
  readonly off: number;
  readonly L: number;
  readonly top: number;
  readonly foot: number;

  constructor(readonly m: Shape, readonly wall: Wall, open: readonly Opening[]) {
    this.L = wall.long;
    this.top = wall.data.top;
    this.foot = Math.max(...wall.data.ground);
    const of = (k: Kind): Opening[] => open.filter((o) => kindOf(o) === k).sort((a, b) => a.y0 - b.y0 || a.s - b.s);
    this.windows = of('window');
    this.doors = of('door');
    this.shops = of('shop');
    this.holes = [...this.windows, ...this.doors, ...this.shops];
    this.off = this.holes.length ? this.holes.reduce((sum, o) => sum + o.d, 0) / this.holes.length : 0;
    const all: Opening[][] = [];
    for (const o of [...this.windows.filter((w) => w.y1 - w.y0 > 0.9), ...this.shops].sort((a, b) => a.y0 - b.y0)) {
      const row = all.find((r) => Math.abs(r[0]!.y0 - o.y0) < 0.5);
      if (row) row.push(o);
      else all.push([o]);
    }
    const most = Math.max(0, ...all.map((r) => r.reduce((sum, o) => sum + o.w, 0)));
    for (const r of all) {
      if (r.reduce((sum, o) => sum + o.w, 0) < most * 0.45) continue;
      // a storey is at least 2.3 m high; windows with a balcony before them start lower than their neighbours
      const last = this.rows.at(-1);
      if (last && r[0]!.y0 - last[0]!.y0 < 2.3) last.push(...r);
      else this.rows.push([...r]);
    }
  }

  /** Between the ground floor and the one above. */
  get first(): number {
    const [low, up] = this.rows;
    if (!low || !up) return this.foot + 3.9;
    const [a, b] = [Math.max(...low.map((o) => o.y1)), Math.min(...up.map((o) => o.y0))];
    return b - a > 0.7 ? Math.min(b - 0.3, a + (b - a) * 0.55) : b - 0.25;
  }

  /** Stretches of the wall between y0 and y1 that no window or door breaks, `by` metres away from each. */
  clear(y0: number, y1: number, by = 0.14, from = 0, to = this.L, but?: (o: Opening) => boolean): [number, number][] {
    return stretches(from, to, this.holes.filter((o) => o.y1 > y0 - 0.04 && o.y0 < y1 + 0.04 && !but?.(o)).map((o) => [o.s - o.w / 2 - by, o.s + o.w / 2 + by] as const), 1000).filter(([a, b]) => b - a > 0.06);
  }

  /** A board on the wall: from s0 to s1, y0 to y1, standing out by d. */
  put(s0: number, s1: number, y0: number, y1: number, d: number, paint: Paint, d0 = -0.12): void {
    // not past the corners of the house
    const [a, b] = [Math.max(-0.04, s0), Math.min(this.L + 0.04, s1)];
    if (b - a > 0.01 && y1 - y0 > 0.004) this.m.block(a, b, d0, d, [y0, y0], [y1, y1], paint, 'b');
  }
  band(y0: number, y1: number, d: number, paint: Paint, by = 0.14): void {
    if (y1 > this.top + 0.5) return;
    for (const [a, b] of this.clear(y0, y1, by)) this.put(a, b, y0, y1, d, paint);
  }

  /** The whole wall between two heights in one paint, right up to its windows and doors. */
  skin(y0: number, y1: number, d: number, paint: Paint): void {
    const cuts = [y0, ...this.holes.flatMap((o) => [o.y0 - 0.045, o.y1 + 0.045]).filter((y) => y > y0 + 0.02 && y < y1 - 0.02), y1].sort((a, b) => a - b);
    for (let k = 1; k < cuts.length; k++) if (cuts[k]! - cuts[k - 1]! > 0.02) this.band(cuts[k - 1]!, cuts[k]!, d, paint, 0.01);
  }

  plinth(up: number, d: number, paint: Paint, cap?: Paint): void {
    for (const [a, b] of this.clear(this.foot - 0.4, up, 0.1)) {
      this.m.block(a, b, -0.12, d, [this.wall.ground(a) - 0.4, this.wall.ground(b) - 0.4], [up, up], paint, 'bu');
      if (cap) this.put(a, b, up, up + 0.05, d + 0.03, cap);
    }
  }

  lantern(s: number, y: number, halos: number[]): void {
    const { m } = this;
    m.rod([s, y + 0.18, -0.02], [s, y + 0.3, 0.2], 0.014, IRON, 4);
    m.rod([s, y + 0.3, 0.2], [s, y + 0.2, 0.26], 0.012, IRON, 4);
    m.turned(s, 0.26, [[0.02, y - 0.16], [0.075, y - 0.12], [0.1, y + 0.12]], 6, LAMP, 3, true);
    m.turned(s, 0.26, [[0.125, y + 0.12], [0.03, y + 0.22], [0, y + 0.24]], 6, IRON, 0, true);
    halos.push(...m.warp([s, y, 0.26]));
  }

  /** Iron rail with flower pots before the lower part of a window. */
  flowers(o: Opening, n: number): void {
    const { m } = this;
    const [a, b, y] = [o.s - o.w / 2 - 0.05, o.s + o.w / 2 + 0.05, o.y0];
    for (const h of [0.03, 0.34]) m.rod([a, y + h, 0.22], [b, y + h, 0.22], 0.011, IRON, 4);
    for (const s of [a, b]) for (const h of [0.03, 0.34]) m.rod([s, y + h, -0.03], [s, y + h, 0.22], 0.011, IRON, 3);
    for (let k = 0; k <= 7; k++) m.rod([a + ((b - a) * k) / 7, y + 0.03, 0.22], [a + ((b - a) * k) / 7, y + 0.34, 0.22], 0.007, IRON, 3);
    this.put(a + 0.06, b - 0.06, y + 0.04, y + 0.2, 0.19, plain(n % 2 ? '#8a4a2f' : '#5d5a50'), 0.05);
    for (let k = 0; k < 6; k++) {
      const s = a + 0.14 + ((b - a - 0.28) * k) / 5;
      m.box(s, y + 0.18, 0.12, 0.17, 0.12 + 0.07 * rnd(n, k), 0.17, GREEN);
      m.box(s + 0.03, y + 0.27 + 0.06 * rnd(k, n), 0.15, 0.08, 0.06, 0.09, FLOWERS[n % 3]!);
    }
  }

  /** A window of our own on a wall that has none. */
  window(s: number, y0: number, w: number, h: number, frame: Paint, d = 0.05): void {
    const { m } = this;
    m.quad([s - w / 2, y0, d - 0.03], [s + w / 2, y0, d - 0.03], [s + w / 2, y0 + h, d - 0.03], [s - w / 2, y0 + h, d - 0.03], GLASS, rnd(Math.round(s * 7), Math.round(y0 * 3)) > 0.6 ? 1.6 : 0);
    for (const x of [s - w / 2, s + w / 2 - 0.07, s - 0.035]) this.put(x, x + 0.07, y0, y0 + h, d + 0.01, frame, 0);
    for (const y of [y0, y0 + h - 0.07, y0 + h * 0.68]) this.put(s - w / 2, s + w / 2, y, y + 0.06, d + 0.012, frame, 0);
    this.frame({ kind: 'window', s, w, y0, y1: y0 + h, d: 0 }, 0.12, d + 0.02, frame);
  }

  frame(o: Opening, wide: number, d: number, paint: Paint, foot = true): void {
    const [a, b] = [o.s - o.w / 2, o.s + o.w / 2];
    this.put(a - wide, a, o.y0, o.y1, d, paint);
    this.put(b, b + wide, o.y0, o.y1, d, paint);
    this.put(a - wide, b + wide, o.y1, o.y1 + wide, d, paint);
    if (foot) this.put(a - wide - 0.04, b + wide + 0.04, o.y0 - 0.07, o.y0, d + 0.07, paint);
  }

  /** Stands something before the balcony? Then the wall there keeps its frames only. */
  atBalcony(o: Opening, balconies: readonly Opening[]): boolean {
    return balconies.some((b) => Math.abs(b.s - o.s) < (b.w + o.w) / 2 && Math.abs(b.y0 - o.y0) < 1.2);
  }
}

/** Heights of a storey repeated over a wall without windows: middle and foot of each. */
function blind(f: Front, wide: number, all: boolean): [number, number][] {
  const out: [number, number][] = [];
  const n = Math.max(1, Math.floor((f.L - 0.6) / wide));
  if (f.L < 2.3) return out;
  // public buildings have them on the ground floor as well, in line with the ones that are there
  const own = f.rows.map((r) => Math.min(...r.map((o) => o.y0)));
  const heights: number[] = [];
  if (all && own.length > 1) heights.push(...own);
  else for (let y = f.foot + (all ? 1.7 : 4.9); y + 2.2 < f.top; y += 3.3) heights.push(y);
  for (const y of heights) if (y + 1.75 < f.top - (all ? 0.8 : 0)) for (let i = 0; i < n; i++) {
    const s = (f.L * (i + 0.5)) / n;
    if (f.holes.every((o) => Math.abs(o.s - s) > o.w / 2 + 0.95 || o.y0 > y + 2.1 || o.y1 < y - 0.4)) out.push([s, y]);
  }
  return out;
}

/** Front of the last decades of the 19th century: a rough ground floor, cornices, little roofs over the best windows. */
function stucco(f: Front, seed: number, halos: number[]): void {
  const { m, L, top, foot, rows } = f;
  const wall = rgb(f.wall.data.wall);
  const trim = smooth(mix(wall, CREAM, 0.62));
  const stone = tint(P.pale, mix(P.pale.colour, wall, 0.15));
  const { first } = f;
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1;
  const base = Math.min(low - 0.12, foot + 0.95);
  f.plinth(base, 0.09, stone, trim);
  // courses of the ground floor, with joints between them
  const rustic = seed % 3 !== 0;
  const course = smooth(mix(wall, CREAM, 0.3));
  if (rustic) {
    const n = Math.max(1, Math.round((first - 0.2 - base - 0.06) / 0.42));
    const h = (first - 0.2 - base - 0.06) / n;
    for (let k = 0; k < n; k++) f.band(base + 0.06 + k * h, base + 0.06 + (k + 1) * h - 0.045, 0.055, course, 0.2);
  }
  // wedges over the windows and doors of the ground floor
  for (const o of [...(rows[0] ?? []).filter((w) => !f.shops.includes(w)), ...f.doors]) if (o.y1 + 0.42 < first - 0.14) for (const k of [-1, 0, 1]) {
    const [x, w] = [o.s + k * 0.17, k ? 0.07 : 0.085];
    m.quad([x - w, o.y1 + 0.03, 0.1], [x + w, o.y1 + 0.03, 0.1], [x + w * 1.35 + k * 0.05, o.y1 + (k ? 0.36 : 0.42), 0.1], [x - w * 1.35 + k * 0.05, o.y1 + (k ? 0.36 : 0.42), 0.1], trim);
    f.put(x - w, x + w, o.y1 + 0.03, o.y1 + 0.34, 0.095, trim);
  }
  // the belt between ground floor and first floor, dripping edge in zinc
  f.band(first - 0.18, first - 0.06, 0.09, trim);
  f.band(first - 0.06, first + 0.06, 0.19, trim);
  f.band(first + 0.06, first + 0.085, 0.21, ZINC);
  rows.slice(1).forEach((row, k) => {
    const y = Math.min(...row.map((o) => o.y0));
    f.band(y - 0.17, y - 0.05, k ? 0.055 : 0.08, trim, 0.02);
    row.forEach((o, i) => {
      const [a, b, t] = [o.s - o.w / 2 - 0.17, o.s + o.w / 2 + 0.17, o.y1 + 0.17];
      const above = rows[k + 2] ? Math.min(...rows[k + 2]!.map((q) => q.y0)) : top - 0.7;
      const room = above - t;
      if (room < 0.35 || a < 0.02 || b > L - 0.02) return;
      if (k > 1 && seed % 2) return f.put(o.s - 0.09, o.s + 0.09, o.y1 - 0.02, o.y1 + 0.24, 0.1, trim);
      // brackets, a board, a cornice, and on the first floor a gable over every other window
      if (k < 2) for (const x of [a + 0.02, b - 0.14]) {
        f.put(x, x + 0.12, t - 0.16, t + 0.06, 0.14, trim);
        f.put(x + 0.015, x + 0.105, t - 0.3, t - 0.16, 0.08, trim);
      }
      f.put(a, b, t, t + 0.11, 0.09, trim);
      f.put(a - 0.05, b + 0.05, t + 0.11, t + 0.19, k < 2 ? 0.21 : 0.13, trim);
      if (k === 0 && room > 0.85) {
        const [y1, tip] = [t + 0.19, t + 0.55];
        if ((i + seed) % 2) {
          // round
          const n = 6;
          const p = (j: number, r: number): [number, number] => [o.s - Math.cos((j / n) * Math.PI) * ((b - a) / 2 + 0.05) * r, y1 + Math.sin((j / n) * Math.PI) * 0.34 * r];
          for (let j = 0; j < n; j++) {
            const [[x0, h0], [x1, h1], [u0, g0], [u1, g1]] = [p(j, 1), p(j + 1, 1), p(j, 0.8), p(j + 1, 0.8)];
            m.quad([u0, g0, 0.2], [u1, g1, 0.2], [x1, h1, 0.2], [x0, h0, 0.2], trim);
            m.quad([x0, h0, 0.2], [x1, h1, 0.2], [x1, h1, -0.05], [x0, h0, -0.05], ZINC);
            m.tri([o.s, y1, 0.07], [u1, g1, 0.07], [u0, g0, 0.07], trim);
          }
        } else {
          for (const e of [-1, 1]) {
            const [x, q] = [e < 0 ? a - 0.05 : b + 0.05, 0.1];
            const c: [V, V, V, V] = [[x, y1, 0.2], [o.s, tip, 0.2], [o.s, tip + q, 0.2], [x, y1 + q * 0.8, 0.2]];
            if (e < 0) m.quad(...c, trim);
            else m.quad(c[1], c[0], c[3], c[2], trim);
            const r: [V, V, V, V] = [[x, y1 + q * 0.8, 0.2], [o.s, tip + q, 0.2], [o.s, tip + q, -0.05], [x, y1 + q * 0.8, -0.05]];
            if (e < 0) m.quad(...r, ZINC);
            else m.quad(r[1], r[0], r[3], r[2], ZINC);
          }
          m.tri([a, y1, 0.07], [b, y1, 0.07], [o.s, tip, 0.07], trim);
        }
      }
      if (k > 0 && rnd(seed, k * 13 + i) > 0.72) f.flowers(o, seed + i);
    });
  });
  // dressed blocks up the edges
  if (L > 6) for (const e of [0, 1]) {
    let k = 0;
    for (let y = first + 0.16; y + 0.42 < top - 0.8; y += 0.44, k++) {
      const w = k % 2 ? 0.34 : 0.52;
      const [a, b] = e ? [L - w, L] : [0, w];
      if (f.clear(y, y + 0.4, 0.2, a, b).some(([p, q]) => q - p > w - 0.02)) f.put(a, b, y, y + 0.39, 0.05, trim);
    }
  }
  cornice(f, trim, 0.75, true);
  for (const o of f.doors) doorway(f, o, trim, seed, halos);
}

/** Under the roof: a flat band, brackets, a cornice. */
function cornice(f: Front, trim: Paint, every: number, brackets: boolean): void {
  if (f.wall.data.gable) return;
  const { top, L } = f;
  f.band(top - 0.78, top - 0.68, 0.06, trim);
  if (brackets) {
    const n = Math.max(2, Math.round(L / every));
    for (let k = 0; k < n; k++) {
      const s = (L * (k + 0.5)) / n;
      if (!f.clear(top - 0.62, top - 0.24, 0.02, s - 0.07, s + 0.07).some(([a, b]) => b - a > 0.13)) continue;
      f.put(s - 0.065, s + 0.065, top - 0.42, top - 0.24, 0.24, trim);
      f.put(s - 0.05, s + 0.05, top - 0.62, top - 0.42, 0.12, trim);
    }
  }
  f.band(top - 0.24, top - 0.14, 0.27, trim, 0);
  f.band(top - 0.14, top - 0.04, 0.33, trim, 0);
}

/** Posts and a head round a house door, a lamp, the number, letter boxes. */
function doorway(f: Front, o: Opening, paint: Paint, seed: number, halos: number[]): void {
  const [a, b] = [o.s - o.w / 2, o.s + o.w / 2];
  const y = f.wall.ground(Math.min(f.L, Math.max(0, o.s)));
  for (const [p, q] of [[a - 0.27, a - 0.04], [b + 0.04, b + 0.27]] as const) {
    f.put(p - 0.02, q + 0.02, y - 0.1, y + 0.35, 0.17, paint);
    f.put(p, q, y + 0.35, o.y1 + 0.04, 0.13, paint);
    f.put(p - 0.03, q + 0.03, o.y1 - 0.08, o.y1 + 0.04, 0.17, paint);
  }
  f.put(a - 0.3, b + 0.3, o.y1 + 0.04, o.y1 + 0.24, 0.16, paint);
  f.put(a - 0.36, b + 0.36, o.y1 + 0.24, o.y1 + 0.33, 0.27, paint);
  const side = b + 0.62 < f.L - 0.1 ? b + 0.52 : a - 0.52;
  if (side < 0.15 || side > f.L - 0.15 || f.holes.some((h) => h !== o && Math.abs(h.s - side) < h.w / 2 + 0.16 && h.y0 < y + 2.6)) return;
  f.lantern(side, y + 2.35, halos);
  f.put(side - 0.1, side + 0.1, y + 1.78, y + 1.93, 0.075 + (seed % 2) * 0.01, BLUE);
}

/** Post-war house: a plinth of stone slabs, narrow frames of cast stone, the staircase as one tall strip, a thin roof slab. */
function modern(f: Front, seed: number, halos: number[], balconies: readonly Opening[], gutter: boolean): void {
  const { m, L, top, foot, rows } = f;
  const wall = rgb(f.wall.data.wall);
  const cast = smooth(mix(wall, rgb('#d9d4c6'), 0.75));
  const slabs = [tint(P.pale, [1.75, 1.56, 1.25]), tint(P.ashlar, [0.8, 0.72, 0.67]), tint(P.pale, [1.5, 1.47, 1.4]), tint(P.sand, [0.92, 0.72, 0.58])][seed % 4]!;
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1.1;
  const { first } = f;
  // the whole ground floor in slabs, or only up to the windows
  const tall = seed % 5 < 2;
  const base = tall ? first - 0.12 : Math.min(low - 0.09, foot + 1.35);
  f.plinth(base, 0.06, slabs);
  if (tall) {
    // joints between the slabs, and a drip over them
    for (let y = foot + 0.75; y < base - 0.3; y += 0.75) for (const [a, b] of f.clear(y, y + 0.02, 0.12)) m.quad([a, y, 0.063], [b, y, 0.063], [b, y + 0.022, 0.063], [a, y + 0.022, 0.063], IRON);
    f.band(base, base + 0.05, 0.12, ZINC);
  }
  const main = new Set(rows.flat());
  for (const o of f.windows) {
    const cellar = o.y1 - o.y0 < 0.6;
    if (cellar) {
      if (o.s - o.w / 2 < 0 || o.s + o.w / 2 > L) continue;
      for (let k = 0; k <= 5; k++) m.rod([o.s - o.w / 2 + (o.w * k) / 5, o.y0, 0.05], [o.s - o.w / 2 + (o.w * k) / 5, o.y1, 0.05], 0.009, IRON, 3);
      continue;
    }
    if (o.y1 + 0.12 > top) continue;
    f.frame(o, 0.09, 0.075, cast, false);
    if (!f.atBalcony(o, balconies)) f.put(o.s - o.w / 2 - 0.12, o.s + o.w / 2 + 0.12, o.y0 - 0.045, o.y0 + 0.01, 0.15, ZINC);
    else {
      // the rolled-up awning over a balcony, with its two arms
      f.put(o.s - o.w / 2 - 0.3, o.s + o.w / 2 + 0.3, o.y1 + 0.13, o.y1 + 0.27, 0.2, plain(['#d9d5c8', '#b5652c', '#3f6a53'][Math.round(o.y0) % 3]!));
      for (const e of [-1, 1]) m.rod([o.s + e * o.w * 0.4, o.y1 + 0.14, 0.17], [o.s + e * o.w * 0.4, o.y1 + 0.02, 0.24], 0.016, ZINC, 4);
    }
    if (main.has(o) && !f.atBalcony(o, balconies) && o.y0 > first && rnd(seed, Math.round(o.s * 3 + o.y0 * 7)) > 0.92) f.flowers(o, seed + Math.round(o.y0));
  }
  // windows of the staircase, one over the other: coloured fields between them and an edge on either side
  const stairs = f.windows.filter((o) => !main.has(o) && o.y1 - o.y0 > 0.9);
  const done = new Set<Opening>();
  for (const o of stairs) {
    if (done.has(o)) continue;
    const line = stairs.filter((q) => Math.abs(q.s - o.s) < 0.3);
    line.forEach((q) => done.add(q));
    if (line.length < 3) continue;
    const field = smooth(rgb(['#6d8794', '#a8603c', '#c9a24b', '#7f8f6b', '#5c6a70'][seed % 5]!));
    const [a, b] = [o.s - o.w / 2 - 0.09, o.s + o.w / 2 + 0.09];
    for (let k = 0; k + 1 < line.length; k++) {
      const [y0, y1] = [line[k]!.y1 + 0.1, line[k + 1]!.y0 - 0.06];
      if (y1 - y0 < 0.2 || y1 - y0 > 3.4) continue;
      f.put(a, b, y0, y1, 0.05, field);
      f.put(a, b, (y0 + y1) / 2 - 0.02, (y0 + y1) / 2 + 0.02, 0.07, cast);
    }
    const [y0, y1] = [line[0]!.y0 - 0.1, Math.min(top - 0.3, line.at(-1)!.y1 + 0.25)];
    for (const x of [a - 0.09, b]) if (f.clear(y0, y1, 0.0, x, x + 0.09).some(([p, q]) => q - p > 0.08)) f.put(x, x + 0.09, y0, y1, 0.13, cast);
  }
  if (!tall && !f.shops.length) f.band(first - 0.05, first + 0.02, 0.05, cast);
  if (gutter) f.band(top - 0.3, top - 0.12, 0.12, cast, 0.02);
  else if (!f.wall.data.gable) {
    // a flat roof: the slab stands out, with its metal edge
    f.put(-0.02, L + 0.02, top - 0.06, top + 0.14, 0.42, cast, -0.3);
    f.put(-0.02, L + 0.02, top + 0.14, top + 0.19, 0.45, ZINC, -0.3);
  }
  // a dish on one or two balconies
  balconies.forEach((b, i) => {
    if (rnd(seed, i, 5) < 0.8) return;
    const [s, y, d] = [b.s + b.w * 0.32, b.y1 + 0.25, 1.25];
    m.rod([s, b.y1 - 0.4, d], [s, y, d], 0.02, ZINC, 4);
    m.turned(s, d + 0.06, [[0.02, y - 0.3], [0.2, y - 0.22], [0.3, y], [0.2, y + 0.22], [0.02, y + 0.3]], 8, plain('#d5d6d2'));
  });
  for (const o of f.doors) {
    f.frame(o, 0.16, 0.13, cast, false);
    const side = o.s + o.w / 2 + 0.42 < L - 0.1 ? o.s + o.w / 2 + 0.42 : o.s - o.w / 2 - 0.42;
    if (f.holes.some((h) => h !== o && Math.abs(h.s - side) < h.w / 2 + 0.2 && h.y0 < o.y1)) continue;
    m.turned(side, 0.17, [[0, o.y1 - 0.42], [0.1, o.y1 - 0.36], [0.12, o.y1 - 0.26], [0.1, o.y1 - 0.16], [0, o.y1 - 0.1]], 8, LAMP, 3);
    f.put(side - 0.05, side + 0.05, o.y1 - 0.12, o.y1 - 0.06, 0.16, ZINC);
    halos.push(...m.warp([side, o.y1 - 0.26, 0.2]));
    // letter boxes, and the number over them
    f.put(side - 0.17, side + 0.17, foot + 1.0, foot + 1.42, 0.1, plain('#a9adab'));
    for (let k = 1; k < 4; k++) f.put(side - 0.15, side + 0.15, foot + 1.0 + k * 0.1, foot + 1.012 + k * 0.1, 0.104, IRON);
    f.put(side - 0.1, side + 0.1, foot + 1.6, foot + 1.75, 0.075, BLUE);
  }
}

/** Office house of the fifties: dressed stone, piers between the windows from the plinth to the roof, darker fields under each window. */
function office(f: Front, halos: number[]): void {
  const { L, top, foot, rows } = f;
  const wall = rgb(f.wall.data.wall);
  const stone = smooth(mix(wall, rgb('#ddd2bb'), 0.6));
  const dark = tint(P.pale, mix(wall, rgb('#d9cdb4'), 0.4).map((v) => v * 2.3) as unknown as Rgb);
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1.1;
  f.plinth(low - 0.12, 0.2, dark, stone);
  const { first } = f;
  f.band(first - 0.1, first + 0.12, 0.24, stone);
  const spots = [...new Set((rows[Math.min(1, rows.length - 1)] ?? []).map((o) => Math.round(o.s * 20) / 20))].sort((a, b) => a - b);
  const width = rows[0]?.[0]?.w ?? 2;
  const edges = [0.28, ...spots.slice(1).map((s, i) => (s + spots[i]!) / 2), L - 0.28].filter((s, i, all) => i === 0 || s - all[i - 1]! > 0.6);
  for (const s of edges) {
    const w = 0.22;
    if (s < w - 0.01 || s > L - w + 0.01) continue;
    // where no windows are drawn the pier goes through all the same
    for (const [y0, y1] of [[low - 0.12, first - 0.1], [first + 0.12, top - 0.6]] as const) if (f.clear(y0, y1, 0.02, s - w, s + w).some(([a, b]) => b - a > 2 * w - 0.02)) f.put(s - w, s + w, y0, y1, 0.17, stone);
  }
  rows.forEach((row, k) => row.forEach((o) => {
    f.frame(o, 0.1, 0.1, stone);
    const under = k ? Math.max(...rows[k - 1]!.map((q) => q.y1)) + 0.14 : 0;
    if (k && o.y0 - 0.1 - under > 0.4) {
      const y0 = k === 1 ? Math.max(under, first + 0.12) : under;
      f.put(o.s - o.w / 2, o.s + o.w / 2, y0, o.y0 - 0.08, 0.04, dark);
    }
  }));
  // storeys without windows get fields of the same kind, so that the wall does not end half way up
  let y = rows.length ? Math.min(...rows.at(-1)!.map((o) => o.y0)) + 3.5 : foot + 1.2;
  for (; y + 2.3 < top - 0.5; y += 3.5) for (const s of spots) f.window(s, y, Math.min(width, 2.1), 2, stone);
  cornice(f, stone, 0.6, false);
  f.band(top - 0.62, top - 0.5, 0.14, stone, 0.02);
  const { portal } = f.wall.data;
  if (portal !== undefined) gate(f, portal, stone, halos);
}

/** The great door of a public house: stone all round, two bronze wings, steps, two lamps. */
function gate(f: Front, s: number, stone: Paint, halos: number[]): void {
  const { m } = f;
  const y = f.wall.ground(s);
  const [w, h] = [1.45, 3.3];
  f.put(s - w - 0.55, s - w, y - 0.2, y + h, 0.42, stone);
  f.put(s + w, s + w + 0.55, y - 0.2, y + h, 0.42, stone);
  f.put(s - w - 0.7, s + w + 0.7, y + h, y + h + 0.42, 0.55, stone);
  f.put(s - w - 0.8, s + w + 0.8, y + h + 0.42, y + h + 0.52, 0.66, stone);
  m.block(s - w - 0.55, s + w + 0.55, 0, 0.95, [y - 0.2, y - 0.2], [y + 0.15, y + 0.15], stone, 'b');
  f.put(s - w, s + w, y + 0.15, y + h, 0.24, BRONZE);
  for (const e of [-1, 1]) for (let k = 0; k < 4; k++) {
    const [a, b] = e < 0 ? [s - w + 0.12, s - 0.1] : [s + 0.1, s + w - 0.12];
    f.put(a, b, y + 0.35 + k * 0.72, y + 0.95 + k * 0.72, 0.262, k > 1 ? GLASS : plain('#5d4a33'));
  }
  m.block(s - 0.012, s + 0.012, 0.2, 0.27, [y + 0.15, y + 0.15], [y + h, y + h], IRON, 'b');
  for (const e of [-1, 1]) m.rod([s + e * 0.1, y + 1, 0.31], [s + e * 0.1, y + 1.5, 0.31], 0.02, ZINC, 5), f.lantern(s + e * (w + 0.95), y + 2.6, halos);
}

/** An old house of the 18th century: stone round the windows, wooden shutters, a low plinth. */
function cottage(f: Front, seed: number, halos: number[]): void {
  const { m, foot, rows, L } = f;
  const sand = smooth(rgb('#c9b594'));
  const wood = plain(['#2f5a45', '#35506b', '#6b2f27'][seed % 3]!);
  f.plinth(foot + 0.55, 0.08, sand);
  for (const o of f.windows) f.frame(o, 0.11, 0.08, sand);
  for (const row of rows.slice(0, 3)) for (const o of row) for (const e of [-1, 1]) {
    const w = Math.min(0.46, o.w / 2);
    const [a, b] = e < 0 ? [o.s - o.w / 2 - 0.13 - w, o.s - o.w / 2 - 0.13] : [o.s + o.w / 2 + 0.13, o.s + o.w / 2 + 0.13 + w];
    if (a < 0 || b > L || f.holes.some((q) => q !== o && q.y1 > o.y0 && q.y0 < o.y1 && q.s + q.w / 2 + 0.1 > a && q.s - q.w / 2 - 0.1 < b)) continue;
    f.put(a, b, o.y0, o.y1, 0.1, wood);
    for (let k = 1; k < 9; k++) f.put(a + 0.05, b - 0.05, o.y0 + ((o.y1 - o.y0) * k) / 9 - 0.03, o.y0 + ((o.y1 - o.y0) * k) / 9 + 0.02, 0.118, wood);
    m.rod([e < 0 ? b + 0.02 : a - 0.02, o.y0 + 0.3, 0.12], [e < 0 ? a + 0.1 : b - 0.1, o.y0 + 0.3, 0.12], 0.012, IRON, 3);
  }
  if (rows[1]) f.band(Math.min(...rows[1].map((o) => o.y0)) - 0.55, Math.min(...rows[1].map((o) => o.y0)) - 0.45, 0.07, sand);
  cornice(f, sand, 1, false);
  for (const o of f.doors) doorway(f, o, sand, seed, halos);
}

/** House of brick with stone trim of about 1900: a tall foot, bands of stone between the storeys, piers up its height, a stone over each window. */
function brick(f: Front, seed: number, halos: number[]): void {
  const { L, top, foot, rows, first } = f;
  const wall = rgb(f.wall.data.wall);
  const stone = smooth(mix(wall, rgb('#e4d9c2'), 0.7));
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1.6;
  f.plinth(Math.min(low - 0.12, foot + 1.9), 0.1, tint(P.sand, [0.86, 0.78, 0.7]), stone);
  rows.forEach((row, k) => {
    const y = Math.min(...row.map((o) => o.y0));
    if (k) f.band(y - 0.16, y - 0.04, 0.09, stone, 0.02);
    for (const o of row) {
      const [a, b] = [o.s - o.w / 2, o.s + o.w / 2];
      if (a < 0.1 || b > L - 0.1 || o.y1 + 0.4 > top) continue;
      f.put(a - 0.16, b + 0.16, o.y1 + 0.02, o.y1 + 0.24, 0.07, stone);
      f.put(o.s - 0.11, o.s + 0.11, o.y1 + 0.02, o.y1 + 0.32, 0.11, stone);
      // quoins beside the window, long and short in turn
      for (let j = 0; o.y0 + (j + 1) * 0.3 < o.y1; j++) for (const e of [-1, 1]) {
        const w = j % 2 ? 0.09 : 0.17;
        f.put(e < 0 ? a - w : b, e < 0 ? a : b + w, o.y0 + j * 0.3, o.y0 + j * 0.3 + 0.285, 0.05, stone);
      }
    }
  });
  f.band(first - 0.06, first + 0.08, 0.16, stone);
  // piers at both ends and between every third and fourth window
  const spots = [...new Set((rows[Math.min(1, rows.length - 1)] ?? []).map((o) => Math.round(o.s * 10) / 10))].sort((a, b) => a - b);
  const piers = [0.24, ...spots.slice(1).flatMap((s, i) => ((i + 1) % 3 ? [] : [(s + spots[i]!) / 2])), L - 0.24];
  for (const s of piers) for (const [a, b] of f.clear(first + 0.08, top - 0.8, 0.02, s - 0.24, s + 0.24)) if (b - a > 0.3) f.put(a, b, first + 0.08, top - 0.8, 0.13, tint(P.plain, wall));
  cornice(f, stone, 0.5, true);
  for (const o of f.doors) doorway(f, o, stone, seed, halos);
}

/** A plain church of brick with trim of light sandstone: tall windows with round heads in place of storeys. The brick lies before the plaster. */
function chapel(f: Front): void {
  const { m, L, top, foot } = f;
  const stone = tint(P.sand, [1.12, 1.04, 0.92]);
  const red = BRICK;
  const y1 = top - 0.02;
  m.block(-0.05, L + 0.05, -0.1, 0.05, [f.wall.ground(0) - 0.4, f.wall.ground(L) - 0.4], [y1, y1], red, 'b');
  f.plinth(foot + 1, 0.16, tint(P.sand, [0.9, 0.84, 0.76]), stone);
  // pilasters at the corners, a cornice under the roof
  // one facet of a round apse is hardly a metre wide: no pilasters, and a slit of a window in every third
  const facet = L < 2.4;
  if (!facet) for (const s of [0, L - 0.42]) {
    f.put(s, s + 0.42, foot + 1.05, top - 0.95, 0.13, stone);
    f.put(s - 0.02, s + 0.46, top - 0.95, top - 0.72, 0.2, stone);
  }
  f.put(0, L, top - 0.72, top - 0.45, 0.16, stone);
  f.put(0, L, top - 0.3, top - 0.16, 0.3, stone);
  f.put(0, L, top - 0.16, top - 0.02, 0.4, stone);
  // the windows
  const turn = (Math.atan2(f.wall.n[1], f.wall.n[0]) * 180) / Math.PI + 360;
  if (facet && turn % 36 > 12) return;
  const n = Math.max(1, Math.floor((L - 1) / 2.6));
  const w = facet ? L - 0.44 : Math.min(1.5, (L - 1.3) / n - 0.7);
  if (!(w > 0.3)) return;
  const [y0, spring] = [foot + 3.4, top - 2.3 - w / 2];
  if (!(spring - y0 > 1)) return;
  for (let i = 0; i < n; i++) {
    const s = L / 2 + ((i + 0.5) / n - 0.5) * Math.max(0, L - 1);
    const arc = (j: number, r: number): [number, number] => [s - Math.cos((j / 10) * Math.PI) * r, spring + Math.sin((j / 10) * Math.PI) * r];
    m.quad([s - w / 2, y0, 0.06], [s + w / 2, y0, 0.06], [s + w / 2, spring, 0.06], [s - w / 2, spring, 0.06], GLASS, 0.25);
    for (let j = 0; j < 10; j++) {
      const [[x0, h0], [x1, h1], [u0, g0], [u1, g1]] = [arc(j, w / 2), arc(j + 1, w / 2), arc(j, w / 2 + 0.2), arc(j + 1, w / 2 + 0.2)];
      m.tri([s, spring, 0.06], [x1, h1, 0.06], [x0, h0, 0.06], GLASS);
      m.quad([x0, h0, 0.15], [x1, h1, 0.15], [u1, g1, 0.15], [u0, g0, 0.15], stone);
      m.quad([x1, h1, 0.15], [x0, h0, 0.15], [x0, h0, 0.05], [x1, h1, 0.05], stone);
      m.quad([u0, g0, 0.15], [u1, g1, 0.15], [u1, g1, 0.04], [u0, g0, 0.04], stone);
    }
    for (const e of [-1, 1]) f.put(e < 0 ? s - w / 2 - 0.2 : s + w / 2, e < 0 ? s - w / 2 : s + w / 2 + 0.2, y0, spring, 0.15, stone);
    f.put(s - w / 2 - 0.28, s + w / 2 + 0.28, y0 - 0.16, y0, 0.24, stone);
    // leads and iron bars
    for (const k of [-1, 1]) f.put(s + (k * w) / 6 - 0.015, s + (k * w) / 6 + 0.015, y0, spring + w * 0.4, 0.08, IRON, 0.05);
    for (let y = y0 + 0.7; y < spring + 0.1; y += 0.7) f.put(s - w / 2, s + w / 2, y, y + 0.03, 0.085, IRON, 0.05);
  }
}

/** Piers between neighbouring windows of the upper storeys: their middles along the wall, and half the room there. */
function between(f: Front, most: number): [number, number][] {
  const row = f.rows[Math.min(1, f.rows.length - 1)] ?? [];
  const list = [...row].sort((a, b) => a.s - b.s);
  return list.slice(1).flatMap((o, i): [number, number][] => {
    const [a, b] = [list[i]!.s + list[i]!.w / 2, o.s - o.w / 2];
    // wide gaps are filled with windows of ours
    return b - a > 0.3 && b - a < 3 ? [[(a + b) / 2, Math.min(most, (b - a) / 2 - 0.08)]] : [];
  });
}

/** Office house of 1912: blocks of tufa over the whole wall, a rough tall foot, narrow piers close together, a plain heavy cornice. */
function tufa(f: Front, seed: number, halos: number[]): void {
  const { L, top, foot, rows, first } = f;
  const wall = rgb(f.wall.data.wall);
  // tufa: the sandstone's picture with most of its yellow taken out
  const block = tint(P.sand, [0.8, 0.84, 0.94]);
  const rough = tint(P.ashlar, [2.3, 2.12, 1.8]);
  const trim = smooth(mix(wall, rgb('#c3b69d'), 0.7));
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1.6;
  const base = Math.min(low - 0.15, foot + 1.5);
  f.plinth(base, 0.2, rough, trim);
  // ground floor of deep courses, above it flat blocks
  const n = Math.max(1, Math.round((first - 0.15 - base) / 0.5));
  const h = (first - 0.15 - base) / n;
  for (let k = 0; k < n; k++) f.band(base + 0.05 + k * h, base + (k + 1) * h, 0.12, rough, 0.05);
  f.skin(base, first - 0.15, 0.05, rough);
  f.skin(first + 0.2, top - 0.75, 0.04, block);
  f.band(first - 0.15, first + 0.2, 0.26, trim, 0.02);
  for (const row of rows.slice(1)) for (const o of row) if (o.y1 + 0.15 < top) f.frame(o, 0.1, 0.11, trim);
  for (const [s, w] of between(f, 0.2)) {
    if (w < 0.08) continue;
    for (const [a, b] of f.clear(first + 0.2, top - 0.9, 0.01, s - w, s + w)) if (b - a > 2 * w - 0.03) f.put(a, b, first + 0.2, top - 0.9, 0.2, trim);
  }
  for (const e of [0.35, L - 0.35]) if (L > 3 && f.clear(first + 0.2, top - 0.9, 0.01, e - 0.35, e + 0.35).some(([a, b]) => b - a > 0.68)) f.put(e - 0.35, e + 0.35, first + 0.2, top - 0.9, 0.17, block);
  f.band(top - 0.9, top - 0.62, 0.24, trim, 0.02);
  f.band(top - 0.3, top - 0.14, 0.42, trim, 0);
  f.band(top - 0.14, top - 0.02, 0.55, trim, 0);
  for (const o of f.doors) doorway(f, o, trim, seed, halos);
}

/** Public building of about 1910 after classical models: courses below, tall pilasters over two storeys and more, a cornice on brackets. */
function palace(f: Front, seed: number, halos: number[]): void {
  const { L, top, foot, rows, first } = f;
  const wall = rgb(f.wall.data.wall);
  const stone = smooth(mix(wall, rgb('#d8ccb2'), 0.65));
  const course = tint(P.sand, [1.12, 1.1, 1.06]);
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1.4;
  const base = Math.min(low - 0.12, foot + 1.25);
  f.plinth(base, 0.16, tint(P.pale, P.pale.colour), stone);
  const n = Math.max(1, Math.round((first - 0.2 - base) / 0.46));
  const h = (first - 0.2 - base) / n;
  f.skin(base, first - 0.2, 0.04, course);
  for (let k = 0; k < n; k++) f.band(base + 0.05 + k * h, base + (k + 1) * h, 0.09, course, 0.08);
  f.band(first - 0.2, first + 0.02, 0.2, stone, 0.02);
  f.band(first + 0.02, first + 0.12, 0.3, stone, 0.02);
  rows.slice(1).forEach((row, k) => row.forEach((o) => {
    if (o.y1 + 0.5 > top - 0.7) return f.frame(o, 0.1, 0.09, stone);
    f.frame(o, 0.13, 0.1, stone);
    // a straight roof over each window of the best storey, a wedge on the others
    if (k === 0) {
      f.put(o.s - o.w / 2 - 0.2, o.s + o.w / 2 + 0.2, o.y1 + 0.16, o.y1 + 0.26, 0.15, stone);
      f.put(o.s - o.w / 2 - 0.27, o.s + o.w / 2 + 0.27, o.y1 + 0.26, o.y1 + 0.35, 0.28, stone);
    } else f.put(o.s - 0.1, o.s + 0.1, o.y1, o.y1 + 0.28, 0.14, stone);
  }));
  // pilasters with foot and head
  const [y0, y1] = [first + 0.12, top - 0.95];
  const at = [...between(f, 0.34), ...(L > 4 ? [[0.36, 0.34], [L - 0.36, 0.34]] as [number, number][] : [])];
  // storeys the world has no windows on: pilasters all the same, so that the wall is not bare
  if (!rows.length) for (let s = 3.2; s < L - 2; s += 3.2) at.push([s, 0.34]);
  for (const [s, w] of at) {
    if (w < 0.14 || !f.clear(y0, y1, 0.01, s - w, s + w).some(([a, b]) => b - a > 2 * w - 0.03)) continue;
    f.put(s - w, s + w, y0 + 0.3, y1 - 0.42, 0.16, stone);
    f.put(s - w - 0.05, s + w + 0.05, y0, y0 + 0.3, 0.22, stone);
    f.put(s - w - 0.03, s + w + 0.03, y1 - 0.42, y1 - 0.34, 0.2, stone);
    f.put(s - w - 0.07, s + w + 0.07, y1 - 0.18, y1, 0.25, stone);
    f.put(s - w, s + w, y1 - 0.34, y1 - 0.18, 0.18, stone);
  }
  f.band(top - 0.95, top - 0.78, 0.2, stone, 0.02);
  cornice(f, stone, 0.8, true);
  const { portal } = f.wall.data;
  if (portal !== undefined) gate(f, portal, stone, halos);
  for (const o of f.doors) doorway(f, o, stone, seed, halos);
}

/** The theatre under the bridge, of 1997: a skin of glass in a frame of steel before the whole wall, lit from inside in the evening. */
function theatre(f: Front, seed: number, halos: number[]): void {
  const { m, L, top, foot } = f;
  const steel = plain('#c9ced1');
  const [y0, y1, d] = [foot + 0.35, top - 0.25, 0.24];
  m.block(0, L, -0.1, d + 0.1, [f.wall.ground(0) - 0.4, f.wall.ground(L) - 0.4], [y0, y0], plain('#8d9293'), 'b');
  // only its doors stay free
  const free = stretches(0.06, L - 0.06, f.doors.map((o) => [o.s - o.w / 2 - 0.3, o.s + o.w / 2 + 0.3] as const), 1000);
  const storeys = Math.max(1, Math.round((y1 - y0) / 2.5));
  const pane = (a: number, b: number, low: number, high: number, k: number): void => {
    const lit = rnd(k, seed, Math.round(a * 3));
    m.quad([a, low, d], [b, low, d], [b, high, d], [a, high, d], plain(lit > 0.62 ? '#4d4637' : lit > 0.35 ? '#2b3e45' : '#24363d'), lit > 0.62 ? 1.7 : 0.4);
  };
  for (const [from, to] of free) {
    const n = Math.max(1, Math.round((to - from) / 2.1));
    for (let i = 0; i < n; i++) for (let k = 0; k < storeys; k++) pane(from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n, y0 + ((y1 - y0) * k) / storeys, y0 + ((y1 - y0) * (k + 1)) / storeys, k);
    for (let i = 0; i <= n; i++) {
      const s = from + ((to - from) * i) / n;
      f.put(s - 0.04, s + 0.04, y0, y1, d + 0.1, steel, 0);
    }
    for (let k = 1; k <= storeys; k++) f.put(from, to, y0 + ((y1 - y0) * k) / storeys - 0.03, y0 + ((y1 - y0) * k) / storeys + 0.03, d + 0.07, steel, 0);
  }
  // over the doors as well
  for (const o of f.doors) {
    const high = o.y1 + 0.75;
    if (high < y1 - 0.4) pane(o.s - o.w / 2 - 0.3, o.s + o.w / 2 + 0.3, high, y1, 1);
    f.put(o.s - o.w / 2 - 0.3, o.s + o.w / 2 + 0.3, o.y1 + 0.55, high, d + 0.1, steel);
  }
  f.put(-0.04, L + 0.04, y1, top - 0.02, d + 0.32, steel);
  // posters in frames
  for (let s = 2.2, k = 0; s < L - 1.5 && L > 8; s += 4.2, k++) {
    if (f.doors.some((o) => Math.abs(o.s - s) < o.w / 2 + 1)) continue;
    f.put(s - 0.52, s + 0.52, foot + 0.75, foot + 2.2, d + 0.13, IRON, d);
    m.quad([s - 0.46, foot + 0.81, d + 0.135], [s + 0.46, foot + 0.81, d + 0.135], [s + 0.46, foot + 2.14, d + 0.135], [s - 0.46, foot + 2.14, d + 0.135], plain(['#7d1f2c', '#1f3f6d', '#c58a1f', '#2b5a44'][(seed + k) % 4]!), 0.7);
    f.put(s - 0.3, s + 0.3, foot + 1.0, foot + 1.08, d + 0.14, plain('#efe6cf'), d);
    f.put(s - 0.36, s + 0.36, foot + 1.72, foot + 1.9, d + 0.14, plain('#efe6cf'), d);
    m.turned(s, d + 0.13, [[0, foot + 1.22], [0.17, foot + 1.3], [0.2, foot + 1.42], [0.15, foot + 1.56], [0, foot + 1.62]], 8, plain('#efe6cf'));
    halos.push(...m.warp([s, foot + 2.3, d + 0.3]));
  }
}

/** Warehouse of the old harbour: brick with flat piers, stone over and under the windows, iron plates of the beam ends, a stepped cornice of brick. */
function loft(f: Front, seed: number, halos: number[]): void {
  const { m, L, top, foot, rows, first } = f;
  const tone = [1, 0.86, 1.12][seed % 3]!;
  const red = tint(BRICK, [tone, tone * 0.97, tone * 0.95]);
  const stone = smooth(rgb('#b9ae98'));
  const low = rows[0] ? Math.min(...rows[0].map((o) => o.y0)) : foot + 1.4;
  const base = Math.min(low - 0.12, foot + 0.9);
  f.plinth(base, 0.12, tint(P.basalt, [1.5, 1.45, 1.36]), stone);
  f.skin(base, top - 0.6, 0.04, red);
  for (const o of f.windows) {
    const [a, b] = [o.s - o.w / 2, o.s + o.w / 2];
    if (o.y1 + 0.3 > top - 0.6 || a < 0.05 || b > L - 0.05) continue;
    f.put(a - 0.14, b + 0.14, o.y1 + 0.01, o.y1 + 0.22, 0.08, stone);
    f.put(a - 0.1, b + 0.1, o.y0 - 0.12, o.y0, 0.12, stone);
  }
  const at = [...between(f, 0.3), ...(L > 4 ? [[0.32, 0.3], [L - 0.32, 0.3]] as [number, number][] : [])];
  for (const [s, w] of at) {
    if (w < 0.14) continue;
    for (const [a, b] of f.clear(base + 0.06, top - 0.6, 0.02, s - w, s + w)) if (b - a > 2 * w - 0.03) f.put(a, b, base + 0.06, top - 0.6, 0.15, red);
    // a round iron plate at each floor
    for (const row of rows.slice(1)) {
      const y = Math.min(...row.map((o) => o.y0)) - 0.42;
      if (y > first - 0.6 && f.clear(y - 0.16, y + 0.16, 0, s - 0.16, s + 0.16).some(([a, b]) => b - a > 0.3)) m.turned(s, 0.16, [[0, y - 0.15], [0.11, y - 0.11], [0.15, y], [0.11, y + 0.11], [0, y + 0.15]], 8, IRON);
    }
  }
  [[0.6, 0.42, 0.1], [0.42, 0.24, 0.2], [0.24, 0.06, 0.3]].forEach(([a, b, d]) => f.band(top - a!, top - b!, d!, red, 0));
  f.band(top - 0.06, top + 0.02, 0.36, ZINC, 0);
  for (const o of f.doors) doorway(f, o, stone, seed, halos);
}

/** Office house of the 1990s: metal panels between the storeys, thin fins, a blade against the sun over each row of windows, a flat edge at the top. */
function glass(f: Front, seed: number, halos: number[]): void {
  const { m, L, top, foot, rows, first } = f;
  const wall = rgb(f.wall.data.wall);
  const [panel, fin] = [['#c8cdce', '#80888b'], ['#e4e4df', '#9ba1a2'], ['#6b7478', '#c3c8c9'], ['#a9b8b6', '#e1e4e2']][seed % 4]!.map((c) => smooth(mix(rgb(c), wall, 0.3))) as [Paint, Paint];
  f.plinth(foot + 0.42, 0.07, plain('#5d6163'));
  const ends = rows.map((r) => [Math.min(...r.map((o) => o.y0)), Math.max(...r.map((o) => o.y1))] as const);
  // the fields between two rows of windows, with a joint every storey
  ends.forEach(([low, high], k) => {
    const next = ends[k + 1]?.[0] ?? top - 0.5;
    if (next - high > 0.35) f.band(high + 0.1, next - 0.08, 0.07, panel, 0.02);
    f.band(high + 0.03, high + 0.09, k ? 0.42 : 0.16, fin, 0.02);
    f.band(low - 0.07, low - 0.015, 0.12, fin, 0.02);
  });
  for (const o of f.windows) if (o.y1 - o.y0 > 0.9 && o.y1 + 0.2 < top) for (const x of [o.s - o.w / 2 - 0.05, o.s + o.w / 2]) if (x > 0 && x + 0.05 < L) f.put(x, x + 0.05, o.y0, o.y1, 0.14, fin);
  // fins from the first floor to the roof
  for (const [s, w] of between(f, 0.05)) if (w > 0.03) for (const [a, b] of f.clear(first + 0.1, top - 0.5, 0.01, s - 0.035, s + 0.035)) if (b - a > 0.06) f.put(a, b, first + 0.1, top - 0.5, 0.3, fin);
  f.band(top - 0.5, top - 0.06, 0.1, panel, 0.02);
  if (!f.wall.data.gable) f.put(-0.02, L + 0.02, top - 0.06, top + 0.08, 0.2, fin, -0.25);
  for (const o of f.doors) {
    f.frame(o, 0.12, 0.16, fin, false);
    // a roof of glass on two rods
    const [a, b, y] = [Math.max(0.05, o.s - o.w / 2 - 0.5), Math.min(L - 0.05, o.s + o.w / 2 + 0.5), o.y1 + 0.24];
    if (f.holes.some((h) => h !== o && h.y0 < y + 0.6 && h.y1 > y - 0.1 && h.s + h.w / 2 > a && h.s - h.w / 2 < b)) continue;
    m.block(a, b, 0.03, 1.3, [y, y], [y + 0.04, y + 0.04], plain('#9fb4b6'), '');
    for (const x of [a + 0.15, b - 0.15]) m.rod([x, y + 0.03, 1.15], [x, y + 0.5, 0.06], 0.014, ZINC, 4);
    halos.push(...m.warp([o.s, y - 0.1, 0.7]));
  }
}

/** A business on the ground floor: its board, a lamp over it, awnings over the windows, the card in its case, two trees in tubs. */
function business(f: Front, row: number, halos: number[], balconies: readonly Opening[]): void {
  const { m, L, foot, rows, first } = f;
  const sign = SIGNS[row];
  if (!sign) return;
  const cloth = plain(sign.awning);
  const list = f.shops.length ? f.shops : (rows[0] ?? []).filter((o) => o.y0 < foot + 2.4);
  const head = Math.max(foot + 2.7, ...list.map((o) => o.y1 + 0.12), ...f.doors.map((o) => o.y1 + 0.12));
  // where no balcony hangs before it: the widest free stretch of the wall
  const high = Math.min(0.62, Math.max(0.42, first - 0.24 - head));
  const [from, to] = stretches(0.25, L - 0.25, balconies.filter((b) => b.y0 < head + high + 0.3 && b.y1 > head - 0.1).map((b) => [b.s - b.w / 2 - 0.12, b.s + b.w / 2 + 0.12] as const), 1000)
    .reduce<[number, number]>((best, q) => (q[1] - q[0] > best[1] - best[0] ? q : best), [0, 0]);
  if (to - from < 1.8) return;
  const wide = Math.min(to - from, high * 8);
  const h = wide / 8 > 0.3 ? Math.min(high, wide / 6) : wide / 7;
  const s = (from + to) / 2;
  f.put(s - wide / 2 - 0.05, s + wide / 2 + 0.05, head - 0.04, head + h + 0.04, 0.2, plain(sign.back));
  // the letters lie on the front of the board, in the picture of their own
  m.quad([s - wide / 2, head, 0.206], [s + wide / 2, head, 0.206], [s + wide / 2, head + h, 0.206], [s - wide / 2, head + h, 0.206], { layer: layer('fronts'), size: 1, colour: [1, 1, 1] }, 0.35, signRect(row));
  for (const e of [-0.32, 0, 0.32]) {
    const x = s + e * wide;
    m.rod([x, head + h + 0.04, 0.1], [x, head + h + 0.24, 0.34], 0.014, IRON, 4);
    m.rod([x, head + h + 0.24, 0.34], [x, head + h + 0.16, 0.5], 0.014, IRON, 4);
    m.turned(x, 0.5, [[0.09, head + h + 0.07], [0.05, head + h + 0.16], [0, head + h + 0.18]], 6, IRON);
    m.turned(x, 0.5, [[0, head + h + 0.04], [0.06, head + h + 0.075]], 6, LAMP, 3);
    halos.push(...m.warp([x, head + h + 0.05, 0.5]));
  }
  if (!f.shops.length) for (const o of list) {
    const [a, b, y] = [Math.max(0.05, o.s - o.w / 2 - 0.15), Math.min(L - 0.05, o.s + o.w / 2 + 0.15), Math.min(o.y1 + 0.1, head - 0.08)];
    const n = Math.max(2, Math.round((b - a) / 0.3));
    for (let k = 0; k < n; k++) {
      const [p, q] = [a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n];
      const c = k % 2 ? cloth : plain('#efe9da');
      m.quad([p, y - 0.42, 0.95], [q, y - 0.42, 0.95], [q, y, 0.06], [p, y, 0.06], c);
      m.quad([p, y - 0.6 + (k % 2) * 0.03, 0.95], [q, y - 0.6 + (k % 2) * 0.03, 0.95], [q, y - 0.42, 0.95], [p, y - 0.42, 0.95], c);
    }
    for (const x of [a, b]) m.rod([x, y - 0.62, 0.05], [x, y - 0.44, 0.93], 0.014, ZINC, 4);
  }
  const door = f.doors[0]?.s ?? L * 0.8;
  const spot = [door - 1.35, door + 1.35, 0.6, L - 0.6].find((x) => x > 0.3 && x < L - 0.3 && f.holes.every((o) => o.y0 > foot + 1.9 || Math.abs(o.s - x) > o.w / 2 + 0.3));
  if (spot !== undefined) {
    f.put(spot - 0.24, spot + 0.24, foot + 1.02, foot + 1.78, 0.13, BRONZE);
    m.quad([spot - 0.2, foot + 1.06, 0.134], [spot + 0.2, foot + 1.06, 0.134], [spot + 0.2, foot + 1.74, 0.134], [spot - 0.2, foot + 1.74, 0.134], plain('#f3eedd'), 1);
    for (let k = 0; k < 7; k++) f.put(spot - 0.15, spot + 0.15 - 0.09 * rnd(k, row), foot + 1.14 + k * 0.08, foot + 1.16 + k * 0.08, 0.137, IRON);
  }
}

/** Everything that lies before one wall. `m.warp` leads from the frame of the wall to the mesh; `halos` gets the lamps in the dark. */
export function dressWall(m: Shape, wall: Wall, open: readonly Opening[], halos: number[], back: (v: V) => V): void {
  const f = new Front(m, wall, open);
  if (!(wall.long > 0.5) || !(f.top - f.foot > 3)) return;
  const { style, sign } = wall.data;
  // the brick covers the whole wall, which stands out of its outline by some centimetres in places
  const out = f.off + (style === 'chapel' ? 0.07 : 0);
  m.warp = ([s, y, d]) => back(wall.at(s, y, d + out));
  const balconies = open.filter((o) => kindOf(o) === 'balcony');
  if (style === 'stucco') stucco(f, wall.seed, halos);
  else if (style === 'office') office(f, halos);
  else if (style === 'brick') brick(f, wall.seed, halos);
  else if (style === 'chapel') chapel(f);
  else if (style === 'tufa') tufa(f, wall.seed, halos);
  else if (style === 'palace') palace(f, wall.seed, halos);
  else if (style === 'loft') loft(f, wall.seed, halos);
  else if (style === 'glass') glass(f, wall.seed, halos);
  else if (style === 'theatre') theatre(f, wall.seed, halos);
  else if (style === 'cottage') cottage(f, wall.seed, halos);
  else modern(f, wall.seed, halos, balconies, open.some((o) => o.kind === 'gutter'));
  // a wall of plaster without windows: some of ours
  if (!['office', 'chapel', 'theatre'].includes(style) && f.windows.length < (wall.long * (f.top - f.foot)) / 24) {
    const all = ['palace', 'tufa', 'loft', 'glass'].includes(style);
    for (const [s, y] of blind(f, 2.7, all)) f.window(s, y, all ? 1.45 : 1.25, 1.6, plain('#e9e6dc'), all ? 0.17 : 0.05);
  }
  // where the world has shop windows of its own on this wall, they bring their own board
  if (sign !== undefined && !open.some((o) => o.kind === 'shop' || o.kind.includes('sign'))) business(f, sign, halos, balconies);
  m.warp = (v) => v;
}

// The walls below the two edges of a small bridge: stone as wide as the brook was dug, with a coping along the deck and an opening for the
// water, and the dark passage between the two openings. In world metres less the origin of the form.
import type { Form } from '../boulevard/form';
import { paint } from '../boulevard/look';
import type { V } from '../riverside/shape';
import { type Crossing, placeOf, type Side, SLAB } from './plan';

const STONE = paint('limestone', '#8f8a7e', 1.5);
const COPING = paint('granite', '#b4b0a6');
const INSIDE = paint('stucco', '#4a4842');
const DARK = paint('plain', '#2b2a27');
/** Coping: its width, its height over the deck, how far it stands out of the wall. */
const CAP = { wide: 0.36, high: 0.1, out: 0.06, deep: 0.14 };
const THICK = 0.3;
/** The walls go down this far below the bed. */
const FOOT = 0.6;

export function buildCrossing(f: Form, c: Crossing): void {
  const point = (s: number, y: number, o: number): V => {
    const [x, z] = placeOf(c, s, o);
    return [x, y, z];
  };
  const top = (w: Side, s: number): number => {
    const t = Math.max(0, Math.min(w.top.length - 1, ((s - w.from) / (w.to - w.from)) * (w.top.length - 1)));
    const i = Math.min(w.top.length - 2, Math.floor(t));
    return w.top[i]! + (w.top[i + 1]! - w.top[i]!) * (t - i);
  };
  /** The lower side of the deck over the opening: flat, a little arched. */
  const ceiling = (w: Side): number => Math.min(...w.open.map((s) => top(w, s)), top(w, (w.open[0] + w.open[1]) / 2)) - SLAB;
  const arch = (w: Side, s: number): number => ceiling(w) - 0.22 * ((2 * (s - w.open[0])) / (w.open[1] - w.open[0]) - 1) ** 2;
  for (const w of c.sides) {
    const way = Math.sign(w.o);
    const foot = w.bed - FOOT;
    const s = [...new Set([...w.top.map((_, i) => w.from + ((w.to - w.from) * i) / (w.top.length - 1)), ...Array.from({ length: 9 }, (_, i) => w.open[0] + ((w.open[1] - w.open[0]) * i) / 8)])].sort((p, q) => p - q);
    for (let i = 0; i + 1 < s.length; i++) {
      const [p, q] = [s[i]!, s[i + 1]!];
      const through = p >= w.open[0] - 1e-6 && q <= w.open[1] + 1e-6;
      const [lp, lq] = through ? [arch(w, p), arch(w, q)] : [foot, foot];
      const [hp, hq] = [top(w, p), top(w, q)];
      f.quad(point(p, lp, w.o), point(q, lq, w.o), point(q, hq, w.o), point(p, hp, w.o), STONE, 0, [p / STONE.size, lp / STONE.size, q / STONE.size, hq / STONE.size]);
      if (through) f.quad(point(p, lp, w.o), point(q, lq, w.o), point(q, lq, w.o - way * THICK), point(p, lp, w.o - way * THICK), INSIDE);
      const [o0, o1] = [w.o + way * CAP.out, w.o + way * (CAP.out - CAP.wide)];
      f.quad(point(p, hp + CAP.high, o0), point(q, hq + CAP.high, o0), point(q, hq + CAP.high, o1), point(p, hp + CAP.high, o1), COPING);
      for (const o of [o0, o1]) f.quad(point(p, hp - CAP.deep, o), point(q, hq - CAP.deep, o), point(q, hq + CAP.high, o), point(p, hp + CAP.high, o), COPING);
      f.quad(point(p, hp - CAP.deep, o0), point(q, hq - CAP.deep, o0), point(q, hq - CAP.deep, w.o), point(p, hp - CAP.deep, w.o), COPING);
    }
    for (const e of [w.from, w.to]) {
      const [o0, o1, y] = [w.o + way * CAP.out, w.o + way * (CAP.out - CAP.wide), top(w, e)];
      f.quad(point(e, y - CAP.deep, o0), point(e, y - CAP.deep, o1), point(e, y + CAP.high, o1), point(e, y + CAP.high, o0), COPING);
    }
  }
  // the passage: two side walls and the ceiling
  const [l, r] = c.sides;
  for (const i of [0, 1] as const) f.quad(point(l.open[i], l.bed - FOOT, l.o), point(r.open[i], r.bed - FOOT, r.o), point(r.open[i], ceiling(r), r.o), point(l.open[i], ceiling(l), l.o), INSIDE);
  const [yl, yr] = [ceiling(l) + 0.01, ceiling(r) + 0.01];
  f.quad(point(l.open[0], yl, l.o), point(l.open[1], yl, l.o), point(r.open[1], yr, r.o), point(r.open[0], yr, r.o), DARK);
}

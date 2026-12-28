// Draws a harbour basin (basin.ts): walls with their coping, the paved quay, railing, benches, lamps, the steps down to
// the water, and the old fishing boat that lies in it.
import type { Basin } from './basin';
import { RUN } from './basin';
import { P, plain, wood } from './build';
import { FACE } from './look';
import { stretches } from './plan';
import type { Shape, V } from './shape';
import { ITEMS } from './terrace';

const STEEL = plain('#5d6568');

export function buildBasin(m: Shape, b: Basin, back: (v: V) => V, halos: number[]): void {
  const side = (i: number): void => {
    m.warp = ([s, y, d]) => {
      const p = b.at(i, s, d);
      return back([p.x, y, p.z]);
    };
  };
  let now = -1;
  b.pieces((i, kind, q) => {
    if (i !== now) side((now = i));
    m.quad(...q, kind === 'path' ? P.setts : kind === 'back' ? P.fans : P.ashlar);
  });
  const low = b.data.level - 1;
  b.data.sides.forEach(({ path }, i) => {
    side(i);
    const L = b.long(i);
    for (const [a, c] of stretches(0, L, [], 3)) {
      const [p, q] = [b.top(i, a), b.top(i, c)];
      // the water lies below d = 0: the wall is seen from there
      m.quad([c, low, 0], [a, low, 0], [a, p - 0.32, 0], [c, q - 0.32, 0], P.ashlar);
      // a dark band where the water has stood
      m.quad([c, low, -0.012], [a, low, -0.012], [a, b.data.level + 0.35, -0.012], [c, b.data.level + 0.35, -0.012], plain('#3d4238'));
      m.block(a, c, -0.09, 0.5, [p - 0.32, q - 0.32], [p + 0.06, q + 0.06], P.pale, 'lr');
    }
    if (!path) return;
    // ladders and rings
    for (let s = 7; s < L - 3; s += 16) {
      const y = b.top(i, s);
      for (const e of [-0.2, 0.2]) m.rod([s + e, low + 0.3, -0.14], [s + e, y, -0.14], 0.022, STEEL, 4);
      for (let h = low + 0.5; h < y - 0.1; h += 0.3) m.rod([s - 0.2, h, -0.14], [s + 0.2, h, -0.14], 0.015, STEEL, 4);
      ring(m, s + 4, b.top(i, s + 4) - 0.8);
    }
  });
  for (const [i, from, to] of b.rails()) {
    side(i);
    for (const [a, c] of stretches(from, to, [], 2)) {
      const at = (s: number, h: number): V => [s, b.top(i, s) + h, 0.28];
      for (const h of [0.4, 0.7, 1.02]) m.rod(at(a, h), at(c, h), h > 1 ? 0.028 : 0.014, STEEL, h > 1 ? 6 : 4);
      m.rod(at(a, 0), at(a, 1.02), 0.026, STEEL, 5);
      if (c > to - 0.01) m.rod(at(c, 0), at(c, 1.02), 0.026, STEEL, 5);
    }
  }
  for (const c of b.cheeks) {
    side(c.i);
    const [d, y0] = [5.8, c.low - 0.3];
    for (const e of [0, 1]) {
      const s = c.s + (e ? 0.14 : -0.14);
      if (e) m.quad([s, y0, d], [s, y0, 0], [s, c.high + 0.3, 0], [s, c.high + 0.3, d], P.ashlar);
      else m.quad([s, y0, 0], [s, y0, d], [s, c.high + 0.3, d], [s, c.high + 0.3, 0], P.ashlar);
    }
    m.block(c.s - 0.18, c.s + 0.18, -0.05, d, [c.high + 0.3, c.high + 0.3], [c.high + 0.42, c.high + 0.42], P.pale, '');
  }
  stairs(m, b, side);
  for (const [list, kind] of [[b.data.benches, 'bench'], [b.data.lamps, 'lamp']] as const) for (const [i, s] of list as [number, number][]) {
    const d = b.data.sides[i]!.path - (kind === 'bench' ? 0.45 : 0.3);
    side(i);
    const free = m.warp;
    // they look to the water: their own z runs out over the land
    m.warp = ([x, y, z]) => free([s - x, b.top(i, s) + y, d - z]);
    ITEMS[kind]!(m, null!, null!, (x, y, z) => void halos.push(...m.warp([x, y, z])));
  }
  boat(m, b, side);
  m.warp = (v) => v;
}

/** An iron ring in the wall. */
export function ring(m: Shape, s: number, y: number, d = -0.05): void {
  const at = (k: number): V => [s + Math.sin((k / 8) * 2 * Math.PI) * 0.12, y + Math.cos((k / 8) * 2 * Math.PI) * 0.12, d];
  for (let k = 0; k < 8; k++) m.rod(at(k), at(k + 1), 0.014, plain('#2b2d2e'), 4);
}

function stairs(m: Shape, b: Basin, side: (i: number) => void): void {
  const f = b.flight;
  side(f.side);
  const w = -b.data.stairs.wide;
  const [y0, foot] = [b.top(f.side, f.from), b.data.level - 1];
  const rise = (y0 - f.low) / f.n;
  for (let k = 0; k < f.n; k++) {
    const [a, y] = [f.from + k * RUN, y0 - (k + 1) * rise];
    m.quad([a, y, 0], [a + RUN, y, 0], [a + RUN, y, w], [a, y, w], P.pale);
    m.quad([a, y, w], [a, y, 0], [a, y + rise, 0], [a, y + rise, w], P.ashlar);
    m.quad([a + RUN, foot, w], [a, foot, w], [a, y, w], [a + RUN, y, w], P.ashlar);
  }
  m.block(f.to, f.end, w, 0, [foot, foot], [f.low, f.low], P.ashlar, 'ub', 0, P.slabs);
  const rail = (s: number, h: number): V => [s, (s < f.to ? y0 - ((s - f.from) / (f.to - f.from)) * (y0 - f.low) : f.low) + h, w + 0.1];
  for (const h of [0.5, 0.95]) m.rod(rail(f.from, h), rail(f.to, h), 0.022, STEEL, 5);
  for (let k = 0; k <= 3; k++) m.rod(rail(f.from + ((f.to - f.from) * k) / 3, 0), rail(f.from + ((f.to - f.from) * k) / 3, 0.95), 0.02, STEEL, 4);
}

/** A broad old boat of the eel fishers: high raking bow, low sides, a mast, the long beams of its net, a small cabin aft. */
function boat(m: Shape, b: Basin, side: (i: number) => void): void {
  const { from, off, length, wide } = b.data.boat;
  side(b.data.boat.side);
  const free = m.warp;
  // x to the bow, z to the quay
  m.warp = ([x, y, z]) => free([from + x, b.data.level + y, off + z]);
  const [L, W] = [length / 2, wide / 2];
  const hull = plain('#23292b');
  const strake = plain('#e4ded0');
  const deck = wood('#8d7350');
  const half = (t: number): number => W * (t > 0.35 ? Math.sqrt(Math.max(0, 1 - ((t - 0.35) / 0.65) ** 2.2)) : t < -0.6 ? 1 - 0.32 * ((-t - 0.6) / 0.4) ** 2 : 1);
  const sheer = (t: number): number => 0.72 + 0.95 * Math.max(0, t) ** 2.2 + 0.28 * Math.max(0, -t) ** 2;
  const N = 22;
  const at = (i: number): number => -1 + (2 * i) / N;
  for (let i = 0; i < N; i++) {
    const [p, q] = [at(i), at(i + 1)];
    for (const e of [-1, 1]) {
      // the bow rakes: what is higher reaches farther forward
      const v = (t: number, y: number, k: number): V => [t * L - (sheer(t) - y) * 0.5 * Math.max(0, t) ** 3, y, e * half(t) * k];
      const face = (y0: (t: number) => number, k0: number, y1: (t: number) => number, k1: number, paint: typeof hull): void => {
        const c = [v(p, y0(p), k0), v(q, y0(q), k0), v(q, y1(q), k1), v(p, y1(p), k1)] as const;
        if (e > 0) m.quad(c[0], c[1], c[2], c[3], paint);
        else m.quad(c[1], c[0], c[3], c[2], paint);
      };
      face(() => -0.7, 0.8, () => 0.1, 0.95, plain('#5b2620'));
      face(() => 0.1, 0.95, (t) => sheer(t) - 0.2, 1, hull);
      face((t) => sheer(t) - 0.2, 1.012, (t) => sheer(t) + 0.02, 1.012, strake);
      // the inner side of the low bulwark
      const [a, c] = [v(p, sheer(p) + 0.02, 0.97), v(q, sheer(q) + 0.02, 0.97)];
      const [a0, c0] = [v(p, sheer(p) - 0.24, 0.97), v(q, sheer(q) - 0.24, 0.97)];
      if (e > 0) m.quad(c0, a0, a, c, strake);
      else m.quad(a0, c0, c, a, strake);
      const rim = [v(p, sheer(p) + 0.02, 0.97), v(q, sheer(q) + 0.02, 0.97), v(q, sheer(q) + 0.02, 1.02), v(p, sheer(p) + 0.02, 1.02)] as const;
      if (e > 0) m.quad(rim[3], rim[2], rim[1], rim[0], hull);
      else m.quad(rim[0], rim[1], rim[2], rim[3], hull);
    }
    const y = (t: number): number => sheer(t) - 0.22;
    const x = (t: number): number => t * L - 0.11 * Math.max(0, t) ** 3;
    m.quad([x(p), y(p), half(p) * 0.98], [x(q), y(q), half(q) * 0.98], [x(q), y(q), -half(q) * 0.98], [x(p), y(p), -half(p) * 0.98], deck);
  }
  const [ya, wa] = [sheer(-1), half(-1)];
  m.quad([-L, -0.7, -wa * 0.8], [-L, -0.7, wa * 0.8], [-L, ya, wa], [-L, ya, -wa], hull);
  m.quad([-L + 0.05, ya - 0.24, wa], [-L + 0.05, ya - 0.24, -wa], [-L + 0.05, ya, -wa], [-L + 0.05, ya, wa], strake);
  // rudder and tiller
  m.block(-L - 0.7, -L, -0.05, 0.05, [-0.7, -0.7], [0.9, 1.1], hull, '');
  m.rod([-L - 0.2, 1.15, 0], [-L + 1.7, 1.45, 0], 0.045, wood('#7a4a28'), 6);
  // cabin with portholes, companionway and stove pipe; hatch over the hold; windlass on the foredeck
  const d = 0.5;
  m.block(-L + 2, -L + 5.4, -1.35, 1.35, [d, d], [d + 1.05, d + 1.05], wood('#6d3f22'), 'u');
  m.block(-L + 1.9, -L + 5.5, -1.45, 1.45, [d + 1.05, d + 1.05], [d + 1.15, d + 1.15], plain('#cfc7b2'), '');
  for (const e of [-1, 1]) for (const x of [2.8, 3.8, 4.7]) {
    const r = 0.19;
    const f = (u: number, v: number): V => [-L + x + e * u * r, d + 0.62 + v * r, e * 1.365];
    m.quad(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1), P.faces, 0.25, FACE.porthole);
  }
  m.turned(-L + 5, 0.9, [[0.07, d + 1.1], [0.07, d + 1.75], [0.12, d + 1.78], [0.1, d + 1.9], [0, d + 1.92]], 8, plain('#2a2c2d'));
  m.block(-1.9, 1.2, -1.1, 1.1, [d, d], [d + 0.4, d + 0.4], hull, 'u');
  for (let k = 0; k < 5; k++) m.block(-1.95 + k * 0.63, -1.36 + k * 0.63, -1.16, 1.16, [d + 0.4, d + 0.4], [d + 0.47, d + 0.47], deck, 'u');
  for (const e of [-0.75, 0.75]) m.box(5.6, 0.8, e, 0.22, 0.75, 0.14, wood('#5a3a22'), 'u');
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * 2 * Math.PI;
    const u = ((k + 1) / 8) * 2 * Math.PI;
    m.quad([5.6 + Math.cos(t) * 0.2, 1.3 + Math.sin(t) * 0.2, 0.7], [5.6 + Math.cos(t) * 0.2, 1.3 + Math.sin(t) * 0.2, -0.7], [5.6 + Math.cos(u) * 0.2, 1.3 + Math.sin(u) * 0.2, -0.7], [5.6 + Math.cos(u) * 0.2, 1.3 + Math.sin(u) * 0.2, 0.7], wood('#7a5a3a'));
  }
  // mast with its stays, and the two beams that held the net, laid down along the deck
  const [mast, top] = [2.3, 9.6];
  m.rod([mast, 0.4, 0], [mast, top, 0], 0.1, wood('#a5794a'), 8);
  m.turned(mast, 0, [[0.05, top], [0.1, top + 0.06], [0.08, top + 0.18], [0, top + 0.2]], 8, plain('#c9a24a'));
  const rope = plain('#2e2a24');
  for (const [x, y, z] of [[L - 0.9, sheer(0.9), 0], [-0.6, 0.75, W - 0.15], [-0.6, 0.75, -W + 0.15], [-L + 0.4, ya, 0]] as V[]) m.rod([mast, top - 0.6, 0], [x, y, z], 0.012, rope, 3);
  for (const e of [-1, 1]) m.rod([mast + 1.4, 1.25, e * 0.5], [-L + 1.2, 2.35, e * 0.85], 0.075, wood('#8f6a42'), 7);
  // the brown net, rolled up on them
  for (let k = 0; k < 6; k++) {
    const x = -2.6 + k * 0.75;
    m.turned(x, 0.1 * Math.sin(k * 2), [[0, 1.55], [0.34, 1.66], [0.42, 1.88], [0.26, 2.08], [0, 2.14]], 8, wood(k % 2 ? '#4a3626' : '#57402c'));
  }
  for (const e of [-1, 1]) {
    // its name at the bow, on both sides
    const f = (u: number, y: number): V => {
      const t = 0.62 - e * u * 0.085;
      return [t * L - (sheer(t) - y) * 0.5 * t ** 3, y, e * (half(t) * 0.995 + 0.03)];
    };
    m.quad(f(-1, 0.5), f(1, 0.5), f(1, 0.88), f(-1, 0.88), P.faces, 0, FACE.boat);
    // leeboard
    m.block(-0.2, 1.1, e > 0 ? W + 0.03 : -W - 0.1, e > 0 ? W + 0.1 : -W - 0.03, [-0.2, -0.35], [0.78, 0.78], wood('#5a3a22'), '');
  }
  // moored with two lines to the quay
  const y = b.top(b.data.boat.side, from) - b.data.level - 0.8;
  for (const [x, to] of [[L - 1.6, L + 1.5], [-L + 0.7, -L - 1.5]] as const) m.rod([x, x > 0 ? 1.3 : 1, half(x / L) - 0.1], [to, y, -off - 0.05], 0.02, plain('#b9a77c'), 4);
  m.warp = free;
  for (const s of [from + L + 1.5, from - L - 1.5]) ring(m, s, b.top(b.data.boat.side, s) - 0.8);
}

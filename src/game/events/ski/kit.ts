// What a racer wears and carries over his body (body.ts): a thin cap or headband, sport glasses, poles with straps and baskets, skis with
// bindings, the rifle on his back, and for large pictures the snow his skis throw up. Points in his own frame, handed on one by one.
import * as THREE from 'three';
import { rgb, type Rgb } from '../../../world/market/shape';
import type { Taken } from './body';
import type { P, Pose, SkierState } from './skier';

export interface Pen {
  /** `glow` 0…1: light of its own. */
  point(p: P, n: P, c: Rgb, glow?: number): void;
  limb(rings: readonly (readonly [P, number])[], colours: readonly Rgb[], flat?: number, sides?: number): void;
}
const BLACK = rgb(0x15171b);
const STEEL = rgb(0xb8bcc2);
const WOOD = rgb(0x7a5230);
const CORK = rgb(0xa57a4c);
const WHITE = rgb(0xf4f4f0);
const SNOW: Rgb = [0.92, 0.95, 1];

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const LENSES = [rgb(0x24386e), rgb(0xb8501f), rgb(0x23252b), rgb(0x1f6a72)] as const;
/** Sport glasses: one bent lens with a notch for the nose, a thin bar above it and arms to the ears. It stands clear of this face (`t.face`). */
function glasses(o: Pen, number: number, t: Taken, head: (x: number, y: number, z: number) => P, fine: boolean): void {
  const tint = LENSES[number % LENSES.length]!;
  const frame = number % 2 ? BLACK : WHITE;
  const [G, ROWS, END, MID] = [fine ? 40 : 10, fine ? 6 : 2, 1.12, -0.007];
  const v = new THREE.Vector3();
  const lens = (a: number, y: number, out = 0): P => head(Math.sin(a) * (0.079 * t.face + out), y, MID - Math.cos(a) * (0.108 * t.face + out));
  const facing = (a: number, up: number): P => {
    v.set(Math.sin(a) / 0.079, up * 11, -Math.cos(a) / 0.108).normalize().applyQuaternion(t.head.turn);
    return [v.x, v.y, v.z];
  };
  const high = (a: number): number => 0.117 - 0.006 * (a / END) ** 2;
  const low = (a: number): number => 0.071 + 0.017 * Math.exp(-((a / 0.17) ** 2)) + 0.021 * Math.abs(a / END) ** 3;
  // the sky in the upper half, the snow at the bottom, and one slanting light
  const colour = (a: number, h: number): Rgb => {
    const light = 0.5 * smooth(0.45, 1, h) + 0.22 * smooth(0.35, 0, h) + 0.55 * Math.exp(-(((a - 0.5 - 0.22 * h) / 0.075) ** 2));
    return [0, 1, 2].map((k) => Math.min(1, tint[k]! * (0.75 + light) + [0.5, 0.6, 0.72][k]! * light * 0.45)) as unknown as Rgb;
  };
  const lay = (at: (a: number, h: number) => { p: P; n: P; c: Rgb }, rows: number): void => {
    for (let k = 0; k < G; k++) for (let r = 0; r < rows; r++) {
      const [a, b] = [-END + (2 * END * k) / G, -END + (2 * END * (k + 1)) / G];
      const [p, q, w, x] = [at(b, r / rows), at(a, r / rows), at(a, (r + 1) / rows), at(b, (r + 1) / rows)];
      for (const e of [p, q, w, p, w, x]) o.point(e.p, e.n, e.c);
    }
  };
  lay((a, h) => ({ p: lens(a, low(a) + (high(a) - low(a)) * h, 0.004 * Math.sin(h * Math.PI)), n: facing(a, h - 0.5), c: colour(a, h) }), ROWS);
  lay((a, h) => ({ p: lens(a, high(a) - 0.001 + 0.0045 * h, 0.0015), n: facing(a, 0), c: frame }), 1);
  for (const side of [-1, 1]) {
    const [x, , z] = [Math.sin(END) * 0.079 * t.face * side, 0, MID - Math.cos(END) * 0.108 * t.face];
    v.set(side, 0, 0).applyQuaternion(t.head.turn);
    const n: P = [v.x, v.y, v.z];
    const [a, b, c, d] = [head(x, 0.1, z), head(side * 0.0845, 0.096, 0.02), head(side * 0.0845, 0.101, 0.02), head(x, 0.113, z)];
    for (const p of side > 0 ? [b, a, d, b, d, c] : [a, b, c, a, c, d]) o.point(p, n, frame);
  }
}

export function wear(o: Pen, s: SkierState, q: Pose, t: Taken, fine: boolean, night: number): void {
  const [, second, cap] = s.colours.map(rgb) as [Rgb, Rgb, Rgb];
  const v = new THREE.Vector3();
  // flying grains are lit from all sides; the shadow on the ground would turn them black
  const lit = 0.85 * Math.max(0, 1 - night * 8);
  const on = (f: { at: THREE.Vector3; turn: THREE.Quaternion }) => (x: number, y: number, z: number): P => {
    v.set(x, y, z).applyQuaternion(f.turn).add(f.at);
    return [v.x, v.y, v.z];
  };
  const way = (f: { turn: THREE.Quaternion }, x: number, y: number, z: number): P => {
    v.set(x, y, z).normalize().applyQuaternion(f.turn);
    return [v.x, v.y, v.z];
  };
  const quad = (a: P, b: P, c: P, d: P, na: P, nb: P, col: Rgb): void => {
    for (const [p, n] of [[a, na], [b, nb], [c, nb], [a, na], [c, nb], [d, na]] as const) o.point(p, n, col);
  };

  // ---------------------------------------------------------------- head
  const head = on(t.head);
  const N = fine ? 28 : 14;
  const MID = -0.007;
  const ring = (k: number, y: number, rx: number, rz: number, drop: number): { p: P; n: P } => {
    const a = (k / N) * 2 * Math.PI;
    const [x, z] = [Math.sin(a) * rx, MID + Math.cos(a) * rz];
    return { p: head(x, y - drop * Math.max(0, Math.min(1, (z + 0.03) / 0.1)), z), n: way(t.head, Math.sin(a) / rx, (y - 0.12) * 60, Math.cos(a) / rz) };
  };
  const only = s.number % 3 === 0; // a headband, the others wear a cap
  const rings: readonly (readonly [number, number, number, number, Rgb])[] = [
    [0.12, 0.084, 0.101, 0.05, cap], [0.122, 0.0885, 0.1055, 0.05, cap], [0.138, 0.0895, 0.1065, 0.044, second], [0.152, 0.0885, 0.105, 0.036, cap],
    [0.17, 0.084, 0.0995, 0.024, cap], [0.19, 0.0735, 0.088, 0.012, cap], [0.207, 0.055, 0.067, 0.004, cap], [0.2185, 0.028, 0.034, 0, cap], [0.221, 0.001, 0.001, 0, cap],
  ];
  const last = only ? 4 : rings.length - 1;
  for (let i = 0; i < last; i++) for (let k = 0; k < N; k++) {
    const [a, b] = [rings[i]!, rings[i + 1]!];
    const [p, r, w, u] = [ring(k, a[0], a[1], a[2], a[3]), ring(k + 1, a[0], a[1], a[2], a[3]), ring(k + 1, b[0], b[1], b[2], b[3]), ring(k, b[0], b[1], b[2], b[3])];
    for (const e of [p, r, w, p, w, u]) o.point(e.p, e.n, a[4]);
  }
  if (s.number % 5 !== 1) glasses(o, s.number, t, head, fine);

  // ---------------------------------------------------------------- poles and skis
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    const hand = t.hands[i];
    if (q.baskets) {
      const end = q.baskets[i];
      const at = (m: number): P => mix(hand, end, m);
      const long = Math.hypot(end[0] - hand[0], end[1] - hand[1], end[2] - hand[2]) || 1;
      const m = (x: number): number => x / long;
      o.limb([[at(m(-0.1)), 0.013], [at(m(-0.075)), 0.017], [at(m(0.06)), 0.015], [at(m(0.075)), 0.01]], [BLACK, CORK, BLACK], 1, 6);
      o.limb([[at(m(0.075)), 0.0085], [at(m(0.42)), 0.008], [at(m(0.46)), 0.008], [at(m(0.8)), 0.0075], [at(1), 0.005]], [second, WHITE, BLACK, BLACK], 1, 6);
      o.limb([[at(1 - m(0.085)), 0.008], [at(1 - m(0.07)), 0.034], [at(1 - m(0.05)), 0.03], [at(1 - m(0.045)), 0.006]], [BLACK], 1, 8);
      o.limb([[at(1 - m(0.05)), 0.005], [at(1), 0.002]], [STEEL], 1, 4);
      // the strap round the wrist
      const wrist = mix(hand, t.ankles[i], 0);
      o.limb([[at(m(-0.07)), 0.006], [[wrist[0] + side * 0.034, wrist[1] + 0.02, wrist[2] + 0.02], 0.008], [[wrist[0] + side * 0.02, wrist[1] - 0.03, wrist[2] + 0.05], 0.007]], [WHITE], 1, 4);
    }
    if (s.technique === 'prone') continue;
    const yaw = q.skis[i];
    const d: P = [-Math.sin(yaw), 0, -Math.cos(yaw)];
    const r: P = [-d[2], 0, d[0]];
    const foot = t.ankles[i];
    const sole = Math.max(0.004, foot[1] - 0.128);
    const p = (k: number, x: number, y: number): P => [foot[0] + d[0] * (k + 0.05) + r[0] * x, sole + y, foot[2] + d[2] * (k + 0.05) + r[2] * x];
    // side cut, camber and a long tip; the colours of its maker are nobody's
    const cut: readonly (readonly [number, number, number, Rgb])[] = [[-0.84, 0.014, 0.018, WHITE], [-0.78, 0.004, 0.0215, second], [-0.45, 0.002, 0.0215, WHITE], [-0.2, 0.004, 0.0205, BLACK], [0.24, 0.004, 0.0205, second], [0.36, 0.002, 0.0215, WHITE], [0.62, 0.001, 0.022, cap], [0.8, 0.008, 0.0225, second], [0.9, 0.03, 0.021, second], [0.98, 0.066, 0.016, second], [1.03, 0.1, 0.006, second]];
    const up: P = [0, 1, 0];
    for (let k = 0; k + 1 < cut.length; k++) {
      const [a, b] = [cut[k]!, cut[k + 1]!];
      const thick = (c: number): number => (Math.abs(c) < 0.3 ? 0.026 : 0.013);
      const [ta, tb] = [thick(a[0]), thick(b[0])];
      quad(p(a[0], -a[2], a[1] + ta), p(a[0], a[2], a[1] + ta), p(b[0], b[2], b[1] + tb), p(b[0], -b[2], b[1] + tb), up, up, a[3]);
      quad(p(a[0], a[2], a[1] + ta), p(a[0], a[2], a[1]), p(b[0], b[2], b[1]), p(b[0], b[2], b[1] + tb), r, r, STEEL);
      const l: P = [-r[0], 0, -r[2]];
      quad(p(b[0], -b[2], b[1] + tb), p(b[0], -b[2], b[1]), p(a[0], -a[2], a[1]), p(a[0], -a[2], a[1] + ta), l, l, STEEL);
      quad(p(a[0], a[2], a[1]), p(a[0], -a[2], a[1]), p(b[0], -b[2], b[1]), p(b[0], b[2], b[1]), [0, -1, 0], [0, -1, 0], BLACK);
    }
    // binding
    o.limb([[p(0.1, 0, 0.036), 0.022], [p(0.2, 0, 0.034), 0.02]], [BLACK], 1.3, 6);
    o.limb([[p(0.2, 0, 0.036), 0.012], [p(0.225, 0, 0.034), 0.01]], [second], 1.6, 5);
    if (fine && s.technique !== 'stand' && s.technique !== 'aim' && foot[1] < 0.2) spray(o, s, i, p, lit);
  }
  if (fine && q.baskets) for (const i of [0, 1] as const) if (q.baskets[i][1] < 0.02) crumbs(o, s.number * 7 + i, q.baskets[i], 9, 0.05, 0.09, lit);

  // ---------------------------------------------------------------- the rifle
  const chest = on(t.chest);
  const line: (a: number, x: number, y: number) => P = q.rifle
    ? (a, x, y) => {
        const c = mix(q.rifle![0], q.rifle![1], a);
        return [c[0] + x, c[1] + y, c[2]];
      }
    : (a, x, y) => chest(0.12 - 0.27 * a + x * 0.9, -0.4 + 0.98 * a, 0.165 + y);
  // stock with a hole for the thumb, magazine in it, receiver, barrel with both sights
  o.limb([[line(0, 0, -0.025), 0.042], [line(0.03, 0, -0.02), 0.04], [line(0.16, 0, -0.012), 0.03]], [BLACK, WOOD], 0.55, 8);
  o.limb([[line(0.02, 0, 0.028), 0.02], [line(0.2, 0, 0.022), 0.022]], [WOOD], 0.8, 6);
  o.limb([[line(0.18, 0, -0.045), 0.018], [line(0.25, 0, -0.005), 0.026], [line(0.42, 0, -0.012), 0.026], [line(0.58, 0, -0.004), 0.018]], [WOOD, WOOD, second], 0.75, 8);
  o.limb([[line(0.22, 0, 0.022), 0.016], [line(0.42, 0, 0.022), 0.0165], [line(0.43, 0, 0.02), 0.011], [line(0.97, 0, 0.02), 0.0095]], [BLACK, BLACK, STEEL], 1, 8);
  o.limb([[line(0.965, 0, 0.02), 0.014], [line(1.0, 0, 0.02), 0.014]], [BLACK], 1, 6);
  for (const [a, h] of [[0.27, 0.05], [0.95, 0.046]] as const) o.limb([[line(a, 0, 0.022), 0.006], [line(a, 0, h), 0.012]], [BLACK], 1, 5);
  for (let k = 0; k < 4; k++) o.limb([[line(0.46 + k * 0.03, 0, -0.045), 0.008], [line(0.46 + k * 0.03, 0, -0.015), 0.008]], [BLACK], 1, 4);
}

/** Grains of snow at one place, thrown the same way every time a picture is taken again. */
function crumbs(o: Pen, seed: number, at: P, count: number, wide: number, high: number, lit: number, along: P = [0, 0, 0]): void {
  let r = seed * 7919 + 13;
  const rnd = (): number => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const far = rnd();
    const c: P = [at[0] + (rnd() - 0.5) * wide * (0.4 + far) + along[0] * far, at[1] + rnd() ** 1.6 * high * (1.2 - far * 0.6), at[2] + (rnd() - 0.5) * wide * (0.4 + far) + along[2] * far];
    const q = 0.003 + rnd() ** 2 * 0.009;
    const p: P[] = [[c[0], c[1] + q, c[2]], [c[0] + q, c[1] - q * 0.6, c[2] + q * 0.4], [c[0] - q * 0.8, c[1] - q * 0.6, c[2] + q * 0.5], [c[0], c[1] - q * 0.6, c[2] - q]];
    for (const f of [[0, 2, 1], [0, 1, 3], [0, 3, 2]] as const) for (const k of f) o.point(p[k]!, [0, 1, 0], SNOW, lit);
  }
}

/** Behind the edge a ski pushes with, low and backwards. */
function spray(o: Pen, s: SkierState, i: 0 | 1, p: (k: number, x: number, y: number) => P, lit: number): void {
  const from = p(-0.35, 0, 0.005);
  const to = p(-1.25, i ? 0.25 : -0.25, 0);
  crumbs(o, s.number * 31 + i + Math.floor(s.phase * 40) * 3, from, 110, 0.18, 0.15, lit, [to[0] - from[0], 0, to[2] - from[2]]);
}

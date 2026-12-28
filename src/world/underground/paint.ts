// Colours and small helpers for whatever is drawn of the underground.
import { rgb, type Rect, type Rgb, type Shape } from '../market/shape';
import type { P3 } from './plan';
import { PICTURE } from './look';

/** The shader shines in the colour of a filament lamp: these make the light of the tubes down there white again. */
const cool = ([r, g, b]: Rgb): Rgb => [r * 0.62, g * 0.8, Math.min(1, b * 1.25)];
export const paint = (hex: number): Rgb => cool(rgb(hex));
/** By daylight a cooled colour is blue: what stands in the street is painted as it is, and the stairs up to it by halves. */
export const half = (hex: number): Rgb => rgb(hex).map((v, i) => (v + paint(hex)[i]!) / 2) as unknown as Rgb;
export const dim = (c: Rgb, f: number): Rgb => [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];

export const WHITE = paint(0xf1f0ea);
export const PALE = paint(0xd6d5cd);
export const SLAB = paint(0x9d9b94);
export const STONE = paint(0x8a8882);
export const DARK = paint(0x2b2d2f);
export const STEEL = paint(0xb4b8ba);
export const YELLOW = paint(0xe2c22e);
export const AMBER = paint(0xffa21a);
export const RUST = paint(0x6b4a34);
export const RED = paint(0xc8281e);
export const GREEN = paint(0x25c05a);
/** Glow of a lamp. */
export const LAMP = 5;

export const part = (r: Rect, u0: number, v0: number, u1: number, v1: number): Rect => [r[0] + (r[2] - r[0]) * u0, r[1] + (r[3] - r[1]) * v0, r[0] + (r[2] - r[0]) * u1, r[1] + (r[3] - r[1]) * v1];

/** A track: half the gauge and head of the rail. */
const GAUGE = 0.7175;
/** Metres from one sleeper to the next; how deep under the head of the rail they lie. */
const SLEEPERS = 0.65;
const DEEP = 0.145;
export type Light = (p: P3, n: P3) => number;
/** The light of these lamps on a place that looks along `n`. A lamp under a ceiling has a fourth number, its floor: it lights nothing above itself nor below that. */
export function lightOf(lamps: readonly (readonly number[])[], { dim: least, strong, reach }: { dim: number; strong: number; reach: number }): Light {
  // by squares of 8 m: only a few of them reach any place
  const near = new Map<number, (readonly number[])[]>();
  return (p, n) => {
    const [i, j] = [Math.floor(p[0] / 8), Math.floor(p[2] / 8)];
    let here = near.get(i * 1000 + j);
    if (!here) near.set(i * 1000 + j, (here = lamps.filter((l) => Math.hypot(Math.max(0, i * 8 - l[0]!, l[0]! - i * 8 - 8), Math.max(0, j * 8 - l[2]!, l[2]! - j * 8 - 8)) < reach)));
    let g = least;
    for (const l of here) {
      if (l[3] !== undefined && (p[1] > l[1]! + 0.4 || p[1] < l[3] - 1.3)) continue;
      const [x, y, z] = [l[0]! - p[0], l[1]! - p[1], l[2]! - p[2]];
      const d2 = x * x + y * y + z * z;
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) || 1;
      // the walls throw it back: what looks away gets a share too
      const facing = Math.max(0, (x * n[0] + y * n[1] + z * n[2]) / d);
      g += (strong * (0.22 + 0.78 * facing) * (1 - d / reach)) / (d2 + 1.6);
    }
    return Math.min(1.8, g);
  };
}
/** Two places on the middle of a track, metres along it, and the direction to its right. */
export interface TrackEnd {
  p: P3;
  s: number;
  r: readonly [number, number];
}
const placed = (e: TrackEnd, off: number, y: number): P3 => [e.p[0] + e.r[0] * off, e.p[1] + y, e.p[2] + e.r[1] * off];
const glow = (e: TrackEnd, light: Light): number => light(placed(e, 0, 0.1), [0, 1, 0]);
/** The two rails on a straight piece: a bright head on a dark foot. */
export function rails(s: Shape, a: TrackEnd, b: TrackEnd, light: Light): void {
  const [g0, g1] = [glow(a, light), glow(b, light)];
  const strip = (o0: number, y0: number, o1: number, y1: number, colour: Rgb, f: number): void => s.quad(placed(a, o0, y0), placed(a, o1, y1), placed(b, o1, y1), placed(b, o0, y0), colour, [g0 * f, g0 * f, g1 * f, g1 * f]);
  for (const side of [-GAUGE, GAUGE]) {
    strip(side - 0.034, 0, side + 0.034, 0, STEEL, 2.1);
    strip(side - 0.06, -0.14, side - 0.034, 0, RUST, 0.8);
    strip(side + 0.034, 0, side + 0.06, -0.14, RUST, 0.8);
  }
}
/** Sleepers with plates and screws. */
export function sleepers(s: Shape, a: TrackEnd, b: TrackEnd, light: Light): void {
  const [g0, g1] = [glow(a, light), glow(b, light)];
  const m = (v: number, w: number, f: number): number => v + (w - v) * f;
  for (let k = Math.ceil(a.s / SLEEPERS); k * SLEEPERS < b.s; k++) {
    const f = (k * SLEEPERS - a.s) / (b.s - a.s);
    const e: TrackEnd = { p: [m(a.p[0], b.p[0], f), m(a.p[1], b.p[1], f), m(a.p[2], b.p[2], f)], s: 0, r: [m(a.r[0], b.r[0], f), m(a.r[1], b.r[1], f)] };
    // along the track: a quarter turn from its right
    const c = (off: number, along: number): P3 => { const q = placed(e, off, -DEEP); return [q[0] + e.r[1] * along, q[1], q[2] - e.r[0] * along]; };
    s.quad(c(-1.25, -0.13), c(1.25, -0.13), c(1.25, 0.13), c(-1.25, 0.13), PALE, m(g0, g1, f) * 0.9, PICTURE.sleeper);
  }
}

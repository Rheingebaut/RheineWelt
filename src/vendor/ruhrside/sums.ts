// Small sums the code of ruhrside.com is written with.
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** The part of the way a value goes in `dt` at this rate. */
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** 0 … 1 with a soft start and end. */
export const soft = (v: number): number => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
/** From 0 at `a` to 1 at `b`. */
export const between = (a: number, b: number, v: number): number => soft((v - a) / (b - a));
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Something on a spring: where it is and how fast it goes. */
export interface Spring { x: number; v: number }
export function swing(s: Spring, to: number, rate: number, damping: number, dt: number): void {
  const n = Math.max(1, Math.ceil(dt * 60));
  for (let i = 0; i < n; i++) {
    s.v += ((to - s.x) * rate * rate - 2 * damping * rate * s.v) * (dt / n);
    s.x += (s.v * dt) / n;
  }
}

// Small sums of the animals' code, taken over from ruhrside.com.
type P3 = readonly number[];

/** Numbers 0 … 1, always the same ones for a seed. */
export function seeded(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 1831565813) >>> 0;
    let e = t;
    e = Math.imul(e ^ (e >>> 15), e | 1);
    e ^= e + Math.imul(e ^ (e >>> 7), e | 61);
    return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(text: string): number {
  let t = 2166136261;
  for (let i = 0; i < text.length; i++) t = Math.imul(t ^ text.charCodeAt(i), 16777619);
  return t >>> 0;
}
/** Turns from one heading towards another, the short way round. */
export function turnTo(from: number, to: number, share: number): number {
  let r = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (r < -Math.PI) r += Math.PI * 2;
  return from + r * share;
}
export function insideRing(ring: P3, x: number, z: number): boolean {
  let inside = false;
  let [ax, az] = [ring[ring.length - 2]!, ring[ring.length - 1]!];
  for (let i = 0; i < ring.length; i += 2) {
    const [bx, bz] = [ring[i]!, ring[i + 1]!];
    if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) inside = !inside;
    [ax, az] = [bx, bz];
  }
  return inside;
}
/** Metres to the nearest of the outlines. */
export function toRings(rings: readonly P3[], x: number, z: number): number {
  let best = Infinity;
  for (const o of rings) {
    for (let i = 0, a = o.length - 2; i < o.length; a = i, i += 2) {
      const [sx, sz] = [o[a]!, o[a + 1]!];
      const [lx, lz] = [o[i]! - sx, o[i + 1]! - sz];
      const t = Math.min(1, Math.max(0, ((x - sx) * lx + (z - sz) * lz) / (lx * lx + lz * lz || 1e-9)));
      best = Math.min(best, Math.hypot(x - sx - lx * t, z - sz - lz * t));
    }
  }
  return best;
}
export const dot = (a: P3, b: P3): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const minus = (a: P3, b: P3): number[] => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
export const cross = (a: P3, b: P3): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export function bytesOf(text: string): Uint8Array {
  const t = atob(text);
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
}
interface Pushed { x: number; z: number; off?: number[] | null; led?: boolean; touched?: boolean }
/** Goes the rest of a way it was pushed; false = there is none. */
export function eased(e: Pushed, dt: number, rate = 3): boolean {
  if (!e.off) return false;
  const k = Math.min(1, rate * dt);
  e.x += e.off[0]! * k;
  e.z += e.off[1]! * k;
  e.off[0]! *= 1 - k;
  e.off[1]! *= 1 - k;
  if (Math.abs(e.off[0]!) + Math.abs(e.off[1]!) < 0.004) e.off = null;
  return true;
}
/** No longer led by somebody. */
export const freed = (e: Pushed): void => {
  if (e.led) [e.led, e.touched] = [false, true];
};
export const GROUND = { NONE: 0, GRASS: 1, ROAD: 2, KERB: 3, SIDEWALK: 4, PAVING: 5, DIRT: 6, WATER: 7, LAYBY: 8, BUILDING: 9 } as const;

// The numbers of a hull under way, from ruhrside.com (see ../README.md): how high its bow wave is, where the spray leaves
// it, what its propeller stirs up; and how something that falls into the water splashes.

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (v: number): number => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
export const smooth = (a: number, b: number, v: number): number => ease((v - a) / (b - a));
/** Share of the way to its goal that something covers in `dt`. */
export const near = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export interface Hull {
  /** Length and beam, metres. */
  L: number;
  B: number;
  /** Metres the propeller stands behind the stern. */
  aft: number;
  /** How full the bow is: 1.7 = pointed, 5 = a tub. */
  blunt: number;
}

export interface Drive {
  /** m/s ahead and astern, m/s², radians per second. */
  top: number;
  back: number;
  acc: number;
  turn: number;
  /** How fast a drift to the side dies, 1/s. */
  grip: number;
  /** Radians the bow rises when it comes up onto the water. */
  plane: number;
  engine: 'diesel' | 'inboard' | 'outboard' | 'electric';
}

const G = 9.81;
const CHURN = { diesel: 0.9, inboard: 0.9, outboard: 1, electric: 0.35 };

/** Half the hull's width at the water, `u` metres ahead of its middle. */
export function halfAt({ L, B, blunt }: Hull, u: number): number {
  const a = u / L + 0.5;
  const from = 0.42;
  const to = 1 - Math.min(0.07, 0.6 / L);
  const slim = B / L < 0.16;
  const l = clamp((a - from) / (to - from), 0, 1);
  const stern = slim ? Math.sin((clamp(a / 0.46, 0, 1) * Math.PI) / 2) : 0.92 + 0.08 * clamp(a / 0.25, 0, 1);
  return (B / 2) * 0.94 * (1 - l ** blunt) * stern;
}

/** What the water does round a hull that goes `v` m/s with this much `power` (0 … 1). */
export function waves({ L, B }: Hull, drive: Drive, v: number, power = 0) {
  const froude = Math.max(0, v) / Math.sqrt(G * L);
  const size = clamp((B / L) * 3, 0.15, 1);
  const planes = drive.plane > 0.05 ? smooth(0.5, 1.15, froude) : 0;
  const high = 0.17 * B * size * smooth(0.04, 0.5, froude) * mix(1, 0.72, smooth(0.55, 1.4, froude));
  const thrown = mix(high * 0.8, Math.min(0.85, 0.07 * v), planes);
  const spray = smooth(2.2, 6, v) * Math.min(1, size * 1.5);
  const churn = CHURN[drive.engine] * clamp(0.75 * power + 0.35 * clamp(v / drive.top, 0, 1), 0, 1);
  return {
    high,
    planes,
    /** Metres ahead of the middle where the bow wave begins. */
    root: mix(L * 0.5 - Math.min(0.6, L * 0.08), L * 0.14, planes),
    up: Math.sqrt(2 * G * thrown),
    out: mix(0.3, 0.24, planes) * v,
    spray: spray * mix(0.55, 1, planes),
    foam: spray * mix(0.85, 1, planes),
    churn,
    jet: churn * Math.min(3.4, 0.5 + 0.27 * Math.max(0, v)) * (drive.engine === 'outboard' ? 1 : 0.55),
    narrow: mix(1, 0.68, planes),
  };
}

const FALLS = { body: { r: 0.26, much: 1 }, car: { r: 1.05, much: 1.75 }, boat: { r: 0.7, much: 0.8 } };
const WAYS = { feet: { high: 1, wide: 1, core: 1, foam: 1 }, head: { high: 0.4, wide: 0.75, core: 0.3, foam: 0.6 }, flat: { high: 0.82, wide: 1.9, core: 0.35, foam: 1.6 } };

/** The splash of something that meets the water with `speed` m/s. */
export function splashOf(speed: number, what: keyof typeof FALLS = 'body', how: keyof typeof WAYS = 'feet') {
  const [thing, way] = [FALLS[what], WAYS[how]];
  const v = clamp(speed, 0.2, 18);
  const all = (0.03 * v ** 1.65 + 0.1 * v) * thing.much;
  const high = all * way.high;
  const core = v > 3 ? all * 0.85 * way.core : 0;
  const r = thing.r * (how === 'flat' ? 1.7 : 1);
  return {
    r,
    high,
    up: Math.sqrt(2 * G * high),
    out: Math.min(5.5, 0.4 + 0.3 * v * Math.sqrt(thing.much)) * way.wide,
    shoots: Math.sqrt(2 * G * core),
    shuts: 0.12 + 0.016 * v + 0.1 * thing.r,
    drops: clamp((0.1 + high * 0.36 * way.wide ** 0.5) * Math.min(1, thing.much * 1.5), 0.03, 1),
    foam: (r * 1.5 + 0.62 * Math.sqrt(high) * Math.min(1, thing.much ** 0.6)) * Math.sqrt(way.foam),
    lasts: clamp(1.4 + 4.2 * Math.sqrt(high) * way.foam, 1.5, 11),
    waves: clamp(0.16 + 0.62 * Math.sqrt(high + core * 0.3), 0.1, 1),
    reach: clamp(1.4 + 4.6 * Math.sqrt(high), 1.6, 10),
  };
}
export type SplashThing = keyof typeof FALLS;
export type SplashWay = keyof typeof WAYS;

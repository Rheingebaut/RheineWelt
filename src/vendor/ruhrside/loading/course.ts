// How that game loads ahead of somebody fast: which squares his course goes through and when, how much of a picture the
// loading may have before he gets there, and how fast he may go towards ground that is not ready.

export interface Moving {
  x: number;
  z: number;
  /** m/s */
  vx: number;
  vz: number;
}

/** Metres along the course to where a square begins and ends, widened by `beside` on every side; null = the course misses it. */
export function through(s: { x0: number; z0: number }, size: number, m: Moving, beside: number): { from: number; to: number } | null {
  const v = Math.hypot(m.vx, m.vz);
  let [from, to] = [0, Infinity];
  for (const [at, u, low] of [[m.x, m.vx / v, s.x0], [m.z, m.vz / v, s.z0]] as const) {
    const [a, b] = [low - beside, low + size + beside];
    if (Math.abs(u) < 1e-6) {
      if (at < a || at > b) return null;
      continue;
    }
    const [p, q] = [(a - at) / u, (b - at) / u];
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
  }
  return from <= to ? { from, to } : null;
}

const BUDGET = { hurry: 4, soon: 9 };

/** Milliseconds of a picture for loading, by the seconds until somebody is where the detailed ground is missing. */
export const budgetFor = (seconds: number, ms: { calm: number; soon: number; most: number }): number =>
  seconds < BUDGET.hurry ? ms.most : seconds < BUDGET.soon ? ms.soon : ms.calm;

/** m/s² he is slowed with as planned and at most, metres kept free before the gap, and m/s he may always go. */
export const SLOWING = { brake: 5, hard: 6, short: 20, crawl: 14 };

/** Metres ahead that matter at this speed. */
export const brakingWay = (v: number, k = SLOWING): number => Math.max(0, v * v - k.crawl * k.crawl) / 2 / k.brake + k.short;

/** The speed he may have so many metres before a gap. */
export const speedBefore = (metres: number, k = SLOWING): number => Math.sqrt(k.crawl * k.crawl + 2 * k.brake * Math.max(0, metres - k.short));

/** What is left of the speed after `dt` seconds towards that limit, 0..1. */
export const slowed = (v: number, limit: number, dt: number, k = SLOWING): number => (v <= limit ? 1 : Math.max(limit, v - k.hard * dt) / v);

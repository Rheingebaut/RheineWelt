// How that game loads ahead of somebody fast: how much of a picture the loading may have before he gets where something is
// missing, and how fast he may go towards ground that is not ready.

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

// The courses of the ski race: one file of the region's content each, and a line in EVENT_PARTS (../index.ts).
import BOULEVARD from '@region/content/ski/boulevard.json';
import RHINE from '@region/content/ski/rhine.json';
import { Loop, type SkiPlace } from './plan';

export interface SkiVenue extends SkiPlace {
  /** The event in content/events/ this course belongs to. */
  event: string;
  title: string;
  /** Said when he picks up his number. */
  intro: string;
}
export const VENUES = { boulevard: BOULEVARD as unknown as SkiVenue, rhine: RHINE as unknown as SkiVenue } as const;
export type VenueName = keyof typeof VENUES;

/** Nothing small grows or stands on the line of a course (`World.keepFree`). */
export function skiGround(): { ax: number; az: number; bx: number; bz: number; r: number }[] {
  return Object.values(VENUES).flatMap((v) => {
    const loop = new Loop(v.track);
    const n = Math.ceil(loop.length / 12);
    return Array.from({ length: n }, (_, i) => {
      const [a, b] = [loop.at((i * loop.length) / n), loop.at(((i + 1) * loop.length) / n)];
      return { ax: a.x, az: a.z, bx: b.x, bz: b.z, r: v.width / 2 + 0.3 };
    });
  });
}

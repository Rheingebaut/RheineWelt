// The way somebody fast will take: along the road he is on, bend by bend, and straight on where there is none. A straight
// line from his heading swings about in every bend, and the tiles beside the road would come instead of those on it.

/** Metres between two points of a way: point `n` lies `n * STEP` metres ahead. */
export const STEP = 25;
export type Way = readonly { x: number; z: number }[];

/** The road at a place and its direction (either way round), or null. */
export type RoadNear = (x: number, z: number) => { x: number; z: number; dx: number; dz: number } | null;

/** A road that turns off more sharply than this is another one (cosine for one step). */
const SAME_ROAD = 0.6;

export function wayAhead(a: { x: number; z: number; vx: number; vz: number }, metres: number, road: RoadNear = () => null): Way {
  const v = Math.hypot(a.vx, a.vz) || 1;
  let [x, z, dx, dz] = [a.x, a.z, a.vx / v, a.vz / v];
  const out = [{ x, z }];
  for (let d = STEP; d <= metres; d += STEP) {
    x += dx * STEP;
    z += dz * STEP;
    const r = road(x, z);
    const same = r ? r.dx * dx + r.dz * dz : 0;
    if (r && Math.abs(same) > SAME_ROAD) {
      const turn = Math.sign(same);
      [x, z, dx, dz] = [r.x, r.z, r.dx * turn, r.dz * turn];
    }
    out.push({ x, z });
  }
  return out;
}

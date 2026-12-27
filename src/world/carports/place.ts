// Where a carport's foot is, what of it is solid, and the cars that stand under some. Pure: also for the planner's worker.
import type { GroundAt, ObjectCollision } from '../../core/types';
import type { CarCatalogue, Placed } from '../dressing/catalogue';
import { face, hash } from '../dressing/geometry';
import type { Carport } from './choose';
import { fitCarport, type Ground } from './fit';

/** The foot of a carport on the ground: the highest point under it, and the ground in its own axes. */
export function standing(c: Carport, groundAt: GroundAt): { y: number; ground: Ground } | null {
  const [cos, sin] = [Math.cos(c.rotation), Math.sin(c.rotation)];
  const at = (x: number, z: number): number | null => groundAt(c.x + cos * x + sin * z, c.z - sin * x + cos * z);
  let y = -Infinity;
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) y = Math.max(y, at((i * (c.width - 0.3)) / 2, (j * (c.depth - 0.3)) / 2) ?? -Infinity);
  if (y === -Infinity) return null;
  return { y, ground: (x, z) => Math.min(0, (at(x, z) ?? y) - y) };
}

/** Posts and walls, for the player's car and for people on foot. */
export function carportBodies(list: readonly Carport[], groundAt: GroundAt): ObjectCollision[] {
  return list.flatMap((c) => {
    const s = standing(c, groundAt);
    if (!s) return [];
    const [cos, sin] = [Math.cos(c.rotation), Math.sin(c.rotation)];
    return fitCarport(c, s.ground, true).bodies.map(({ at, half }, i): ObjectCollision => ({
      id: `${c.id}#${i}`, x: c.x + cos * at[0] + sin * at[2], y: s.y + at[1] - half[1], z: c.z - sin * at[0] + cos * at[2], rotation: c.rotation,
      shape: { kind: 'box', half, centre: [0, half[1], 0] }, knock: 'solid', mass: 200,
    }));
  });
}

/** Under some of them stands a car: one that fits between the posts with room to open a door. */
export function carsUnder(list: readonly Carport[], cars: CarCatalogue, groundAt: GroundAt): Placed[] {
  const sorts = Object.entries(cars.models).filter(([, m]) => !m.paint);
  const colours = cars.colours.flatMap((g) => g.hex);
  const out: Placed[] = [];
  for (const c of list) {
    if (!c.reached || hash(c.seed * 53, 2) > 0.4) continue;
    const s = standing(c, groundAt);
    if (!s) continue;
    const { opening } = fitCarport(c, s.ground, true);
    const fit = sorts.filter(([, m]) => m.size[0] + 0.5 <= opening.width && m.size[1] + 0.2 <= opening.height && m.size[2] + 0.35 <= opening.depth);
    if (!fit.length) continue;
    const [model, m] = fit[Math.floor(hash(c.seed * 71, 5) * fit.length)]!;
    const [fx, fz] = [-Math.sin(c.rotation), -Math.cos(c.rotation)];
    // to one side where two would fit, its tail or nose near the opening
    const aside = opening.x + (opening.width > 4.6 ? -opening.width / 4 : 0);
    const ahead = c.depth / 2 - m.size[2] / 2 - 0.15;
    const [x, z] = [c.x + fx * ahead + Math.cos(c.rotation) * aside, c.z + fz * ahead - Math.sin(c.rotation) * aside];
    const way = hash(c.seed * 91, 1) < 0.7 ? -1 : 1; // most drive in nose first
    const [front, back] = [1.3, -1.3].map((d) => groundAt(x + fx * way * d, z + fz * way * d));
    if (front == null || back == null) continue;
    out.push({ id: `under ${c.id}`, model, x, y: (front + back) / 2, z, rotation: face(fx * way, fz * way), pitch: Math.atan2(front - back, 2.6), paint: colours[Math.floor(hash(c.seed * 37, 9) * colours.length)]!, plate: Math.floor(hash(c.seed * 19, 4) * cars.plates) });
  }
  return out;
}

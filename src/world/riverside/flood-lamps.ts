// What a floodlight in the paving looks like from close by: a disc of glass in a steel ring, and the light on the trunk of a
// tree that has a lamp at its foot. All of it goes into the meshes of the square (index.ts); the places come from ../floodlights.
import { litTrees, pavingLamps } from '../floodlights';
import { plain } from './build';
import type { Shape, V } from './shape';

export type LitTree = ReturnType<typeof litTrees>[number];
type Spot = { x: number; z: number };

/** Metres from the middle of the trunk to its lamp, on the side away from the tower. */
const BESIDE = 1.25;

/** Lamps for the wall and lamps for the trees, as far as they lie in the area. */
export function floodLamps(inside: (x: number, z: number) => boolean): Spot[] {
  const walls = pavingLamps();
  const n = walls.length || 1;
  const [cx, cz] = [walls.reduce((s, l) => s + l.x / n, 0), walls.reduce((s, l) => s + l.z / n, 0)];
  const trees = litTrees().map((t) => {
    const away = Math.hypot(t.x - cx, t.z - cz) || 1;
    return { x: t.x + ((t.x - cx) / away) * BESIDE, z: t.z + ((t.z - cz) / away) * BESIDE };
  });
  return [...walls.map(({ x, z }) => ({ x, z })), ...trees].filter((l) => inside(l.x, l.z));
}

export function buildFloods(m: Shape, lamps: readonly Spot[], ground: (x: number, z: number) => number | null, back: (v: V) => V, halos: number[]): void {
  for (const l of lamps) {
    const y = ground(l.x, l.z);
    if (y === null) continue;
    m.warp = ([a, b, c]) => back([l.x + a, y + b, l.z + c]);
    m.turned(0, 0, [[0.23, 0], [0.225, 0.028], [0.17, 0.034]], 16, plain('#8b8e90'));
    m.turned(0, 0, [[0.17, 0.034], [0.09, 0.044], [0, 0.047]], 16, plain('#fff0cf'), 6);
    halos.push(...m.warp([0, 0.1, 0]));
  }
}

/** A thin sleeve of light round a trunk: brightest above the lamp, gone where the crown begins. It brightens what lies behind it, as the patches on the ground do. */
export function sleeve(t: LitTree, y: number, back: (v: V) => V, p: number[], fall: number[], seed: number[], index: number[]): void {
  const [ROUND, UP] = [10, 5];
  const base = fall.length;
  for (let j = 0; j <= UP; j++) for (let i = 0; i < ROUND; i++) {
    const [a, h] = [(i / ROUND) * 2 * Math.PI, (t.tall * j) / UP];
    const r = t.trunk * (1.15 - 0.3 * (j / UP));
    p.push(...back([t.x + Math.cos(a) * r, y + 0.05 + h, t.z + Math.sin(a) * r]));
    fall.push(0.8 * (1 - j / UP) ** 0.8), seed.push(80);
  }
  for (let j = 0; j < UP; j++) for (let i = 0; i < ROUND; i++) {
    const [a, b, c, d] = [j * ROUND + i, j * ROUND + ((i + 1) % ROUND), (j + 1) * ROUND + i, (j + 1) * ROUND + ((i + 1) % ROUND)];
    index.push(base + a, base + c, base + b, base + b, base + c, base + d);
  }
}

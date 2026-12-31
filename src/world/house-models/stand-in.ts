// A model that takes the place of a whole baked building (switch `cityBodies`): what a tile and the far view ask for before they
// leave the baked one out. Nothing is left out for a model that is not there.
import type { BlockData } from '../overview/format';
import { cutOutlines } from '../dressing/plan';

export interface Square {
  x0: number;
  z0: number;
}

export interface StandIns {
  /** Fetches the simple level of all models in a tile. Never rejects, and is done at the latest after `PATIENCE`. */
  fetch(at: Square, size: number): Promise<void>;
  /** The files of a tile are there: outlines of the baked buildings that go, drawn and solid. Their models show from now on. */
  take(at: Square, size: number): number[][];
  /** The blocks of a far tile with the simple level of the models in place of their buildings. */
  far(at: Square, size: number, blocks: BlockData): BlockData;
}

/** Milliseconds a tile waits for a model; after that it keeps the baked building. */
export const PATIENCE = 8000;

/** Triangles in the world, with linear colours 0–255. */
export interface Body {
  position: Float32Array;
  normal: Int8Array;
  color: Uint8Array;
  index: Uint32Array;
}

const within = (x: number, z: number, at: Square, size: number): boolean => x >= at.x0 && x < at.x0 + size && z >= at.z0 && z < at.z0 + size;
export const standsIn = (h: { at: readonly number[] }, at: Square, size: number): boolean => within(h.at[0]!, h.at[2]!, at, size);

/** The far view lights windows at night on everything steeper than this (`vWall` in overview/materials.ts); a church has none. */
const NO_WINDOWS = 0.31;

export function withBodies(blocks: BlockData, rings: readonly number[][], bodies: readonly Body[]): BlockData {
  if (!bodies.length) return blocks;
  const index = [...cutOutlines(blocks.position, blocks.index, rings)];
  const corners = blocks.position.length / 3;
  const all = corners + bodies.reduce((n, b) => n + b.position.length / 3, 0);
  const position = new Float32Array(all * 3);
  const normal = new Int8Array(all * 3);
  const color = new Uint8Array(all * 3);
  position.set(blocks.position);
  normal.set(blocks.normal);
  color.set(blocks.color);
  let first = corners;
  for (const b of bodies) {
    position.set(b.position, first * 3);
    for (let i = 0; i < b.normal.length; i += 3) {
      const [x, y, z] = [b.normal[i]! / 127, b.normal[i + 1]! / 127, b.normal[i + 2]! / 127];
      const up = Math.abs(y) < NO_WINDOWS ? NO_WINDOWS : y;
      const flat = Math.sqrt(Math.max(0, 1 - up * up)) / (Math.hypot(x, z) || 1);
      normal.set([Math.round(x * flat * 127), Math.ceil(up * 127), Math.round(z * flat * 127)], first * 3 + i);
    }
    b.color.forEach((v, i) => (color[first * 3 + i] = Math.round((v / 255) ** (1 / 2.2) * 255)));
    for (const i of b.index) index.push(first + i);
    first += b.position.length / 3;
  }
  return { position, normal, color, index: Uint32Array.from(index) };
}

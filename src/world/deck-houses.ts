// Houses that stand under a bridge and reach through its deck: the survey from the air took the height of their roof from what lies
// over them. Each is a block in the lane. They are listed in the region's content/deck-houses.json and left out, drawn and solid;
// the deck in the same file of solids stays. Until the bake knows them. Pure.
import data from '@region/content/deck-houses.json';
import { isOn } from '../core/switches';

export interface DeckHouse {
  /** What it is, for the reader. */
  at: string;
  tile: string;
  /** Number of the building in the city's model. */
  id: string;
  /** Its outline, x, z, x, z …, as in the tile's data. */
  ring: readonly number[];
}

export const DECK_HOUSES: readonly DeckHouse[] = data.houses;

/** Outlines of those in a tile. */
export const deckHouses = (tile: string, on = isOn('deckHouses'), list = DECK_HOUSES): number[][] => (on ? list.filter((h) => h.tile === tile).map((h) => [...h.ring]) : []);

/** Walls and roof have all their corners over the corners of the outline; a deck above or below them does not. */
const NEAR = 0.15;

/** The triangles of a tile's solids without these houses. */
export function withoutHouses(vertices: ArrayLike<number>, indices: Uint16Array | Uint32Array, rings: readonly (readonly number[])[]): Uint16Array | Uint32Array {
  if (!rings.length) return indices;
  const corner = (v: number, ring: readonly number[]): boolean => {
    for (let i = 0; i + 1 < ring.length; i += 2) if (Math.hypot(vertices[v * 3]! - ring[i]!, vertices[v * 3 + 2]! - ring[i + 1]!) < NEAR) return true;
    return false;
  };
  const keep: number[] = [];
  for (let k = 0; k < indices.length; k += 3) {
    const t = [indices[k]!, indices[k + 1]!, indices[k + 2]!];
    if (!rings.some((r) => t.every((v) => corner(v, r)))) keep.push(...t);
  }
  return Uint32Array.from(keep);
}

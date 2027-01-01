import { describe, expect, it } from 'vitest';
import { DECK_HOUSES, deckHouses, withoutHouses } from '../../src/world/deck-houses';

const ring = [0, 0, 4, 0, 4, 10, 0, 10];
// a wall and the roof of the house at 9 m, a small piece of deck at 8 m whose middle lies in the outline
const v = [0, 0, 0, 4, 0, 0, 4, 9, 0, 0, 9, 0, 4, 9, 10, 0, 9, 10, 1, 8, 4, 3, 8, 4, 2, 8, 6, -20, 8, -20, 30, 8, 0, 0, 8, 40];
const house = [0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5];
const deck = [6, 7, 8, 9, 10, 11];

describe('houses that reach through a deck', () => {
  it('the walls and the roof go, the deck they pierce stays solid', () => {
    expect([...withoutHouses(v, Uint32Array.from([...house, ...deck]), [ring])]).toEqual(deck);
  });
  it('a tile without one keeps its file as it is', () => {
    const all = Uint32Array.from(house);
    expect(withoutHouses(v, all, [])).toBe(all);
  });
  it('the switch and the tile decide', () => {
    const { tile } = DECK_HOUSES[0]!;
    expect(deckHouses(tile, true)).toHaveLength(1);
    expect(deckHouses(tile, false)).toHaveLength(0);
    expect(deckHouses('0_0', true)).toHaveLength(0);
  });
  it('every outline is whole and lies in or beside its tile', () => {
    for (const h of DECK_HOUSES) {
      const [i, j] = h.tile.split('_').map(Number) as [number, number];
      expect(h.ring.length % 2).toBe(0);
      expect(h.ring.length).toBeGreaterThanOrEqual(6);
      h.ring.forEach((c, k) => expect(Math.abs(c - ((k % 2 ? j : i) * 500 + 250))).toBeLessThan(270));
    }
  });
});

import { describe, expect, it } from 'vitest';
import type { RoadsideTile } from '../../src/world/motorway/roadside';
import { OWN_PICTURE, signWords, type SignWords } from '../../src/world/motorway/words';

const board = (x: number, w: number): RoadsideTile['signs'][number] => ({ x, y: 40, z: -5, r: 0, posts: [[-1, 3, 0.07], [1, 3, 0.07]], face: [0, 2.5, w, 1.5, 0, 0, 0.5, 0.5] });
const tile: RoadsideTile = { v: 1, faces: ['signs-a.webp'], rail: [], delin: [], signs: [board(10, 3), board(20, 3), board(10.5, 3)] };
const words: SignWords = { pages: ['words.webp'], signs: [{ at: [10, -5], was: 3, page: 0, size: [3.2, 2.1], uv: [0, 0, 1, 1] }, { at: [20, -5], was: 4, page: 0, size: [4, 2], uv: [0, 0, 1, 1] }] };

describe('words of motorway boards', () => {
  const out = signWords(words, (name) => `/x/${name}`)(tile);

  it('gives the named board its new face, lower edge where it was', () => {
    expect(out.faces).toEqual(['signs-a.webp', `${OWN_PICTURE}/x/words.webp`]);
    const [page, middle, w, h] = out.signs[0]!.face as [number, number, number, number];
    expect([page, w, h]).toEqual([1, 3.2, 2.1]);
    expect(middle - h / 2).toBeCloseTo(2.5 - 1.5 / 2);
    expect(out.signs[0]!.posts[0]![1]).toBeCloseTo(3.6);
  });

  it('leaves a board of another width or place alone', () => {
    expect(out.signs[1]).toBe(tile.signs[1]);
    expect(out.signs[2]).toBe(tile.signs[2]);
  });

  it('leaves a square alone whose pictures have the right words already', () => {
    const baked: RoadsideTile = { ...tile, words: 1 };
    expect(signWords(words, (name) => `/x/${name}`)(baked)).toBe(baked);
  });

  it('changes nothing where a region brings no words', () => {
    expect(signWords(undefined)(tile)).toEqual(tile);
  });
});

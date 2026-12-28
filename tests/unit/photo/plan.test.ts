import { describe, expect, it } from 'vitest';
import { upright } from '../../../src/photo';
import { BORDER, MOST, OVERLAP, PIECE_PIXELS, ROAM, halton, piecesOf, planOf, shiftOf } from '../../../src/photo/plan';

describe('the plan of a photo', () => {
  it('is 3840 × 2160 when nothing is asked for', () => {
    expect(planOf()).toMatchObject({ width: 3840, height: 2160, frames: 32, sharp: 2, focus: null });
  });
  it('keeps what is asked for within what a page can hold, in the same shape', () => {
    const p = planOf({ width: 12000, height: 12000, frames: 9999 });
    expect(p.width * p.height).toBeLessThanOrEqual(MOST.pixels);
    expect(p.width).toBe(p.height);
    expect(p.frames).toBe(MOST.frames);
    expect(planOf({ width: NaN, frames: 0, focus: { distance: 0, opening: 1 } })).toMatchObject({ width: 3840, frames: 1, focus: null });
  });
});

describe('the pieces', () => {
  for (const [width, height, sharp] of [[3840, 2160, 2], [3840, 2160, 1], [1000, 700, 2], [7680, 4320, 2], [2160, 3840, 2], [1921, 1081, 2]] as const) {
    it(`cover ${width} × ${height}, overlapping by the same width everywhere, each small enough (${sharp})`, () => {
      const { w, h, list } = piecesOf({ width, height, sharp });
      expect((w * sharp + 2 * BORDER) * (h * sharp + 2 * BORDER)).toBeLessThanOrEqual(PIECE_PIXELS);
      const xs = [...new Set(list.map((p) => p.x))];
      const ys = [...new Set(list.map((p) => p.y))];
      expect(list).toHaveLength(xs.length * ys.length);
      for (const [at, size, end] of [[xs, w, width], [ys, h, height]] as const) {
        expect(at[0]).toBe(0);
        at.slice(1).forEach((x, i) => expect(at[i]! + size - x).toBe(OVERLAP));
        expect(at.at(-1)! + size).toBeGreaterThanOrEqual(end);
        expect(at.at(-1)! + OVERLAP).toBeLessThan(end); // none is all overlap
      }
      for (const a of list) {
        expect(a.x + a.w).toBeLessThanOrEqual(width);
        expect(a.y + a.h).toBeLessThanOrEqual(height);
        expect(a.w <= w && a.h <= h).toBe(true);
      }
    });
  }
});

describe('the shifts', () => {
  const all = Array.from({ length: 64 }, (_, i) => shiftOf(i));
  it('are the same every time and stay within a pixel, the border and the disc', () => {
    expect(shiftOf(7)).toEqual(shiftOf(7));
    for (const s of all) {
      expect(Math.max(Math.abs(s.x), Math.abs(s.y))).toBeLessThanOrEqual(0.5);
      expect(Math.hypot(s.sunX, s.sunY)).toBeLessThanOrEqual(1);
      expect(Math.hypot(s.lensX, s.lensY)).toBeLessThanOrEqual(1);
      expect(s.roamX >= 0 && s.roamX < ROAM && s.roamY >= 0 && s.roamY < ROAM).toBe(true);
    }
    expect(ROAM).toBeLessThan(BORDER);
  });
  it('do not pull the picture to one side', () => {
    for (const k of ['x', 'y', 'sunX', 'sunY', 'lensX', 'lensY'] as const) expect(Math.abs(all.reduce((s, a) => s + a[k], 0) / all.length), k).toBeLessThan(0.05);
  });
  it('reach every quarter of the pixel, and every place of the pattern once in 64', () => {
    expect(new Set(all.map((s) => `${s.x > 0}${s.y > 0}`)).size).toBe(4);
    expect(new Set(all.map((s) => `${s.roamX},${s.roamY}`)).size).toBe(64);
  });
  it('halton fills the line evenly', () => {
    expect([0, 1, 2, 3].map((i) => halton(i, 2))).toEqual([0.5, 0.25, 0.75, 0.125]);
  });
});

it('turns the rows of the graphics chip the right way up and cuts off what is too much', () => {
  // 2 × 2, lowest row first: 1 2 / 3 4 → the upper row is 3 4
  const px = (n: number): number[] => [n, n, n, 0];
  const from = new Uint8Array([...px(1), ...px(2), ...px(3), ...px(4)]);
  expect([...upright(from, 2, 2, 2, 2)]).toEqual([3, 3, 3, 255, 4, 4, 4, 255, 1, 1, 1, 255, 2, 2, 2, 255]);
  expect([...upright(from, 2, 2, 1, 1)]).toEqual([3, 3, 3, 255]);
  // comes in from the left over two pixels
  expect([...upright(from, 2, 2, 2, 1, 2)].filter((_, i) => i % 4 === 3)).toEqual([64, 191]);
});

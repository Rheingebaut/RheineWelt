import { expect, test } from 'vitest';
import { growsHere, lookOf } from '../../src/world/vegetation/undergrowth';

const many = Array.from({ length: 400 }, (_, i) => (i + 0.5) / 400);

test('ferns keep away from the path, litter does as before', () => {
  const wood = (x: number) => (x > 0 ? 'forest' : 'none') as 'forest' | 'none';
  const at = (kind: string, x: number) => many.filter((k) => growsHere(kind, x, k * 200, 0.5, wood)).length;
  expect(at('fern_a', 2)).toBe(0);
  expect(at('fern_a', 20)).toBeGreaterThan(20);
  expect(at('fern_a', 20)).toBeLessThan(300);
  expect(at('litter_a', 0.1)).toBe(400);
});

test('in winter few ferns are green, some brown and flat, the rest is gone', () => {
  const all = many.map((own) => lookOf('fern_a', 1, own, 1));
  const [green, brown] = [all.filter((l) => l && l.tall > 0.6), all.filter((l) => l && l.tall < 0.6)];
  expect(green.length).toBe(80);
  expect(brown.length).toBe(180);
  // the picture's mean colour with the factor: brown has more red than green
  expect(brown[0]!.tint[0] * 0.037).toBeGreaterThan(brown[0]!.tint[1] * 0.069);
  expect(many.every((own) => lookOf('fern_a', 1, own, 0)?.tall === 1)).toBe(true);
});

test('greens come near the lawn, whose green is 0.13', () => {
  expect(lookOf('fern_a', 1, 0, 0)!.tint[1] * 0.069).toBeCloseTo(0.12, 1);
  expect(lookOf('ivy_a', 1, 0, 0)!.tint[1] * 0.057).toBeCloseTo(0.11, 1);
});

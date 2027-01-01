import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { raisedPaint } from '../../src/world/raised-paint';
import { atOnce } from '../../src/world/tiles/pace';

const mesh = (p: number[], i: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(i);
  return g;
};
const level = (y: number, x1 = 20) => mesh([-20, y, -20, x1, y, -20, -20, y, 20, x1, y, 20], [0, 2, 1, 1, 2, 3]);
/** A dash 4 m long at x = 0 in two pieces. */
const dash = (y: number) => mesh([0, y, 0, 0.12, y, 0, 0, y, 2, 0.12, y, 2, 0, y, 4, 0.12, y, 4], [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
const heights = (g: THREE.BufferGeometry) => [0, 1, 2, 3, 4, 5].map((v) => g.getAttribute('position').getY(v));

describe('paint under the road of a bridge', () => {
  it('comes up onto the upper of two sheets', () => {
    const d = dash(40.011);
    expect(atOnce(raisedPaint([d], [level(40), level(40.02)]))).toBe(4);
    for (const y of heights(d)) expect(y).toBeCloseTo(40.031, 4);
  });
  it('also where the sheet comes up only between its corners', () => {
    const d = dash(40.011);
    const ridge = mesh([-9, 39.9, 0.2, 9, 39.9, 0.2, 0, 40.03, 1, -9, 39.9, 1.8, 9, 39.9, 1.8], [0, 2, 1, 2, 3, 4]);
    expect(atOnce(raisedPaint([d], [level(40), ridge]))).toBeGreaterThan(0);
    expect(heights(d)[0]).toBeGreaterThan(40.02);
    expect(heights(d)[5]).toBeCloseTo(40.011, 5); // the far end has nothing over it
  });
  it('stays where it lies well, and under another road above it', () => {
    const d = dash(40.011);
    expect(atOnce(raisedPaint([d], [level(40), level(40.3)]))).toBe(0);
    for (const y of heights(d)) expect(y).toBeCloseTo(40.011, 5);
  });
});

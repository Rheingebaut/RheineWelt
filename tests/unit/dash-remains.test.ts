import * as THREE from 'three';
import { expect, it } from 'vitest';
import { dashRemains } from '../../src/world/dash-remains';
import { atOnce } from '../../src/world/tiles/pace';

const tile = { x0: 0, z0: 0, size: 500 };
const paint = (...tris: [number, number][][]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat().flatMap(([x, z]) => [x, 40, z]), 3));
  return g.setIndex(tris.flat().map((_, i) => i));
};
/** Both halves of two metres of a line, from x on. */
const piece = (x: number, z = 50): [number, number][][] => [[[x, z], [x, z + 0.12], [x + 2, z]], [[x, z + 0.12], [x + 2, z + 0.12], [x + 2, z]]];

it('the diamond that is left of a dash goes', () => {
  const diamond: [number, number][][] = [[[60, 50], [60, 50.12], [62, 50]], [[60, 50], [58, 50.12], [60, 50.12]]];
  const g = paint(...piece(50), ...diamond);
  expect(atOnce(dashRemains([g], tile))).toBe(2);
  expect(Array.from(g.index!.array)).toEqual([0, 1, 2, 3, 4, 5]);
});

it('whole dashes stay, and lines also where they end in half a piece', () => {
  const g = paint(...piece(50), ...piece(52), piece(54)[0]!, ...piece(80));
  expect(atOnce(dashRemains([g], tile))).toBe(0);
});

it('the two halves of a dash may lie in two meshes', () => {
  const [a, b] = piece(50);
  expect(atOnce(dashRemains([paint(a!), paint(b!)], tile))).toBe(0);
});

it('half a dash at the edge of the tile stays: its other half is in the next one', () => {
  expect(atOnce(dashRemains([paint(piece(498.05)[0]!)], tile))).toBe(0);
});

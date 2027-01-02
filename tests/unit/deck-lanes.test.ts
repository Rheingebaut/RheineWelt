import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import data from '@region/content/deck-lanes.json';
import { deckLanes, moveApproach, moveAt, stripOf } from '../../src/world/deck-lanes';
import { geometryOf } from '../../src/world/meshes';
import { inside } from '../../src/world/openings';
import { atOnce } from '../../src/world/tiles/pace';

const [bridge, approach] = [data.bridges[0]!, data.approaches[0]!];
const way = bridge.ways[0]!;
/** The place so many metres along the first carriageway and so many to the right of it, on its long straight piece. */
const straight = (s: number, v: number): [number, number] => {
  const [ax, az, bx, bz] = way.line.slice(4, 8) as [number, number, number, number];
  const l = Math.hypot(bx - ax, bz - az);
  const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
  return [ax + dx * s - dz * v, az + dz * s + dx * v];
};
/** A flat deck over a stretch of that piece. */
function deck(s0: number, s1: number, v0: number, v1: number): THREE.BufferGeometry {
  const p = [straight(s0, v0), straight(s1, v0), straight(s1, v1), straight(s0, v1)];
  return geometryOf({ position: [p.flatMap(([x, z]) => [x, 42, z]), 3], normal: [p.flatMap(() => [0, 1, 0]), 3], uv: [p.flatMap(() => [0, 0]), 2], uv1: [p.flatMap(() => [0, 1]), 2] }, [0, 2, 1, 0, 3, 2]);
}
/** Whether a triangle of the mesh lies over a place. */
function covers(g: THREE.BufferGeometry, [x, z]: [number, number]): boolean {
  const [P, I] = [g.getAttribute('position'), g.index!];
  for (let k = 0; k < I.count; k += 3) {
    const t = [0, 1, 2].map((c) => [P.getX(I.getX(k + c)), P.getZ(I.getX(k + c))] as [number, number]);
    if (I.getX(k + 1) !== I.getX(k + 2) && inside(t, x, z)) return true;
  }
  return false;
}

describe('lanes of a bridge', () => {
  it('a strip keeps its distance and has no gap in a bend', () => {
    const line = [0, 0, 30, 0, 60, 10];
    const strip = stripOf(line, 5, 55, 3, 4);
    expect(strip.some((o) => inside(o, 10, 3.5))).toBe(true);
    expect(strip.some((o) => inside(o, 10, 2.5) || inside(o, 10, 4.5) || inside(o, 2, 3.5))).toBe(false);
    for (let i = 1; i < strip.length; i++) expect(strip[i]![0]).toEqual(strip[i - 1]![1].map((v) => expect.closeTo(v, 6)));
  });
  it('asphalt ends at the lane where the footway lies below it, and the lane has both lines', () => {
    const g = deck(100, 120, -3.5, 5.7);
    const laid = atOnce(deckLanes('-16_-21', g, true));
    expect(covers(g, straight(110, 3.4))).toBe(true);
    expect(covers(g, straight(110, 4.5))).toBe(false);
    for (const v of [-3.25, 3.25]) expect(laid.some((s) => s.kind === 'mark_line' && covers(s.geometry, straight(110, v)))).toBe(true);
    expect(laid.some((s) => s.kind === 'path_concrete')).toBe(false);
  });
  it('where no footway lies below it, the asphalt beside the lane becomes one', () => {
    const g = deck(35, 48, -3.5, 5.7);
    const laid = atOnce(deckLanes('-16_-21', g, true));
    expect(covers(g, straight(40, 4.5))).toBe(false);
    expect(laid.some((s) => s.kind === 'path_concrete' && covers(s.geometry, straight(40, 4.5)))).toBe(true);
  });
  it('leaves other squares and a switched-off world alone', () => {
    const g = deck(100, 120, -3.5, 5.7);
    expect(atOnce(deckLanes('0_0', g, true))).toEqual([]);
    expect(atOnce(deckLanes('-16_-21', g, false))).toEqual([]);
    expect(covers(g, straight(110, 4.5))).toBe(true);
  });
});

describe('the way up to a bridge', () => {
  it('a place moves with the line it lies on, more and more, and not beside it', () => {
    const l = [0, 0, 0, 0, 10, 0, 0, 1];
    expect(moveAt(5, 0.1, l, 0.3)).toEqual([0, 0.5]);
    expect(moveAt(5, 0.4, l, 0.3)).toBeNull();
  });
  it('every line begins where it was and ends on the lane of the deck', () => {
    for (const p of approach.paint) expect(p.line.slice(2, 4)).toEqual([0, 0]);
    const last = approach.paint.find((p) => p.at === 'right bank, right')!.line.slice(-8, -4) as [number, number, number, number];
    const g = geometryOf({ position: [[last[0], 41, last[1]], 3] });
    atOnce(moveApproach('-16_-21', [], [{ geometry: g, kind: 'mark_line' }], null, true));
    const strip = stripOf(way.line, 0, 80, 3.0, 3.5);
    expect(strip.some((o) => inside(o, g.getAttribute('position').getX(0), g.getAttribute('position').getZ(0)))).toBe(true);
  });
  it('asphalt that goes out over the ground lies on it', () => {
    const [x, z, dx, dz] = approach.edge[0]!.line.slice(16, 20) as [number, number, number, number];
    const g = geometryOf({ position: [[x, 41, z], 3] });
    g.setIndex([0, 0, 0]);
    atOnce(moveApproach('-16_-21', [{ geometry: g, kind: 'road_asphalt' }], [], () => 41.2, true));
    const P = g.getAttribute('position');
    expect([P.getX(0), P.getZ(0)]).toEqual([expect.closeTo(x + dx, 2), expect.closeTo(z + dz, 2)]);
    expect(P.getY(0)).toBeCloseTo(41.215);
  });
});

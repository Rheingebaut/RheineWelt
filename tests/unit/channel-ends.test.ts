import * as THREE from 'three';
import { beforeEach, expect, test } from 'vitest';
import type { WaterShape } from '../../src/core/types';
import { channelEnds, wallOf } from '../../src/water/channel-ends';
import { forgetLevels, waterLevels } from '../../src/water/flat-water';
import { channelEndMesh } from '../../src/world/channel-ends';

const TILE = { x0: 0, z0: 0, size: 100, samples: 51 };
/** A bed at 40 m down to z = 60; there the ground rises, or the hollow goes on. */
const bed = (rises: boolean) => (x: number, z: number): number => {
  const across = 40 + Math.max(0, Math.abs(x - 50) - 2.5) * 0.7;
  return rises ? Math.max(across, 40 + Math.min(2.5, Math.max(0, z - 60) * 0.8)) : across;
};
const waters = (width: number, back = false): WaterShape[] => {
  const turn = (l: number[]): number[] => (back ? [l[2]!, l[3]!, l[0]!, l[1]!] : l);
  return [
    { id: 'o', kind: 'stream', width, line: turn([50, 0, 50, 61]) },
    { id: 't', kind: 'stream', width, line: turn([50, 61, 50, 100]), tunnel: true },
  ];
};
const ends = (width: number, rises = true, back = false) => {
  const w = waterLevels(waters(width, back), TILE, bed(rises))!;
  return channelEnds(waters(width, back), w.cuts, bed(rises), TILE);
};

beforeEach(forgetLevels);

test('a wall stands where the bank rises out of the water, across it', () => {
  const [e, ...more] = ends(6);
  expect(more).toEqual([]);
  expect(e!.fz).toBeCloseTo(1);
  expect(Math.abs(bed(true)(e!.x, e!.z) - e!.y)).toBeLessThan(0.3);
  expect(e!.width).toBeGreaterThan(4);
  expect(e!.openings.length).toBe(2);
  expect(e!.left).toBeGreaterThan(e!.width / 2);
});

test('it has a grating only where the water goes in', () => {
  expect(ends(6)[0]!.inlet).toBe(true);
  forgetLevels();
  expect(ends(6, true, true)[0]!.inlet).toBe(false);
});

test('a ditch gets one round pipe', () => expect(ends(2)[0]).toMatchObject({ openings: [], pipe: 0.8 }));

test('no wall where the hollow goes on over the pipe', () => expect(ends(6, false)).toEqual([]));

test('faces look outwards, and the solid wall stands inside the drawn one', () => {
  const e = ends(6)[0]!;
  const mesh = channelEndMesh([e], new THREE.MeshBasicMaterial())!;
  const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute);
  const w = wallOf(e);
  expect(w.y1).toBeCloseTo(box.max.y);
  expect(w.z - w.hz).toBeGreaterThan(box.min.z);
  // seen from the water the front is hit, from above the coping
  mesh.updateMatrixWorld();
  const from = (p: THREE.Vector3, d: THREE.Vector3) => new THREE.Raycaster(p, d).intersectObject(mesh)[0];
  expect(from(new THREE.Vector3(e.x, e.y + 0.6, e.z - 5), new THREE.Vector3(0, 0, 1))!.point.z).toBeCloseTo(e.z, 0);
  expect(from(new THREE.Vector3(e.x, e.y + 5, e.z + 0.1), new THREE.Vector3(0, -1, 0))!.point.y).toBeCloseTo(e.y + e.top);
});

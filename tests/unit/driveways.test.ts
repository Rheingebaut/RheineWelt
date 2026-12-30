import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { KerbLine } from '../../src/core/types';
import { driveways, layDriveways } from '../../src/world/driveways';

const kerb = (line: number[], drop: [number, number]): KerbLine =>
  ({ id: 'k', part: 0, road: 'r', class: 'residential', name: null, behind: 'pavement', line, top: line.filter((_, i) => i % 2).map(() => 0.12), depth: line.filter((_, i) => i % 2).map(() => 3), drops: [[...drop, 'driveway']] }) as KerbLine;
const plane = (z0: number, z1: number): THREE.BufferGeometry =>
  new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute([0, 0.1, z0, 60, 0.1, z0, 60, 0.1, z1, 0, 0.1, z1], 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2))
    .setAttribute('uv1', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2))
    .setIndex([0, 2, 1, 0, 3, 2]);
const area = (g: THREE.BufferGeometry): number => {
  const [P, I] = [g.getAttribute('position'), g.index!];
  let sum = 0;
  for (let k = 0; k < I.count; k += 3) {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
    sum += Math.abs((P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a)) - (P.getX(c) - P.getX(a)) * (P.getZ(b) - P.getZ(a))) / 2;
  }
  return sum;
};

it('a driveway crosses verge and pavement in one straight band, and nothing is laid twice', async () => {
  const bands = driveways([kerb([0, 0, 60, 0], [20, 24])], [{ class: 'service', line: [22, -4, 22, 12] }]);
  expect(bands).toHaveLength(1);
  const surfaces = [{ geometry: plane(0, 1), kind: 'verge_grass' }, { geometry: plane(1, 3), kind: 'pave_slabs' }];
  const made = await layDriveways(surfaces, bands);
  // one direction of rows: across from the kerb, along it from the side of the band
  for (const { geometry: g } of made) {
    const [P, U] = [g.getAttribute('position'), g.getAttribute('uv')];
    for (let k = 0; k < P.count; k++) expect([U.getX(k), U.getY(k)]).toEqual([expect.closeTo(P.getZ(k), 3), expect.closeTo(P.getX(k) - 20.05, 3)]);
  }
  const setts = made.reduce((n, s) => n + area(s.geometry), 0);
  expect(new Set(made.map((s) => s.kind))).toEqual(new Set(['pave_drive']));
  expect(setts).toBeCloseTo(3.9 * 3, 1);
  expect(setts + surfaces.reduce((n, s) => n + area(s.geometry), 0)).toBeCloseTo(180, 1);
});

it('a kerb that runs round the end of a lane gets no band', () => {
  expect(driveways([kerb([0, 0, 10, 0, 12, 2, 12, 12], [9, 14])], [])).toEqual([]);
});

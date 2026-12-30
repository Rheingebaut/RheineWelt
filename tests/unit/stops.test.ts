import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { AreaShape, KerbLine, PointObject } from '../../src/core/types';
import { guideStones, isStand, keepStands, paveStands, standsOf } from '../../src/world/stops';

/** Kerb along z = 0 from x = 0 to 60, 5 m of ground behind it: 3 m of grass, then the pavement. */
const kerb = { id: 'k', part: 0, road: 'r', class: 'residential', name: null, behind: 'pavement', line: [0, 0, 60, 0], top: [0.12, 0.12], depth: [5, 5], drops: [[42, 46, 'driveway']] } as KerbLine;
const plane = (z0: number, z1: number): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.1, z0, 60, 0.1, z0, 60, 0.1, z1, 0, 0.1, z1], 3));
  return g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2)).setIndex([0, 2, 1, 0, 3, 2]);
};
const area = (g: THREE.BufferGeometry): number => {
  const [P, I] = [g.getAttribute('position'), g.index!];
  let sum = 0;
  for (let k = 0; k < I.count; k += 3) {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
    sum += Math.abs((P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a)) - (P.getX(c) - P.getX(a)) * (P.getZ(b) - P.getZ(a))) / 2;
  }
  return sum;
};
const platform = { id: 'p', kind: 'platform', lines: [{ mode: 'bus', ref: '730' }], rings: [[20, 1, 40, 1, 40, 3, 20, 3]] } as AreaShape;

it('a platform is paved from the kerb to the pavement, on under the setts of the drive next to it, and a tree keeps its square', async () => {
  const stands = standsOf([kerb], [platform], []);
  expect(stands).toHaveLength(1);
  const [grass, slabs] = [{ geometry: plane(0, 3), kind: 'verge_grass' }, { geometry: plane(3, 5), kind: 'pave_slabs' }];
  const made = await paveStands([grass, slabs], stands, [{ x: 30, z: 1.5 }]);
  const sum = (kind: string): number => made.filter((s) => s.kind === kind).reduce((n, s) => n + area(s.geometry), 0);
  expect(sum('pave_stand')).toBeCloseTo(24 * 5 - 1.5 * 1.5, 2);
  expect(sum('verge_grass')).toBeCloseTo(1.5 * 1.5, 2);
  expect(area(grass.geometry)).toBeCloseTo(36 * 3, 2);
  // the guiding stones take the place of slabs: nothing is laid twice
  const before = sum('pave_stand') + area(slabs.geometry);
  const guide = (await guideStones([...made, slabs], stands)).reduce((n, s) => n + area(s.geometry), 0);
  expect(guide).toBeGreaterThan(2.5);
  expect(sum('pave_stand') + area(slabs.geometry) + guide).toBeCloseTo(before, 2);
});

it('a post without a platform gets the length of a bus, a tram platform nothing; nothing grows on a stand', () => {
  const stands = standsOf([kerb], [{ ...platform, lines: [{ mode: 'subway', ref: 'U72' }] }], [{ id: 'b', kind: 'bus_stop', x: 25, z: 1 } as PointObject]);
  expect(stands.map((s) => [s.line[0]![0], s.line[s.line.length - 1]![0]])).toEqual([[13, 26]]);
  keepStands('t', stands);
  expect([isStand(20, 2), isStand(30, 2)]).toEqual([true, false]);
  keepStands('t', []);
  expect(isStand(20, 2)).toBe(false);
});

it('a platform with paving of its own, a shelter and houses behind it is laid in dark and pale fields', async () => {
  const own = { ...platform, surface: 'paving_stones' } as AreaShape;
  const shelter = { id: 's', kind: 'shelter', type: 'public_transport', x: 30, z: 2 } as PointObject;
  const house = { ring: [20, 15, 40, 15, 40, 25, 20, 25] };
  const kinds = async (...args: Parameters<typeof standsOf>): Promise<string[]> => (await paveStands([{ geometry: plane(0, 5), kind: 'pave_slabs' }], standsOf(...args), [])).map((s) => s.kind);
  expect(new Set(await kinds([kerb], [own], [shelter], [house]))).toEqual(new Set(['pave_check']));
  for (const [area, posts, homes] of [[platform, [shelter], [house]], [own, [], [house]], [own, [shelter], []]] as const) expect(new Set(await kinds([kerb], [area], [...posts], [...homes]))).toEqual(new Set(['pave_stand']));
});

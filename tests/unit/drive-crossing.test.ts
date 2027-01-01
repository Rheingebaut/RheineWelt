import * as THREE from 'three';
import { expect, it } from 'vitest';
import { crossVerges } from '../../src/world/drives/crossing';
import type { Drive } from '../../src/world/drives/plan';

/** Square metres from above, and the middle of them. */
function area(g: THREE.BufferGeometry): number {
  const [P, I] = [g.getAttribute('position'), g.index!];
  let sum = 0;
  for (let k = 0; k < I.count; k += 3) {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
    sum += Math.abs((P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a)) - (P.getX(c) - P.getX(a)) * (P.getZ(b) - P.getZ(a))) / 2;
  }
  return sum;
}

it('a drive goes on across the grass to the kerb, and nothing is left out or laid twice', async () => {
  // a verge 40 m long from z = 10 to 14, rising from 0 to 0.4 m; the garage stands at z = 2
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 10, 40, 0, 10, 40, 0.4, 14, 0, 0.4, 14], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const drive: Drive = { garages: 1, nx: 0, nz: 1, pavement: 4, mouth: null, paving: 'clinker', lanes: Array.from({ length: 7 }, (_, k) => ({ x: 21.5 - k * 0.5, z: 2, long: 8 })) };
  const laid = await crossVerges([{ geometry: g, kind: 'verge_grass' }], [drive]);
  expect(laid.map((s) => s.kind)).toEqual(['drive_clinker', 'kerb', 'kerb']);
  expect(area(laid[0]!.geometry)).toBeCloseTo(12, 3);
  expect(laid.reduce((n, s) => n + area(s.geometry), area(g))).toBeCloseTo(160, 3);
  const P = laid[0]!.geometry.getAttribute('position');
  for (let k = 0; k < P.count; k++) expect(P.getY(k)).toBeCloseTo((P.getZ(k) - 10) * 0.1, 4);
});

it('leaves the verge alone where a drive runs onto a street without a kerb', async () => {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 10, 40, 0, 10, 40, 0, 14], 3)).setIndex([0, 2, 1]);
  expect(await crossVerges([{ geometry: g, kind: 'verge_grass' }], [{ garages: 1, nx: 0, nz: 1, pavement: null, mouth: null, paving: 'yard', lanes: [{ x: 21, z: 2, long: 8 }, { x: 19, z: 2, long: 8 }] }])).toEqual([]);
  expect(area(g)).toBeCloseTo(80, 3);
});

it('the path to a house door goes on across the green slope up to the pavement, and a drive leaves the slope alone', async () => {
  // a slope 0.45 m deep behind a pavement that begins at z = 10; the door is at z = 7.4
  const slope = (): THREE.BufferGeometry => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 9.55, 40, 0, 9.55, 40, 0.1, 10, 0, 0.1, 10], 3)).setIndex([0, 2, 1, 0, 3, 2]);
  const path: Drive = { garages: 0, nx: 0, nz: 1, pavement: 2.2, mouth: null, paving: 'yard', walk: true, lanes: [20.65, 20.2, 19.8, 19.35].map((x) => ({ x, z: 7.4, long: 2.6 })) };
  const g = slope();
  const laid = await crossVerges([{ geometry: g, kind: 'bank_grass' }], [path]);
  expect(laid.map((s) => s.kind)).toEqual(['yard_paving', 'kerb', 'kerb']);
  expect(area(laid[0]!.geometry)).toBeCloseTo(1.3 * 0.45, 3);
  expect(laid.reduce((n, s) => n + area(s.geometry), area(g))).toBeCloseTo(18, 3);
  const { walk, ...drive } = path;
  void walk;
  expect(await crossVerges([{ geometry: slope(), kind: 'bank_grass' }], [{ ...drive, garages: 1 }])).toEqual([]);
  expect(await crossVerges([{ geometry: slope(), kind: 'bank_grass' }], [{ ...path, pavement: null }])).toEqual([]);
});

import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { KerbLine } from '../../src/core/types';
import { STONE } from '../../src/world/kerbstones';
import { Courses, coursesOf } from '../../src/world/laying';

const kerb = (line: number[]): KerbLine => ({ id: 'k', part: 0, road: 'r', class: 'residential', name: null, behind: 'pavement', line, top: Array(line.length / 2).fill(0.12), depth: Array(line.length / 2).fill(3), drops: [] });
/** A level sheet of triangles, 2 m wide, with a baked pattern that is turned anyhow. */
function sheet(x0: number, z0: number, nx: number, nz: number): THREE.BufferGeometry {
  const [pos, uv, idx]: number[][] = [[], [], []];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    pos.push(x0 + i * 2, 0.1, z0 + j * 2);
    uv.push(i * 1.3 + j, j * 1.7 - i);
    if (i && j) {
      const k = j * (nx + 1) + i;
      idx.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv.map(() => 1), 2));
  return g.setIndex(idx);
}
const triangles = (g: THREE.BufferGeometry): { p: number[][]; uv: number[][] }[] => {
  const [P, U, I] = [g.getAttribute('position'), g.getAttribute('uv'), g.index!];
  return Array.from({ length: I.count / 3 }, (_, t) => {
    const v = [0, 1, 2].map((c) => I.getX(t * 3 + c));
    return { p: v.map((k) => [P.getX(k), P.getZ(k)]), uv: v.map((k) => [U.getX(k), U.getY(k)]) };
  });
};
const area = (p: number[][]): number => ((p[1]![0]! - p[0]![0]!) * (p[2]![1]! - p[0]![1]!) - (p[1]![1]! - p[0]![1]!) * (p[2]![0]! - p[0]![0]!)) / 2;

it('rows of slabs run along the kerb and are counted from the back of its stones', () => {
  // a kerb along +x with its pavement at +z, slightly uneven
  const g = sheet(0, 100, 20, 2);
  new Courses(coursesOf([kerb([0, 100, 15, 100.05, 40, 100])])).lay(g);
  for (const t of triangles(g)) t.p.forEach(([x, z], c) => {
    expect(t.uv[c]![0]).toBeCloseTo(z! - 100 - STONE.back, 4);
    // whole pairs of slabs from the start of the kerb
    const pairs = (t.uv[c]![1]! - x!) / 3;
    expect(pairs).toBeCloseTo(Math.round(pairs), 3);
  });
});

it('at a corner both rows meet in one straight cut: nothing lost, no stone stretched', () => {
  // round the outside of a block: along +x, then along +z, the pavement on the inner side
  const g = sheet(4, 0, 18, 18);
  const before = triangles(g).reduce((s, t) => s + area(t.p), 0);
  const courses = new Courses(coursesOf([kerb([0, 0, 40, 0, 40, 40])]));
  expect(courses.list).toHaveLength(2);
  courses.lay(g);
  const all = triangles(g);
  expect(all.reduce((s, t) => s + area(t.p), 0)).toBeCloseTo(before, 3);
  for (const t of all) {
    if (t.p.some(([x, z]) => Math.min(z!, 40 - x!) > 7)) continue; // too far from any kerb
    expect(Math.abs(area(t.uv)), JSON.stringify(t)).toBeCloseTo(Math.abs(area(t.p)), 3);
    // each triangle belongs to one side of the cut
    const side = t.p.map(([x, z]) => z! - (40 - x!)).filter((d) => Math.abs(d) > 0.01);
    expect(new Set(side.map(Math.sign)).size).toBeLessThanOrEqual(1);
  }
});

it('short kerbs and narrow islands get no field of their own, kerbs in two pieces one', () => {
  expect(coursesOf([kerb([0, 0, 30, 0, 32, 1.5, 32, 30])])).toHaveLength(2);
  expect(coursesOf([kerb([0, 0, 30, 0]), kerb([20, 2.5, 5, 2.5])])).toHaveLength(1);
  const [one, ...more] = coursesOf([kerb([0, 0, 30, 0]), kerb([31, 0, 50, 0])]);
  expect(more).toEqual([]);
  expect(one!.long).toBeCloseTo(50);
});

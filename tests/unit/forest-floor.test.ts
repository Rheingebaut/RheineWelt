import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { bareOn, setYear, winter } from '../../src/world/season';
import { FLOOR_REACH, FLOOR_SOW, SOLID, solidsOf, today, woodOf } from '../../src/world/vegetation/floor/rules';
import { floorParts, leafPicture } from '../../src/world/vegetation/floor/shapes';
import type { BoxCollision } from '../../src/core/types';
import type { GrassWorld } from '../../src/world/vegetation/grass';
import type { Part } from '../../src/world/vegetation/foliage';
import { Scatter, type Woods } from '../../src/world/vegetation/scatter';

const on = (month: number, day: number): void => {
  setYear({ month, day });
  winter.value = bareOn({ month, day }) ? 1 : 0;
};
afterEach(() => on(7, 1));

const world = (ground: 'forest' | 'lawn' = 'forest'): GrassWorld => ({ heightAt: (x) => 40 + 0.1 * x, groundAt: () => ground, color: new THREE.Texture(), colorScale: new THREE.Vector2(1, 1), colorOffset: new THREE.Vector2() });
const old = ['litter_a', 'litter_b', 'ivy_a', 'fern_a', 'fern_b', 'daisy_a'].map((k): [string, Part[]] => [k, [{ geometry: new THREE.BoxGeometry(), material: new THREE.MeshLambertMaterial() }]]);
const parts = (): ConstructorParameters<typeof Scatter>[0] => new Map([...old, ...floorParts()]);
/** A tree every 5 m. */
const wood = (species: string, wet = false): Woods => ({
  trunksNear: (x, z, r) => {
    const out = [];
    for (let i = Math.ceil((x - r) / 5); i * 5 <= x + r; i++) for (let j = Math.ceil((z - r) / 5); j * 5 <= z + r; j++) if (Math.hypot(i * 5 - x, j * 5 - z) <= r) out.push({ species, x: i * 5, z: j * 5 });
    return out;
  },
  wetAt: () => wet,
  changes: 0,
});
function counts(woods: Woods, w = world(), s = new Scatter(parts(), w, undefined, woods)): Record<string, number> {
  const c = new THREE.PerspectiveCamera(60, 1.6, 0.1, 500);
  c.position.set(1, 42, 1);
  s.refresh();
  let n = 0;
  while (s.update(c)) expect(n++, 'it is laid out in the end').toBeLessThan(1000);
  const names = [...parts().keys()];
  return Object.fromEntries(s.children.map((m, i) => [names[i]!, (m as THREE.InstancedMesh).count]));
}

describe('forest floor', () => {
  it('knows a wood by its trees', () => {
    const trees = (...s: string[]) => s.map((species, i) => ({ species, x: i, z: 0 }));
    expect(woodOf(trees('beech', 'lime', 'beech'), false)).toBe('beech');
    expect(woodOf(trees('beech', 'oak', 'lime'), false)).toBe('oak');
    expect(woodOf(trees('pine', 'spruce', 'birch'), false)).toBe('conifer');
    expect(woodOf(trees('beech'), true)).toBe('wet');
    expect(woodOf(trees('hedge'), false)).toBe(null);
  });
  it('differs from wood to wood, and nothing of it is on a lawn', () => {
    const [beech, oak, conifer, wet] = [counts(wood('beech')), counts(wood('oak')), counts(wood('spruce')), counts(wood('beech', true))];
    expect(conifer.needles!).toBeGreaterThan(20 * (beech.needles! + 1));
    expect(beech.litter_a!).toBeGreaterThan(3 * conifer.litter_a!);
    expect(oak.bramble!).toBeGreaterThan(3 * beech.bramble!);
    expect(wet.sedge!).toBeGreaterThan(3 * beech.sedge!);
    expect(beech.sorrel!).toBeGreaterThan(50);
    for (const c of [beech, oak, conifer, wet]) {
      for (const k of ['moss', 'twigs', 'log', 'stump']) expect(c[k], k).toBeGreaterThan(0);
      for (const [k, n] of Object.entries(c)) expect(n, k).toBeLessThan(4000);
    }
    const lawn = counts(wood('beech'), world('lawn'));
    for (const [kind] of FLOOR_SOW) expect(lawn[kind]).toBe(0);
  });
  it('follows the year', () => {
    on(7, 1);
    const summer = counts(wood('beech'));
    on(10, 20);
    const autumn = counts(wood('beech'));
    on(1, 10);
    const cold = counts(wood('beech'));
    expect([summer.mushrooms, cold.mushrooms, cold.sorrel]).toEqual([0, 0, 0]);
    expect(autumn.mushrooms).toBeGreaterThan(20);
    expect(cold.litter_a!).toBeGreaterThan(1.3 * summer.litter_a!);
    const fern = today('fern_a', 0.5, 0.5)!;
    expect(fern[0]).toBeGreaterThan(2.5 * fern[1]);
    on(5, 5);
    expect(today('sapling', 0.5, 0.5)![1]).toBeGreaterThan(1.1);
  });
  it('gets thinner with distance instead of ending at a line', () => {
    const s = new Scatter(parts(), world(), undefined, wood('beech'));
    counts(wood('beech'), world(), s);
    const mesh = s.children[[...parts().keys()].indexOf('sapling')] as THREE.InstancedMesh;
    const reach = FLOOR_REACH.sapling!;
    const [ring, m] = [[0, 0, 0, 0, 0, 0], new THREE.Matrix4()];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const k = Math.floor((Math.hypot(m.elements[12] - 1, m.elements[14] - 1) / reach) * 6);
      if (k < 6) ring[k]! += 1 / (2 * k + 1);
    }
    expect(ring[5]!).toBeLessThan(0.4 * ring[2]!);
    expect(ring[4]!).toBeGreaterThan(ring[5]!);
    expect(ring[3]! + ring[2]!).toBeGreaterThan(ring[4]! + ring[5]!);
  });
  it('makes logs and stumps near the eye solid, low and in the slope', () => {
    let boxes: readonly BoxCollision[] = [];
    counts({ ...wood('oak'), solid: (b) => (boxes = b) });
    expect(boxes.length).toBeGreaterThan(5);
    for (const b of boxes) {
      expect(Object.values(b).every(Number.isFinite)).toBe(true);
      expect(Math.hypot(b.x - 1, b.z - 1)).toBeLessThan(SOLID + 3);
      expect(b.y1 - (40 + 0.1 * b.x)).toBeGreaterThan(0.38);
      expect(b.y1 - (40 + 0.1 * b.x)).toBeLessThan(0.85);
      expect(b.sort).toBeUndefined(); // nothing breaks it
    }
    // a log turned by 90 degrees lies along z
    const turned = solidsOf('log', new THREE.Matrix4().makeRotationY(Math.PI / 2).elements);
    expect(Math.abs(turned[0]!.z - turned[3]!.z)).toBeGreaterThan(2);
    expect(turned[0]!.rotation).toBeCloseTo(Math.PI / 2);
    expect(solidsOf('moss', new THREE.Matrix4().elements)).toEqual([]);
  });
  it('is laid out anew when the trees come later than the ground', () => {
    const woods = { ...wood('spruce'), changes: 0 };
    const { trunksNear } = woods;
    woods.trunksNear = () => [];
    const s = new Scatter(parts(), world(), undefined, woods);
    expect(counts(woods, world(), s).needles!).toBeLessThan(300);
    woods.trunksNear = trunksNear;
    woods.changes = 1;
    expect(counts(woods, world(), s)).toEqual(counts(wood('spruce')));
  });
  it('has sound shapes, few triangles and only the two materials of plants', () => {
    const all = [...floorParts()];
    expect(all.map(([k]) => k).sort()).toEqual(FLOOR_SOW.map(([k]) => k).filter((k) => !old.some(([o]) => o === k)).sort());
    for (const [k, [p]] of all) {
      const g = p!.geometry;
      for (const a of Object.values(g.attributes)) expect((a.array as Float32Array).every(Number.isFinite), k).toBe(true);
      expect(Math.max(...(g.index!.array as Uint16Array))).toBeLessThan(g.getAttribute('position').count);
      expect(g.index!.count / 3, k).toBeLessThan(700);
      const [pos, n, idx] = [g.getAttribute('position'), g.getAttribute('normal'), g.index!];
      if (p!.material.side !== THREE.FrontSide) continue;
      // closed bodies are drawn from the front only: each face must look the way its normals do
      let wrong = 0;
      const [a, b, c, m] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i));
        b.fromBufferAttribute(pos, idx.getX(i + 1)).sub(a);
        c.fromBufferAttribute(pos, idx.getX(i + 2)).sub(a);
        m.set(0, 0, 0);
        for (const j of [0, 1, 2]) m.add(new THREE.Vector3().fromBufferAttribute(n, idx.getX(i + j)));
        if (b.cross(c).dot(m) < -1e-9) wrong++;
      }
      expect(wrong, k).toBe(0);
    }
    expect(new Set(all.map(([, [p]]) => p!.material.customProgramCacheKey())).size).toBe(2);
  });
  it('paints leaves with gaps between them', () => {
    const { data } = leafPicture();
    let solid = 0;
    for (let i = 3; i < data.length; i += 4) solid += data[i]! > 0 ? 1 : 0;
    expect(solid / (data.length / 4)).toBeGreaterThan(0.08);
    expect(solid / (data.length / 4)).toBeLessThan(0.4);
  });
});

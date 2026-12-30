// The end of a grown tree's trunk and its leaves (src/world/vegetation/trunk-tip.ts), on the tree files themselves.
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, it } from 'vitest';
import { metres } from '../../src/world/vegetation/model-trees';
import { lowerTip } from '../../src/world/vegetation/trunk-tip';

const FOLDER = 'public/vegetation/trees/models/';

async function trees(file: string): Promise<Map<string, THREE.BufferGeometry[]>> {
  const b = readFileSync(FOLDER + file);
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
  return new Map(g.scene.children.map((node) => {
    const parts: THREE.BufferGeometry[] = [];
    node.traverse((o) => void ((o as THREE.Mesh).isMesh && parts.push(metres((o as THREE.Mesh).geometry))));
    return [node.name, parts];
  }));
}
const highest = (g: THREE.BufferGeometry): number => (g.computeBoundingBox(), g.boundingBox!.max.y);

it('leaves no tuft of leaves standing above a crown, and touches only the trees that had one', async () => {
  const lowered: Record<string, number> = {};
  for (const file of readdirSync(FOLDER)) {
    const parts = await trees(file);
    for (const name of [...parts.keys()].filter((n) => n.endsWith('_0')).map((n) => n.slice(0, -2))) {
      const levels = [0, 1, 2].map((k) => parts.get(`${name}_${k}`)!);
      const before = levels.map((l) => l.map((g) => Array.from(g.getAttribute('position').array)));
      const tops = levels.map((l) => highest(l[0]!));
      const down = lowerTip(levels);
      if (down) {
        lowered[name] = +down.toFixed(1);
        const [was, now] = [before[0]![1]!, levels[0]![1]!.getAttribute('position')];
        const corners = Array.from({ length: now.count }, (_, i) => ({ x: now.getX(i), y: now.getY(i), z: now.getZ(i), moved: now.getY(i) !== was[i * 3 + 1] }));
        const top = corners.filter((c) => c.moved).reduce((a, b) => (b.y > a.y ? b : a));
        const round = corners.filter((c) => !c.moved && Math.hypot(c.x - top.x, c.z - top.z) < 3).reduce((y, c) => Math.max(y, c.y), 0);
        expect(top.y - round, name).toBeLessThan(0.8);
        levels.forEach((l, k) => expect(tops[k]! - highest(l[0]!), `${name}_${k}`).toBeGreaterThanOrEqual(0));
        for (const g of levels.flat()) expect(Array.from(g.getAttribute('position').array).every(Number.isFinite)).toBe(true);
      } else expect(levels.map((l) => l.map((g) => Array.from(g.getAttribute('position').array))), name).toEqual(before);
    }
  }
  // of the trees that grow into the outline of their kind only two beeches had such a tuft
  expect(Object.keys(lowered).sort()).toEqual(['beech_l1', 'beech_l3']);
  expect(lowered.beech_l3).toBeGreaterThan(1.5);
}, 120_000);

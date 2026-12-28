// The list of what is drawn later (src/core/warm.ts) and the stand-ins for the warm-up (src/world/stand-ins.ts).
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { warmExamples, warmLater } from '../../src/core/warm';
import { peopleExamples } from '../../src/people/examples';
import { copyCloth, dressMaterial } from '../../src/people/cloth';
import { standIns } from '../../src/world/stand-ins';

it('asks every part once, and one that fails or never answers does not hold up the others', async () => {
  const [a, b] = [new THREE.Mesh(), new THREE.Mesh()];
  warmLater('one', () => a);
  warmLater('two', async () => [b]);
  warmLater('own scene', () => undefined);
  warmLater('broken', () => { throw new Error('no file'); });
  warmLater('silent', () => new Promise(() => {}));
  const { things, missing } = await warmExamples(30);
  expect(new Set(things)).toEqual(new Set([a, b]));
  expect(missing.sort()).toEqual(['broken (no file)', 'silent (not there in time)']);
  expect((await warmExamples(30)).things).toEqual([]);
});

it('stands in once for each different thing, hidden ones too', () => {
  const material = new THREE.MeshStandardMaterial();
  const box = new THREE.BoxGeometry();
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  hidden.visible = false;
  const many = new THREE.InstancedMesh(box, material, 50);
  const coloured = new THREE.InstancedMesh(box, material, 50);
  coloured.setColorAt(0, new THREE.Color());
  const bare = new THREE.Mesh(new THREE.BufferGeometry(), material); // filled later
  const casts = new THREE.Mesh(box, material);
  casts.castShadow = true;
  const group = new THREE.Group().add(new THREE.Mesh(box, material), hidden, many, coloured, bare, casts, new THREE.Sprite(), new THREE.Points(box));
  const made = standIns([group]) as THREE.InstancedMesh[];
  expect(made.map((o) => [o.type, !!o.isInstancedMesh, !!o.instanceColor, o.castShadow])).toEqual([
    ['Mesh', false, false, false], ['InstancedMesh', true, false, false], ['InstancedMesh', true, true, false], ['Mesh', false, false, false], ['Mesh', false, false, true], ['Sprite', false, false, false], ['Points', false, false, false],
  ].map((row) => (row[0] === 'InstancedMesh' ? [made.find((m) => m.isInstancedMesh)!.type, ...row.slice(1)] : row)));
  expect(made[0]!.material).toBe(material);
  expect(Object.keys(made[0]!.geometry.attributes).sort()).toEqual(['normal', 'position', 'uv']);
  expect(made[0]!.geometry.getAttribute('position').count).toBe(3);
  expect(made[3]!.geometry.getAttribute('position').count).toBe(3);
  expect(group.children).toHaveLength(8);
});

it('keeps the kind of numbers in the points, also where they are packed together', () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(12), 4), 3, 0, true));
  g.setAttribute('kind', new THREE.Uint8BufferAttribute(new Uint8Array(3), 1));
  g.setAttribute('each', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
  const [s] = standIns([new THREE.Mesh(g)]) as THREE.Mesh[];
  const at = s!.geometry.attributes;
  expect([at.position!.array.constructor.name, at.position!.itemSize, at.position!.normalized, at.kind!.array.constructor.name]).toEqual(['Int16Array', 3, true, 'Uint8Array']);
  expect((at.each as THREE.InstancedBufferAttribute).isInstancedBufferAttribute).toBe(true);
});

it('names the simple body in both orders, walkers first and passengers first', () => {
  const far = peopleExamples().filter((o) => (o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.name === 'far') as THREE.SkinnedMesh[];
  expect(far.map((o) => !!o.isSkinnedMesh)).toEqual([true, false, false, true]);
  expect(new Set(far.map((o) => o.material)).size).toBe(2);
});

it('copies a figure\'s material with its shader and its colours', () => {
  const m = dressMaterial(new THREE.MeshStandardMaterial({ name: 'body' }), 1);
  const copy = copyCloth(m);
  expect(copy.customProgramCacheKey()).toBe(m.customProgramCacheKey());
  expect(copy.userData.cloth.value).toEqual(m.userData.cloth.value);
  expect(copy.userData.cloth.value).not.toBe(m.userData.cloth.value);
});

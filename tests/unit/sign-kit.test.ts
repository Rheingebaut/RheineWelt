// The modelled backs, clamps and posts of the signs: a sheet for every outline that closes behind its face, and nothing that gets lost when a post falls.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { Placed } from '../../src/world/dressing/catalogue';
import { FITS, OUTLINES, bladeFittings, outlineOfSign, useSignKit } from '../../src/world/dressing/sign-kit';
import { nameIds, plateItems, postItems, signIds, signLook } from '../../src/world/dressing/sign-layer';
import type { SignBook } from '../../src/world/dressing/sign-facts';

const glb = readFileSync('public/models/props/signs.glb');
const from = 20 + glb.readUInt32LE(12) + 8;
const json = JSON.parse(glb.subarray(20, from - 8).toString('utf8')) as { meshes: { name: string; primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { bufferView: number; count: number }[]; bufferViews: { byteOffset: number; byteStride?: number }[] };
/** A mesh of the file: places, colours and triangles. */
function mesh(i: number): THREE.BufferGeometry {
  const { indices, attributes } = json.meshes[i]!.primitives[0]!;
  const [read, g] = [(k: number) => ({ n: json.accessors[k]!.count, at: from + json.bufferViews[json.accessors[k]!.bufferView]!.byteOffset }), new THREE.BufferGeometry()];
  const [p, c, t] = [read(attributes.POSITION!), read(attributes.COLOR_0!), read(indices)];
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: p.n * 3 }, (_, k) => glb.readFloatLE(p.at + k * 4)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: c.n * 4 }, (_, k) => glb[c.at + k]! / 255), 4));
  g.setIndex(Array.from({ length: t.n }, (_, k) => glb.readUInt16LE(t.at + k * 2)));
  g.computeVertexNormals();
  return g;
}
useSignKit(new Map(json.meshes.map((m, i) => [m.name, mesh(i)])));

const atlas = JSON.parse(readFileSync('public/models/signs/signs.json', 'utf8')) as SignBook;
const book: SignBook = { faces: atlas.faces, facts: { cells: { town: [1.6, 0.9, 0, 0, 1, 1] } } as unknown as SignBook['facts'], words: '' };
const sign = (faces: [cell: string, y: number][], posts = [0], blades?: Placed['blades']): Placed => ({ id: 'p', model: 'sign-mast', x: 3, y: 0, z: 4, rotation: 0, ...(blades ? { blades } : {}), signs: { faces: faces.map(([cell, y]) => ({ cell, y, aside: 0, turn: 0, go: [0, 1] })), posts, height: 3, radius: 0.03 } }) as unknown as Placed;
const stand = (o: Placed): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(o.x, o.y, o.z);

test('every face has the outline its number means', () => {
  expect(['101', '205', '206', '306', '274-30', '274.1', '1022-10', '314', '283', '224', 'town'].map(outlineOfSign)).toEqual(['up', 'down', 'octagon', 'diamond', 'round', 'rect', 'rect', 'rect', 'round', 'round', 'rect']);
});

test('sheets look backwards behind their face and are no larger than it', () => {
  const { models } = signLook(new THREE.Texture(), null, { value: 0 }).plates[0]!;
  for (const o of OUTLINES) {
    const g = models.get(`plate-${o}`)!.levels[0]!.parts[0]!.geometry;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.z, o).toBe(0);
    expect(g.boundingBox!.max.z).toBeLessThan(0.02);
    expect(Math.max(g.boundingBox!.max.x, -g.boundingBox!.min.x)).toBeLessThanOrEqual(0.5);
    const [p, i, part] = [g.getAttribute('position'), g.getIndex()!, g.getAttribute('aPart')];
    let behind = 0;
    for (let k = 0; k < i.count; k += 3) {
      const [a, b, c] = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(p, i.getX(k + q))) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      if (part.getX(i.getX(k)) >= 1.5) behind += b.sub(a).cross(c.sub(a)).z / 2;
    }
    expect(behind, `${o} area that looks back`).toBeGreaterThan(0.35);
  }
});

test('whatever hangs on a post is known by name, also when names share it', () => {
  const o = sign([['274.1', 2.5], ['206', 1.9], ['1022-10', 1.4]], [0], [{ name: 'A', y: 3.4, rotation: 0 }, { name: 'B', y: 3.1, rotation: 1.5 }]);
  const drawn = [...plateItems([o], book, false, stand), ...postItems([o], stand, book), ...bladeFittings('p#hold', stand(o), 0.03, o.blades!.map((b) => ({ matrix: stand(o), y: b.y, turn: 0 })))];
  expect(new Set(drawn.map((i) => i.id)).size).toBe(drawn.length);
  expect(drawn.filter((i) => !signIds(o).includes(i.id))).toEqual([]);
  expect(signIds(o)).toEqual(expect.arrayContaining(nameIds('p')));
  expect(drawn.filter((i) => i.model === 'clamp').length).toBe(6);
  const large = sign(Array.from({ length: 12 }, () => ['town', 2] as [string, number]), [-0.5, 0.5]);
  expect([...postItems([large], stand, book)].filter((i) => i.id.includes('#fit')).length).toBeLessThanOrEqual(FITS);
});

test('one sign with post costs under 3,000 triangles close by and under 40 far off', () => {
  const look = signLook(new THREE.Texture(), null, { value: 0 });
  const o = sign([['274-30', 2.4]]);
  const items = [...plateItems([o], book, false, stand), ...postItems([o], stand, book)];
  const cost = (far: number): number => items.reduce((n, i) => {
    const level = (look.plates[0]!.models.get(i.model) ?? look.posts.get(i.model))!.levels.find((l) => l.to > far);
    return n + (level?.parts.reduce((a, p) => a + p.geometry.getIndex()!.count / 3, 0) ?? 0);
  }, 0);
  expect(cost(5)).toBeLessThan(3000);
  expect(cost(100)).toBeLessThan(40);
});

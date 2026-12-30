// The car of the U lines from its file: within its budget, under the roof of the tubes, the right way round in the train.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, expect, it, vi } from 'vitest';
import type { PartId } from '../../src/traffic/stock/parts';

vi.stubGlobal('location', { search: '?on=tramModels,railBodies' });
const { PAIR } = await import('../../src/traffic/rails/train');
const { LENGTH, part } = await import('../../src/traffic/stock/parts');
const { StockView, facePlate } = await import('../../src/traffic/stock/view');
const { armsShape, foldShape, seatsBehind, takeTrams, tramShape } = await import('../../src/traffic/stock/tram-models');

const HALVES = ['u_front', 'u_rear'] as const;
const MOST = { near: 24000, mid: 8000, far: 2000 };
const LEVELS = ['near', 'mid', 'far'] as const;
const box = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
const EYE = new THREE.Vector3(10, 1.7, 0);

beforeAll(async () => {
  const bytes = readFileSync('public/models/vehicles/lightrail.glb');
  const file = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '');
  takeTrams(file.scene, (file.asset.extras as { seats: Parameters<typeof takeTrams>[1] }).seats);
});

it('keeps to its budget, to the edge of the platforms and under the roof of the tubes', () => {
  for (const id of HALVES) for (const level of LEVELS) {
    const shape = tramShape(id, level);
    const n = Object.values(shape).reduce((sum, g) => sum + (g.index?.count ?? g.getAttribute('position').count) / 3, 0);
    expect(n, `${id} ${level}`).toBeLessThan(MOST[level]);
    expect([shape.paint!, shape.glass!].map((g) => g.getAttribute('color').itemSize)).toEqual([4, 4]);
    expect(shape.lamp!.getAttribute('color').itemSize).toBe(3);
    expect(box(shape.paint!).max.y).toBeLessThan(4.4);
    const p = shape.paint!.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 1) expect(Math.abs(p.getX(i))).toBeLessThan(1.42);
    if (id === 'u_front') expect(box(armsShape(id, level)!.paint!).max.y).toBeLessThan(4.4);
  }
  expect(foldShape('u_front', 'near')?.paint).toBeTruthy();
  expect(armsShape('u_rear', 'near')).toBeUndefined();
});

it('seats people inside the walls and has its number on the bumper', () => {
  for (const id of HALVES) {
    const seats = seatsBehind(part(id), EYE)!;
    expect(seats.length).toBeGreaterThan(10);
    for (const s of seats) expect(Math.abs(s.x) < 1.15 && Math.abs(s.z) < LENGTH[id] / 2, id).toBe(true);
    expect(seats.filter((s) => s.driver)).toHaveLength(1);
  }
  for (const level of ['near', 'mid'] as const) {
    const z = box(facePlate(tramShape('u_front', level).paint!, 14, { x: 0, y: 1.04, width: 0.476, height: 0.14, ink: new THREE.Color() })!).min.z;
    expect(z).toBeLessThan(-6.8);
    expect(z).toBeGreaterThan(-7.2);
  }
});

it('stands in the train with a cab at both ends of each car', () => {
  const view = new StockView(new THREE.Scene());
  const camera = new THREE.PerspectiveCamera(75, 1.6, 0.1, 2000);
  camera.position.set(45, 3, 0);
  camera.lookAt(0, 1, 0);
  let z = -28 + 7;
  const parts = PAIR.bodies.map((b) => { const p = Object.assign(part(b.id as PartId, b.back), { z }); z += 14; return p; });
  view.update([{ id: 1, parts, braking: false, display: 'U78 Hbf' }], camera);
  const [at, m] = [[] as number[], new THREE.Matrix4()];
  const lamps = new Set(HALVES.flatMap((id) => LEVELS.map((level) => tramShape(id, level).lamp!)));
  for (const mesh of view.group.children as THREE.InstancedMesh[]) if (lamps.has(mesh.geometry)) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    at.push(box(mesh.geometry).getCenter(new THREE.Vector3()).applyMatrix4(m).z);
  }
  expect(at.map((v) => Math.round(v)).sort((p, q) => p - q)).toEqual([-28, 0, 0, 28].map((v) => expect.toSatisfy((w: number) => Math.abs(w - v) < 1.1)));
});

// The lit lamps of the modelled traffic lights sit on the dark glass of the model, look the right way, and only lit ones are drawn.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { LAMP_AT, LampLook } from '../../../src/signals/lamp-look';
import { buttonPaint } from '../../../src/world/dressing/signal-look';

const glb = readFileSync('public/models/props/signals.glb');
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as { meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[] };

test('three levels, each lighter than the one before, as high as the kit and with the lamps inside', () => {
  const triangles = ['near', 'mid', 'far'].map((l) => json.accessors[json.meshes.find((m) => m.name === `light.${l}`)!.primitives[0]!.indices]!.count / 3);
  expect(triangles[0]).toBeLessThan(8000);
  expect(triangles[1]).toBeLessThan(triangles[0]! / 4);
  expect(triangles[2]).toBeLessThan(500);
  const box = json.accessors[json.meshes[0]!.primitives[0]!.attributes.POSITION!]!;
  for (const at of LAMP_AT) [12, 13, 14].forEach((k, axis) => {
    expect(at.elements[k]).toBeGreaterThan(box.min![axis]!);
    expect(at.elements[k]).toBeLessThan(box.max![axis]!);
  });
});

test('vehicles see −z, people coming over the road see +x', () => {
  const faces = LAMP_AT.map((m) => new THREE.Vector3(0, 0, 1).transformDirection(m).toArray().map(Math.round));
  expect(faces.map((f) => f.join() )).toEqual(['0,0,-1', '0,0,-1', '0,0,-1', '1,0,0', '1,0,0']);
  expect(LAMP_AT[0]!.elements[13]).toBeGreaterThan(LAMP_AT[2]!.elements[13]!); // red above green
});

test('grows with the number of lamps and forgets them at the next look', () => {
  const look = new LampLook(new THREE.MeshBasicMaterial());
  const [at, red] = [new THREE.Matrix4(), new THREE.Color(5, 0, 0)];
  look.begin();
  for (let i = 0; i < 80; i++) look.put(i % 5, at.makeTranslation(i, 0, 0), red, i);
  look.end();
  expect(look.drawn).toBe(80);
  expect(look.group.children.length).toBe(4);
  look.begin();
  look.end();
  expect(look.drawn).toBe(0);
  expect(look.group.children.every((m) => !m.visible)).toBe(true);
});

test('most buttons are black, some yellow, always the same at a place', () => {
  const yellow = Array.from({ length: 400 }, (_, i) => buttonPaint({ x: i * 7.3, z: i * 3.1 })[0] > 0.3).filter(Boolean).length;
  expect(yellow).toBeGreaterThan(50);
  expect(yellow).toBeLessThan(160);
  expect(buttonPaint({ x: 5, z: 6 })).toEqual(buttonPaint({ x: 5, z: 6 }));
});

// The light and the surfaces of a cabin: bright by the window, dark in the footwell, one shader for all stuffs.
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { FROM_ROOF, room } from './cabin-room';
import { AirGrid, bakeLight, lightOf, mirrorOf } from '../../../src/vehicles/cabin-look/light';
import { STUFFS, dressed, liftAt, roomLift, roomShader } from '../../../src/vehicles/cabin-look/surface';
import { grainBytes } from '../../../src/vehicles/cabin-look/grain';

it('a box with one window: light falls on what looks at it, a closed box is dark, an open field is bright', () => {
  const grid = (window: boolean): AirGrid => {
    const g = new AirGrid(new THREE.Vector3(-1.3, 0, -1), new THREE.Vector3(1.3, 2, 1));
    for (const t of room(window)) g.wall(t);
    return g;
  };
  const p = new THREE.Vector3(0, 0.8, 0.4);
  const [ahead, back] = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 1)];
  const lit = grid(true);
  expect(lit.open(p, ahead)!).toBeGreaterThan(0.12);
  expect(lit.open(p, back)!).toBeLessThan(0.02);
  expect(lit.open(new THREE.Vector3(0, FROM_ROOF, 0.4), ahead)!, 'deeper in the shade').toBeLessThan(lit.open(p, ahead)!);
  expect(grid(false).open(p, ahead)!).toBe(0);
  const field = new AirGrid(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
  expect(field.open(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0))!).toBeCloseTo(1, 1);
  // a shape with a broken direction must not hold the game for ever: such a ray never left the car
  expect(field.open(new THREE.Vector3(0, 1, 0), new THREE.Vector3(NaN, NaN, NaN))).toBeNull();
  expect(field.open(new THREE.Vector3(Infinity, 1, 0), new THREE.Vector3(0, 1, 0))).toBeNull();
  field.wall([NaN, 0, 0, 1, Infinity, 0, 0, 0, 1]);
  expect(field.open(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0))!).toBeCloseTo(1, 1);
  expect(lightOf(0)).toBeGreaterThan(-1);
  expect(mirrorOf(1)).toBe(0);
});

it('each point of the inside gets its light once; shapes that share points share it', () => {
  const body = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ name: 'paint' });
  const walls = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(room(true).flat(), 3));
  body.add(new THREE.Mesh(walls, paint));
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.4).translate(0, 0.7, 0.3), dressed(new THREE.MeshStandardMaterial(), 'weave'));
  const twin = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', seat.geometry.getAttribute('position')).setAttribute('normal', seat.geometry.getAttribute('normal')), seat.material);
  body.add(seat, twin);
  const all = (): number => {
    const g = bakeLight(body, -1, 1);
    for (;;) {
      const s = g.next();
      if (s.done) return s.value;
    }
  };
  expect(all()).toBe(2);
  const room1 = seat.geometry.getAttribute('room');
  expect(twin.geometry.getAttribute('room')).toBe(room1);
  expect(walls.getAttribute('room')).toBeUndefined();
  expect(Array.from(room1.array).every((v) => Number.isFinite(v) && v >= -1 && v < 2)).toBe(true);
  expect(all()).toBe(0);
});

it('by day the cabin is lighter to who sits in it, at night it is not, and all stuffs follow the one value', () => {
  expect(liftAt(0)).toBeGreaterThan(1);
  expect(liftAt(0.5)).toBeLessThan(liftAt(0));
  expect(liftAt(1)).toBeCloseTo(1);
  expect(liftAt(3)).toBeCloseTo(1);
  expect(roomLift.value, 'nobody sits inside').toBe(1);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const s = { vertexShader, fragmentShader };
  roomShader(s);
  expect(s.fragmentShader).toMatch(/reflectedLight\.indirectDiffuse \*=[^;]*\buRoomLift\b/);
  for (const k of Object.keys(STUFFS)) {
    const own = { vertexShader, fragmentShader, uniforms: {} as Record<string, THREE.IUniform> };
    dressed(new THREE.MeshStandardMaterial(), k as keyof typeof STUFFS).onBeforeCompile(own as never, null as never);
    expect(own.uniforms['uRoomLift'], k).toBe(roomLift);
  }
});

it('one program for all stuffs, and every place of the shader is still there', () => {
  const hooks = Object.keys(STUFFS).map((k) => dressed(new THREE.MeshStandardMaterial(), k as keyof typeof STUFFS));
  expect(new Set(hooks.map((m) => m.onBeforeCompile)).size).toBe(1);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const s = { vertexShader, fragmentShader };
  roomShader(s);
  expect(s.vertexShader).toContain('vRoom = room');
  for (const word of ['roomHigh(vec2', 'diffuseColor.rgb *= max', 'roughnessFactor = clamp', 'vec2 roomBy', 'uDialsAt + vViewPosition']) expect(s.fragmentShader).toContain(word);
  const bytes = grainBytes();
  for (let k = 0; k < 4; k++) {
    let sum = 0;
    for (let i = k; i < bytes.length; i += 4) sum += bytes[i]!;
    expect(sum / (bytes.length / 4) / 255, `part ${k}`).toBeGreaterThan(0.4);
    expect(sum / (bytes.length / 4) / 255, `part ${k}`).toBeLessThan(0.7);
  }
});

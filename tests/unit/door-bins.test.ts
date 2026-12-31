// The bins beside the front doors: from a fitting of the wall to things a car knocks over.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { TileCollision } from '../../src/core/types';
import { Car } from '../../src/player/car';
import { Knocks, type Pose } from '../../src/player/knock';
import { FIXED_DT, Physics, initPhysics } from '../../src/player/physics';
import type { CarCatalogue, StreetCatalogue } from '../../src/world/dressing/catalogue';
import { closed, DoorBins, kindOfLid } from '../../src/world/dressing/door-bins';
import { collisionOf } from '../../src/world/dressing/plan';
import { worldDir } from './helpers';

beforeAll(initPhysics);

const kit = JSON.parse(readFileSync('public/models/street/street.json', 'utf8')) as StreetCatalogue;
const LID = { rest: [0.24, 0.25, 0.26], paper: [0.12, 0.26, 0.52], yellow: [0.85, 0.7, 0.1], bio: [0.36, 0.23, 0.14] } as const;

/** As the houses make it: each at the wall, turned by `yaw`, its lid in the second tint. */
function fitting(list: { x: number; y?: number; z: number; yaw: number; lid: readonly [number, number, number]; hidden?: boolean }[]): THREE.InstancedMesh {
  const g = new THREE.BufferGeometry();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), list.length);
  const tint = new Float32Array(list.length * 4);
  list.forEach((b, i) => {
    mesh.setMatrixAt(i, b.hidden ? new THREE.Matrix4().makeScale(0, 0, 0) : new THREE.Matrix4().makeRotationY(b.yaw).setPosition(b.x, b.y ?? 0, b.z));
    const c = new THREE.Color().setRGB(...b.lid, THREE.SRGBColorSpace);
    tint.set([c.r, c.g, c.b, 1], i * 4);
  });
  g.setAttribute('iTint2', new THREE.InstancedBufferAttribute(tint, 4));
  return mesh;
}

const doorBins = (meshes: THREE.InstancedMesh[], others?: Parameters<DoorBins['stand']>[2]): ReturnType<DoorBins['of']> => {
  const bins = new DoorBins();
  bins.stand('t', meshes, others);
  return bins.of('t');
};

describe('bins at the doors', () => {
  it('stand out from the wall with their backs to it, of the kind their lid shows', () => {
    const [a, b] = doorBins([fitting([{ x: 10, y: 3, z: 20, yaw: 0, lid: LID.paper }, { x: 30, z: 20, yaw: Math.PI / 2, lid: LID.bio }])]);
    expect(a).toMatchObject({ model: 'wheelie-paper', x: 10, y: 3 });
    expect(a!.z).toBeCloseTo(20.41, 2);
    expect(b).toMatchObject({ model: 'wheelie-bio' });
    expect(b!.x).toBeCloseTo(30.41, 2);
    // the front of a model of the kit is −z
    for (const [o, x, z] of [[a!, 0, 1], [b!, 1, 0]] as const) {
      const front = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.rotation);
      expect(front.x).toBeCloseTo(x, 5);
      expect(front.z).toBeCloseTo(z, 5);
    }
    for (const [kind, c] of Object.entries(LID)) expect(kindOfLid(new THREE.Color().setRGB(...(c as [number, number, number]), THREE.SRGBColorSpace))).toBe(kind);
  });

  it('are left out where a pass has hidden them, or where the kit has put one', () => {
    const mesh = fitting([{ x: 0, z: 0, yaw: 0, lid: LID.rest, hidden: true }, { x: 5, z: 0, yaw: 0, lid: LID.rest }, { x: 9, z: 0, yaw: 0, lid: LID.rest }]);
    expect(doorBins([mesh], [{ model: 'wheelie-bio', x: 5.42, z: 0.41 }, { model: 'bench-wood', x: 9, z: 0.4 }]).map((o) => o.x)).toEqual([9]);
  });

  it('stay away with body and picture when one was taken away for good', () => {
    const bins = new DoorBins();
    bins.stand('t', [fitting([{ x: 5, z: 0, yaw: 0, lid: LID.rest }])]);
    const { id } = bins.of('t')[0]!;
    const again = fitting([{ x: 5, z: 0, yaw: 0, lid: LID.rest }, { x: 9, z: 0, yaw: 0, lid: LID.rest }]);
    bins.stand('t', [again], [], new Set([id]));
    expect(bins.of('t').map((o) => o.x)).toEqual([9]);
    expect(again.instanceMatrix.array[0]).toBe(0);
    expect(again.instanceMatrix.array[16]).toBe(1);
  });

  it('are closed all round when the plain shape is drawn', () => {
    // a body and a lid as the kit has them: front, left, right, and the lid's top
    const [at, nor, kind, index]: number[][] = [[], [], [], []];
    const quad = (c: number[][], n: number[], k: number): void => {
      const i = kind!.length;
      for (const p of c) at!.push(...p), nor!.push(...n), kind!.push(k);
      index!.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    for (const [w, y0, y1, z0, z1, k] of [[0.25, 0.05, 0.95, 0.12, 0.66, 0], [0.29, 0.95, 1.05, 0.08, 0.74, 2]] as const) {
      quad([[-w, y0, z1], [w, y0, z1], [w, y1, z1], [-w, y1, z1]], [0, 0, 1], k);
      quad([[-w, y0, z0], [-w, y0, z1], [-w, y1, z1], [-w, y1, z0]], [-1, 0, 0], k);
      quad([[w, y0, z1], [w, y0, z0], [w, y1, z0], [w, y1, z1]], [1, 0, 0], k);
      if (k) quad([[-w, y1, z1], [w, y1, z1], [w, y1, z0], [-w, y1, z0]], [0, 1, 0], k);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, v, n] of [['position', at, 3], ['normal', nor, 3], ['_kind', kind, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v!, n));
    g.setIndex(index!);
    const whole = closed(g);
    // each face looks the way its corners run, and the lid is shut on all six sides
    const [P, N, I] = [whole.getAttribute('position'), whole.getAttribute('normal'), whole.index!];
    const sum = [new THREE.Vector3(), new THREE.Vector3()];
    const [a, b, c, n] = [0, 0, 0, 0].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    for (let i = 0; i < I.count; i += 3) {
      const face = [0, 1, 2].map((q) => I.getX(i + q));
      [a, b, c].forEach((v, q) => v.fromBufferAttribute(P, face[q]!));
      const area = b.clone().sub(a).cross(c.clone().sub(a));
      expect(area.dot(n.fromBufferAttribute(N, face[0]!))).toBeGreaterThan(0);
      sum[whole.getAttribute('_kind').getX(face[0]!) ? 1 : 0]!.add(area);
    }
    expect(sum[1]!.length()).toBeLessThan(1e-6);
    expect(Math.hypot(sum[0]!.x, sum[0]!.z)).toBeLessThan(1e-6); // the body is open only where the lid lies on it
  });

  it('stay where they are in the picture until they fall, and then lie there', () => {
    const mesh = fitting([{ x: 10, y: 3, z: 20, yaw: 0.7, lid: LID.paper }, { x: 30, z: 20, yaw: 2, lid: LID.bio }]);
    const before = [...mesh.instanceMatrix.array];
    const bins = new DoorBins();
    bins.stand('t', [mesh]);
    expect([...mesh.instanceMatrix.array]).toEqual(before);
    // the pose in which the body starts puts it where the houses drew it
    const [a] = bins.of('t');
    const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a!.rotation);
    expect(bins.move(a!.id, a!, upright)).toBe(true);
    mesh.instanceMatrix.array.forEach((v, i) => expect(v).toBeCloseTo(before[i]!, 4));
    bins.move(a!.id, { x: 11, y: 3.3, z: 22 }, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    expect(Math.abs(new THREE.Vector3(0, 1, 0).transformDirection(m).y)).toBeLessThan(1e-6);
    expect([...mesh.instanceMatrix.array].slice(16)).toEqual(before.slice(16)); // the other one stands
    bins.drop('t');
    expect(bins.move(a!.id, a!, upright)).toBe(false);
    expect(bins.of('t')).toEqual([]);
  });

  it('fall when a car comes, and hold it at walking pace', () => {
    const drive = (v: number): { up: number; way: number; car: number } => {
      const objects = collisionOf({ objects: doorBins([fitting([{ x: 0.2, z: 94, yaw: 0, lid: LID.yellow }])]), cars: [] }, kit, { models: {} } as unknown as CarCatalogue);
      expect(objects).toMatchObject([{ light: true, knock: 'loose' }]);
      const tile: TileCollision = { id: 't', x0: -250, z0: -250, size: 500, samples: 251, heights: new Float32Array(251 * 251), buildingVertices: null, buildingIndices: null, objects };
      const physics = new Physics();
      physics.addTile(tile);
      let pose: Pose | null = null;
      physics.onStep = new Knocks(physics, (_, p) => (pose = { position: { ...p.position }, rotation: { ...p.rotation } }));
      const car = new Car(physics, () => 0, 0, 100, 0);
      const run = (seconds: number, each?: () => void): void => {
        for (let i = 0; i < seconds / FIXED_DT; i++) {
          each?.();
          car.fixedUpdate({ throttle: 0, steer: 0, handbrake: false }, FIXED_DT);
          physics.step();
          car.afterStep(FIXED_DT);
        }
      };
      run(1);
      run(Math.min(3, 9 / v), () => car.body.setLinvel({ x: 0, y: car.body.linvel().y, z: -v }, true));
      run(4);
      const p = pose as Pose | null;
      return { up: p ? 1 - 2 * (p.rotation.x ** 2 + p.rotation.z ** 2) : 1, way: p ? Math.hypot(p.position.x - 0.2, p.position.z - 94.41) : 0, car: car.body.translation().z };
    };
    expect(drive(1)).toMatchObject({ up: 1, way: 0 });
    expect(drive(8).way).toBeGreaterThan(1);
  });

  const dir = join(worldDir(), 'houses');
  it.skipIf(!existsSync(join(dir, '0_-2', 'instances.bin')))('become things one by one in the real tiles', () => {
    for (const id of ['0_-1', '0_-2', '1_-1', '1_-2']) {
      const index = JSON.parse(readFileSync(join(dir, id, 'index.json'), 'utf8')) as { recordBytes: number; chunks: Record<string, { parts: [string, number, number][] }> };
      const file = readFileSync(join(dir, id, 'instances.bin'));
      const list: Parameters<typeof fitting>[0] = [];
      for (const c of Object.values(index.chunks)) for (const [part, from, n] of c.parts) {
        if (part !== 'bin') continue;
        for (let i = from; i < from + n; i++) {
          const o = i * index.recordBytes;
          list.push({ x: file.readFloatLE(o), y: file.readFloatLE(o + 4), z: file.readFloatLE(o + 8), yaw: file.readInt16LE(o + 12) / 1e4, lid: [file[o + 28]! / 255, file[o + 29]! / 255, file[o + 30]! / 255] });
        }
      }
      const made = doorBins([fitting(list)]);
      expect(made.length).toBeGreaterThan(list.length * 0.95);
      expect(new Set(made.map((o) => o.id)).size).toBe(made.length);
      expect(new Set(made.map((o) => o.model)).size).toBe(4);
    }
  });
});

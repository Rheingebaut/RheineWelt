// Bicycles at racks: which one is near, that only the one taken goes, for good, and where it stands once it is out of the rack.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { pulledOut } from '../../src/game/street/door';
import { MOST_CARS, MOST_RACK, RACK, surplus } from '../../src/player/fleet';
import { ParkedCars } from '../../src/player/parked';
import { Dressing } from '../../src/world/dressing';
import { insideRing } from '../../src/world/lines';
import { setSwitch } from '../../src/core/switches';
import { Riverside, Stretch } from '../../src/world/riverside';
import { banks } from '../../src/world/riverside/bank';
import { buildThings } from '../../src/world/riverside/details';
import { items, rack } from '../../src/world/riverside/plan';
import { Shape } from '../../src/world/riverside/shape';
import { furniture } from '../../src/world/riverside/solids';
import { things } from '../../src/world/riverside/square';
import { buildItems } from '../../src/world/riverside/terrace';
import { SquareBikes } from '../../src/world/square-bikes';

const bike = (id: string, x: number, model = 'bicycle-city') => ({ id, model, x, y: 5, z: 0, rotation: 0.3, invented: true });

function setUp(others: SquareBikes | null = null) {
  const dressing = Object.create(Dressing.prototype) as Dressing;
  const show = vi.fn();
  Object.assign(dressing, { plan: { cars: [], objects: [bike('a', 0), bike('b', 1), bike('stand', 0.5, 'bike-stand'), bike('c', 9)] }, gone: new Set(), bicycles: new WeakMap(), show });
  const solid = new Set(['a', 'b', 'c', 'stand']);
  const lying = { position: { x: 11, y: 5, z: 1 }, rotation: { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 } };
  const set = vi.fn();
  const parked = new ParkedCars({
    dressing: () => dressing,
    physics: { object: (id: string) => (solid.has(id) ? {} : undefined), removeObject: (id: string) => solid.delete(id) } as never,
    knocks: () => ({ pose: (id: string) => (id === 'c' ? lying : null), forget: () => {} }) as never,
    save: { set } as never,
    others,
  });
  return { parked, dressing, show, solid, set };
}

describe('bicycles at racks', () => {
  it('the nearest first, no stands, none that is far off', () => {
    const { parked } = setUp();
    expect(parked.bikes(0.8, 0, 1.9).map((b) => b.id)).toEqual(['b', 'a']);
    expect(parked.near(0, 0, 5), 'they are no parked cars').toEqual([]);
  });
  it('the one taken is out of picture and physics and in the save; the others stay', () => {
    const { parked, show, solid, set } = setUp();
    expect(parked.takeBike('b')).toEqual({ kind: 'bicycle', x: 1, y: 5, z: 0, heading: 0.3 });
    expect(show.mock.calls).toEqual([['b', false]]);
    expect([...solid]).toEqual(['a', 'c', 'stand']);
    expect(set).toHaveBeenCalledWith('parked', { gone: ['b'] });
    expect(parked.bikes(0.8, 0, 1.9).map((b) => b.id)).toEqual(['a']);
    expect(parked.takeBike('b')).toBeNull();
  });
  it('one that was knocked over is found where it lies', () => {
    const { parked, solid } = setUp();
    solid.delete('c');
    expect(parked.bikes(11, 1, 1.9).map((b) => [b.id, b.x])).toEqual([['c', 11]]);
  });
});

describe('out of the rack', () => {
  const b = { x: 0, z: 0, heading: 0 }; // it looks north, −z
  it('stays where it is if there is room, else goes to his side of the rack, else beside him', () => {
    const spot = (free: (x: number, z: number) => boolean) => pulledOut(b, (x, z, heading) => (free(x, z) ? [x, z, heading] : null), { x: 1, z: 1.2 });
    expect(spot(() => true)).toEqual([0, 0, 0].map((v) => expect.closeTo(v)));
    expect(spot((_, z) => Math.abs(z) > 1.5)).toEqual([expect.closeTo(0), 1.6, Math.PI]); // the rack behind it
    expect(spot((x) => x === 1)).toEqual([1, 1.2, 0]);
    expect(spot(() => false)).toBeNull();
  });
});

it('on the castle square one bicycle goes and nothing beside it, and it can be ridden from where it stood', () => {
  const swept: number[][] = [];
  const court = { near: [{}] as unknown[], area: { inside: () => true, heightAt: () => 36 } };
  const square = new SquareBikes({ bikesHere: () => [], takeBike: () => false, courts: [court], keepOff: (_who, rings) => void swept.splice(0, 99, ...rings!.map((r) => [...r])) });
  const { parked, set } = setUp(square);
  const own = things.filter((t) => t[0] === 'bicycle');
  const [, x, z] = own[0]!;
  const [first] = parked.bikes(x + 0.3, z, 1.9);
  expect(first).toMatchObject({ x, z });
  expect(parked.takeBike(first!.id)).toMatchObject({ kind: 'bicycle', x, y: 36, z });
  expect(set).toHaveBeenCalledWith('parked', { gone: [first!.id] });
  const gone = things.filter((t) => swept.some((r) => insideRing(t[1], t[2], r)));
  expect(gone).toEqual([own[0]]);
  expect(parked.bikes(x, z, 1.9).map((b) => b.id)).not.toContain(first!.id);
  court.near = [];
  expect(parked.bikes(own[1]![1], own[1]![2], 1), 'not drawn, not there').toEqual([]);
});

it('bicycles from racks push none of his cars out, only each other', () => {
  const cars = Array.from({ length: MOST_CARS - 1 }, (_, i) => ({ id: `car${i}` }));
  const bikes = Array.from({ length: MOST_RACK }, (_, i) => ({ id: `${RACK}${i}` }));
  expect(surplus([...bikes, ...cars], 'car0')).toBeNull();
  expect(surplus([...cars, ...bikes, { id: `${RACK}new` }], 'car0')).toBe(`${RACK}0`);
  expect(surplus([...bikes, ...cars, { id: 'new' }], 'car0')).toBe('car1');
  expect(surplus([{ id: 'boat', guest: true }, ...cars], 'car0')).toBeNull();
});

it('from a rack on the river bank one bicycle goes, its bar and the others stay', () => {
  setSwitch('riverside', true);
  const bank = banks().find((b) => items(b).items.some((i) => i.kind === 'cycles'))!;
  const plain = new THREE.MeshBasicMaterial();
  const s = new Stretch(bank, { body: plain, light: plain, halo: (m: THREE.Material) => m } as never, { addObstacles: vi.fn() } as never);
  const river = Object.assign(Object.create(Riverside.prototype) as object, { stretches: [s], courts: [], docks: [], fronts: [], floats: { id: 'marina', wall: [], near: [] } }) as unknown as Riverside;
  const { parked, set } = setUp(new SquareBikes(river));
  expect(river.bikesHere(), 'not drawn, not there').toEqual([]);
  bank.before = { x0: -7500, z0: -9500, size: 2000, samples: 3, heights: new Float32Array(9).fill(33) } as never;
  const p = bank.at(bank.length / 2, 0);
  for (let i = 0; i < 2; i++) s.update({ x: p.x, z: p.z }, true, false, true);
  const drawn = (): number => river.state()[0]!.triangles;
  const before = river.bikesHere();
  const [triangles, solids] = [drawn(), furniture(bank, s.set.items, true).length];
  expect(new Set(before.map((b) => b.id)).size).toBe(before.length);
  const one = before[0]!;
  expect(parked.bikes(one.x, one.z, 0.3)[0]).toMatchObject({ id: one.id });
  expect(parked.takeBike(one.id)).toMatchObject({ kind: 'bicycle', x: one.x, z: one.z, heading: one.heading });
  expect(set).toHaveBeenCalledWith('parked', { gone: [one.id] });
  expect(river.bikesHere()).toEqual(before.slice(1));
  expect(drawn()).toBeLessThan(triangles);
  expect(furniture(bank, s.set.items, true)).toHaveLength(solids - 1);
  expect(river.takeBike(one.id), 'only once').toBe(false);
  // where it is listed, there it was drawn: the wheels' axles lie along its heading
  const m = new Shape();
  const rackOf = items(bank).items.find((i) => i.kind === 'cycles')!;
  bank.taken.clear();
  buildItems(m, bank, [rackOf], { halos: [] }, (v) => v);
  const v = m.geometry().getAttribute('position');
  for (const { bike } of rack(bank, rackOf)) if (bike) {
    let front = 0; // the handlebar is the only thing over a metre high, and it is in front
    for (let i = 0; i < v.count; i++) if (v.getY(i) > bike.y + 1.03 && Math.hypot(v.getX(i) - bike.x, v.getZ(i) - bike.z) < 0.4) front = Math.max(front, -(v.getX(i) - bike.x) * Math.sin(bike.heading) - (v.getZ(i) - bike.z) * Math.cos(bike.heading));
    expect(front, bike.id).toBeGreaterThan(0.15);
  }
});

it('on the square the others keep their colours when one is taken', () => {
  const own = things.filter((t) => t[0] === 'bicycle').slice(0, 3);
  const colours = (list: typeof own): number[] => {
    const m = new Shape();
    buildThings(m, list, () => 36, (v) => v, [], things);
    return [...m.geometry().getAttribute('color').array];
  };
  expect(colours(own.slice(1))).toEqual(colours(own).slice(colours(own.slice(0, 1)).length));
});

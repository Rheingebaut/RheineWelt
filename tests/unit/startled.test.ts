// Birds in the bushes: what counts as a bush, who frightens them, that they come back, how they fly up, circle, land and leave.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { KeepOut } from '../../src/core/types';
import { Foliage } from '../../src/player/foliage';
import { StartledBirds } from '../../src/world/startled';
import { KINDS, STARTLE, Startle, isBush, placesIn, toLeaves, type BirdSort, type Threat } from '../../src/world/startled/rules';
import { Flock, type Around, type Comes } from '../../src/vendor/ruhrside/birds/flock';

const shrub = (x: number, z: number): KeepOut => ({ shape: 'cylinder', x, z, y0: 0.1, y1: 1.6, radius: 0.9, trunk: 0.2, foot: 0 });
const tree: KeepOut = { shape: 'cylinder', x: 0, z: 0, y0: 3, y1: 12, radius: 4, trunk: 0.5, foot: 0 };
const hedge: KeepOut = { shape: 'box', x: 0, z: 0, y0: 0, y1: 1.8, hx: 1, hz: 0.4, rotation: Math.PI / 2 };
const walker = (x: number, z: number, speed = 4): Threat => ({ x, y: 0, z, speed, car: false });
/** Bushes far apart, each in a square of its own. */
const many = Array.from({ length: 300 }, (_, i) => shrub((i % 20) * 30, Math.floor(i / 20) * 30));

describe('birds in the bushes', () => {
  it('shrubs and hedges are bushes, trees are not', () => {
    expect(isBush(shrub(0, 0))).toBe(true);
    expect(isBush(hedge)).toBe(true);
    expect(isBush(tree)).toBe(false);
    expect(isBush({ ...shrub(0, 0), x: NaN })).toBe(false);
  });

  it('measures to the outside of the leaves, also of a turned hedge', () => {
    expect(toLeaves(shrub(0, 0), 2.9, 0)).toBeCloseTo(2);
    expect(toLeaves(shrub(0, 0), 0.5, 0)).toBe(0);
    expect(toLeaves(hedge, 1.4, 0)).toBeCloseTo(1); // along z now: 0.4 wide in x
    expect(toLeaves(hedge, 0, 1.5)).toBeCloseTo(0.5);
  });

  const share = (t: (b: KeepOut) => Threat): number => many.filter((b) => new Startle().frightens(t(b), [b])).length / many.length;
  it('through the bush most fly up, beside it fewer, and nobody at rest or a storey higher frightens them', () => {
    expect(share((b) => walker(b.x, b.z))).toBeGreaterThan(0.7);
    expect(share((b) => walker(b.x + 1.5, b.z))).toBeGreaterThan(0.33);
    expect(share((b) => walker(b.x + 1.5, b.z))).toBeLessThan(0.57);
    expect(share((b) => walker(b.x, b.z, 0))).toBe(0);
    expect(share((b) => walker(b.x, b.z, NaN))).toBe(0);
    expect(share((b) => ({ ...walker(b.x, b.z), y: 6 }))).toBe(0);
    expect(share((b) => walker(b.x + 4, b.z))).toBe(0);
    expect(share((b) => ({ ...walker(b.x + 4, b.z, 14), car: true }))).toBeGreaterThan(0.33);
  });

  it('a pause between two flocks, and the same bush stays empty until they are back', () => {
    const b = many.find((k) => new Startle().frightens(walker(k.x, k.z), [k]))!;
    const other = many.find((k) => k !== b && new Startle().frightens(walker(k.x, k.z), [k]))!;
    const s = new Startle();
    expect(s.frightens(walker(b.x, b.z), [b])).not.toBeNull();
    expect(s.frightens(walker(other.x, other.z), [other])).toBeNull();
    s.step(STARTLE.gap + 0.1);
    expect(s.frightens(walker(b.x, b.z), [b])).toBeNull();
    expect(s.frightens(walker(other.x, other.z), [other])).not.toBeNull();
    s.step(STARTLE.back);
    expect(s.frightens(walker(b.x, b.z), [b])).not.toBeNull();
  });

  const DT = 1 / 60;
  const open: Around = { free: () => 26, stand: () => 0 };
  const flockOf = (sort: BirdSort, count: number, around = open): Flock => new Flock(KINDS[sort], 0, 0, 0, 6, placesIn({ sort, count, bush: shrub(0, 0) }), { x: 1.5, z: 0 }, around);
  const run = (f: Flock, seconds: number, comes: Comes[] = [], each = (): void => {}): void => {
    for (let t = 0; t < seconds; t += DT) {
      f.update(DT, comes);
      each();
    }
  };
  const until = (f: Flock, mode: string, most: number): number => {
    let t = 0;
    for (; f.mode !== mode && t < most; t += DT) f.update(DT, []);
    return t;
  };

  it('they leave one after the other, away from the one who came and not into a wall', () => {
    const f = flockOf('sparrow', 8);
    const left = new Set<number>();
    run(f, 1.3, [], () => left.add(f.birds.filter((b) => !b.hidden).length));
    expect(left.size).toBeGreaterThan(3);
    expect(f.birds.every((b) => !b.hidden && b.y > 1.5)).toBe(true);
    expect(f.birds.reduce((x, b) => x + b.x, 0) / 8).toBeLessThan(-1);
    // the wall is on that side, so it flies along it: heading -90° is -x
    const aside = flockOf('pigeon', 1, { ...open, free: (_, h) => (Math.sin(h) < -0.3 ? 1 : 26) });
    run(aside, 1.5);
    expect(Math.abs(aside.birds[0]!.z)).toBeGreaterThan(Math.abs(aside.birds[0]!.x));
  });

  it('they circle near the bush over the roofs, land on the ground beside it, peck there and leave at last', () => {
    for (const sort of ['sparrow', 'blackbird', 'pigeon'] as const) {
      const f = flockOf(sort, 5);
      run(f, 4);
      run(f, 2, [], () => expect(f.birds.every((b) => b.y > 5 && Math.hypot(b.x, b.z) < 45), sort).toBe(true));
      expect(until(f, 'down', 45), sort).toBeLessThan(44);
      expect(f.birds.every((b) => b.state === 'sit' && b.y === 0 && Math.hypot(b.x, b.z) > 1), sort).toBe(true);
      let pecks = 0;
      run(f, 8, [], () => (pecks = Math.max(pecks, ...f.birds.map((b) => b.peck))));
      expect(pecks, sort).toBeGreaterThan(0.5);
      expect(f.birds.every((b) => b.spread < 0.01), sort).toBe(true);
      run(f, 90);
      expect(f.gone, sort).toBe(true);
    }
  });

  it('on the ground somebody who comes near frightens them again; without ground they do not land', () => {
    const f = flockOf('pigeon', 3);
    until(f, 'down', 45);
    f.update(DT, [{ x: 40, y: 0, z: 0, speed: 4, car: false }]);
    expect(f.mode).toBe('down');
    expect(f.update(DT, [{ x: f.birds[0]!.x + 0.8, y: 0, z: f.birds[0]!.z, speed: 2, car: false }])).toBe(true);
    expect(f.mode).toBe('up');
    const none = flockOf('pigeon', 3, { ...open, stand: () => null });
    expect(until(none, 'leave', 20)).toBeLessThan(15);
    run(none, 25);
    expect(none.gone).toBe(true);
  });

  it('drawn in one call with valid numbers, and nothing is drawn when they are gone', () => {
    const scene = new THREE.Scene();
    const leaves = new Foliage();
    leaves.add('a', many);
    const b = many.find((k) => new Startle().frightens(walker(k.x, k.z), [k]))!;
    const heard: string[] = [];
    let me = walker(b.x, b.z);
    const birds = new StartledBirds({ scene, leaves: (x, z, r) => leaves.near(x, z, r), me: () => me, cars: () => [], wall: () => null, ground: () => 0, roof: () => null, dark: () => false, prepare: () => true, sound: (id) => heard.push(id) });
    const mesh = scene.getObjectByName('startled birds') as THREE.InstancedMesh;
    expect(mesh.visible).toBe(false);
    for (let i = 0; i < 90; i++) birds.update(1 / 60);
    expect(birds.state().flying).toBeGreaterThan(0);
    expect(mesh.count).toBe(birds.state().flying);
    expect([...mesh.instanceMatrix.array].every(Number.isFinite)).toBe(true);
    expect(heard).toEqual(['pigeons_take_off']);
    me = walker(b.x + 40, b.z, 0);
    for (let i = 0; i < 150 * 60; i++) birds.update(1 / 60);
    expect(birds.state()).toMatchObject({ flocks: 1, flying: 0 });
    expect(mesh.visible).toBe(false);
  });
});

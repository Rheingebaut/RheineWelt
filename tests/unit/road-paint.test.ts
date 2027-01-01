import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { RoadLine } from '../../src/core/types';
import { RoadPaint, type PaintData } from '../../src/world/road-paint';
import type { Stand } from '../../src/world/stops';

const tile = { x0: 0, z0: 0, size: 500 };
/** A level rectangle on the ground. */
const sheet = (kind: string, x0: number, z0: number, x1: number, z1: number, y = 40) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1], 3));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  return { kind, geometry };
};
/** North along x = 100, 7 m wide: its left is west. */
const street = (more: Partial<RoadLine> = {}): RoadLine => ({ id: 'w1', class: 'secondary', width: 7, name: 'A', line: [100, 300, 100, 200], ...more }) as RoadLine;
const road = sheet('road_asphalt', 96.5, 200, 103.5, 300);
const data = (sides: string, stops: string[] = []): PaintData => ({ ways: { w1: sides }, stops });
const spots = (s: { kind: string; geometry: THREE.BufferGeometry } | undefined): THREE.Vector3[] => {
  const P = s?.geometry.getAttribute('position');
  return P ? Array.from({ length: P.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, i)) : [];
};
const of = (all: Awaited<ReturnType<RoadPaint['lay']>>, kind: string) => all.find((s) => s.kind === kind);
/** The stop at the west kerb where buses go south. */
const stand = { id: 'n1', line: [[96.5, 240], [96.5, 253]], out: [[-1, 0], [-1, 0]], deep: [2, 2], door: 1, bank: false } as Stand;

describe('cycle lanes', () => {
  it('a lane lies at the kerb on its side, just above the road, with bicycles in it', async () => {
    const all = await new RoadPaint([street()], data('e-'), tile).lay([road], []);
    for (const p of spots(of(all, 'mark_area'))) {
      expect(Math.abs(p.x - 98)).toBeLessThan(0.35);
      expect(p.y).toBeCloseTo(40.005, 4);
    }
    const bikes = spots(of(all, 'mark_bicycle'));
    expect(bikes.length).toBeGreaterThan(0);
    for (const p of bikes) expect(p.x > 96.5 && p.x < 98).toBe(true);
  });

  it('the bicycle stands upright for who rides there: south on the west side', async () => {
    const g = of(await new RoadPaint([street()], data('e-'), tile).lay([road], []), 'mark_bicycle')!.geometry;
    const [P, U] = [g.getAttribute('position'), g.getAttribute('uv')];
    expect(Math.sign(P.getZ(2) - P.getZ(0))).toBe(1); // ahead is south
    expect(U.getY(2)).toBeGreaterThan(U.getY(0));
    expect(P.getX(0)).toBeGreaterThan(P.getX(1)); // its left hand is east
  });

  it('the lane ends where the bus stands', async () => {
    const all = spots(of(await new RoadPaint([street()], data('e-'), tile).lay([road], [{ ...stand, line: Array.from({ length: 14 }, (_, i) => [96.5, 240 + i] as [number, number]), out: Array.from({ length: 14 }, () => [-1, 0] as [number, number]) }]), 'mark_area'));
    expect(all.some((p) => p.z > 242 && p.z < 251)).toBe(false);
    expect(all.some((p) => p.z < 235) && all.some((p) => p.z > 258)).toBe(true);
  });

  it('it is broken across the mouth of a side street on its own side only', async () => {
    const side = (x: number) => ({ id: 'w2', class: 'residential', width: 6, name: 'B', line: [100, 250, x, 250] }) as RoadLine;
    const long = (all: Awaited<ReturnType<RoadPaint['lay']>>): number => of(all, 'mark_area')!.geometry.index!.count;
    const [free, east, west] = await Promise.all([[], [side(140)], [side(60)]].map((more) => new RoadPaint([street(), ...more], data('e-'), tile).lay([road], [])));
    expect(long(east!)).toBe(long(free!));
    expect(long(west!)).not.toBe(long(free!));
  });

  it('goes on without a step where the next street is built a little wider, however that one is drawn', async () => {
    const here = street({ line: [100, 300, 100, 250] });
    const wider = [road, sheet('road_asphalt', 96.1, 200, 96.5, 250)];
    for (const [line, sides] of [[[100, 250, 100, 200], 'e-'], [[100, 200, 100, 250], '-e']] as const) {
      const all = spots(of(await new RoadPaint([here, street({ id: 'w2', line: [...line] })], { ways: { w1: 'e-', w2: sides }, stops: [] }, tile).lay(wider, []), 'mark_area'));
      const middle = (from: number, to: number): number => {
        const some = all.filter((p) => p.z > from && p.z < to);
        return some.reduce((sum, p) => sum + p.x / some.length, 0);
      };
      expect(middle(270, 290) - middle(210, 230)).toBeGreaterThan(0.3); // each by its own edge
      expect(Math.abs(middle(250.05, 251.05) - middle(248.95, 249.95))).toBeLessThan(0.08);
    }
  });

  it('a street too narrow for it gets none', async () => {
    expect(await new RoadPaint([street({ width: 5 })], data('e-'), tile).lay([sheet('road_asphalt', 97.5, 200, 102.5, 300)], [])).toEqual([]);
  });
});

describe('the middle line', () => {
  const middle = () => sheet('mark_line', 99.94, 240, 100.06, 243).geometry;
  const xs = (g: THREE.BufferGeometry): number[] => Array.from({ length: 4 }, (_, i) => g.getAttribute('position').getX(i));
  it('goes away from a lane on one side, and never so far that oncoming cars drive over it', async () => {
    const g = middle();
    await new RoadPaint([street()], data('e-'), tile).clear(g);
    expect(Math.min(...xs(g))).toBeCloseTo(100.54, 2);
    expect(Math.max(...xs(g))).toBeLessThan(100 + 1.75 - 0.9);
  });
  it('stays between two lanes, and goes where both are advisory and little is left', async () => {
    const [a, b] = [middle(), middle()];
    await new RoadPaint([street({ width: 10 })], data('ee'), tile).clear(a);
    expect(Math.min(...xs(a))).toBeCloseTo(99.94, 2);
    await new RoadPaint([street()], data('aa'), tile).clear(b);
    expect(b.index!.count).toBe(0);
  });
});

describe('bus stops', () => {
  it('only a listed stop has a marking, at the front of the bus', async () => {
    const none = { ways: {}, stops: [] as string[] };
    expect(await new RoadPaint([], none, tile).lay([road], [stand])).toEqual([]);
    const all = spots(of(await new RoadPaint([], { ...none, stops: ['n1'] }, tile).lay([road], [stand]), 'mark_area'));
    expect(all.length).toBeGreaterThan(0);
    for (const p of all) expect(p.x > 96.7 && p.x < 99 && p.z > 250 && p.z < 253.2).toBe(true);
  });
});

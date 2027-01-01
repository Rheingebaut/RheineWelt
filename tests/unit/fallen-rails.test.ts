import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import data from '@region/content/fallen-rails.json';
import { liftRails, liftRoadside, riseAt } from '../../src/world/motorway/fallen-rails';
import type { RoadsideTile } from '../../src/world/motorway/roadside';

const rail = data.rails[0]!;
const [tile] = rail.tiles as [string];
/** A point of the list on Kaiser-Friedrich-Ring. */
const k = rail.line.findIndex((v, i) => i % 3 === 0 && Math.abs(v + 7917.88) < 0.5);
const [x, z, up] = rail.line.slice(k, k + 3) as [number, number, number];

describe('guard rails below their bridge', () => {
  it('rise evenly between two points and not beside the line', () => {
    const r = { at: '', tiles: [], line: [0, 0, 0, 4, 0, 8] };
    expect(riseAt(2, 0.1, r)).toBeCloseTo(4);
    expect(riseAt(2, 1, r)).toBe(0);
    expect(riseAt(-1, 0, r)).toBe(0);
  });
  it('a corner in the bend between two pieces rises like its neighbours', () => {
    const bend = { at: '', tiles: [], line: [0, 0, 8, 4, 0, 8, 8, 1, 8] };
    for (let x = 3.8; x < 4.3; x += 0.01) expect(riseAt(x, -0.3, bend)).toBeCloseTo(8);
  });
  it('the list begins and ends on the deck', () => {
    expect([rail.line[2], rail.line.at(-1)]).toEqual([0, 0]);
    expect(up).toBeGreaterThan(5);
  });
  it('solid, posts and beams go up by the same', () => {
    const t = { v: 1, faces: [], delin: [], signs: [], guard: [[1, 0, x, 35.91, z, 0, 1, x + 30, 36, z, 0, 1]], rail: [x, 35.9, z, 1] } as RoadsideTile;
    const l = liftRoadside(tile, t, true);
    expect(l.guard![0]).toEqual([1, 0, x, 35.91 + up, z, 0, 1, x + 30, 36, z, 0, 1]);
    expect(l.rail).toEqual([x, 35.9 + up, z, 1]);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([x, 36.5, z, x + 30, 36.5, z, x, 36, z + 3], 3));
    liftRails(tile, g, true);
    expect([0, 1, 2].map((v) => g.getAttribute('position').getY(v))[0]).toBeCloseTo(36.5 + up, 3);
    expect([1, 2].map((v) => g.getAttribute('position').getY(v))).toEqual([36.5, 36]);
  });
  it('other squares and the switch leave everything as it is', () => {
    const t = { v: 1, faces: [], delin: [], signs: [], rail: [x, 35.9, z, 1] } as RoadsideTile;
    expect(liftRoadside('0_0', t, true)).toBe(t);
    expect(liftRoadside(tile, t, false)).toBe(t);
  });
});

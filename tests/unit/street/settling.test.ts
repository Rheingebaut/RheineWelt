// A place looks for its ground only when that ground is there: asking earlier makes whole tiles in one picture.
import { describe, expect, it, vi } from 'vitest';
import { groundRound, offRoad, SEARCH, Settling } from '../../../src/game/street/settling';

const at = { x: 480, z: 100 };

describe('places that look for their ground', () => {
  it('do not search while a tile they may touch is missing, and search in the first step after it has come', () => {
    let east = false; // the road is 20 m from the border of the next tile
    const search = vi.fn(() => true);
    const s = new Settling((x) => x < 500 || east);
    s.add('garage', () => at, search);
    for (let i = 0; i < 600; i++) expect(s.update(1 / 60)).toBe(0);
    expect(search).not.toHaveBeenCalled();
    east = true;
    expect(s.update(1 / 60)).toBe(1);
    expect(s.update(1 / 60)).toBe(0);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('are settled at once where the ground is there from the start', () => {
    const search = vi.fn(() => true);
    const s = new Settling(() => true);
    s.add('garage', () => at, search);
    expect(search).toHaveBeenCalledTimes(1);
    expect(s.update(1)).toBe(0);
  });

  it('ask again every two seconds, not in every step, when there was no room or no road', () => {
    const search = vi.fn(() => false);
    const road = vi.fn(() => null);
    const s = new Settling(() => true);
    s.add('full', () => at, search);
    s.add('no road', road, () => true);
    for (let i = 0; i < 50; i++) s.update(0.1);
    expect(search.mock.calls.length).toBeLessThanOrEqual(4);
    expect(search.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(road.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it('are searched without waiting for somebody who is taken there, once', () => {
    const search = vi.fn(() => true);
    const s = new Settling(() => false);
    s.add('garage', () => at, search);
    expect(s.now('garage')).toBe(true);
    expect(s.now('garage')).toBe(false);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('count every tile round the point on the road', () => {
    const asked: number[][] = [];
    groundRound((x, z) => (asked.push([x, z]), true), { x: 0, z: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) expect(asked).toContainEqual([sx * SEARCH, sz * SEARCH]);
  });

  it('leave whoever is taken there off the carriageway, on the other side', () => {
    const north = { x: 100, z: 0, heading: 0, width: 7 }; // its right is east
    expect(offRoad(north, { x: 80, z: 0 })).toEqual({ x: 107, z: 0 });
    expect(offRoad(north, { x: 120, z: 0 }).x).toBe(93);
    const back = offRoad({ ...north, heading: Math.PI }, { x: 80, z: 0 });
    expect(back.x).toBeCloseTo(107);
  });
});

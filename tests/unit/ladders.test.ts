// The climb on a ladder (src/ladders/rules.ts): taking hold, up, over the edge, down, letting go.
import { describe, expect, it } from 'vitest';
import { Climb, CLIMB, lengthOf, nearest, pointAt, reachOf, topOf, type Ladder, type Surface } from '../../src/ladders/rules';

/** A quay 4 m over the water, the river towards +x. */
const wall: Ladder = { id: 'a', path: [{ x: 0.14, y: -4, z: 0 }, { x: 0.14, y: 4, z: 0 }], out: { x: 1, z: 0 }, stand: { x: -1.1, y: 4, z: 0 } };
const river: Surface = (x) => (x > 0 ? { y: 0, wet: true } : { y: 4, wet: false });
const swimmer = { x: 1, y: 0, z: 0.2 };

function run(climb: Climb, dir: number, seconds = 30) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    const step = climb.step({ dir, letGo: false }, 1 / 60);
    if (step.done) return step;
  }
  throw new Error('never done');
}

describe('quay ladder', () => {
  it('measures its run', () => {
    expect(lengthOf(wall)).toBeCloseTo(8);
    expect(pointAt(wall, 5).p.y).toBeCloseTo(1);
    expect(nearest(wall, swimmer)).toBeCloseTo(4);
    expect(pointAt(wall, topOf(wall)).p.y).toBeCloseTo(4 - CLIMB.over);
  });

  it('is offered to a swimmer beside it, and to whoever stands on top', () => {
    expect(reachOf(wall, swimmer, river)).toBe('up');
    expect(reachOf(wall, { x: 3, y: 0, z: 0 }, river)).toBeNull();
    expect(reachOf(wall, { x: 1, y: 0, z: 2 }, river)).toBeNull();
    expect(reachOf(wall, wall.stand, river)).toBe('down');
    expect(reachOf(wall, { x: -5, y: 4, z: 0 }, river)).toBeNull();
  });

  it('is not offered where the water stands at the edge', () => {
    const flood: Surface = () => ({ y: 5, wet: true });
    expect(reachOf(wall, { x: 1, y: 5, z: 0 }, flood)).toBeNull();
    expect(reachOf(wall, { x: -1.1, y: 4, z: 0 }, flood)).toBeNull();
  });

  it('takes a swimmer up and over the edge onto the deck', () => {
    const climb = new Climb(wall, swimmer, 'up', river);
    const end = run(climb, 1);
    expect(end.done).toBe('top');
    expect(end.feet).toEqual(wall.stand);
  });

  it('holds still without a key, and never leaves the run of the ladder', () => {
    const climb = new Climb(wall, swimmer, 'up', river);
    for (let i = 0; i < 60; i++) climb.step({ dir: 1, letGo: false }, 1 / 60);
    const at = climb.step({ dir: 0, letGo: false }, 1 / 60).feet;
    for (let i = 0; i < 60; i++) expect(climb.step({ dir: 0, letGo: false }, 1 / 60).feet).toEqual(at);
    expect(at.x).toBeCloseTo(0.14 + CLIMB.off);
    expect(climb.moving).toBe(false);
  });

  it('takes him down from the top into the water', () => {
    const climb = new Climb(wall, wall.stand, 'down', river);
    const end = run(climb, -1);
    expect(end.done).toBe('bottom');
    expect(end.feet.y).toBeLessThanOrEqual(-CLIMB.sink + 0.05);
    expect(end.feet.y).toBeGreaterThan(-CLIMB.sink - 0.1);
  });

  it('goes back up from half way down, and lets go when asked', () => {
    const climb = new Climb(wall, wall.stand, 'down', river);
    for (let i = 0; i < 180; i++) climb.step({ dir: -1, letGo: false }, 1 / 60);
    expect(climb.step({ dir: 0, letGo: true }, 1 / 60).done).toBe('drop');
    expect(run(climb, 1).done).toBe('top');
  });

  it('reaches down to the ground where there is no water', () => {
    const dry: Surface = (x) => (x > 0 ? { y: -2, wet: false } : { y: 4, wet: false });
    const end = run(new Climb(wall, wall.stand, 'down', dry), -1);
    expect(end.done).toBe('bottom');
    expect(end.feet.y).toBeCloseTo(-2, 0);
  });
});

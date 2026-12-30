// Which landmarks hold their detailed model, for whom, at what speed and picture quality.
import { describe, expect, it } from 'vitest';
import { LATER, MARGIN, markLeft, marksToLoad, toMark, type Mark, type Sight } from '../../src/world/tiles/near-marks';
import { isFast } from '../../src/world/tiles/level';

/** A building `half` metres to each side of x on the line z = 0, 20 m high, drawn in detail within 300 m. */
const house = (x: number, more: Partial<Mark> = {}, half = 10): Mark => ({
  entry: { anchor: [x, 0, 0], farDistance: 300 },
  boxes: [{ min: { x: x - half, y: 0, z: -half }, max: { x: x + half, y: 20, z: half } }],
  share: 1,
  detailed: false,
  ...more,
});
const from = (x: number, more: Partial<Sight> = {}): Sight => ({ who: [{ x, z: 0 }], y: 2, fast: false, ways: [], ...more });
/** A way along the line z = `z`. */
const way = (z: number, rolls = false): Sight['ways'][number] => ({ distance: (_x, pz) => Math.abs(pz - z), rolls });

describe('landmarks by sight', () => {
  it('measures to the walls of the building, not to its middle', () => {
    expect(toMark(house(1000, {}, 200), 0, 2, 0)).toBe(800);
    expect(toMark(house(0), 0, 2, 0)).toBe(0);
    const far = house(1000, {}, 200);
    expect(marksToLoad([far], from(1000 - 200 - 300 - MARGIN + 1))).toEqual([far]);
    expect(marksToLoad([far], from(1000 - 200 - 300 - MARGIN - 1))).toEqual([]);
  });

  it('takes the nearest part of a large site', () => {
    const site = house(1000);
    const wing = { ...site, boxes: [...site.boxes, house(400).boxes[0]!] };
    expect(marksToLoad([site, wing], from(0))).toEqual([wing]);
  });

  it('falls back to the anchor of one without parts', () => {
    expect(toMark(house(500, { boxes: [] }), 0, 2, 0)).toBe(500);
  });

  it('goes by the distance at the present quality', () => {
    const at = 10 + 300 * 0.5 + MARGIN + 50;
    expect(marksToLoad([house(at, { share: 1 })], from(0))).toHaveLength(1);
    expect(marksToLoad([house(at, { share: 0.5 })], from(0))).toHaveLength(0);
    expect(marksToLoad([house(at, { share: 0.35 })], from(0))).toHaveLength(0);
  });

  it('takes the nearest first, not the first of the list, and none that is there', () => {
    const [a, b, c, there] = [house(400), house(100), house(-200), house(20, { detailed: true })];
    expect(marksToLoad([a, b, c, there], from(0))).toEqual([b, c, a]);
  });

  it('keeps one until it is well behind the distance at which it came', () => {
    const edge = 10 + 300 + MARGIN;
    const there = house(0, { detailed: true });
    expect(markLeft(there, from(edge + 1))).toBe(false);
    expect(markLeft(there, from(edge + LATER - 1))).toBe(false);
    expect(markLeft(there, from(edge + LATER + 1))).toBe(true);
  });

  it('begins none at speed that is not drawn yet, and keeps what is there', () => {
    const fast = { fast: isFast(150 / 3.6, false) };
    const [soon, here] = [house(400), house(300)];
    expect(marksToLoad([soon, here], from(0, fast))).toEqual([here]);
    expect(marksToLoad([soon, here], from(0))).toEqual([here, soon]);
    expect(markLeft(house(400, { detailed: true }), from(0, fast))).toBe(false);
  });

  it('counts the height of somebody in the air', () => {
    expect(marksToLoad([house(0)], from(0, { y: 400 }))).toHaveLength(1);
    expect(marksToLoad([house(0)], from(0, { y: 600 }))).toHaveLength(0);
    expect(markLeft(house(0, { detailed: true }), from(0, { y: 700 }))).toBe(true);
  });

  it('counts the camera as well as the player', () => {
    expect(marksToLoad([house(0)], from(5000, { who: [{ x: 5000, z: 0 }, { x: 100, z: 0 }] }))).toHaveLength(1);
  });

  it('gives a race all along its way, at any speed, but a way too long to hold only while he is slow', () => {
    const [near, beside] = [house(100), house(5000)];
    expect(marksToLoad([beside, near], from(0, { ways: [way(200)] }))).toEqual([near, beside]);
    expect(marksToLoad([beside], from(0, { ways: [way(200)], fast: true }))).toEqual([beside]);
    expect(marksToLoad([beside], from(0, { ways: [way(200, true)], fast: true }))).toEqual([]);
    expect(marksToLoad([beside], from(0, { ways: [way(200, true)] }))).toEqual([beside]);
    expect(markLeft(house(5000, { detailed: true }), from(0, { ways: [way(200, true)], fast: true }))).toBe(false);
    expect(marksToLoad([beside], from(0, { ways: [way(900)] }))).toEqual([]);
  });
});

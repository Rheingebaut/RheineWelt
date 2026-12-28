import { describe, expect, it } from 'vitest';
import { createEvents } from '../../../src/core/events';
import { CAMERA, moved, photoName, photoSizes, turned, watchMoments, zoomed, type CameraPose } from '../../../src/photo/camera';

const flat = (): number => 0;
const me = { x: 0, y: 0, z: 0 };
const at = (p: Partial<CameraPose> = {}): CameraPose => ({ x: 0, y: 2, z: 5, heading: 0, pitch: 0, fov: 60, ...p });
const away = (p: CameraPose): number => Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
const none = { forward: 0, right: 0, up: 0 };

describe('the camera in the hand', () => {
  it('moves along the view and to its right', () => {
    const north = moved(at(), { ...none, forward: 1 }, 1, me, flat);
    expect([north.x, north.y, north.z]).toEqual([expect.closeTo(0), 2, expect.closeTo(5 - CAMERA.speed)]);
    expect(moved(at(), { ...none, right: 1 }, 1, me, flat).x).toBeCloseTo(CAMERA.speed);
    // looking west (a quarter to the left), "to the right" is north
    expect(moved(at({ heading: Math.PI / 2 }), { ...none, right: 1 }, 1, me, flat).z).toBeCloseTo(5 - CAMERA.speed);
    expect(moved(at({ pitch: 0.5 }), { ...none, forward: 1 }, 0.1, me, flat).y).toBeGreaterThan(2);
    // two keys at once are no faster
    const both = moved(at(), { forward: 1, right: 1, up: 0 }, 1, me, flat);
    expect(Math.hypot(both.x, both.z - 5)).toBeCloseTo(CAMERA.speed);
  });
  it('stays within its reach, in every direction', () => {
    for (const go of [{ ...none, forward: 1 }, { ...none, forward: -1 }, { ...none, right: 1 }, { ...none, up: 1 }, { forward: 1, right: -1, up: 1 }]) {
      let p = at();
      for (let i = 0; i < 2000; i++) p = moved(p, go, 0.02, me, flat);
      expect(away(p)).toBeLessThanOrEqual(CAMERA.reach + 0.01);
      expect(away(p)).toBeGreaterThan(CAMERA.reach - 0.5);
    }
  });
  it('comes back from a start that is too far away', () => {
    expect(away(moved(at({ z: 45 }), none, 0.02, me, flat))).toBeCloseTo(CAMERA.reach, 1);
  });
  it('does not go into the ground, and climbs a slope', () => {
    let p = at();
    for (let i = 0; i < 200; i++) p = moved(p, { ...none, up: -1 }, 0.02, me, flat);
    expect(p.y).toBeCloseTo(CAMERA.floor);
    const slope = (_x: number, z: number): number => (5 - z) * 0.4;
    for (let i = 0; i < 100; i++) {
      p = moved(p, { ...none, forward: 1 }, 0.02, me, slope);
      expect(p.y).toBeGreaterThanOrEqual(slope(0, p.z) + CAMERA.floor - 1e-9);
    }
    expect(p.z).toBeLessThan(0);
  });
  it('goes neither through a bridge nor out of the world', () => {
    // a deck 6 m up; as the world does, it counts from 2 m below it
    const deck = (_x: number, _z: number, from = Infinity): number => (from + 2 >= 6 ? 6 : 0);
    let below = at();
    for (let i = 0; i < 500; i++) below = moved(below, { ...none, up: 1 }, 0.02, me, deck);
    expect(below.y).toBeLessThan(6);
    let above = at({ y: 9 });
    for (let i = 0; i < 500; i++) above = moved(above, { ...none, up: -1 }, 0.02, me, deck);
    expect(above.y).toBeCloseTo(6 + CAMERA.floor);
    expect(moved(at(), { ...none, forward: 1 }, 1, me, () => null)).toEqual(at());
  });
  it('turns to the right and down, not over the top, and less with a long lens', () => {
    expect(turned(at(), 0.2, 0.1)).toMatchObject({ heading: -0.2, pitch: -0.1 });
    expect(turned(at(), 0, -9).pitch).toBe(1.5);
    expect(turned(at({ fov: 12 }), 0.2, 0).heading).toBeCloseTo(-0.04);
  });
  it('zooms between tele and wide', () => {
    expect(zoomed(at(), 1).fov).toBeLessThan(60);
    expect(zoomed(at(), 500).fov).toBe(CAMERA.tele);
    expect(zoomed(at(), -500).fov).toBe(CAMERA.wide);
  });
});

describe('the size of the photo', () => {
  it('is the window times two, within 3840 × 2160 and in the same shape, then the window itself', () => {
    expect(photoSizes(1280, 720)).toEqual([{ width: 2560, height: 1440 }, { width: 1280, height: 720 }]);
    expect(photoSizes(1920, 1080)[0]).toEqual({ width: 3840, height: 2160 });
    expect(photoSizes(2560, 1440)[0]).toEqual({ width: 3840, height: 2160 });
    const [tall] = photoSizes(1200, 1900);
    expect(tall).toEqual({ width: 1364, height: 2160 });
  });
  it('is never larger than the limit, and then there is one try only', () => {
    expect(photoSizes(5120, 1440)).toEqual([{ width: 3840, height: 1080 }]);
  });
  it('has a name with the date and the time', () => {
    expect(photoName(new Date(2026, 11, 6, 9, 5, 3))).toBe('rheinewelt-0211-2026-12-06-09-05-03.png');
  });
});

describe('when the camera may come out', () => {
  const set = () => {
    const events = createEvents();
    const player = { frozen: false, taken: false };
    const clock = { t: 100 };
    const moments = watchMoments(events, player, () => clock.t);
    events.emit('game.start', { fresh: true });
    return { events, player, clock, moments };
  };
  it('while the game runs, not before it and not over the map or the pause menu', () => {
    expect(watchMoments(createEvents(), { frozen: false, taken: false }).free()).toBe(false);
    const { events, moments } = set();
    expect(moments.free()).toBe(true);
    events.emit('game.paused', { paused: true });
    expect(moments.free()).toBe(false);
    events.emit('game.paused', { paused: false });
    expect(moments.free()).toBe(true);
  });
  it('not while the card of a race is open (it freezes the input)', () => {
    const { player, moments } = set();
    player.frozen = true;
    expect(moments.free()).toBe(false);
    player.frozen = false;
    expect(moments.free()).toBe(true);
  });
  it('not while he is arrested: the scene, the talk, the black picture', () => {
    const { events, player, clock, moments } = set();
    player.taken = true;
    expect(moments.free()).toBe(false);
    player.taken = false;
    events.emit('dialogue.show', {} as never);
    expect(moments.free()).toBe(false);
    events.emit('dialogue.hide', {});
    events.emit('screen.black', { on: true });
    expect(moments.free()).toBe(false);
    events.emit('screen.black', { on: false });
    expect(moments.free()).toBe(false);
    clock.t += 1;
    expect(moments.free()).toBe(true);
  });
  it('not while an event dips the picture to black', () => {
    const { events, clock, moments } = set();
    events.emit('screen.dip', {});
    expect(moments.free()).toBe(false);
    clock.t += 1;
    expect(moments.free()).toBe(true);
  });
});

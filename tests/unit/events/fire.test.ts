import { describe, expect, it } from 'vitest';
import { POSES } from '../../../src/game/events/fire/gear';
import { Monitor } from '../../../src/game/events/fire/monitor';
import { EAVES, RIDGE, SECTORS, firePlace, roofAt, roofPoint, strikes } from '../../../src/game/events/fire/place';
import { RoofFire } from '../../../src/game/events/fire/spread';

const run = (seconds: number, aim: ((f: RoofFire) => number) | null, share = 0.7, f = new RoofFire()): RoofFire => {
  for (let t = 0; t < seconds; t += 0.1) {
    f.step(0.1);
    if (aim) f.water({ sector: aim(f) }, 0.1 * share);
  }
  return f;
};
/** Stays on one place until it is out, then goes to the hottest: like somebody who plays well. */
const steady = (): ((f: RoofFire) => number) => {
  let on = -1;
  return (f) => (on < 0 || f.heat[on]! < 0.1 ? (on = f.heat.indexOf(Math.max(...f.heat))) : on);
};

describe('the fire in the roof', () => {
  it('never leaves its bounds, wet or dry', () => {
    const f = run(300, steady());
    for (const list of [f.heat, f.wood, f.wet]) for (const v of list) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
    for (const v of Object.values(f.saved())) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
  });
  it('takes the whole roof when nobody comes', () => {
    const f = run(600, null);
    expect(f.saved().roof).toBeLessThan(0.15);
    expect(f.points()).toBeLessThan(35);
  });
  it('can be fought: whoever keeps at the hottest place saves much more, but not all', () => {
    const start = run(100, null);
    const good = run(300, steady(), 0.6, start);
    expect(good.points()).toBeGreaterThan(run(400, null).points() + 25);
    expect(good.saved().roof).toBeLessThan(0.95);
  });
});

describe('the jet', () => {
  /** Metres it flies over level ground from 20 m up. */
  const lands = (pitch: number, wind = { x: 0, z: 0 }): { x: number; z: number; age: number } => {
    const m = new Monitor(0);
    m.pitch = pitch;
    m.open = true;
    let at: { x: number; z: number; age: number } | null = null;
    for (let i = 0; i < 700 && !at; i++) m.step(1 / 60, { x: 0, y: 0 }, { x: 0, y: 20, z: 0 }, wind, (d) => d.y < 18 && ((at ??= { x: d.x, z: d.z, age: d.age }), true));
    return at!;
  };
  it('falls short when flat, goes far when raised, and drifts in the wind', () => {
    expect(-lands(0).z).toBeLessThan(25);
    expect(-lands(0.6).z).toBeGreaterThan(-lands(0).z * 1.5);
    expect(lands(0.6).age).toBeGreaterThan(1.5);
    expect(lands(0.6, { x: 3, z: 0 }).x).toBeGreaterThan(1);
  });
  it('turns to the right with D and up with W, with some weight, up to its stops', () => {
    const m = new Monitor(0);
    const step = (n: number): void => { for (let i = 0; i < n; i++) m.step(1 / 60, { x: 1, y: 1 }, { x: 0, y: 0, z: 0 }, { x: 0, z: 0 }, () => false); };
    step(6);
    expect(m.heading).toBeGreaterThan(-0.03);
    step(600);
    expect(m.heading).toBeCloseTo(-1.25);
    expect(m.pitch).toBeCloseTo(1.05);
  });
});

describe('the church as a target', () => {
  it('knows its roof: every sector is hit from above, the tower and the walls are told apart', () => {
    for (let n = 0; n < SECTORS; n++) {
      const [x, , z] = roofPoint(n, 0.5, 0.5);
      expect(roofAt(x, z)).toBeGreaterThan(EAVES - 0.5);
      expect(strikes(x, roofAt(x, z) - 0.2, z), `sector ${n}`).toEqual({ sector: n });
      expect(strikes(x, RIDGE + 1, z)).toBeNull();
    }
    expect(strikes(0, 40, -29)).toEqual({ tower: true });
    expect(strikes(-11.5, 8, -10)).toEqual({ wall: true });
    expect(strikes(-30, 8, -10)).toBeNull();
  });
});

describe('the people in the pictures', () => {
  it('none of the onlookers has a stretched, lifted arm: hands above the hips stay well inside the reach of an arm', () => {
    for (const [name, pose] of Object.entries(POSES())) {
      pose.hands.forEach(([x, y, z], i) => {
        const far = Math.hypot(x - (i ? 0.19 : -0.19), y - 1.42, z);
        if (y > 0.95) expect(far, name).toBeLessThan(0.45);
        else expect(Math.abs(z), name).toBeLessThan(0.15);
      });
    }
  });
});

describe('the street past the church', () => {
  // the middle line of Elisabethstraße, 7 m wide, as the world's roads have it
  const STREET = [[-6379, -6960], [-6381, -6912], [-6382, -6902], [-6384, -6846], [-6385, -6831]] as const;
  /** Metres from the middle line. */
  const off = (x: number, z: number): number => Math.min(...STREET.slice(1).map(([bx, bz], i) => {
    const [ax, az] = STREET[i]!;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
  }));
  it('stays free: no tape, nobody behind it and no police on the carriageway, for the engines come this way', () => {
    for (const line of firePlace.tape) for (let i = 0; i + 3 < line.length; i += 2) for (let t = 0; t <= 1; t += 0.05) {
      const [x, z] = [line[i]! + (line[i + 2]! - line[i]!) * t, line[i + 1]! + (line[i + 3]! - line[i + 1]!) * t];
      expect(off(x, z), `tape at ${x}, ${z}`).toBeGreaterThan(3.7);
    }
    for (const p of firePlace.police.officers) expect(off(p.x, p.z), `officer at ${p.x}, ${p.z}`).toBeGreaterThan(3.7);
    for (const p of firePlace.police.cars) for (const e of [-2.3, 2.3]) {
      const a = (p.facing * Math.PI) / 180;
      expect(off(p.x + Math.sin(a) * e, p.z - Math.cos(a) * e), `car at ${p.x}, ${p.z}`).toBeGreaterThan(3.7);
    }
  });
});

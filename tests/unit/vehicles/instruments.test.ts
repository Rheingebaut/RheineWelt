import { describe, expect, it } from 'vitest';
import { CLUSTERS } from '../../../src/vehicles/instruments';
import { Live } from '../../../src/vehicles/instruments/live';
import { angleOf } from '../../../src/vehicles/instruments/draw';
import { setSwitch } from '../../../src/core/switches';

setSwitch('ruhrsideCars', true); // its cars have panels too, and the list is made when the file is read
const { STREET_KINDS, kindOf } = await import('../../../src/vehicles/kinds');

describe.each(Object.entries(CLUSTERS))('instrument panel of %s', (id, c) => {
  // some racing cars never had one: the plain figure beside the panel tells the speed
  it.skipIf(['flat_twelve', 'proto_silver', 'proto_hybrid_v4', 'proto_hybrid_v6', 'proto_hybrid_v8'].includes(id))('has a speed dial that goes well beyond the car\'s top speed', () => {
    const speed = c.dials.find((d) => d.shows === 'speed')!;
    const { scaleKmh, profile } = kindOf(id);
    expect(speed.most).toBeGreaterThanOrEqual(STREET_KINDS.has(id) ? profile.maxSpeed * 3.6 * 1.1 : scaleKmh);
  });

  it('fits the hood and keeps everything within its edge', () => {
    const [w, h] = c.size;
    expect(w).toBeLessThanOrEqual(0.4);
    expect(h).toBeLessThanOrEqual(0.16);
    for (const d of c.discs) {
      const r = d.r + (d.rim?.wide ?? 0);
      expect(Math.abs(d.x) + r).toBeLessThanOrEqual(w / 2 + 1e-6);
      expect(Math.abs(d.y) + r).toBeLessThanOrEqual(h / 2 + 1e-6);
    }
    for (const f of [...c.lamps.map((l) => ({ ...l, wide: l.size, high: l.size })), ...c.fields]) {
      expect(Math.abs(f.x) + f.wide / 2).toBeLessThan(w / 2);
      expect(Math.abs(f.y) + f.high / 2).toBeLessThan(h / 2);
    }
  });

  it('turns every needle one way only', () => {
    for (const d of c.dials) {
      const at = Array.from({ length: 21 }, (_, i) => angleOf(d, d.least + ((d.most - d.least) * i) / 20));
      const way = Math.sign(d.to - d.from);
      for (let i = 1; i < at.length; i++) expect(Math.sign(at[i]! - at[i - 1]!)).toBe(way);
    }
  });
});

describe('the indicators', () => {
  /** What is lit at each of 60 steps a second, over so many seconds. */
  const drive = (live: Live, kmh: number, steer: number, seconds: number): string =>
    Array.from({ length: Math.round(seconds * 60) }, () => {
      live.step('van', CLUSTERS['van']!, { kmh, steer, reversing: false, handbrake: false, scaleKmh: 180 }, { gear: 1, rev: 0.4 }, 1 / 60);
      return live.lit.has('left') ? 'l' : live.lit.has('right') ? 'r' : '-';
    }).join('');

  it('blink in a slow turn, on the side one turns to', () => {
    expect(drive(new Live(), 17, 0.6, 3)).toMatch(/^-+(l+-+){3,}l*$/);
    expect(drive(new Live(), 17, -0.6, 3)).toMatch(/^-+(r+-+){3,}r*$/);
  });

  it('go on while one waits with the wheel turned, and end with it', () => {
    const live = new Live();
    drive(live, 17, 0.6, 1);
    expect(drive(live, 0, 0.6, 3)).toMatch(/l+-+l+-+l+/);
    drive(live, 0, 0, 0.6);
    expect(drive(live, 0, 0, 2)).toMatch(/^-+$/);
  });

  it('stay dark when it goes straight on, fast, or has not moved yet', () => {
    for (const [kmh, steer] of [[17, 0.05], [80, 0.5], [0, 0.6]] as const) expect(drive(new Live(), kmh, steer, 3)).toMatch(/^-+$/);
  });
});

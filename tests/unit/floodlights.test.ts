import { describe, expect, it } from 'vitest';
import data from '@region/content/landmarks/floodlights.json';
import { setSwitch } from '../../src/core/switches';
import { floodUniforms, floodlightsOf, lampsOf, lightTrees, MOST, pavingLamps, treeLamps, uFootLamps, type Floodlights } from '../../src/world/floodlights';

const named = Object.entries(data as unknown as Record<string, Floodlights | string>).filter((e): e is [string, Floodlights] => typeof e[1] !== 'string');

describe('floodlights', () => {
  it('fit into the lists of the shader', () => {
    for (const [name, f] of named) {
      expect(lampsOf(f).length, name).toBeLessThanOrEqual(MOST.lamps);
      expect(f.ledges.length, name).toBeLessThanOrEqual(MOST.ledges);
      expect(f.courses?.length ?? 0, name).toBeLessThanOrEqual(MOST.courses);
      for (const [, out] of [...f.ledges, ...(f.courses ?? [])]) expect(out, name).toBeGreaterThan(0);
      for (const r of f.lamps) expect(r.cone[0], name).toBeLessThan(r.cone[1]);
    }
  });
  it('leave a landmark without lamps, and every landmark with the switch off, as it was', () => {
    setSwitch('floodlightFromBelow', true);
    expect(floodUniforms('rathaus').uFloodNow!.value.x).toBe(0);
    expect(floodUniforms('schlossturm').uFloodNow!.value.x).toBeGreaterThan(8);
    expect(pavingLamps()).toHaveLength(8);
    setSwitch('floodlightFromBelow', false);
    expect(floodlightsOf('schlossturm')).toBeNull();
    expect(floodUniforms('schlossturm').uFloodNow!.value.x).toBe(0);
    expect(pavingLamps()).toHaveLength(0);
  });
  it('aim at the tower and up', () => {
    setSwitch('floodlightFromBelow', true);
    for (const l of lampsOf(floodlightsOf('schlossturm')!)) {
      expect(l.aim.length()).toBeCloseTo(1);
      expect(l.aim.y).toBeGreaterThan(0.3);
      expect(l.aim.x * (-6628.1 - l.at.x) + l.aim.z * (-8473.05 - l.at.z)).toBeGreaterThan(0);
    }
    setSwitch('floodlightFromBelow', false);
  });
  it('light the trunks by night only, and none with the switch off', () => {
    setSwitch('floodlightFromBelow', true);
    expect(treeLamps().length).toBeLessThanOrEqual(MOST.trees);
    lightTrees(1);
    expect(uFootLamps.value.map((v) => v.w)).toEqual([1, 1]);
    lightTrees(0);
    expect(uFootLamps.value.every((v) => v.w === 0)).toBe(true);
    setSwitch('floodlightFromBelow', false);
    lightTrees(1);
    expect(uFootLamps.value.every((v) => v.w === 0)).toBe(true);
  });
  it('stand clear of the wall they light', () => {
    setSwitch('floodlightFromBelow', true);
    for (const l of pavingLamps()) expect(Math.hypot(l.x + 6628.1, l.z + 8473.05)).toBeGreaterThan(9);
    setSwitch('floodlightFromBelow', false);
  });
});

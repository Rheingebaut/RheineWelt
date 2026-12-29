import { describe, expect, it } from 'vitest';
import data from '@region/content/landmarks/floodlights.json';
import { setSwitch } from '../../src/core/switches';
import { floodUniforms, floodlightsOf, lampsOf, MOST, pavingLamps, type Floodlights } from '../../src/world/floodlights';

const named = Object.entries(data as unknown as Record<string, Floodlights | string>).filter((e): e is [string, Floodlights] => typeof e[1] !== 'string');

describe('floodlights', () => {
  it('fit into the lists of the shader', () => {
    for (const [name, f] of named) {
      expect(lampsOf(f).length, name).toBeLessThanOrEqual(MOST.lamps);
      expect(f.ledges.length, name).toBeLessThanOrEqual(MOST.ledges);
      for (const [, out] of f.ledges) expect(out, name).toBeGreaterThan(0);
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
  it('stand clear of the wall they light', () => {
    setSwitch('floodlightFromBelow', true);
    for (const l of pavingLamps()) expect(Math.hypot(l.x + 6628.1, l.z + 8473.05)).toBeGreaterThan(9);
    setSwitch('floodlightFromBelow', false);
  });
});

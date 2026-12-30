import { describe, expect, it } from 'vitest';
import { fall, offBank, sunk } from '../../src/world/vegetation/plant';

describe('trees at a stream', () => {
  const stream = [{ line: [0, -20, 0, 20], width: 3 }];
  it('step back until their roots stay behind the bank wall', () => {
    const off = offBank({ x: 2.2, z: 1, room: 9 }, 1, stream)!;
    expect(off.x).toBeCloseTo(0.7);
    expect(off.z).toBeCloseTo(0);
  });
  it('stay where they are far enough, over a culvert, and where a road leaves no room', () => {
    expect(offBank({ x: 3, z: 1, room: 9 }, 1, stream)).toBeNull();
    expect(offBank({ x: 2.2, z: 1, room: 9 }, 1, [{ ...stream[0]!, tunnel: 'culvert' }])).toBeNull();
    expect(offBank({ x: 2.2, z: 1, room: 1.2 }, 1, stream)).toBeNull();
  });
});

describe('trees on a slope', () => {
  const bank = (x: number): number => 36 - 0.7 * Math.max(0, x); // falls to the east from x = 0
  it('know how far the ground falls at their roots', () => {
    expect(fall(bank, 2, 0, 1)).toBeCloseTo(0.7);
    expect(fall(bank, -3, 0, 1)).toBe(0);
    expect(fall(() => null, 0, 0, 1)).toBe(0);
  });
  it('stand so deep that the roots, 0.8 m under the foot, end in the ground on the lower side', () => {
    for (const scale of [0.8, 1, 1.3]) {
      const falls = fall(bank, 2, 0, 1.2 * scale);
      expect(-sunk(falls, scale) - 0.8 * scale).toBeLessThan(-falls);
    }
    expect(sunk(0.3, 1)).toBe(0);
  });
});

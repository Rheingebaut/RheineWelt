import { describe, expect, it } from 'vitest';
import { offBank } from '../../src/world/vegetation/plant';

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

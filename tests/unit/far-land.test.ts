import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import box from '@region/content/far/land.json';
import { LAND } from '../../src/vendor/ruhrside/land/shaders';

const webp = readFileSync('regions/de-0211-duesseldorf/content/far/land.webp');

describe('the far land', () => {
  it('has a map of the size its box says', () => {
    expect(webp.toString('latin1', 12, 16)).toBe('VP8L');
    const bits = webp.readUInt32LE(21);
    expect([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]).toEqual([box.width, box.height]);
  });
  it('covers the city with room to every side', () => {
    expect(box.x0).toBeLessThan(-10000);
    expect(box.z0).toBeLessThan(-10000);
    expect(box.x0 + box.width * box.step).toBeGreaterThan(20000);
    expect(box.z0 + box.height * box.step).toBeGreaterThan(10000);
  });
  it('has whole shader code', () => {
    expect(LAND).not.toMatch(/\$\{|undefined|NaN/);
    for (const [open, close] of ['()', '{}', '[]']) expect(LAND.split(open!).length).toBe(LAND.split(close!).length);
    for (const f of ['landField', 'landTown', 'landCrowns', 'landSpots', 'landLamps', 'landPoint']) expect(LAND).toMatch(new RegExp(`(float|vec3|vec4) ${f}\\(`));
  });
});

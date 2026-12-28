// The full clouds by numbers: their shapes from the file, the map of the sky, and the colours of the hour.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { closedOf, cloudUniforms, coverOf, hourColours, lateShare, lightClouds, lum } from '../../src/vendor/ruhrside/sky/light';
import { FILE_BYTES, PIECE, coarser, emptyPiece, flatNoise, pieceOf, puffs } from '../../src/vendor/ruhrside/sky/shapes';
import { covered } from '../../src/world/weather/light';
import { redOf } from '../../src/world/weather/horizon';
import { STATES } from '../../src/world/weather/states';

const share = (v: Uint8Array, from: number, step: number, is: (n: number) => boolean): number => {
  let n = 0;
  for (let i = from; i < v.length; i += step) if (is(v[i]!)) n++;
  return n / (v.length / step);
};

describe('shapes', () => {
  const file = new Uint8Array(gunzipSync(readFileSync('public/vendor/ruhrside/sky/cumulus.bin')));

  it('the file holds two fields and the water', () => {
    expect(file.length).toBe(FILE_BYTES);
    expect(() => pieceOf(file.subarray(1))).toThrow();
  });

  it('has heaps in the piece, more where there are many, and air between', () => {
    const t = performance.now();
    const piece = pieceOf(file);
    console.log(`piece: ${Math.round(performance.now() - t)} ms`);
    expect(piece.length).toBe(PIECE.N * PIECE.M * PIECE.N * 4);
    const [few, many] = [0, 1].map((k) => share(piece, k, 4, (v) => v > 128)) as [number, number];
    expect(few).toBeGreaterThan(0.005);
    expect(many).toBeGreaterThan(few);
    expect(many).toBeLessThan(0.6);
    expect(coarser(piece).length).toBe(piece.length / 4);
    expect(share(emptyPiece(), 0, 4, (v) => v > 128)).toBe(0);
  });

  it('noise lies round one half', () => {
    for (const [v, step] of [[puffs(), 2], [flatNoise(), 4]] as const) {
      const mean = v.reduce((a, b, i) => (i % step === 0 ? a + b : a), 0) / (v.length / step);
      expect(mean).toBeGreaterThan(100);
      expect(mean).toBeLessThan(155);
    }
  });
});

describe('light', () => {
  const at = (el: number, c: number): ReturnType<typeof cloudUniforms> => {
    const u = cloudUniforms();
    const e = (el * Math.PI) / 180;
    lightClouds(u, el, c, new Color(0.5, 0.52, 0.55), 1, new Vector3(Math.cos(e), Math.sin(e), 0), new Vector3(0, 1, 0));
    return u;
  };

  it('is a number everywhere and changes without a jump', () => {
    const flat = (u: ReturnType<typeof cloudUniforms>): number[] =>
      [u.uCloudSun.value, u.uCloudSky.value, u.uHorizon.value, u.uWarm.value].flatMap((c) => [c.r, c.g, c.b]).concat(u.uCloudAir.value.toArray(), u.uVeil.value.toArray(), u.uLate.value, u.uEven.value);
    for (const c of [0, 0.4, 0.7, 1]) {
      let was: number[] | null = null;
      for (let el = -20; el <= 62; el += 0.1) {
        const now = flat(at(el, c));
        expect(now.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
        if (was) expect(Math.max(...now.map((v, i) => Math.abs(v - was![i]!)))).toBeLessThan(0.12);
        was = now;
      }
    }
  });

  it('colours the sky only while the sun is low', () => {
    expect(lateShare(0)).toBe(1);
    expect(lateShare(45)).toBe(0);
    expect(lateShare(-16)).toBe(0);
    const { warm, horizon } = hourColours(-2);
    expect(warm.r / warm.b).toBeGreaterThan(5);
    expect(horizon.b).toBeGreaterThan(horizon.r);
    expect(lum(hourColours(35).horizon)).toBeGreaterThan(lum(horizon));
  });

  it('knows our weather: few clouds when clear, closed in rain', () => {
    const of = (s: keyof typeof STATES): number => covered(STATES[s].cloud);
    expect(coverOf(of('clear'))).toBeLessThan(0.3);
    expect(of('fair')).toBeGreaterThan(of('clear') + 0.2);
    expect(closedOf(of('fair'))).toBeLessThan(0.5);
    for (const s of ['overcast', 'rain', 'storm', 'snow'] as const) expect(closedOf(of(s))).toBeGreaterThan(0.99);
  });
});

describe('the red over the horizon', () => {
  it('is there while the sun is low, under an open sky only', () => {
    expect(redOf(1, 0)).toBe(1);
    expect(redOf(-12, 0)).toBe(0);
    expect(redOf(30, 0)).toBe(0);
    expect(redOf(1, 1)).toBe(0);
  });
});

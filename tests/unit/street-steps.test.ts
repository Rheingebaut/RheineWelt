// Long work on the streets of a tile that is done in steps gives what it gives at once, and what a tile's files need is ready before they are told.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KerbLine, Manifest } from '../../src/core/types';
import { EvenKerbs } from '../../src/world/kerb-line';
import { Levels, type LevelsInput } from '../../src/world/levels';
import { NearStore, type NearFiles } from '../../src/world/tiles/near';
import type { Steps } from '../../src/world/tiles/pace';

const kerb = (line: number[], behind: KerbLine['behind'] = 'pavement'): KerbLine => ({ id: 'k', part: 0, road: 'r', class: 'residential', name: null, behind, line, top: line.filter((_, i) => i % 2).map(() => 0.12), depth: line.filter((_, i) => i % 2).map(() => 2.5), drops: [] });
/** A bulge over the joints of three pieces, and a bend in straight pieces. */
const kerbs = [
  kerb([100, 100, 120, 100, 120.3, 100.6, 121.2, 100.7]), kerb([121.2, 100.7, 121.8, 100, 122, 99.2, 124, 99.2, 124.4, 100], 'bank'), kerb([124.4, 100, 126, 100, 150, 100]),
  kerb([20, 40, 27, 40.4, 34, 41.6, 41, 43.6, 48, 46.4]),
];
const tile = { x0: 0, z0: 0, size: 200 };
function count<T>(steps: Steps<T>): { n: number; value: T } {
  for (let n = 1; ; n++) {
    const s = steps.next();
    if (s.done) return { n, value: s.value };
  }
}

describe('in steps as at once', () => {
  it('kerbs without their jags', () => {
    const [once, { n, value }] = [new EvenKerbs(kerbs, [], [], tile), count(EvenKerbs.making(kerbs, [], [], tile))];
    expect(n).toBeGreaterThan(2);
    expect(value.kerbs).toEqual(once.kerbs);
    expect(value.kerbs).not.toEqual(kerbs);
    for (let x = 118; x < 128; x += 0.5) expect(value.shift(x, 100.3)).toEqual(once.shift(x, 100.3));
  });

  it('ground laid even', () => {
    const heights = Float32Array.from({ length: 101 * 101 }, (_, o) => 40 + ((Math.sin(o * 12.9) * 43758.5) % 1) * 0.12);
    const q = { ...tile, heights, kerbs, roads: [{ class: 'residential', width: 6, line: [90, 97, 160, 97] }] } as unknown as LevelsInput;
    const [once, { n, value }] = [new Levels(q), count(Levels.making(q))];
    expect(n).toBeGreaterThan(100);
    expect(value.heights).toEqual(once.heights);
    expect(value.stats).toEqual(once.stats);
    expect(once.stats.moved).toBeGreaterThan(0);
    const hide = new Uint8Array(2500);
    expect(count(value.sinking(hide)).value).toEqual(once.sunk(hide));
  });
});

describe('the files of a tile', () => {
  afterEach(() => vi.unstubAllGlobals());
  const manifest = { tileSize: 4, samples: 3, tiles: [{ id: '0_0', x0: 0, z0: 0, files: { 'height.bin': 36 } }], far: { path: 'far' } } as unknown as Manifest;

  it('are told once their long work is done, and only once when they are wanted at once meanwhile', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(36)));
    vi.stubGlobal('XMLHttpRequest', class {
      status = 200;
      responseText = String.fromCharCode(...new Uint8Array(36));
      open(): void {}
      overrideMimeType(): void {}
      send(): void {}
    });
    const told: string[] = [];
    let hurried: NearFiles | null = null;
    const make = (hurry: boolean): NearStore => {
      const store: NearStore = new NearStore('w', manifest, {
        fences: false, kerbs: false, ways: new Map(), classes: async () => new Uint8Array([7]),
        *ready(_, f) {
          told.push('begun');
          yield;
          if (hurry) hurried = store.now('0_0');
          f.ready = true;
          told.push('ready');
        },
        come: (_, f) => void told.push(`come ${f.ready ?? false}`),
        gone: () => undefined,
      });
      return store;
    };
    await make(false).load('0_0');
    expect(told.splice(0)).toEqual(['begun', 'ready', 'come true']);
    const files = await make(true).load('0_0');
    expect(told).toEqual(['begun', 'come false', 'ready']);
    expect(files).toBe(hurried);
    expect([files.whole, files.classes]).toEqual([true, new Uint8Array([7])]);
  });
});

import { describe, expect, it } from 'vitest';
import { standsIn, withBodies, type Body } from '../../src/world/house-models/stand-in';
import type { BlockData } from '../../src/world/overview/format';
import { TileStream } from '../../src/world/tiles/stream';

const wall = (x: number): number[] => [x, 0, 0, x + 1, 0, 0, x, 1, 0];
const blocks: BlockData = {
  position: Float32Array.from([...wall(0), ...wall(50)]),
  normal: Int8Array.from(Array.from({ length: 6 }, () => [0, 0, 127]).flat()),
  color: new Uint8Array(18).fill(200),
  index: Uint32Array.from([0, 1, 2, 3, 4, 5]),
};
const body: Body = { position: Float32Array.from(wall(0)), normal: Int8Array.from([0, 0, 127, 0, 127, 0, 127, 0, 0]), color: new Uint8Array(9).fill(255), index: Uint32Array.from([0, 1, 2]) };
const ring = [-2, -2, 4, -2, 4, 2, -2, 2];

describe('models that take the place of whole buildings', () => {
  it('leave the far view as it is while no model is there', () => {
    expect(withBodies(blocks, [], [])).toBe(blocks);
  });

  it('stand among the far blocks in place of their building only', () => {
    const got = withBodies(blocks, [ring], [body]);
    expect([...got.index]).toEqual([3, 4, 5, 6, 7, 8]);
    expect(got.position.length).toBe(27);
    expect([...got.color.slice(18)]).toEqual(new Array(9).fill(255));
  });

  it('have no upright walls, on which the far view would light windows, and unit normals', () => {
    const { normal } = withBodies(blocks, [ring], [body]);
    for (let i = 18; i < 27; i += 3) {
      const [x, y, z] = [...normal.slice(i, i + 3)].map((v) => v / 127) as [number, number, number];
      expect(y).toBeGreaterThan(0.3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 1);
    }
  });

  it('belong to one tile', () => {
    const at = { at: [-500, 40, 0] };
    expect(standsIn(at, { x0: -500, z0: 0 }, 500)).toBe(true);
    expect(standsIn(at, { x0: -1000, z0: 0 }, 500)).toBe(false);
  });
});

describe('a tile read in a hurry, whose models come later', () => {
  const late = (more: object, whole = false) => {
    const walls = { vertices: blocks.position, indices: blocks.index };
    const files = { whole, walls };
    const done: string[] = [];
    const stream = {
      size: 500, near: { get: () => files }, host: { standIns: { take: () => [ring] } },
      sink: { detachTile: () => (done.push('old solids out'), () => false), refreshQueries: () => done.push('asked anew') },
      solidJobs: () => [() => done.push(`solids of ${files.walls.indices.length / 3}`)],
    };
    const tile = { id: '0_0', stoodIn: [] as number[][], jobs: null, solid: false, ...more };
    (TileStream.prototype as unknown as { standLate(t: object): void }).standLate.call(stream, tile);
    return { tile, files, done };
  };

  it('gets them while it is being built, and new solids if it has some', () => {
    const { tile, files, done } = late({ state: 'coming', solid: true });
    expect(tile.stoodIn).toEqual([ring]);
    expect([...files.walls.indices]).toEqual([3, 4, 5]);
    expect(done).toEqual(['old solids out', 'solids of 1', 'asked anew']);
  });

  it('has nothing to make anew before it has solids', () => {
    const { tile, done } = late({ state: 'out' });
    expect(tile.stoodIn).toEqual([ring]);
    expect(done).toEqual([]);
  });

  it('stays as it is once its houses may stand', () => {
    expect(late({ state: 'coming', solid: true }, true).tile.stoodIn).toEqual([]);
  });
});

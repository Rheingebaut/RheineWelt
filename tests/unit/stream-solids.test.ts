import { describe, expect, it, vi } from 'vitest';
import { TileStream } from '../../src/world/tiles/stream';

/** One tile of 200 m whose plan of plants and fences takes until `plan` is called; `physics` = what has become solid so far. */
function streamOf() {
  const physics: string[] = [];
  const things = { posts: [{ x: 50, z: 50 }], boxes: [], keepOut: [], rails: [], whole: true };
  let plan = (): void => undefined;
  const planned = new Promise<void>((r) => (plan = r));
  const tile = { id: '0_0', x0: 0, z0: 0, ix: 0, iz: 0, things: null as unknown, jobs: null, base: null, grounded: false, solid: false, state: 'out', floor: {}, laying: null };
  const stream = Object.assign(Object.create(TileStream.prototype) as object, {
    size: 200, gx: 0, gz: 0, gw: 1, gh: 1, grid: [tile], tiles: [tile],
    sink: { openTile: () => physics.push('ground'), addMesh: () => physics.push('ground'), addObjects: (_: string, posts: unknown[]) => posts.length && physics.push('posts'), addRails: () => undefined, refreshQueries: () => undefined, detachTile: () => () => false },
    near: { now: () => ({ walls: null, road: null }) },
    stock: async () => (await planned, (tile.things = things)),
      host: {}, running: false, held: new Set(), expected: [], reach: { drop: 500 }, footed: null, planThings: function* () { return things; },
  }) as unknown as { footed: unknown; secure(x: number, z: number, whole?: boolean): void; leftOver(t: typeof tile, all: { x: number; z: number }[]): boolean; isSolid(x: number, z: number): boolean; isLaid(x: number, z: number): boolean; makeSolid(t: typeof tile): Promise<void> };
  return { stream, tile, physics, plan: () => plan() };
}

describe('the solids of a tile that comes in', () => {
  it('nobody is told that it is solid before its posts and fences are: free room is looked for right after', async () => {
    const { stream, tile, physics, plan } = streamOf();
    const done = stream.makeSolid(tile);
    await vi.waitFor(() => expect(physics).toContain('ground'));
    await Promise.resolve();
    await Promise.resolve();
    expect(stream.isLaid(50, 50)).toBe(true); // there is ground to drive on
    expect(physics).not.toContain('posts');
    expect(stream.isSolid(50, 50)).toBe(false);
    plan();
    await done;
    expect(physics).toContain('posts');
    expect(stream.isSolid(50, 50)).toBe(true);
  });

  it('for a driver only the ground is made at once; whoever looks for room gets posts and fences too', () => {
    const { stream, tile, physics } = streamOf();
    stream.secure(50, 50);
    expect(physics).toEqual(['ground']);
    expect(stream.isSolid(50, 50)).toBe(false);
    stream.secure(50, 50, true);
    expect(physics).toEqual(['ground', 'posts']); // the ground once, not twice
    expect(stream.isSolid(50, 50)).toBe(true);
    expect(tile.solid).toBe(true);
  });

  it('solids made ahead are not taken out while they are still being made', async () => {
    const { stream, tile, plan } = streamOf();
    const far = [{ x: 5000, z: 5000 }];
    stream.footed = tile;
    const done = stream.makeSolid(tile);
    await vi.waitFor(() => expect(tile.grounded).toBe(true));
    expect(stream.leftOver(tile, far)).toBe(false);
    plan();
    await done;
    stream.footed = null;
    expect(stream.leftOver(tile, far)).toBe(true);
    expect(stream.leftOver(tile, [{ x: 100, z: 100 }])).toBe(false);
  });
});

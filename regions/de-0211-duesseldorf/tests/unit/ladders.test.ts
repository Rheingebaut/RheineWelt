// The quay ladders of the town (content/ladders/ladders.json): they stand on the walls, reach from below the lowest
// water to the deck, and are close enough together. With the baked world linked in, also against its ground.
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import LEVELS from '@region/content/water/levels.json';
import { setSwitch } from '../../../../src/core/switches';
import { LADDERS } from '../../../../src/ladders/content';
import { parseBuildingCollision } from '../../../../src/world/heightgrid';
import { RaisedGround } from '../../../../src/world/raised';
import { banks, type Bank } from '../../../../src/world/riverside/bank';
import { furniture } from '../../../../src/world/riverside/solids';
import { items } from '../../../../src/world/riverside/plan';
import { editTile } from '../../../../src/world/riverside/tile';

const WORLD = process.env.WORLD?.startsWith('/') ? process.env.WORLD : 'public/world-full';

/** The stretch of river wall the ladder comes over. */
function bankOf(top: { x: number; z: number }): { b: Bank; s: number; d: number } | null {
  for (const b of banks()) {
    const q = b.find(top.x, top.z);
    if (q && q.s > 0 && q.s < b.length && Math.abs(q.d - b.wide(q.s)) < 0.6) return { b, ...q };
  }
  return null;
}

describe('quay ladders', () => {
  beforeAll(() => setSwitch('riverside', true));

  it('have ids of their own', () => {
    expect(new Set(LADDERS.map((l) => l.id)).size).toBe(LADDERS.length);
  });

  it('stand on a river wall, rise all the way, and reach below the lowest water', () => {
    const lowest = LEVELS.gauge.zero + LEVELS.levels.low / 100;
    for (const l of LADDERS) {
      const top = l.path.at(-1)!;
      const at = bankOf(top);
      expect(at, `${l.id} is on no wall`).not.toBeNull();
      const { b, s } = at!;
      expect(l.path[0]!.y, `${l.id} foot`).toBeLessThan(lowest - 0.2);
      for (let i = 1; i < l.path.length; i++) expect(l.path[i]!.y, l.id).toBeGreaterThanOrEqual(l.path[i - 1]!.y);
      expect(Math.abs(top.y - b.floor(s, b.wide(s))), `${l.id} top`).toBeLessThan(0.3);
      const stand = b.find(l.stand.x, l.stand.z)!;
      expect(stand.d, `${l.id} stands behind the edge`).toBeLessThan(b.wide(stand.s) - 0.6);
      expect(Math.abs(l.stand.y - b.floor(stand.s, stand.d)), `${l.id} stand`).toBeLessThan(0.3);
      // `out` leads from the wall to the river
      expect(b.find(top.x + l.out.x * 2, top.z + l.out.z * 2)!.d, `${l.id} out`).toBeGreaterThan(at!.d + 1.5);
    }
  });

  it('are no more than 120 m apart along each walk', () => {
    for (const chain of new Set(LADDERS.map((l) => l.id.replace(/-\d+$/, '')))) {
      const own = LADDERS.filter((l) => l.id.replace(/-\d+$/, '') === chain);
      for (let i = 1; i < own.length; i++) {
        const [a, c] = [own[i - 1]!.stand, own[i]!.stand];
        expect(Math.hypot(c.x - a.x, c.z - a.z), `${own[i - 1]!.id} to ${own[i]!.id}`).toBeLessThan(120);
      }
    }
  });

  it('come up where nothing stands on the quay', () => {
    for (const l of LADDERS) {
      const { b } = bankOf(l.path.at(-1)!)!;
      for (const box of furniture(b, items(b).items)) {
        const [dx, dz] = [l.stand.x - box.x, l.stand.z - box.z];
        const [c, s] = [Math.cos(box.rotation), Math.sin(box.rotation)];
        const [u, v] = [Math.abs(dx * c - dz * s), Math.abs(dx * s + dz * c)];
        expect(u > box.hx + 0.3 || v > box.hz + 0.3, `${l.id} comes up inside a thing`).toBe(true);
      }
    }
  });

  // the whole of the old town: only where the baked world is linked in
  it.runIf(existsSync(`${WORLD}/manifest.json`) && existsSync(`${WORLD}/tiles/-14_-17/height.bin`))('have a deck behind them and none before them, in the baked world', () => {
    const buffer = (f: string): ArrayBuffer => {
      const b = readFileSync(f);
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    };
    const raised = new RaisedGround();
    for (const id of new Set(banks().map((b) => b.data.tile))) {
      const [ix, iz] = id.split('_').map(Number) as [number, number];
      const heights = { x0: ix * 500, z0: iz * 500, size: 500, samples: 251, heights: new Float32Array(buffer(`${WORLD}/tiles/${id}/height.bin`)) };
      const file = (f: string) => (existsSync(`${WORLD}/${f}`) ? parseBuildingCollision(buffer(`${WORLD}/${f}`)) : null);
      const files = { heights, walls: file(`tiles/${id}/buildings_col.bin`), road: { solid: file(`roads/${id}/collision.bin`) ?? { vertices: new Float32Array(0), indices: new Uint32Array(0) }, hide: new Uint8Array(0) }, ways: null, trees: [], shrubs: [], invented: [], fences: null, kerbs: [], classes: null, whole: true };
      editTile(id, files as never, {});
      raised.add(files.road.solid, id);
    }
    for (const l of LADDERS) {
      const top = l.path.at(-1)!;
      const behind = raised.topAt(l.stand.x, l.stand.z, l.stand.y + 1);
      expect(behind, `${l.id}: nothing to stand on`).not.toBeNull();
      expect(Math.abs(behind! - l.stand.y), `${l.id}: stand`).toBeLessThan(0.3);
      const before = raised.topAt(top.x + l.out.x, top.z + l.out.z, l.stand.y + 1);
      expect(before === null || before < l.stand.y - 0.5, `${l.id}: not at the edge`).toBe(true);
    }
  });
});

// The ground plans of tiles whose ground the region lays itself (content/ground/paint.json, switch `palaceTones`).
// The last part needs a joined world: public/world-full, or the folder in PLAN_WORLD; PAINTED_PLANS names a folder whose
// manifest and plans are read instead of the world's own (tools/plan.mjs --painted-to).
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import content from '@region/content/ground/paint.json';
import type { Manifest } from '../../src/core/types';
import { BAKED_SWITCHES, BAKED_VERSION, openPlan, planFile, type BakedSpec } from '../../src/world/tiles/baked';
import { covered, layClasses, paintSum, type GroundPaint } from '../../src/world/tiles/ground-paint';
import { makePlan, planRequest } from '../../src/world/tiles/plan';
import { grayPng } from '../../tools/png_gray.mjs';

const paint = content.tiles as unknown as Record<string, GroundPaint[]>;
const yard: GroundPaint = { area: 'a', class: 'gravel', colour: [0.3, 0.25, 0.2] };

afterEach(() => vi.unstubAllGlobals());

describe('the pixels of an area', () => {
  const pixels = (rings: number[][], n = 10): number[] => {
    const out: number[] = [];
    covered(rings, [0, 0], n, (k) => out.push(k)); // a pixel is 50 m wide
    return out;
  };

  it('are those covered by half or more', () => {
    expect(pixels([[20, 0, 130, 0, 130, 50, 20, 50]])).toEqual([0, 1, 2]);
    expect(pixels([[30, 0, 120, 0, 120, 50, 30, 50]])).toEqual([1]);
    // top and bottom lie at quarters of a pixel, as a canvas has them: 15 m is a quarter, 20 m a half
    expect(pixels([[0, 0, 100, 0, 100, 15, 0, 15]])).toEqual([]);
    expect(pixels([[0, 0, 100, 0, 100, 20, 0, 20]])).toEqual([0, 1]);
  });

  it('leave out a hole, whichever way it runs, and end at the rim of the tile', () => {
    const around = [0, 0, 150, 0, 150, 150, 0, 150];
    const hole = [50, 50, 100, 50, 100, 100, 50, 100];
    const back = [50, 50, 50, 100, 100, 100, 100, 50];
    for (const h of [hole, back]) expect(pixels([around, h])).toEqual([0, 1, 2, 10, 12, 20, 21, 22]);
    expect(pixels([[-200, -200, 50, -200, 50, 50, -200, 50]])).toEqual([0]);
  });
});

describe('ground laid into a class map', () => {
  it('spares houses and water, and what is laid on one class only changes none', () => {
    const map = new Uint8Array(100).fill(4);
    map[0] = 11;
    map[1] = 8;
    const areas = [{ id: 'a', rings: [[0, 0, 200, 0, 200, 50, 0, 50]] }];
    layClasses([yard, { ...yard, on: 'lawn', area: undefined, ring: [0, 50, 500, 50, 500, 500, 0, 500] } as unknown as GroundPaint], '0_0', areas, map);
    expect([...map.subarray(0, 5)]).toEqual([11, 8, map[2], map[2], 4]);
    expect(map[2]).not.toBe(4);
    expect(map.subarray(5).every((v) => v === 4)).toBe(true);
  });
});

describe('the baked plan of a tile with ground of the region', () => {
  const baked: BakedSpec = { path: 'plan', version: BAKED_VERSION, tiles: { '0_0': 'bare' }, painted: { '0_0': { file: 'laid', paint: paintSum([yard]) } } };

  it('is taken only for the ground it was made with', () => {
    expect(planFile(baked, '0_0', [yard])).toBe('laid');
    expect(planFile(baked, '0_0', [{ ...yard, class: 'paved' }])).toBeUndefined();
    expect(planFile(baked, '0_0', [{ ...yard, area: 'b' }])).toBeUndefined();
    expect(planFile(baked, '0_0', [yard, yard])).toBeUndefined();
    // the colour is laid on the photo when the tile is loaded, no plan holds it
    expect(planFile(baked, '0_0', [{ ...yard, colour: [1, 0, 0] }])).toBe('laid');
  });

  it('is another one than without that ground, and none in an older world', () => {
    expect(planFile(baked, '0_0')).toBe('bare');
    expect(planFile({ ...baked, painted: undefined }, '0_0', [yard])).toBeUndefined();
    expect(planFile({ ...baked, version: BAKED_VERSION - 1 }, '0_0', [yard])).toBeUndefined();
  });
});

const world = process.env.PLAN_WORLD || 'public/world-full';
const plans = process.env.PAINTED_PLANS || world;
const manifest = (existsSync(`${plans}/manifest.json`) ? JSON.parse(readFileSync(`${plans}/manifest.json`, 'utf8')) : null) as Manifest | null;
const there = !!manifest?.baked?.painted && existsSync(`${world}/tiles`);
if (!there) console.warn(`painted-plans: no world with painted ground plans in ${plans}, the real tiles are not compared`);

describe.skipIf(!there)('on the real tiles', () => {
  it.each(Object.keys(paint))('the baked plan of %s is what the game works out itself', { timeout: 120_000 }, async (id) => {
    vi.stubGlobal('fetch', async (path: string) => {
      const file = String(path).replace(/^\/(?=regions\/)/, '').replace(/\?.*$/, '');
      return existsSync(file) ? new Response(readFileSync(file)) : new Response(null, { status: 404 });
    });
    const m = manifest!;
    const ground = paint[id]!;
    const file = planFile(m.baked!, id, ground);
    expect(file, 'baked with the ground of today').toBeDefined();
    const q = { ...planRequest(world, m, m.tiles.find((t) => t.id === id)!, { ...BAKED_SWITCHES, even: true }), paint: { tile: id, ground } };
    const classes = grayPng(readFileSync(`${q.url}/surface.png`)).data;
    layClasses(ground, id, JSON.parse(readFileSync(`${q.url}/data.json`, 'utf8')).areas, classes);
    const made = await makePlan(q, async () => classes);
    const read = await openPlan(new Response(readFileSync(`${plans}/${m.baked!.path}/${file}`)));
    expect(read.drives).toEqual(JSON.parse(JSON.stringify(made.drives))); // a file knows no -0
    for (const k of ['classes', 'drawn', 'angle', 'distance'] as const) expect(Buffer.from(read.ground[k]!).equals(Buffer.from(made.ground[k]!)), k).toBe(true);
  });
});

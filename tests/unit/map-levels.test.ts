// The ground of the maps, painted ahead in squares: zoom steps, squares of a view, what lies in the open, what is left out
// from afar, the way of the data to the worker, and who paints what when.
import { describe, expect, it } from 'vitest';
import { Explored } from '../../src/core/explored';
import type { MapData } from '../../src/ui/map/data';
import type { Job, Picture } from '../../src/ui/map/drawing';
import type { Hand } from '../../src/ui/map/hand';
import { DETAILS, detailFor, extent, housesFor, inTheOpen, levelFor, MAX_ZOOM, SIDE, sideOf, simplify, squaresIn, START_ZOOM, thin, zoomOf } from '../../src/ui/map/levels';
import { packMap, unpackMap } from '../../src/ui/map/pack';
import { Pictures, type ScreenView } from '../../src/ui/map/pictures';
import { nearStops } from '../../src/ui/map/range';

const world = { x0: -15_000, x1: 13_000, z0: -23_000, z1: 18_000 };
const laptop: ScreenView = { cx: 600, cz: -400, zoom: START_ZOOM, width: 1512, height: 860, dpr: 2 };

function city(): MapData {
  return {
    bounds: world, explored: [world],
    streets: [
      { line: [0, 0, 50, 0.3, 100, 0], tier: 'major', width: 12.4, name: 'Testallee', bridge: true, rank: 2 },
      { line: [0, 0, 0, 80], tier: 'path', width: 2, rank: 8 },
      { line: [0, 0, NaN, 80], tier: 'major', width: 8, rank: 0 },
      { line: [5, 5], tier: 'major', width: 8, rank: 0 },
      { line: [0, 0, 9, 9], tier: 'major', width: NaN, rank: 0 },
    ],
    tunnels: [{ line: [0, 0, 300, 0], tier: 'minor', width: 7, name: 'Testallee', rank: 5 }],
    rails: [[0, 0, 10, 10]],
    water: [{ rings: [[0, 0, 900, 0, 900, 900, 0, 900], [10, 10, 12, 10, 12, 12]] }, { line: [0, 0, 40, 40], width: 3 }],
    areas: [{ rings: [[0, 0, 200, 0, 200, 200]], look: 'park' }, { rings: [[0, 0, 3, 0, 3, 3]], look: 'sport' }],
    blocks: [], later: [], places: [{ name: 'Testpark', x: 1, z: 2, zoom: 0, look: 'green' }], marks: [],
  };
}

describe('zoom steps', () => {
  it('the map opens on a step of its own size, and every other zoom is near one', () => {
    expect(levelFor(START_ZOOM)).toBe(0);
    expect(zoomOf(0)).toBe(START_ZOOM);
    for (let zoom = 0.018; zoom <= MAX_ZOOM; zoom *= 1.01) {
      const r = zoom / zoomOf(levelFor(zoom));
      expect(r).toBeGreaterThan(0.8);
      expect(r).toBeLessThan(1.2);
    }
  });
  it('no zoom makes a step that does not exist', () => {
    for (const z of [NaN, 0, -1, Infinity, 1e9, 1e-9]) expect(Number.isFinite(zoomOf(levelFor(z)))).toBe(true);
  });
});

describe('the squares of a view', () => {
  const box = { x0: 100, x1: 1100, z0: -900, z1: -300 };
  it('cover it without a gap, the middle first', () => {
    const list = squaresIn(box, world, 0, 2);
    const side = sideOf(0, 2);
    expect(side).toBe(SIDE / 3.2);
    for (let x = box.x0 + 1; x < box.x1; x += 40) for (let z = box.z0 + 1; z < box.z1; z += 40) expect(list.filter((s) => x >= s.box.x0 && x < s.box.x1 && z >= s.box.z0 && z < s.box.z1).length).toBe(1);
    expect(new Set(list.map((s) => s.key)).size).toBe(list.length);
    const far = (s: { box: typeof box }): number => Math.hypot((s.box.x0 + s.box.x1) / 2 - 600, (s.box.z0 + s.box.z1) / 2 + 600);
    expect(far(list[0]!)).toBeLessThan(side);
    expect(far(list[0]!)).toBeLessThan(far(list.at(-1)!));
  });
  it('end with the world, and are few enough at every zoom', () => {
    expect(squaresIn({ x0: 20_000, x1: 21_000, z0: 0, z1: 100 }, world, 0, 2)).toEqual([]);
    expect(squaresIn({ x0: NaN, x1: 1, z0: 0, z1: 1 }, world, 0, 2)).toEqual([]);
    for (let zoom = 0.02; zoom <= MAX_ZOOM; zoom *= 1.1) {
      const [w, h] = [laptop.width / 2 / zoom, laptop.height / 2 / zoom];
      expect(squaresIn({ x0: -w, x1: w, z0: -h, z1: h }, world, levelFor(zoom), 2, 1).length).toBeLessThan(110);
    }
  });
});

describe('what lies in the open', () => {
  const grid = (): Explored => new Explored(world);
  it('a new game: round the start with the soft edge, the rest is not painted', () => {
    const g = grid();
    g.uncover(0, 0);
    expect(inTheOpen(g, { x0: 0, x1: 160, z0: 0, z1: 160 })).toBe(true);
    expect(inTheOpen(g, { x0: 2100, x1: 2260, z0: 0, z1: 160 })).toBe(true);
    expect(inTheOpen(g, { x0: 6000, x1: 6160, z0: 0, z1: 160 })).toBe(false);
    expect(inTheOpen(g, world)).toBe(true);
    g.uncover(6000, 0);
    expect(inTheOpen(g, { x0: 6000, x1: 6160, z0: 0, z1: 160 })).toBe(true);
  });
  it('an old save, the cheat, and no cover at all', () => {
    const driven = grid();
    driven.uncover(-7000, 3000);
    const g = grid();
    const there = { x0: -7100, x1: -7000, z0: 3000, z1: 3100 };
    expect(inTheOpen(g, there)).toBe(false);
    g.restore(driven.save());
    expect(inTheOpen(g, there)).toBe(true);
    g.all = true;
    expect(inTheOpen(g, { x0: 9000, x1: 9100, z0: 0, z1: 100 })).toBe(true);
    expect(inTheOpen(null, there)).toBe(true);
  });
});

describe('less from afar', () => {
  it('a line keeps its ends and every corner that is seen', () => {
    const wave = Array.from({ length: 200 }, (_, i) => [i, Math.sin(i) * 0.3]).flat();
    expect(simplify(wave, 1)).toEqual([0, 0, 199, wave[399]]);
    expect(simplify([0, 0, 50, 20, 100, 0], 1)).toEqual([0, 0, 50, 20, 100, 0]);
    expect(simplify(wave, 0)).toBe(wave);
    expect(simplify([5, 5, 9, 5, 5, 5], 1)).toEqual([5, 5, 9, 5, 5, 5]); // back to its start
  });
  it('each detail holds no more than the next, and what it leaves out is about a pixel', () => {
    const d = unpackMap(packMap(city()));
    const parts = DETAILS.map((k) => thin(d, k));
    expect(parts.map((p) => p.streets.length)).toEqual([1, 1, 2]);
    expect(parts.map((p) => p.areas.length)).toEqual([1, 1, 2]);
    expect(parts[0]!.water.map((w) => w.rings?.length ?? 0).sort()).toEqual([0, 1]); // the small hole is gone
    for (const k of DETAILS.slice(0, 2)) expect(k.least * k.upTo).toBeLessThan(3);
    for (const k of DETAILS.slice(0, 2)) expect(k.off * k.upTo).toBeLessThan(0.6);
    const houses = [[0, 0, 8, 0, 8, 8, 0, 8], [0, 0, 40, 0, 40, 40]];
    expect(DETAILS.map((k) => housesFor(houses, k).length)).toEqual([1, 2, 2]);
    expect(extent(houses[1]!)).toBe(40);
  });
  it('the map opens with everything', () => expect(DETAILS[detailFor(START_ZOOM)]!.least).toBe(0));
});

describe('to the worker and back', () => {
  it('nothing is lost but lines with a number that is none', () => {
    const d = unpackMap(packMap(city()));
    expect(d.streets.map((s) => ({ ...s, line: Array.from(s.line), width: Math.round(s.width * 10) / 10 }))).toEqual([
      { line: [0, 0, 50, Math.fround(0.3), 100, 0], tier: 'major', width: 12.4, name: 'Testallee', bridge: true, rank: 2 },
      { line: [0, 0, 0, 80], tier: 'path', width: 2, name: undefined, bridge: false, rank: 8 },
    ]);
    expect(d.tunnels[0]).toMatchObject({ name: 'Testallee', tier: 'minor' });
    expect(d.water.find((w) => w.rings)!.rings!.map((r) => r.length)).toEqual([8, 6]);
    expect(Array.from(d.water.find((w) => w.line)!.line!)).toEqual([0, 0, 40, 40]);
    expect(d.areas.map((a) => a.look)).toEqual(['park', 'sport']);
    expect(d.rails.length).toBe(1);
    expect(d.places).toEqual(city().places);
  });
});

describe('who paints what when', () => {
  const after = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const picture = {} as Picture;
  /** Paints at once and writes down what it was asked for. */
  function hand(log: string[], fail = false): Hand {
    return {
      addHouses: (h) => void log.push(`houses ${h.length}`),
      paint: async (j: Job) => {
        log.push('square' in j ? j.square.key : 'round');
        if (fail) throw new Error('no worker');
        return picture;
      },
    };
  }
  const g = (): { canvas: CanvasRenderingContext2D; put: number[][] } => {
    const put: number[][] = [];
    return { put, canvas: { drawImage: (_: unknown, ...a: number[]) => put.push(a) } as unknown as CanvasRenderingContext2D };
  };
  const withHouses = (): MapData => ({ ...city(), later: [{ square: { x0: 500, x1: 1000, z0: -500, z1: 0 }, blocks: () => [[600, -400, 610, -400, 610, -390]] }, { square: { x0: 9000, x1: 9500, z0: 0, z1: 500 }, blocks: () => [] }] });
  async function settled(p: Pictures): Promise<void> {
    for (let i = 0; i < 400 && (p.debugState().wanted as number) > 0; i++) await after(1);
  }

  it('what the first view needs is there before the map is opened', async () => {
    const log: string[] = [];
    const p = new Pictures(withHouses(), hand(log), () => hand(log), () => null, () => {});
    p.ahead(laptop);
    await settled(p);
    expect(log.filter((l) => l.startsWith('houses'))).toEqual(['houses 1']); // before the squares, and only those near
    expect(log[0]).toBe('houses 1');
    const { canvas, put } = g();
    expect(p.draw(canvas, laptop)).toEqual({ level: 0, missing: 0 });
    // shown pixel by pixel, without a seam
    expect(put.every(([, , w, h]) => w === SIDE && h === SIDE)).toBe(true);
    expect(new Set(put.map(([x]) => ((x! % SIDE) + SIDE) % SIDE)).size).toBe(1);
  });
  it('a square is painted once; the small map goes first; a missing one shows another step', async () => {
    const log: string[] = [];
    const p = new Pictures(city(), hand(log), () => hand(log), () => null, () => {});
    const { canvas, put } = g();
    p.draw(canvas, laptop);
    void p.round({ box: world, scale: 1, main: false });
    p.draw(canvas, laptop);
    await settled(p);
    expect(log.indexOf('round')).toBeLessThan(4);
    expect(new Set(log).size).toBe(log.length);
    put.length = 0;
    expect(p.draw(canvas, { ...laptop, zoom: START_ZOOM * 2 }).missing).toBeGreaterThan(0);
    expect(put.length).toBeGreaterThan(0);
  });
  it('without a worker the same is painted beside the game', async () => {
    const [first, second]: [string[], string[]] = [[], []];
    const p = new Pictures(withHouses(), hand(first, true), () => hand(second), () => null, () => {});
    const { canvas } = g();
    p.draw(canvas, laptop);
    await settled(p);
    expect(p.draw(canvas, laptop).missing).toBe(0);
    expect(second[0]).toBe('houses 1');
  });
  it('never keeps more than it may, also after a long way', async () => {
    const p = new Pictures(city(), hand([]), () => hand([]), () => null, () => {});
    const { canvas } = g();
    for (let i = 0; i < 12; i++) {
      p.draw(canvas, { ...laptop, cx: i * 900 });
      await settled(p);
    }
    p.draw(canvas, { ...laptop, cx: 11 * 900 });
    expect(p.debugState().kept as number).toBeLessThanOrEqual(220);
    expect(p.draw(canvas, { ...laptop, cx: 11 * 900 }).missing).toBe(0);
    p.close();
    expect(p.debugState().kept as number).toBeLessThanOrEqual(120);
  });
  it('after a long look elsewhere it opens at once again', async () => {
    const p = new Pictures(city(), hand([]), () => hand([]), () => null, () => {});
    const { canvas } = g();
    p.ahead(laptop);
    await settled(p);
    for (let i = 1; i < 12; i++) {
      p.draw(canvas, { ...laptop, cx: 600 - i * 900 });
      await settled(p);
    }
    p.close();
    expect(p.draw(canvas, laptop).missing).toBe(0);
  });
});

describe('stops on the small map', () => {
  it('those within reach, the nearest first; else the nearest of all', () => {
    const stops = [{ x: 90, z: 0 }, { x: 20, z: 0 }, { x: 500, z: 0 }];
    expect(nearStops(stops, { x: 0, z: 0 }, 100).map((s) => s.x)).toEqual([20, 90]);
    expect(nearStops(stops, { x: 1000, z: 0 }, 100).map((s) => s.x)).toEqual([500]);
    expect(nearStops([], { x: 0, z: 0 }, 100)).toEqual([]);
  });
});

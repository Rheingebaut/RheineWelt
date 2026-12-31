// The pieces that close a bridge between two bakes: whole, right way up, and in the real world a floor without a hole.
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { closeDecks, deckMeshes, PIECES, sheetsOf } from '../../src/world/deck-gaps';
import { parseBuildingCollision } from '../../src/world/heightgrid';
import { RaisedGround } from '../../src/world/raised';
import type { Triangles } from '../../src/world/tiles/solids';
import { worldDir } from './helpers';

afterEach(() => setSwitch('deckGaps', false));

describe.each(PIECES.map((p) => [p.at, p] as const))('%s', (_, p) => {
  it('has rows of equal length', () => {
    expect(new Set(p.rows.map((r) => r.length)).size).toBe(1);
  });
  it('shows its surface upwards and its underside downwards', () => {
    const up = (s: Triangles): number[] => {
      const at = (i: number): number[] => Array.from(s.vertices.slice(i * 3, i * 3 + 3));
      return Array.from({ length: s.indices.length / 3 }, (_v, k) => {
        const [a, b, c] = [0, 1, 2].map((q) => at(s.indices[k * 3 + q]!)) as [number[], number[], number[]];
        return (b[2]! - a[2]!) * (c[0]! - a[0]!) - (b[0]! - a[0]!) * (c[2]! - a[2]!);
      });
    };
    const s = sheetsOf(p);
    if (p.whole) {
      expect([...s.keys()]).toEqual([p.top]);
      expect(up(s.get(p.top)!).filter((a) => a > 1e-4)).toHaveLength(2 * (p.rows.length - 1));
      return;
    }
    expect(Math.min(...up(s.get(p.top)!))).toBeGreaterThan(0);
    expect(Math.max(...up(s.get('soffit')!))).toBeLessThan(0);
  });
  it('is no steeper than a street or a motorway ramp', () => {
    for (let r = 0; r + 1 < p.rows.length; r++) p.rows[r]!.forEach((a, c) => {
      const b = p.rows[r + 1]![c]!;
      expect(Math.abs(b[1] - a[1]) / Math.hypot(b[0] - a[0], b[2] - a[2])).toBeLessThan(0.07);
    });
  });
});

it('changes nothing while the switch is off, nor in another tile', () => {
  const f = { walls: null };
  closeDecks(PIECES[0]!.tile, f);
  expect(f.walls).toBeNull();
  expect(deckMeshes(PIECES[0]!.tile)).toEqual([]);
  setSwitch('deckGaps', true);
  closeDecks('999_999', f);
  expect(f.walls).toBeNull();
});

const bridges: { name: string; tiles: string[]; floor: number; ways: [string, [number, number], [number, number]][] }[] = [
  {
    name: 'Dresdener Straße', tiles: ['5_4', '6_4'], floor: 44, ways: [
      ['middle of the road', [2994.8, 2315.4], [3000.6, 2327.1]],
      ['right lane', [2992.5, 2316.6], [2998.3, 2328.2]],
      ['left lane', [2997.0, 2314.3], [3002.8, 2325.9]],
      ['footpath', [2995.9, 2307.3], [3003.5, 2322.5]],
    ],
  },
  {
    name: 'Münchener Straße', tiles: ['-5_-4', '-4_-4'], floor: 47.4, ways: [
      ['northern carriageway, left', [-2006, -1932.7], [-1994, -1933.7]],
      ['northern carriageway, middle', [-2006, -1930.5], [-1994, -1931.5]],
      ['northern carriageway, right', [-2006, -1927.9], [-1994, -1928.9]],
      ['southern carriageway, left', [-2006, -1915.4], [-1994, -1916.6]],
      ['southern carriageway, middle', [-2006, -1913.2], [-1994, -1914.4]],
      ['southern carriageway, right', [-2006, -1911.2], [-1994, -1912.2]],
    ],
  },
  {
    name: 'B 8 at the A 46', tiles: ['-8_-10'], floor: 41.55, ways: [
      ['on to the bridge, left', [-3849.6, -4588.3], [-3853, -4588.4]],
      ['on to the bridge, right', [-3850.6, -4592.2], [-3853, -4592.3]],
      ['branch, left', [-3855, -4594], [-3880, -4597.6]],
      ['branch, middle', [-3855, -4595], [-3881, -4599.4]],
      ['branch, right', [-3863, -4597.6], [-3872, -4598.1]],
    ],
  },
];
const W = [`${worldDir()}/../world-full`, worldDir()].find((w) => bridges.every((b) => b.tiles.every((t) => existsSync(`${w}/tiles/${t}/buildings_col.bin`))));
describe.skipIf(!W).each(bridges)(`$name in the real files${W ? '' : ' (needs a world with its tiles)'}`, ({ tiles, floor, ways }) => {
  /** Lowest floor and greatest step from ten centimetres to the next. */
  const ride = (from: [number, number], to: [number, number]): { low: number; step: number } => {
    const ground = new RaisedGround();
    for (const t of tiles) {
      const f: { walls: Triangles | null } = { walls: parseBuildingCollision(new Uint8Array(readFileSync(`${W}/tiles/${t}/buildings_col.bin`)).buffer) };
      closeDecks(t, f);
      ground.add(f.walls!, t);
    }
    const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.1);
    const y = Array.from({ length: n + 1 }, (_, i) => ground.topAt(from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n, floor + 0.8) ?? 0);
    return { low: Math.min(...y), step: Math.max(...y.slice(1).map((v, i) => Math.abs(v - y[i]!))) };
  };
  it.each(ways)('%s: open without the piece, whole with it', (_, from, to) => {
    expect(ride(from, to).low).toBeLessThan(floor - 0.5);
    setSwitch('deckGaps', true);
    const r = ride(from, to);
    expect(r.low).toBeGreaterThan(floor);
    expect(r.step).toBeLessThan(0.05);
  });
});

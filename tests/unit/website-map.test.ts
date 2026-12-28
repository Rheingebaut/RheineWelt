// The map of the website (tools/website-map): its file, what the first view shows, and that the program in
// docs/website-concept/karte still has the symbols of the game.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { TileData } from '../../src/core/types';
import { COLORS, SYMBOLS } from '../../src/ui/map/symbols';
import type { AreaLook, MapData, Tier } from '../../src/ui/map/data';
import { collect, rectangles } from '../../tools/website-map/collect';
import { decode, encode } from '../../tools/website-map/format';
import { gamePlaces } from '../../tools/website-map/places';
import { shownFrom, withRoom } from '../../tools/website-map/shown';

const tiers: Tier[] = ['major', 'minor', 'small', 'path'];
const looks: AreaLook[] = ['built', 'paved', 'sport', 'park', 'grass', 'forest'];
const bounds = { x0: -1000, x1: 1000, z0: -500, z1: 500 };
const map: MapData = {
  bounds, explored: [bounds],
  streets: tiers.map((tier, i) => ({ line: [-100.2, 3.4, 250, -7, 900, i], tier, width: 7.5, name: i % 2 ? undefined : 'Testallee', bridge: i === 1, rank: i })),
  tunnels: [{ line: [0, 0, 300, 0], tier: 'minor', width: 7, name: 'Tunnel', bridge: false, rank: 5 }],
  rails: [[0, 0, 10, 10]],
  water: [{ line: [0, 0, 40, 40], width: 3 }, { rings: [[0, 0, 900, 0, 900, 400], [10, 10, 60, 10, 60, 30]] }],
  areas: looks.map((look) => ({ rings: [[0, 0, 200, 0, 200, 200]], look })),
  blocks: [[0, 0, 60, 0, 60, 60]], later: [], places: [{ name: 'Testpark', x: 1, z: 2, zoom: 0, look: 'green' }], marks: [],
};

describe('the file of the website map', () => {
  it('gives back what went in, on the grid', () => {
    const d = decode(encode(map, 0.5));
    expect(d.streets.map(({ tier, width, name, bridge, rank }) => ({ tier, width, name, bridge, rank }))).toEqual(map.streets.map(({ line: _, ...s }) => s));
    expect(Array.from(d.streets[0]!.line)).toEqual([-100, 3.5, 250, -7, 900, 0]);
    expect(d.tunnels[0]!.name).toBe('Tunnel');
    expect(d.areas.map((a) => a.look)).toEqual(looks);
    expect(d.water.map((w) => w.rings?.length ?? w.width)).toEqual([3, 2]);
    expect(Array.from(d.blocks[0]!)).toEqual([0, 0, 60, 0, 60, 60]);
    expect([d.rails.length, d.places, d.bounds]).toEqual([1, map.places, bounds]);
  });
  it('is the same for the same input, and refuses a kind of ground it does not know', () => {
    expect(encode(map, 0.5)).toEqual(encode(map, 0.5));
    expect(() => encode({ ...map, areas: [{ rings: [[0, 0, 200, 0, 200, 200]], look: 'moon' as AreaLook }] }, 0.5)).toThrow(/moon/);
  });
});

describe('what the website map shows', () => {
  it('counts exactly the tiles there are as explored', () => {
    const at = [[0, 0], [500, 0], [0, 500], [500, 500], [1500, 500]].map(([x0, z0]) => ({ id: `${x0}`, x0: x0!, z0: z0! }));
    expect(rectangles({ tileSize: 500, tiles: at })).toEqual([{ x0: 0, x1: 1000, z0: 0, z1: 1000 }, { x0: 1500, x1: 2000, z0: 500, z1: 1000 }]);
  });
  it('names no business: only its kind', () => {
    const tile = { buildings: [], roads: [], water: [], barriers: [], pois: [{ id: 'n1', type: 'bakery', name: 'Backhaus Beispiel', x: 5, z: 5 }] } as unknown as TileData;
    const { head } = collect({ tileSize: 500, bounds, tiles: [{ id: '0_0', x0: 0, z0: 0 }] }, [tile], { districts: [{ name: 'Testdorf', borough: 1, rings: [[0, 0, 100, 0, 0, 100, -100, 0]] }], towns: [], quarters: [], waters: [] });
    expect(head.labels).toEqual(['Bäckerei']);
    expect(head.start).toEqual({ x0: 0, x1: 100, z0: 0, z1: 100 });
  });
  it('takes the places of the game with symbols the game has', () => {
    const places = gamePlaces();
    expect(places.length).toBeGreaterThan(100);
    for (const p of places) {
      expect(SYMBOLS[p.kind], p.id).toBeDefined();
      expect(Number.isFinite(p.x + p.z), p.id).toBe(true);
    }
  });
  it('shows few symbols from afar and none on top of another', () => {
    expect(shownFrom({ kind: 'food' })).toBeGreaterThan(shownFrom({ kind: 'race' }));
    expect(shownFrom({ kind: 'race', star: true })).toBeLessThan(shownFrom({ kind: 'race' }));
    expect(withRoom([{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 30, y: 0 }], 20)).toEqual([{ x: 0, y: 0 }, { x: 30, y: 0 }]);
  });
});

const program = new URL('../../docs/website-concept/karte/karte.js', import.meta.url);
it.runIf(existsSync(program))('the program on the website has the symbols of the game (if not: pnpm website:map --page)', () => {
  const text = readFileSync(program, 'utf8');
  for (const [kind, s] of Object.entries(SYMBOLS)) for (const part of [s.glyph, s.title, s.color]) expect(text.includes(part), `${kind}: ${part}`).toBe(true);
  expect(text).toContain(COLORS.rim);
});

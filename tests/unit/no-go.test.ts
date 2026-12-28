// Nobody of the town walks on a motorway, its slip roads and verges, or in a building site.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AreaShape, RoadLine, TileData } from '../../src/core/types';
import { noGo } from '../../src/people/no-go';
import { makeWay, type WayWorld } from '../../src/people/ways';
import { insideRing } from '../../src/world/lines';
import { RoadNetwork } from '../../src/world/roads';
import { rng } from './helpers';

const road = (cls: string, line: number[], over: Partial<RoadLine> = {}): RoadLine => ({ id: `${cls} ${line}`, class: cls, width: 8, line, ...over }) as RoadLine;
const site = (ring: number[]): AreaShape => ({ id: 'site', kind: 'construction', rings: [ring] });

describe('no go', () => {
  const shut = noGo([{
    roads: [road('motorway', [0, 0, 400, 0]), road('motorway_link', [400, 0, 400, 200]), road('secondary', [300, 200, 500, 200]), road('motorway', [0, 500, 400, 500], { bridge: true } as Partial<RoadLine>), road('residential', [800, 0, 800, 200])],
    areas: [site([700, 0, 900, 0, 900, 200, 700, 200])],
  }]);
  it('the carriageway, the shoulder and the verge', () => {
    for (const z of [0, 4, 8, -13]) expect(shut(200, z), `${z}`).toBe(true);
    expect(shut(200, 20)).toBe(false);
  });
  it('a slip road, but not the pavement across its mouth', () => {
    expect(shut(403, 100)).toBe(true);
    expect(shut(403, 194)).toBe(false);
  });
  it('a path under a motorway bridge stays open', () => expect(shut(200, 500)).toBe(false));
  it('a building site, but not the pavement of a street through it', () => {
    expect(shut(740, 100)).toBe(true);
    expect(shut(806, 100)).toBe(false);
  });
});

const TILES = join(import.meta.dirname, '../../public/world-full/tiles');
const ids = existsSync(TILES) ? readdirSync(TILES).filter((id) => existsSync(join(TILES, id, 'data.json'))) : [];
describe.skipIf(!ids.includes('0_-10'))('in the town (needs public/world-full: pnpm world:get --full)', () => {
  const near = (id: string): boolean => { const [x, z] = id.split('_').map(Number) as [number, number]; return x >= -3 && x <= 2 && z >= -13 && z <= -8; };
  const tiles = ids.filter(near).map((id) => JSON.parse(readFileSync(join(TILES, id, 'data.json'), 'utf8')) as TileData);
  const net = new RoadNetwork(tiles.flatMap((t) => t.roads));
  const sites = tiles.flatMap((t) => t.areas ?? []).filter((a) => a.id === 'w690312832').map((a) => a.rings[0]!);
  const inSite = (x: number, z: number): boolean => sites.some((r) => insideRing(x, z, r));
  /** Level ground without houses and kerbs: only the map says who may walk where. */
  const world = (forbidden: WayWorld['forbidden']): WayWorld => ({ route: net.route.bind(net), nearestRoad: net.nearestRoad.bind(net), roadSpots: net.roadSpots.bind(net), groundAt: () => 0, standAt: () => 0, free: () => true, onTrack: () => false, forbidden });
  /** Points of the walkers' ways inside the motorway's building site. */
  const inside = (forbidden: WayWorld['forbidden']): { ways: number; inSite: number; shut: number } => {
    const [w, random, shut] = [world(forbidden), rng(7), noGo(tiles)];
    const out = { ways: 0, inSite: 0, shut: 0 };
    const corners = sites.flatMap((r) => Array.from({ length: r.length / 2 }, (_, i) => ({ x: r[2 * i]!, z: r[2 * i + 1]! })));
    for (let n = 0; n < 150; n++) {
      const c = corners[Math.floor(random() * corners.length)]!;
      const from = net.nearestRoad(c.x + (random() - 0.5) * 80, c.z + (random() - 0.5) * 80, { for: 'foot', maxDistance: 40 });
      if (!from) continue;
      const [b, q] = [random() * 2 * Math.PI, 70 + random() * 150];
      const way = makeWay(w, from, { x: from.x + Math.cos(b) * q, z: from.z + Math.sin(b) * q }, random() < 0.5 ? 1 : -1);
      if (!way) continue;
      out.ways++;
      for (let i = 0; i < way.n; i++) {
        if (way.y[i]! > 0.5) continue; // on a bridge over it
        if (inSite(way.x[i]!, way.z[i]!)) out.inSite++;
        if (shut(way.x[i]!, way.z[i]!)) out.shut++;
      }
    }
    return out;
  };
  it('ways led through the building site of the motorway, and do so no more', () => {
    const [before, after] = [inside(() => false), inside(noGo(tiles))];
    expect(before.inSite).toBeGreaterThan(50);
    expect(after.shut).toBe(0);
    expect(after.ways).toBeGreaterThan(0);
  });
});

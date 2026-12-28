// Over a road tunnel the ground is dug out down to its floor: what belongs to the street above must not be put down there,
// and the traffic of the tunnel stays on the tunnel's lanes. By numbers on made ground, then in every tunnel of the real
// city: WORLD=/folder of a joined world, or public/world-full.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { InventedFurniture, Manifest, RoadLine, StreetEdges, TileData } from '../../src/core/types';
import { KINDS, LORRIES } from '../../src/traffic/kinds';
import { CORNER, Lanes, Path, type RoadGraph } from '../../src/traffic/lanes';
import { MotorwayNet, type NetFile } from '../../src/traffic/motorway/net';
import { TrafficSim, Vehicle } from '../../src/traffic/sim';
import type { CarCatalogue, Placed, StreetCatalogue } from '../../src/world/dressing/catalogue';
import { TilePlanner, neighbourhood, type Crossings, type TileFiles } from '../../src/world/dressing/tile-plan';
import { HeightField, parseBuildingCollision } from '../../src/world/heightgrid';
import type { BarrierFile } from '../../src/world/barriers/plan';
import { parseShrubs, parseTrees } from '../../src/world/layers';
import { Lids, tubesOf } from '../../src/world/lids';
import { RaisedGround } from '../../src/world/raised';
import { RoadNetwork, isCarRoad, type RoadFact } from '../../src/world/roads';
import type { NearFiles } from '../../src/world/tiles/near';
import { makeThings, type ThingsFrom } from '../../src/world/tiles/things';
import type { VegetationManifest } from '../../src/world/vegetation/pick-tree';
import { rng } from './helpers';

const road = (more: Partial<RoadLine>): RoadLine => ({ id: 'w1', class: 'primary', width: 8, line: [0, 0, 100, 0], ...more }) as RoadLine;

describe('on made ground', () => {
  const lids = new Lids(tubesOf([road({ tunnel: true }), road({ id: 'w2', line: [0, 200, 100, 200] })]), (x) => (x < 60 ? 38 : null));
  it('the street over a tunnel is its lid; under open sky, over other roads and far from the tunnel it is the ground', () => {
    expect(lids.streetAt(30, 0, 32)).toBe(38);
    expect(lids.streetAt(30, 9, 32)).toBe(38);
    expect(lids.streetAt(80, 0, 32)).toBe(32);
    expect(lids.streetAt(30, 200, 32)).toBe(32);
    expect(lids.streetAt(30, 40, 32)).toBe(32);
    expect(lids.streetAt(30, 0, 37.9)).toBe(37.9); // a pavement on the lid
    expect(lids.streetAt(30, 0, null)).toBe(null);
    // a passage through a house lies level with the street, and over it are flats
    expect(new Lids(tubesOf([road({ tunnel: true, passage: true })]), () => 50).streetAt(30, 0, 32)).toBe(32);
    expect(new Lids(tubesOf([road({ tunnel: true, class: 'service' })]), () => 50).streetAt(30, 0, 32)).toBe(32);
  });

  it('a vehicle whose lane has no height drives on the solid ramp, not in the ditch under it, and never on a roof', () => {
    const ramp = new Lids(tubesOf([road({ tunnel: true })]), (_x, _z, below = Infinity) => [38, 33.5].find((y) => y < below) ?? null);
    expect(ramp.roadAt(30, 0, 32)).toBe(33.5);
    expect(ramp.roadAt(30, 40, 32)).toBe(32);
    expect(ramp.roadAt(30, 0, 34)).toBe(34);
  });

  it('whether a new car would be seen is asked at the height of its lane, not of the street above', () => {
    const [nodes, s] = [[{ x: 0, z: 0 }, { x: 900, z: 0 }], road({ tunnel: true, oneway: true, line: [0, 0, 900, 0] })];
    const graph = { nodes, segments: [{ ax: 0, az: 0, bx: 900, bz: 0, a: 0, b: 1, len: 900, road: s, cost: { car: [1, Infinity] }, deck: [30, 30, 30], walled: false, gap: Infinity }] } as unknown as RoadGraph;
    const sim = new TrafficSim(new Lanes(graph, { x0: 0, x1: 900, z0: -500, z1: 500 }), KINDS, () => 40, new Set(), rng(1));
    const asked = new Set<number | null | undefined>();
    // the end of the road is the rim of the world, where nobody begins: only the question counts
    sim.lanes.edges.forEach((e) => (e.exit = false));
    for (let t = 0; t < 200; t++) sim.step(0.1, { x: 450, z: 0, budget: 5, people: [], bodies: [], sees: (_x, _z, y) => (asked.add(y), true) });
    expect([...asked]).toEqual([30]);
  });
});

const DIR = [process.env.WORLD ?? '', join(import.meta.dirname, '../../public/world-full')].find((d) => d.startsWith('/') && existsSync(join(d, 'far/facts.json')) && existsSync(join(d, 'motorway-lanes.json'))) ?? '';
const at = (...p: string[]): string => join(DIR, ...p);
const bytes = (...p: string[]): ArrayBuffer => {
  const f = readFileSync(at(...p));
  return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer;
};
const json = <T>(...p: string[]): T => JSON.parse(readFileSync(at(...p), 'utf8')) as T;
const isTube = (r: RoadLine): boolean => !!r.tunnel && !r.passage && isCarRoad(r) && r.class !== 'service';
/** Squares of the city itself, where parked cars and street furniture are planned: that takes about two seconds each. */
const CITY = { x0: -9500, x1: -3000, z0: -11500, z1: -4000 };
/** Faults of the world itself, not of placing. Take a line out once a new world cures it. */
const KNOWN = [
  { x: -7519, z: -6780, r: 6 }, // slip road w10427286: its lane height lies up to 0.9 m under the road
  { x: -14387, z: -16043, r: 7 }, // A 44: a thin sill, 1 m high, across the carriageway
  { x: -14482, z: -16051, r: 7 }, // the same on the other carriageway
];
const known = (p: { x: number; z: number }): boolean => KNOWN.some((k) => Math.hypot(p.x - k.x, p.z - k.z) < k.r);
const spot = (p: { x: number; y: number; z: number }): string => `(${p.x.toFixed(0)}, ${p.y.toFixed(1)}, ${p.z.toFixed(0)})`;

describe.skipIf(!DIR)('in the tunnels of the city (needs public/world-full, or WORLD=/folder)', () => {
  let m: Manifest;
  let data: Map<string, TileData>;
  let own: Set<string>;
  let net: RoadNetwork;
  const field = new HeightField();
  const solid = new RaisedGround(0.003);
  /** Carriageways and pavements alone: with the terrain, the ground of the game (World.standAt). */
  const streets = new RaisedGround();
  const standAt = (x: number, z: number): number | null => {
    const g = field.groundAt(x, z);
    return g === null ? null : Math.max(g, streets.topAt(x, z) ?? g);
  };
  /** As World.laneGroundAt. */
  let lids: Lids;
  const roadAt = (x: number, z: number): number | null => lids.roadAt(x, z, standAt(x, z));
  /** Every solid surface at a point, the topmost first, and the terrain. */
  const surfaces = (x: number, z: number): number[] => {
    const out: number[] = [];
    for (let y = solid.topAt(x, z); y !== null; y = solid.topAt(x, z, y - 0.02)) out.push(y);
    const g = field.groundAt(x, z);
    return g === null ? out : [...out, g];
  };
  /** What is wrong with a vehicle that stands there, or null. */
  const fault = (p: { x: number; y: number; z: number }): string | null => {
    const all = surfaces(p.x, p.z);
    if (!all.some((y) => Math.abs(y - p.y) < 0.6)) return `no floor ${spot(p)}, there are ${all.map((y) => y.toFixed(1)).join(' ')}`;
    const roof = all.filter((y) => y > p.y + 0.6).at(-1) ?? Infinity;
    return Math.min(roof, ...all.filter((y) => y > p.y + 0.6)) - p.y < 2 ? `no room ${spot(p)}` : null;
  };

  beforeAll(() => {
    m = json<Manifest>('manifest.json');
    data = new Map(m.tiles.map((t) => [t.id, json<TileData>('tiles', t.id, 'data.json')]));
    own = new Set(m.tiles.filter((t) => data.get(t.id)!.roads.some(isTube)).map((t) => t.id));
    const near = m.tiles.filter((t) => m.tiles.some((o) => own.has(o.id) && Math.abs(o.x0 - t.x0) < 600 && Math.abs(o.z0 - t.z0) < 600));
    for (const t of near) {
      field.add({ x0: t.x0, z0: t.z0, size: m.tileSize, samples: m.samples, heights: new Float32Array(bytes('tiles', t.id, 'height.bin')) });
      if ('buildings_col.bin' in t.files) solid.add(parseBuildingCollision(bytes('tiles', t.id, 'buildings_col.bin')), t.id);
      if (!m.roads?.tiles.includes(t.id)) continue;
      const street = parseBuildingCollision(bytes(m.roads.path, t.id, 'collision.bin'));
      solid.add(street, t.id);
      streets.add(street, t.id);
    }
    lids = new Lids(tubesOf(near.flatMap((t) => data.get(t.id)!.roads)), solid.topAt);
    const facts = json<Record<string, RoadFact[]>>('far/facts.json');
    net = new RoadNetwork(near.flatMap((t) => data.get(t.id)!.roads));
    net.applyFacts(near.flatMap((t) => (facts[t.id] ?? []).map((f): [RoadLine, RoadFact] => [data.get(t.id)!.roads[f[0]]!, f])), field.groundAt);
  }, 300_000);

  it('cars and lorries of the traffic stand on the floor of every tunnel lane, with room over them', () => {
    const lanes = new Lanes(net as unknown as RoadGraph, m.bounds);
    const bad: string[] = [];
    let n = 0;
    for (const e of lanes.edges) if (isTube(e.road)) for (const left of [false, true]) for (const kind of [KINDS[0]!, LORRIES[0]!]) for (let s = 0; s < e.len; s += 4) {
      const path = new Path(e, s, left, CORNER, lanes.junction);
      path.finish();
      if (path.length < 0.5) continue;
      const v = new Vehicle(kind, path, Math.min(kind.front + kind.rear, path.length), null);
      v.place(0, roadAt);
      n++;
      const why = known(v) ? null : fault(v);
      if (why) bad.push(`${e.road.name ?? e.road.class} ${e.road.id}: ${why}`);
    }
    expect(n).toBeGreaterThan(10_000);
    expect(bad).toEqual([]);
  }, 300_000);

  it('on a street over a tunnel nobody sinks into its cover, also where the lane does not know its height', () => {
    const lanes = new Lanes(net as unknown as RoadGraph, m.bounds);
    const over = new Lids(tubesOf(net.segments.map((s) => s.road)), () => 1000);
    const bad: string[] = [];
    let n = 0;
    for (const e of lanes.edges) if (!isTube(e.road) && !e.road.passage && !e.deck && e.road.class !== 'service') for (let s = 0; s < e.len; s += 2) {
      if (over.streetAt(e.ax + e.ux * s, e.az + e.uz * s, 0) === 0) continue;
      const path = new Path(e, s, false, CORNER, lanes.junction);
      path.finish();
      if (path.length < 0.5) continue;
      const v = new Vehicle(KINDS[0]!, path, 0, null);
      v.place(0, roadAt);
      if (known(v)) continue;
      n++;
      const sunk = surfaces(v.x, v.z).find((y) => y > v.y + 0.6 && y < v.y + 1.8);
      if (sunk !== undefined) bad.push(`${e.road.name ?? e.road.class} ${e.road.id} ${spot(v)}: the road lies at ${sunk.toFixed(1)}`);
    }
    expect(n).toBeGreaterThan(500);
    expect(bad).toEqual([]);
  }, 300_000);

  it('so do those of the motorways', () => {
    const lines = new MotorwayNet(json<NetFile>(m.motorwayLanes!));
    const tubes = net.segments.filter((s) => isTube(s.road) && s.road.class.startsWith('motorway'));
    const bad: string[] = [];
    let n = 0;
    for (const l of lines.lines) for (const [c, from] of [...l.cuts].entries()) for (let lane = l.lo[c]!; lane < l.hi[c]!; lane++) for (let s = from; s < (l.cuts[c + 1] ?? l.length); s += 5) {
      const p = { x: 0, y: 0, z: 0 };
      lines.at(l, s, lines.sideOf(l, s, lane), p);
      if (!own.has(`${Math.floor(p.x / m.tileSize)}_${Math.floor(p.z / m.tileSize)}`)) continue;
      const inside = tubes.some((t) => {
        const [ux, uz] = [(t.bx - t.ax) / t.len, (t.bz - t.az) / t.len];
        const u = (p.x - t.ax) * ux + (p.z - t.az) * uz;
        return u > 0 && u < t.len && Math.abs((p.z - t.az) * ux - (p.x - t.ax) * uz) < t.road.width / 2 - 1 && Math.abs((t.deck?.find((y) => y !== null) ?? p.y) - p.y) < 6;
      });
      if (!inside) continue;
      n++;
      const why = known(p) ? null : fault(p);
      if (why) bad.push(`line ${l.id} lane ${lane}: ${why}`);
    }
    expect(n).toBeGreaterThan(5_000);
    expect(bad).toEqual([]);
  }, 300_000);

  it('no tree, bush, hedge, fence or gate of the street above stands in a tunnel', () => {
    const vegetation = JSON.parse(readFileSync(join(import.meta.dirname, '../../public/vegetation/manifest.json'), 'utf8')) as VegetationManifest;
    const files = new Map<string, ThingsFrom>();
    const from = (t: Manifest['tiles'][number]): ThingsFrom => {
      let f = files.get(t.id);
      if (f) return f;
      const near = {
        whole: true, classes: null, heights: null, road: null, ways: null, kerbs: [], invented: [],
        walls: 'buildings_col.bin' in t.files ? parseBuildingCollision(bytes('tiles', t.id, 'buildings_col.bin')) : null,
        trees: 'trees.bin' in t.files ? parseTrees(bytes('tiles', t.id, 'trees.bin'), t.x0, t.z0) : [],
        shrubs: 'shrubs.bin' in t.files ? parseShrubs(bytes('tiles', t.id, 'shrubs.bin'), t.x0, t.z0) : [],
        fences: m.barriers?.tiles.includes(t.id) ? json<BarrierFile>(m.barriers.path, `${t.id}.json`) : null,
      } as unknown as NearFiles;
      files.set(t.id, (f = { id: t.id, x0: t.x0, z0: t.z0, species: t.treeSpecies ?? [], data: data.get(t.id)!, near }));
      return f;
    };
    const tubes = new Lids(tubesOf(net.segments.map((s) => s.road)), solid.topAt);
    const bad: string[] = [];
    let onLid = 0;
    for (const t of m.tiles) {
      if (!own.has(t.id)) continue;
      const { plants, fences } = makeThings(t.id, neighbourhood(m.tiles, t, m.tileSize).map(from), { size: m.tileSize, vegetation, kit: true, groundAt: field.groundAt, standAt, classAt: () => 0 });
      for (const o of [...plants.map((p) => ({ x: p.x, y: p.y, z: p.z, what: p.species })), ...(fences?.pieces ?? []).map((p) => ({ x: p.x, y: p.y, z: p.z, what: p.t }))]) {
        const [ground, street] = [standAt(o.x, o.z), tubes.streetAt(o.x, o.z, standAt(o.x, o.z))];
        if (ground === null || street === null || street < ground + 2) continue;
        if (o.y < street - 1.5) bad.push(`${o.what} ${spot(o)}, the street lies at ${street.toFixed(1)}`);
        else onLid++;
      }
    }
    expect(bad).toEqual([]);
    expect(onLid).toBeGreaterThan(1000); // the wood over the tunnel Burgholz
  }, 300_000);

  it('no parked car, bin, lamp or bench of the street above stands in a tunnel', async () => {
    const models = join(import.meta.dirname, '../../public/models');
    const book = <T>(p: string): T => JSON.parse(readFileSync(join(models, p), 'utf8')) as T;
    const read = async (t: Manifest['tiles'][number]): Promise<TileFiles> => {
      const d = data.get(t.id)!;
      const roads = m.roads!.tiles.includes(t.id) ? join(m.roads!.path, t.id) : null;
      return {
        layer: { id: t.id, points: d.points ?? [], invented: 'furniture.json' in t.files ? json<InventedFurniture>('tiles', t.id, 'furniture.json').points : [], barriers: d.barriers ?? [], roads: d.roads, buildings: d.buildings ?? [], areas: d.areas ?? [], trees: 'trees.bin' in t.files ? parseTrees(bytes('tiles', t.id, 'trees.bin'), t.x0, t.z0) : [], shrubs: [] },
        heights: bytes('tiles', t.id, 'height.bin'),
        solid: roads === null ? null : bytes(roads, 'collision.bin'),
        edges: roads !== null ? json<StreetEdges>(roads, 'edges.json') : null,
        streets: [`roads/${t.id}/roads.glb`, `bridges/${t.id}/bridges.glb`].filter((f) => existsSync(at(f))).map((f) => bytes(f)),
        lids: 'buildings_col.bin' in t.files ? bytes('tiles', t.id, 'buildings_col.bin') : null,
      };
    };
    const planner = new TilePlanner(m, read, Promise.resolve(json<Crossings>('bridges/crossings.json')), Promise.resolve({ keepFree: [], kit: book<StreetCatalogue>('street/street.json'), cars: book<CarCatalogue>('vehicles/parked.json'), signs: null, on: { plots: true, wear: true, parked: true } }));
    const tubes = net.segments.filter((s) => isTube(s.road));
    const inTunnel = (o: Placed): boolean => {
      const roof = solid.topAt(o.x, o.z);
      return roof !== null && roof > o.y + 2 && tubes.some((t) => {
        const [ux, uz] = [(t.bx - t.ax) / t.len, (t.bz - t.az) / t.len];
        const u = (o.x - t.ax) * ux + (o.z - t.az) * uz;
        return u > 0 && u < t.len && Math.abs((o.z - t.az) * ux - (o.x - t.ax) * uz) < t.road.width / 2 + 2;
      });
    };
    const bad: string[] = [];
    let onLid = 0;
    for (const t of m.tiles) {
      if (!own.has(t.id) || t.x0 < CITY.x0 || t.x0 > CITY.x1 || t.z0 < CITY.z0 || t.z0 > CITY.z1) continue;
      const { part } = await planner.plan(t.id);
      for (const o of [...part.cars, ...part.objects]) {
        if (inTunnel(o)) bad.push(`${o.model} ${spot(o)}`);
        else if (o.y > (field.groundAt(o.x, o.z) ?? o.y) + 2) onLid++;
      }
    }
    expect(bad).toEqual([]);
    expect(onLid).toBeGreaterThan(50); // they stand on the lid instead
  }, 600_000);
});

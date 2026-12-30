// The stairs from the street into the underground: where they stand and which way they lead, that somebody on foot gets down
// and a car does not, and that nothing of the map stands in the way in.
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import tramLines from '@region/content/traffic/tram-lines.json';
import type { TileData } from '../../src/core/types';
import { setSwitch } from '../../src/core/switches';
import { initPhysics, Physics } from '../../src/player/physics';
import { Walker } from '../../src/player/walker';
import { Lanes } from '../../src/traffic/lanes';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';
import { LOW } from '../../src/traffic/rails/train';
import { planBarriers } from '../../src/world/barriers/plan';
import { forgetClearings } from '../../src/world/clearings';
import { HeightField, parseBuildingCollision } from '../../src/world/heightgrid';
import { filled, Levels } from '../../src/world/levels';
import { cutTriangles, inside } from '../../src/world/openings';
import { RoadNetwork } from '../../src/world/roads';
import { dig } from '../../src/world/underground';
import { buildStation } from '../../src/world/underground/build';
import { atWell, carStops, ENTRANCES, floorsOf, forecourts, headAt, inStairsWay, localOf, PARAPET, parapets, PITS, places, rooms, STATIONS, wallsOf, worldOf } from '../../src/world/underground/plan';

const WORLD = 'public/world-full';
const hasWorld = existsSync(`${WORLD}/manifest.json`);
const pairs = (v: readonly number[]): [number, number][] => Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2]!, v[i * 2 + 1]!]);
const tileOf = (x: number, z: number): string => `${Math.floor(x / 500)}_${Math.floor(z / 500)}`;
const bytes = (f: string): ArrayBuffer | null => {
  if (!existsSync(`${WORLD}/${f}`)) return null;
  const b = readFileSync(`${WORLD}/${f}`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
/** Tiles round a place. */
const around = (x: number, z: number, r = 60): string[] => [...new Set([-r, r].flatMap((a) => [-r, r].map((b) => tileOf(x + a, z + b))))];
/** The ground of a tile as the game has it: the pits round the stairs are filled. */
const groundOf = (id: string): { x0: number; z0: number; size: number; samples: number; heights: Float32Array; levels: Levels } | null => {
  const b = bytes(`tiles/${id}/height.bin`);
  if (!b) return null;
  const [ix, iz] = id.split('_').map(Number) as [number, number];
  const q = { x0: ix * 500, z0: iz * 500, size: 500, heights: new Float32Array(b) };
  const levels = new Levels({ ...q, roads: [], kerbs: [], pits: PITS });
  return { ...q, samples: 251, heights: levels.heights, levels };
};
const streets = [...STATIONS, ...ENTRANCES].flatMap((s) => s.stairs.filter((f) => f.street && !f.trains).map((f) => ({ s, f })));

beforeAll(async () => {
  await initPhysics();
  setSwitch('underground', true);
  setSwitch('stairHeads', true);
});

describe('stairs to stops without a hall', () => {
  it('stand at every stop of the line of 2016, each with a number of its own', () => {
    const count = new Map<string, number>();
    for (const e of ENTRANCES) count.set(e.name, (count.get(e.name) ?? 0) + 1);
    expect(Object.fromEntries(count)).toEqual({ Schadowstraße: 2, 'Heinrich-Heine-Allee': 2, 'Benrather Straße': 2, 'Graf-Adolf-Platz': 2, Kirchplatz: 3, 'Pempelforter Straße': 5 });
    expect(new Set(ENTRANCES.map((e) => e.id)).size).toBe(ENTRANCES.length);
  });

  it('lead up the way the map says: at the mapped head, away from the platforms', () => {
    // head and foot of three of them as OpenStreetMap has them
    for (const [id, head, foot] of [['w403019349', [-6051.64, -8308.88], [-6051.94, -8300.03]], ['w400827654', [-5220.49, -8546.0], [-5237.59, -8537.95]], ['w631111099', [-5329.78, -8481.16], [-5322.33, -8495.72]]] as const) {
      const e = ENTRANCES.find((q) => q.id === id)!;
      const f = e.stairs[0]!;
      const at = worldOf(e, f.b, (f.m0 + f.m1) / 2);
      expect(Math.hypot(at.x - head[0], at.z - head[1]), id).toBeLessThan(0.6);
      const long = Math.hypot(head[0] - foot[0], head[1] - foot[1]);
      const way = Math.sign(f.b - f.a);
      expect(((head[0] - foot[0]) * e.dx + (head[1] - foot[1]) * e.dz) * way / long, id).toBeGreaterThan(0.99);
    }
  });

  it('are one opening as large as the stair, with even steps, a parapet on three sides and a closed landing', () => {
    for (const e of ENTRANCES) {
      expect(e.stairs, e.id).toHaveLength(1);
      const f = e.stairs[0]!;
      expect(f.high, e.id).toBeGreaterThan(f.low);
      expect((f.high - f.low) / f.n, e.id).toBeCloseTo(0.165, 2);
      const hole = pairs(e.holes[0]!).map(([x, z]) => localOf(e, x, z));
      const [t, u] = [hole.map((q) => q[0]), hole.map((q) => q[1])];
      for (const [have, want] of [[Math.min(...t), Math.min(f.a, f.b)], [Math.max(...t), Math.max(f.a, f.b)], [Math.min(...u), f.m0], [Math.max(...u), f.m1]] as const) expect(have, e.id).toBeCloseTo(want, 1);
      // the head is open, the foot and the sides are not
      const tops = parapets(e).filter((p) => p.top).flatMap((p) => p.p);
      expect(Math.max(...tops.map((q) => q[0])), e.id).toBeCloseTo(f.b, 1);
      expect(Math.min(...tops.map((q) => q[0])), e.id).toBeLessThan(f.a);
      expect(Math.min(...tops.map((q) => q[1])), e.id).toBeGreaterThan(f.high - 0.3 + PARAPET);
      // behind the foot a room that ends in a wall
      const [t0] = e.foyers[0]!;
      const end = rooms(e).walls.filter((w) => w.p.every((q) => Math.abs(q[0] - t0!) < 0.01));
      expect(end.length, e.id).toBeGreaterThan(0);
      expect(Math.min(...end.flatMap((w) => w.p.map((q) => q[2]))), e.id).toBeCloseTo(f.m0, 2);
      expect(Math.max(...end.flatMap((w) => w.p.map((q) => q[2]))), e.id).toBeCloseTo(f.m1, 2);
      expect(Array.from(buildStation(e).getAttribute('position').array).every(Number.isFinite)).toBe(true);
    }
  });

  it('do not reach into each other or into a station', () => {
    for (const e of ENTRANCES) for (const h of e.holes) for (const [x, z] of pairs(h)) for (const o of places()) if (o !== e) expect(o.holes.some((q) => inside(pairs(q), x, z)), `${e.id} in ${o.name}`).toBe(false);
  });
});

describe('the way in from the street', () => {
  it('is closed to cars and open to people at every head', () => {
    expect(streets.length).toBeGreaterThan(45);
    for (const { s, f } of streets) {
      const physics = new Physics();
      physics.openTile('it');
      physics.addBarriers('it', carStops(s), headAt(s));
      const [a, b] = carStops(s)[s.stairs.filter((q) => q.street && !q.trains).indexOf(f)]!;
      expect(Math.hypot(b![0] - a![0], b![1] - a![1]), s.name).toBeCloseTo(f.m1 - f.m0, 2);
      expect(headAt(s)(a![0], a![1]), s.name).toBe(f.high);
      // it lies across the stair, just inside its head
      const mid = localOf(s, (a![0] + b![0]) / 2, (a![1] + b![1]) / 2)[f.axis === 't' ? 0 : 1];
      expect((f.b - mid) * Math.sign(f.b - f.a), s.name).toBeCloseTo(0.3, 2);
      physics.free();
    }
  });

  it('is free of what the map has there: no wall on a parapet, none before the stairs', () => {
    for (const { s } of streets) for (const o of forecourts(s)) {
      const [x, z] = [o.reduce((n, p) => n + p[0], 0) / 4, o.reduce((n, p) => n + p[1], 0) / 4];
      expect(inStairsWay(x, z), s.name).toBe(true);
      // a wall straight across is left out there and stands on both sides of it
      const [dx, dz] = [o[3]![0] - o[0]![0], o[3]![1] - o[0]![1]];
      const l = Math.hypot(dx, dz);
      const line = [-12, 12].flatMap((d) => [x + (dx / l) * d, z + (dz / l) * d]);
      const { boxes } = planBarriers({ runs: [{ t: 'brick', h: 1.8, line } as never], pieces: [] }, () => 30, inStairsWay);
      expect(boxes.length, s.name).toBeGreaterThan(0);
      for (const b of boxes) for (const e of [-1, 0, 1]) expect(inside(o, b.x + (dx / l) * b.hx * e * 0.98, b.z + (dz / l) * b.hx * e * 0.98), s.name).toBe(false);
    }
    expect(inStairsWay(0, 0)).toBe(false);
  });

  it.runIf(hasWorld)('stands clear of every lane and every tram', () => {
    const ids = new Set(ENTRANCES.flatMap((s) => around(s.x, s.z, 200)));
    const net = new RoadNetwork([...ids].filter((id) => existsSync(`${WORLD}/tiles/${id}/data.json`)).flatMap((id) => (JSON.parse(readFileSync(`${WORLD}/tiles/${id}/data.json`, 'utf8')) as TileData).roads));
    const over = new Set<string>();
    for (const e of new Lanes(net, { x0: -9000, x1: 0, z0: -12000, z1: 0 }).edges) if (e.deckA === null) for (const off of [e.right, e.left]) for (let d = 0; d <= e.len; d += 0.5) {
      const [x, z] = [e.ax + e.ux * d - e.uz * off, e.az + e.uz * d + e.ux * off];
      if (atWell(x, z, 0.95)) over.add(`${e.road.class} ${e.road.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
    expect([...over]).toEqual([]);
    const wells = ENTRANCES.map((e) => { const f = e.stairs[0]!; return { e, f }; });
    const near = new Set<string>();
    for (const l of (tramLines as unknown as { lines: RailLine[] }).lines) {
      const path = new RailPath(l);
      for (let s = 0; s < path.length; s += 1) { const p = path.spot(s); if (wells.some(({ e, f }) => { const [t, u] = localOf(e, p.x, p.z); const r = LOW.kind.width / 2 + 0.4; return t > Math.min(f.a, f.b) - r && t < Math.max(f.a, f.b) + r && u > f.m0 - r && u < f.m1 + r; })) near.add(`${l.ref} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`); }
    }
    expect([...near]).toEqual([]);
  }, 60_000);

  it('has its pit filled to the level of the street and no higher, and nothing far from it', () => {
    const p = { hole: [0, 0, 10, 0, 10, 4, 0, 4], plane: [30, 0.01, 0] };
    expect(filled(p, 5, 6, 28)).toBeCloseTo(2);
    expect(filled(p, 5, 6, 31)).toBe(0); // never down
    expect(filled(p, 10, 6, 28)).toBeCloseTo(2.05); // with the slope of the street
    expect(filled(p, 5, 8.5, 28)).toBeGreaterThan(0);
    expect(filled(p, 5, 8.5, 28)).toBeLessThan(2);
    expect(filled(p, 5, 10, 28)).toBe(0);
    expect(PITS.length).toBeGreaterThan(15);
  });

  it.runIf(hasWorld)('has level ground beside its stairs, the same on both sides of a border between tiles', () => {
    const tiles = new Map<string, ReturnType<typeof groundOf>>();
    const field = new HeightField();
    for (const { hole: [x, z] } of PITS) for (const id of around(x!, z!, 30)) if (!tiles.has(id)) {
      const t = groundOf(id);
      tiles.set(id, t);
      if (t) field.add(t);
    }
    const low: string[] = [];
    for (const { hole, plane } of PITS) {
      const c = pairs(hole);
      const [mx, mz] = [(c[0]![0] + c[2]![0]) / 2, (c[0]![1] + c[2]![1]) / 2];
      for (let e = 0; e < 4; e++) for (let k = 0; k <= 10; k++) {
        const [a, b] = [c[e]!, c[(e + 1) % 4]!];
        const [x, z] = [a[0] + ((b[0] - a[0]) * k) / 10, a[1] + ((b[1] - a[1]) * k) / 10];
        const l = Math.hypot(x - mx, z - mz);
        const [px, pz] = [x + ((x - mx) / l) * 0.8, z + ((z - mz) / l) * 0.8];
        const off = plane[0]! + plane[1]! * (px - mx) + plane[2]! * (pz - mz) - field.groundAt(px, pz)!;
        if (off > 0.05) low.push(`${off.toFixed(2)} at ${px.toFixed(0)}, ${pz.toFixed(0)}`);
      }
    }
    expect(low).toEqual([]);
    for (const [id, t] of tiles) {
      const [ix, iz] = id.split('_').map(Number) as [number, number];
      const [east, south] = [tiles.get(`${ix + 1}_${iz}`), tiles.get(`${ix}_${iz + 1}`)];
      if (t && east) for (let j = 0; j < 251; j++) expect(Math.abs(t.heights[j * 251 + 250]! - east.heights[j * 251]!)).toBeLessThan(0.002);
      if (t && south) for (let i = 0; i < 251; i++) expect(Math.abs(t.heights[250 * 251 + i]! - south.heights[i]!)).toBeLessThan(0.002);
    }
  }, 60_000);

  it.runIf(hasWorld)('can be walked down to the shutter and up again, in the ground of the world', () => {
    const open = dig(null);
    const trouble: string[] = [];
    for (const s of ENTRANCES) {
      const f = s.stairs[0]!;
      const p = new Physics();
      const field = new HeightField();
      for (const id of around(s.x, s.z)) {
        const t = groundOf(id);
        if (!t) continue;
        field.add(t);
        const holes = open.of(t.x0, t.z0, 500);
        const street = bytes(`roads/${id}/collision.bin`);
        const paving = street && parseBuildingCollision(street);
        const road = paving && cutTriangles({ ...paving, vertices: t.levels.lift(paving.vertices) }, holes);
        p.addTile({ id, ...t, buildingVertices: null, buildingIndices: null, openings: holes, ...(road && { streetVertices: road.vertices, streetIndices: Uint32Array.from(road.indices) }) });
      }
      p.openTile('under');
      p.addMesh('under', { ...floorsOf(s), kind: 'kerb' });
      p.addMesh('under', { ...wallsOf(s), kind: 'building' });
      p.addBarriers('under', carStops(s), headAt(s));
      p.step();
      const standAt = (x: number, z: number, from = Infinity): number | null => {
        const g = field.groundAt(x, z);
        const low = open.has(x, z) || (g !== null && from + 2 < g) ? open.floors.topAt(x, z, from + 2) : null;
        return low ?? g;
      };
      const m = f.m0 + (f.m1 - f.m0) * 0.3;
      const at = (t: number): { x: number; z: number } => worldOf(s, t, m);
      const [top, foot] = [at(f.b + 1.6), at(f.a - 1.8)];
      const me = new Walker(p, standAt, () => field.bounds, top.x, top.z, 0);
      const start = me.curr.y;
      const go = (to: { x: number; z: number }): number => {
        let left = Infinity;
        for (let k = 0; k < 2400 && left > 0.35; k++) {
          const [dx, dz] = [to.x - me.curr.x, to.z - me.curr.z];
          left = Math.hypot(dx, dz);
          me.fixedUpdate({ x: dx / left, z: dz / left, run: false, jump: false }, 1 / 60);
          p.step();
        }
        return left;
      };
      if (Math.abs(start - f.high) > 0.35) trouble.push(`${s.name} ${s.id}: the head is ${(f.high - start).toFixed(2)} m over the street`);
      if (go(foot) > 0.36) trouble.push(`${s.name} ${s.id}: stuck on the way down at ${me.curr.y.toFixed(2)}, ${localOf(s, me.curr.x, me.curr.z).map((v) => v.toFixed(1))}`);
      else if (Math.abs(me.curr.y - f.low) > 0.1) trouble.push(`${s.name} ${s.id}: below at ${me.curr.y.toFixed(2)}, not ${f.low}`);
      else if (go(at(f.a - 6)) < 1) trouble.push(`${s.name} ${s.id}: through the shutter`);
      else if (go(top) > 0.36 || Math.abs(me.curr.y - start) > 0.4) trouble.push(`${s.name} ${s.id}: not up again, at ${me.curr.y.toFixed(2)}`);
      p.free();
    }
    expect(trouble).toEqual([]);
    forgetClearings();
  }, 120_000);

  it('has the ground open only below its stairs: the stations keep theirs', () => {
    const all = dig(null).all;
    expect(all.length).toBeGreaterThanOrEqual(STATIONS.reduce((n, s) => n + s.holes.length, 0) + ENTRANCES.length);
    for (const e of ENTRANCES) {
      const f = e.stairs[0]!;
      const { x, z } = worldOf(e, (f.a + f.b) / 2, (f.m0 + f.m1) / 2);
      expect(all.filter((o) => inside(o, x, z)), e.id).toHaveLength(1);
      const before = worldOf(e, f.b + 0.5, (f.m0 + f.m1) / 2);
      expect(all.some((o) => inside(o, before.x, before.z)), e.id).toBe(false);
    }
    forgetClearings();
  });
});

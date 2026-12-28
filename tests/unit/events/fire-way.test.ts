// The fire engine starts on the street before its station and gets to the church: on the roads and between the houses of the real town.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compassToHeading } from '../../../src/core/coords';
import type { TileData } from '../../../src/core/types';
import { firePlace } from '../../../src/game/events/fire/place';
import { insideRing } from '../../../src/world/lines';
import { makeBlocked, RoadNetwork } from '../../../src/world/roads';

const TILES = join(import.meta.dirname, '../../../public/world-full/tiles');
const ids = Array.from({ length: 5 }, (_, i) => Array.from({ length: 4 }, (_, k) => `${i - 15}_${k - 16}`)).flat();
const there = ids.every((id) => existsSync(join(TILES, id, 'data.json')));

describe.skipIf(!there)('the way of the fire engine (needs public/world-full: pnpm world:get --full)', () => {
  const tiles = there ? ids.map((id) => JSON.parse(readFileSync(join(TILES, id, 'data.json'), 'utf8')) as TileData) : [];
  const net = new RoadNetwork(tiles.flatMap((t) => t.roads), makeBlocked(tiles));
  const rings = tiles.flatMap((t) => t.buildings.map((b) => b.ring));
  const inHouse = (x: number, z: number): boolean => rings.some((r) => insideRing(x, z, r));
  const { x, z, facing } = firePlace.station.engine;
  const heading = compassToHeading(facing);
  const half = { across: 1.25 };

  it('it stands on the carriageway before the station, on the right, nose the way the street runs', () => {
    const road = net.roadSpots(x, z, { for: 'car', maxDistance: 10 }).find((r) => r.name === firePlace.station.street && r.class !== 'service')!;
    expect(road.distance + half.across).toBeLessThan(road.width / 2 + 0.1);
    expect(Math.abs(Math.sin(road.heading - heading))).toBeLessThan(0.05);
    expect((x - road.x) * Math.cos(heading) - (z - road.z) * Math.sin(heading)).toBeGreaterThan(3);
  });

  it('the mark is behind it at the same kerb, with room for the car he came in', () => {
    const [mx, mz, compass] = firePlace.station.stand;
    expect(compass).toBe(facing);
    // half the engine, half a long car, two metres
    expect((x - mx) * -Math.sin(heading) - (z - mz) * Math.cos(heading)).toBeGreaterThan(3.9 + 2.6 + 2);
    expect(Math.abs((x - mx) * Math.cos(heading) - (z - mz) * Math.sin(heading))).toBeLessThan(1);
    const road = net.roadSpots(mx, mz, { for: 'car', maxDistance: 10 }).find((r) => r.name === firePlace.station.street)!;
    expect(road.distance + half.across).toBeLessThan(road.width / 2 + 0.1);
  });

  it('the way begins before its nose and ends on the square, and no house stands in it', () => {
    const { points, length } = net.route({ x, z }, firePlace.pump, { for: 'car' });
    expect(length).toBeGreaterThan(800);
    expect(length).toBeLessThan(1300);
    const way = [{ x, z }, ...points, firePlace.pump];
    const ahead = way.find((p) => Math.hypot(p.x - x, p.z - z) > 8)!;
    expect(-(ahead.x - x) * Math.sin(heading) - (ahead.z - z) * Math.cos(heading)).toBeGreaterThan(6);
    const end = points[points.length - 1]!;
    expect(Math.hypot(end.x - firePlace.pump.x, end.z - firePlace.pump.z)).toBeLessThan(20);
    const hit: string[] = [];
    for (let i = 0; i + 1 < way.length; i++) {
      const [a, b] = [way[i]!, way[i + 1]!];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0; d < l; d += 1) for (const side of [-half.across, 0, half.across]) {
        const [px, pz] = [a.x + ((b.x - a.x) * d - (b.z - a.z) * side) / l, a.z + ((b.z - a.z) * d + (b.x - a.x) * side) / l];
        if (inHouse(px, pz)) hit.push(`${px.toFixed()}, ${pz.toFixed()}`);
      }
    }
    expect(hit).toEqual([]);
  });

  it('the yard behind the station, where it once stood, is cut off by houses', () => {
    const wall = Array.from({ length: 40 }, (_, i) => i / 39).filter((t) => inHouse(-5615.2 + (x + 5615.2) * t, -7132.5 + (z + 7132.5) * t));
    expect(wall.length).toBeGreaterThan(5);
  });
});

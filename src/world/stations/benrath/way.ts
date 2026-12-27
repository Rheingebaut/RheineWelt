// The way below Benrath station as it is today (switch `stationBenrath`): green entrance, tunnel, rise to the hall, ramp. The
// picture is a model (tools/assets/station-benrath/entrance.py) made from the same rooms that are solid here; only the level
// floors are drawn here, as kinds of the street shader (floor-look.ts).
import * as THREE from 'three';
import { geometryOf } from '../../meshes';
import { facesOf, TODAY, type Point, type Way } from '../ways';
import type { FloorPiece } from './floor';
import type { Models } from './load';
import { SCREEN } from './machines';

interface Solid {
  vertices: Float32Array;
  indices: Uint32Array;
}

export const ownWay = (w: Way): boolean => TODAY.includes(w);

/** The meshes of the models and what each wears: `below` = lamps that burn by day too, `kit` = the stations' picture. */
export const PARTS = [
  ['entrance', 'below'], ['building', 'kit'], ['hall', 'below'], [SCREEN, 'below'], ['kiosk', 'below'], ['brickwalls', 'clinker'], ['window', 'glass'],
  ['paneentrance', 'pane'], ['panehall', 'pane'], ['panekiosk', 'pane'],
] as const;
/** Small things that show from so near only, metres. */
export const SMALL: Record<string, number> = { kiosk: 70, panekiosk: 70 };
const SOLID = ['entrancesolid', 'buildingsolid', 'kiosksolid'];

/** Along the tunnel: the tiles lie with it; those of the hall with its walls. */
const ALONG = [0.8686, -0.4954] as const;
const SQUARE = [1, 0] as const;
/** Steeper than this over one room, its floor is a stair and part of the model. */
const LEVEL = 0.6;

/** Which floor lies at this height: the hall, the ramp (between it and the tunnel), the tunnel. */
const HALL = 43.42;
const floorKind = (y: number): string => (Math.abs(y - HALL) < 0.02 ? 'hall_tiles' : y > 41.95 && y < HALL ? 'ramp_tiles' : 'tunnel_tiles');

/** Level floors in the frame of the way. */
export function wayFloor(way: Way): FloorPiece[] {
  const base = way.parts[0]!.f[0]!;
  const lists: Record<string, { p: number[]; uv: number[]; index: number[] }> = {};
  for (const ring of facesOf(way).floors) {
    const y = ring.map((q) => q[1]);
    const slope = Math.max(...y) - Math.min(...y);
    if (slope > LEVEL) continue;
    const kind = floorKind(Math.max(...y));
    const [ax, az] = kind === 'hall_tiles' ? SQUARE : ALONG;
    const l = (lists[kind] ??= { p: [], uv: [], index: [] });
    const first = l.p.length / 3;
    for (const [x, h, z] of ring as Point[]) {
      l.p.push(x - way.x, h - base + 0.004, z - way.z);
      l.uv.push(x * az - z * ax, x * ax + z * az);
    }
    for (let i = 1; i + 1 < ring.length; i++) l.index.push(first, first + i + 1, first + i);
  }
  return Object.entries(lists).map(([kind, { p, uv, index }]) => ({
    kind,
    geometry: geometryOf({ position: [p, 3], normal: [p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3], uv: [uv, 2], uv1: [uv.map((_, i) => i % 2), 2] }, index),
  }));
}

/** Light on the level floors under the lamps: x, y, z in the frame of the way, reach. */
export function wayPools(way: Way): [number, number, number, number][] {
  const base = way.parts[0]!.f[0]!;
  return way.parts.flatMap((p) => {
    const r = p.ring;
    if (r.length !== 8 || Math.max(...p.f) - Math.min(...p.f) > 0.02) return [];
    // along the longer pair of sides
    const at = (i: number): [number, number] => [r[(i % 4) * 2]!, r[(i % 4) * 2 + 1]!];
    const long = (i: number): number => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
    const k = long(0) > long(1) ? 0 : 1;
    const n = Math.max(1, Math.round(long(k) / 3.6));
    return Array.from({ length: n }, (_, i) => {
      const f = (i + 0.5) / n;
      const mid = (q: 0 | 1): number => (at(k)[q] + (at(k + 1)[q] - at(k)[q]) * f + at(k + 3)[q] + (at(k + 2)[q] - at(k + 3)[q]) * f) / 2;
      return [mid(0) - way.x, p.f[0]! - base + 0.03, mid(1) - way.z, 3.2] as [number, number, number, number];
    });
  });
}

/** What of the models is solid, in the world's frame. */
export const waySolids = (way: Way, models: Models): Solid[] => SOLID.flatMap((name) => models.get(name) ?? []).map((g) => solidOf(way, g));

function solidOf(way: Way, model: THREE.BufferGeometry): Solid {
  const p = model.getAttribute('position');
  const base = way.parts[0]!.f[0]!;
  return {
    vertices: Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent(Math.floor(i / 3), i % 3) + [way.x, base, way.z][i % 3]!),
    indices: Uint32Array.from(model.index!.array),
  };
}

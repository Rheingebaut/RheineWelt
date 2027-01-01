// The planning of the free walls looks only at what stands near a wall. Here it is held against the plain way it was written
// first, which goes round every house corner by corner: on real squares the walls must be the same to the last digit.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import gates from '@region/content/walls/gate-looks.json';
import type { GroundAt } from '../../src/core/types';
import { atRing, planWalls, toRing as distance, type FreeWall, type GateLook, type WallBuilding } from '../../src/world/free-walls/plan';
import { atSlabs, slabs, withoutSlabs } from '../../src/world/free-walls';

interface Square { x0: number; z0: number; basins: number[][]; buildings: (WallBuilding & { own?: boolean })[] }
const { tiles } = JSON.parse(readFileSync(new URL('../fixtures/free-walls/tiles.json', import.meta.url), 'utf8')) as { tiles: Record<string, Square> };
const srgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const LOOKS: Record<string, GateLook> = Object.fromEntries(Object.entries(gates.joins).map(([id, l]) => [id, { plaster: srgb(l.plaster), stone: srgb(l.stone), foot: srgb(l.foot), gate: l.gate }]));
/** Uneven ground, with a hole here and there. */
const ground: GroundAt = (x, z) => (Math.sin(x * 0.7) * Math.cos(z * 0.9) > 0.97 ? null : 36 + Math.sin(x * 0.05) + Math.cos(z * 0.03) * 2);

describe('walls of real squares', () => {
  it.each(Object.entries(tiles))('%s: the same walls as by going round every house', (_, s) => {
    const own = s.buildings.filter((b) => b.own);
    const here = own.filter((b) => b.ring[0]! >= s.x0 && b.ring[0]! < s.x0 + 500 && b.ring[1]! >= s.z0 && b.ring[1]! < s.z0 + 500);
    const walls = planWalls(here, s.buildings, s.basins, LOOKS, new Set(), ground);
    expect(walls.length).toBeGreaterThan(4);
    expect(walls).toEqual(plannedBefore(here, s.buildings, s.basins, LOOKS, new Set(), ground));
    // a mapped fountain in every tenth house, to have rims as well
    const basins = own.filter((_b, i) => i % 10 === 0).map((b) => b.ring);
    expect(planWalls(here, s.buildings, basins, LOOKS, new Set(), ground)).toEqual(plannedBefore(here, s.buildings, basins, LOOKS, new Set(), ground));
  });

  it('has a gate and a wall that took the plaster of its house among them', () => {
    const all = Object.values(tiles).flatMap((s) => planWalls(s.buildings.filter((b) => b.own), s.buildings, s.basins, LOOKS, new Set(), ground));
    expect(all.some((w) => w.sort === 'gate')).toBe(true);
    expect(all.some((w) => w.sort === 'garden' && Object.values(tiles).some((s) => s.buildings.some((b) => b.own && b.fn !== WALL && b.wall === w.colour)))).toBe(true);
  });

  it.each(Object.entries(tiles))('%s: the same triangles go', (_, s) => {
    const rings = slabs(s.buildings.filter((b) => b.own), new Set(), s.basins);
    // the sides of all buildings, a little off their outlines
    const [v, index]: [number[], number[]] = [[], []];
    for (const { ring } of s.buildings) for (let i = 0; i < ring.length; i += 2) {
      const [ax, az, bx, bz, n] = [ring[i]!, ring[i + 1]!, ring[(i + 2) % ring.length]!, ring[(i + 3) % ring.length]!, v.length / 3];
      const off = (i % 12) * 0.05;
      v.push(ax + off, 36, az, bx, 36, bz + off, bx + off, 39, bz, ax, 39, az - off);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const left = withoutSlabs(v, index, rings);
    expect(left.length).toBeLessThan(index.length);
    expect(left).toEqual(cutBefore(v, index, rings));
  });

  it.each(Object.entries(tiles))('%s: the same windows, doors and chimneys of the slabs go', (_, s) => {
    const rings = slabs(s.buildings.filter((b) => b.own), new Set(), s.basins);
    const at = atSlabs(rings);
    let gone = 0;
    for (const { ring } of s.buildings) for (let i = 0; i < ring.length; i += 2) for (let k = 0; k < 12; k++) {
      // along every side, from its line to half a metre off it
      const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[(i + 2) % ring.length]!, ring[(i + 3) % ring.length]!];
      const [x, z] = [ax + ((bx - ax) * k) / 12 + Math.sin(k * 2.4) * k * 0.045, az + ((bz - az) * k) / 12 + Math.cos(k * 2.4) * k * 0.045];
      const before = rings.some((r) => toRing(r, x, z) < 0.25);
      if (at(x, z) !== before) throw new Error(`differs at ${x}, ${z}`);
      if (before) gone++;
    }
    expect(gone).toBeGreaterThan(20);
  });

  it('near an outline is what its distance says', () => {
    for (const s of Object.values(tiles)) for (const { ring } of s.buildings.slice(0, 60)) for (let k = 0; k < 40; k++) {
      const [x, z] = [ring[0]! + Math.sin(k * 2.4) * k * 0.3, ring[1]! + Math.cos(k * 2.4) * k * 0.3];
      for (const by of [0.42, 0.8]) expect(atRing(ring, x, z, by)).toBe(distance(ring, x, z) < by);
    }
  });
});

// --- the plain way, as it was in plan.ts and index.ts before ---

type Rgb = readonly [number, number, number];
/** The survey's function "wall" (as against roof on posts, steps ...). */
const WALL = '51009_1700';
/** What the survey writes when nothing was measured. */
const DEFAULT = 3;
const GARDEN = 1.9;
const RIM = 0.45;
/** No thicker than this: what is thicker is something one can be in. */
const THICK = 1.2;
/** A house no farther from a wall than this is the one it joins. */
const JOIN = 0.8;
const STONE: Rgb = [0.62, 0.6, 0.55];

const area = (r: readonly number[]): number => {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j]! * r[i + 1]! - r[i]! * r[j + 1]!;
  return a / 2;
};
const around = (r: readonly number[]): number => {
  let l = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) l += Math.hypot(r[i]! - r[j]!, r[i + 1]! - r[j + 1]!);
  return l;
};
/** Mean thickness of a long thin outline. */
const thickness = (r: readonly number[]): number => (2 * Math.abs(area(r))) / Math.max(1e-6, around(r));

const toLine = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
/** Metres from a point to an outline, 0 inside. */
function toRing(r: readonly number[], x: number, z: number): number {
  let d = Infinity;
  let within = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const [ax, az, bx, bz] = [r[j]!, r[j + 1]!, r[i]!, r[i + 1]!];
    d = Math.min(d, toLine(x, z, ax, az, bx, bz));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
  }
  return within ? 0 : d;
}
const apart = (a: readonly number[], b: readonly number[]): number => {
  let d = Infinity;
  for (let i = 0; i < a.length; i += 2) d = Math.min(d, toRing(b, a[i]!, a[i + 1]!));
  for (let i = 0; i < b.length; i += 2) d = Math.min(d, toRing(a, b[i]!, b[i + 1]!));
  return d;
};


const isWall = (b: WallBuilding): boolean => b.fn === WALL && b.source !== 'landmark' && b.wallFrom !== 'landmark';

function plannedBefore(own: readonly WallBuilding[], buildings: readonly WallBuilding[], basins: readonly (readonly number[])[], looks: Readonly<Record<string, GateLook>>, gone: ReadonlySet<string>, groundAt: GroundAt): FreeWall[] {
  const out: FreeWall[] = [];
  for (const b of own) {
    if (!isWall(b) || gone.has(b.id) || b.ring.length < 6) continue;
    const rim = basins.some((r) => apart(b.ring, r) < 0.6);
    if (!rim && thickness(b.ring) > THICK) continue;
    let ring = [...b.ring];
    if (area(ring) < 0) ring = Array.from({ length: ring.length / 2 }, (_, i) => ring.slice(ring.length - 2 * i - 2, ring.length - 2 * i)).flat();
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < ring.length; i += 2) {
      const g = groundAt(ring[i]!, ring[i + 1]!);
      if (g === null) continue;
      [low, high] = [Math.min(low, g), Math.max(high, g)];
    }
    if (low === Infinity) continue;
    const base = { id: b.id, ring, low, stone: STONE, foot: STONE };
    if (rim) {
      out.push({ ...base, sort: 'rim', look: 'concrete', colour: STONE, top: high + RIM });
      continue;
    }
    const house = buildings.filter((h) => h.fn?.startsWith('31001') && (h.h ?? 0) > 3.2 && thickness(h.ring) > THICK && apart(ring, h.ring) < JOIN).sort((p, q) => (q.h ?? 0) - (p.h ?? 0));
    const gate = house.map((h) => looks[h.id]).find(Boolean);
    const measured = b.h !== undefined && Math.abs(b.h - DEFAULT) > 0.05;
    // never as high as the eaves of the house it runs up to
    const limit = house.length ? low + 0.62 * house[0]!.h! : Infinity;
    const top = Math.max(high + 0.6, Math.min(limit, measured ? low + b.h! : high + GARDEN));
    if (gate) {
      const by = house.find((h) => looks[h.id])!.ring;
      let far = -1;
      let free: readonly [number, number] = [ring[0]!, ring[1]!];
      for (let i = 0; i < ring.length; i += 2) {
        const d = toRing(by, ring[i]!, ring[i + 1]!);
        if (d > far) [far, free] = [d, [ring[i]!, ring[i + 1]!]];
      }
      out.push({ ...base, sort: 'gate', look: 'render', colour: gate.plaster, stone: gate.stone, foot: gate.foot, top, free });
      continue;
    }
    const plain = house.find((h) => h.wall && h.wallFrom !== 'landmark');
    const colour = (plain?.wall ?? (b.wallFrom === 'measured' ? b.wall : undefined) ?? [0.66, 0.63, 0.57]) as Rgb;
    const red = colour[0] > colour[2] * 1.45 && colour[0] < 0.72;
    out.push({ ...base, sort: 'garden', look: red ? 'brick' : 'render', colour, top });
  }
  return out;
}

function cutBefore(v: ArrayLike<number>, index: ArrayLike<number>, rings: readonly (readonly number[])[], reach = 0.42): Uint32Array {
  const box = rings.map((r) => {
    const [xs, zs] = [r.filter((_, i) => !(i % 2)), r.filter((_, i) => i % 2)];
    return [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...zs) - reach, Math.max(...zs) + reach] as const;
  });
  const near = (i: number, k: number): boolean => {
    const [x, z, b] = [v[i * 3]!, v[i * 3 + 2]!, box[k]!];
    return x > b[0] && x < b[1] && z > b[2] && z < b[3] && toRing(rings[k]!, x, z) < reach;
  };
  const keep: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (!rings.some((_, k) => near(a, k) && near(b, k) && near(c, k))) keep.push(a, b, c);
  }
  return Uint32Array.from(keep);
}

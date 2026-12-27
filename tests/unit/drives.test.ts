import { describe, expect, it } from 'vitest';
import { driveMeshes, pavedDrives } from '../../src/world/drives/mesh';
import type { KerbLine, RoadLine } from '../../src/core/types';
import { planDrives, slabsOf, type Drive, type GarageDoor } from '../../src/world/drives/plan';
import { wayAcross } from '../../src/world/drives/crossing';
import { planGround } from '../../src/world/ground-plan';

const N = 128;
const PIXEL = 0.5;
/** A garage, 64 m of lawn, and a road at z = 40 … 48 with a pavement of 4 m before it. */
function picture(): Uint8Array {
  const out = new Uint8Array(N * N).fill(4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const [x, z] = [(i + 0.5) * PIXEL, (j + 0.5) * PIXEL];
      if (z > 40 && z < 48) out[j * N + i] = 1;
      else if (z > 36 && z < 40) out[j * N + i] = 2;
      else if (x > 26 && x < 34 && z > 12 && z < 20) out[j * N + i] = 11;
    }
  }
  return out;
}
/** From the garage at z = 20 to the road; `ends` = metres to the end of each lane, half a metre apart. */
const drive = (ends: readonly number[], pavement: number | null = 4, paving: Drive['paving'] = 'yard'): Drive => ({
  garages: 1, nx: 0, nz: 1, pavement, mouth: null, paving,
  lanes: ends.map((long, k) => ({ x: 31.5 - k * 0.5, z: 20, long })),
});

describe('drives', () => {
  it('ends in one straight line under the pavement, however its lanes end', () => {
    const [slab, ...more] = slabsOf(drive([15.2, 15.6, 16, 16.4, 16.8, 17.2, 17.6]));
    expect(more).toEqual([]);
    expect(slab!.half).toBeCloseTo(1.5);
    expect(slab!.z + slab!.long).toBeCloseTo(20 + 17.6 + 1);
  });

  it('leaves out what is narrower than a metre', () => {
    const slabs = slabsOf(drive([0.1, 16, 16, 16, 16, 16, 16]));
    expect(slabs).toHaveLength(1);
    expect(slabs[0]!.half).toBeGreaterThan(1.3);
    // one lane that finds a gap between houses does not become a tongue
    const row = slabsOf(drive([5, 5, 5, 5, 5, 9, 16, 16, 16, 16, 16, 16]));
    for (const s of row) if (s.half < 0.6) expect(s.long).toBeLessThan(17.6);
  });

  it('has none where the door opens onto the pavement', () => expect(slabsOf(drive([0.2, 0.1, 0.3, 0.2, 0.1]))).toEqual([]));

  it('is one paving with the ground plan: paved to the door, one direction, never narrower than planned', () => {
    const { classes, angle, distance } = planGround(picture(), N, PIXEL, slabsOf(drive(Array(7).fill(16))));
    const at = (x: number, z: number): number => Math.floor(z / PIXEL) * N + Math.floor(x / PIXEL);
    const ways = new Set<number>();
    for (let z = 21; z < 35; z += 0.5) {
      for (const x of [28.8, 30, 31.2]) {
        expect(classes[at(x, z)], `${x}, ${z}`).toBe(2);
        ways.add(angle[at(x, z)]!);
      }
      expect(classes[at(26.8, z)], `lawn at ${z}`).toBe(4);
    }
    expect(ways.size).toBe(1);
    // the middle is at least a metre and a half from both sides (127 steps for two metres): straight outlines may widen it
    expect(distance[at(30, 28)]! - 128).toBeGreaterThan(75);
  });

  it('may have stones of its own: straight sides with edging stones, seen from above, just over the ground', () => {
    const d = drive(Array(7).fill(16), 4, 'clinker');
    expect(driveMeshes([drive(Array(7).fill(16))], () => 0)).toEqual([]);
    const out = driveMeshes([d], () => 3);
    expect(out.map((s) => s.kind)).toEqual(['drive_clinker', 'kerb']);
    const [paving, edging] = out.map((s) => s.geometry);
    for (const g of [paving!, edging!]) {
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeGreaterThan(3);
      expect(g.boundingBox!.max.y).toBeLessThan(3.03);
      const [P, I] = [g.getAttribute('position'), g.index!];
      const [a, b, c] = [0, 1, 2].map((k) => ({ x: P.getX(I.getX(k)), z: P.getZ(I.getX(k)) }));
      expect((b!.z - a!.z) * (c!.x - a!.x) - (b!.x - a!.x) * (c!.z - a!.z)).toBeGreaterThan(0);
    }
    expect(paving!.boundingBox!.min.x).toBeCloseTo(28.5);
    expect(paving!.boundingBox!.max.x).toBeCloseTo(31.5);
    expect(edging!.boundingBox!.max.x).toBeCloseTo(31.58);
    const at = pavedDrives([d]);
    expect(at(30, 30)).toBe(d);
    expect(at(33, 30)).toBeNull();
  });
});

describe('the plan of drives', () => {
  const box = (x0: number, z0: number, x1: number, z1: number): { ring: number[] } => ({ ring: [x0, z0, x1, z0, x1, z1, x0, z1] });
  const door = (x: number, z: number, nx = 0, nz = 1): GarageDoor => ({ x, z, nx, nz, wide: 2.4 });
  const road = (line: number[]): RoadLine => ({ id: line.join(), class: 'residential', name: null, width: 6, oneway: false, line }) as unknown as RoadLine;
  const at = { x0: 0, z0: 0, size: 100, kerbs: [], buildings: [] };

  it('goes straight to a street ahead', () => {
    const [d, ...more] = planDrives({ ...at, doors: [door(50, 40)], roads: [road([0, 60, 100, 60])] });
    expect(more).toEqual([]);
    expect(d!.lanes.every((l) => Math.abs(l.long - 17.25) < 0.01)).toBe(true);
  });

  it('leaves the yard to the side where a house stands ahead, clear of the house', () => {
    const drives = planDrives({ ...at, doors: [door(50, 40), door(53, 40)], buildings: [box(30, 50, 70, 60)], roads: [road([75, 0, 75, 100])] });
    expect(drives.map((d) => [d.garages, Math.round(d.nx) + 0, Math.round(d.nz) + 0])).toEqual([[2, 0, 1], [0, 1, 0]]);
    for (const s of drives.flatMap(slabsOf)) expect(Math.max(s.z + s.half * Math.abs(s.nx), s.z + s.nz * s.long)).toBeLessThan(49.8);
    const [way] = slabsOf(drives[1]!);
    expect(way!.x + way!.long).toBeCloseTo(72.55, 1); // under the edge of the street
  });

  it('has none where there is no way, and none through a fence round a corner', () => {
    expect(planDrives({ ...at, doors: [door(50, 40)], buildings: [box(30, 50, 70, 60)], roads: [road([0, 80, 100, 80])] })).toEqual([]);
    expect(planDrives({ ...at, doors: [door(50, 40)], buildings: [box(30, 50, 70, 60)], fences: [{ line: [60, 30, 60, 50] }], roads: [road([65, 0, 65, 100])] })).toEqual([]);
  });

  it('is the same from both sides of a border, and the kerb is lowered in its own tile alone', () => {
    const kerb = (z: number): KerbLine => ({ line: [60, z, 0, z], top: [0.1, 0.1], depth: [2, 2], drops: [] }) as unknown as KerbLine;
    const both = { doors: [door(30, 90)], buildings: [], roads: [], kerbs: [kerb(20), kerb(105)], size: 100, x0: 0 };
    const [north] = planDrives({ ...both, z0: 0, own: [0, 1] });
    const [south] = planDrives({ ...both, z0: 100, own: [1, 2] });
    expect(slabsOf(south!)).toEqual(slabsOf(north!));
    expect([north!.mouth, south!.mouth?.kerb]).toEqual([null, 0]);
  });
});

describe('paths to house doors', () => {
  const kerb = { line: [0, 40, 60, 40], top: [0.12, 0.12], depth: [3, 3], drops: [], behind: 'pavement' } as unknown as KerbLine;
  const road = { line: [0, 43, 60, 43], class: 'residential', width: 6 } as unknown as RoadLine;
  const at = { buildings: [{ ring: [20, 12, 40, 12, 40, 20, 20, 20] }], roads: [road], kerbs: [kerb], x0: 0, z0: 0, size: 60 };
  const door = { x: 30, z: 20, nx: 0, nz: 1, wide: 1 };
  it('go straight to the back of the pavement, and no kerb is lowered for them', () => {
    const [path, ...more] = planDrives({ ...at, doors: [], entries: [door] });
    expect(more).toEqual([]);
    expect(path).toMatchObject({ walk: true, mouth: null, garages: 0 });
    for (const l of path!.lanes) expect(20 + l.long).toBeCloseTo(37, 0);
    expect(slabsOf(path!)[0]!.half).toBeCloseTo(0.65);
    expect(wayAcross(path!)).toBeNull();
  });
  it('are not laid over a drive, nor where the door opens onto the pavement', () => {
    const garage: GarageDoor = { x: 30.5, z: 20, nx: 0, nz: 1, wide: 2.6 };
    expect(planDrives({ ...at, doors: [garage], entries: [door] }).filter((d) => d.walk)).toEqual([]);
    expect(planDrives({ ...at, doors: [], entries: [{ ...door, z: 36.8 }] })).toEqual([]);
  });
  it('turn once where nothing lies ahead', () => {
    const paths = planDrives({ ...at, doors: [], entries: [{ x: 40, z: 16, nx: 1, nz: 0, wide: 1 }] });
    expect(paths).toHaveLength(2);
    expect(paths[1]!.nz).toBeCloseTo(1);
    expect(paths.every((d) => d.walk)).toBe(true);
  });
});

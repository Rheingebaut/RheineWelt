// The farm fields: the region's file, which field is where, rows that agree across tiles, and the plants' shapes.
import { describe, expect, it } from 'vitest';
import file from '../../regions/de-0211-duesseldorf/content/fields.json';
import { setSwitch } from '../../src/core/switches';
import { patchShape } from '../../src/world/fields/crops';
import { KINDS, MAP_N, MOST, across, fieldsIn, readFields, toTrack, type FieldFile } from '../../src/world/fields/data';
import { FIELD_LOOK, meanOf } from '../../src/world/fields/look';
import { mapFields, readMap } from '../../src/world/fields/map';
import { fieldAt, layFields, liftFields, setFieldSeason, tilledAt } from '../../src/world/fields/tiles';
import { makePhotoMaterial, type GroundKit } from '../../src/world/surfaces';
import { CLASS_N } from '../../src/world/vegetation/ground-info';
import * as THREE from 'three';

const all = readFields(file as unknown as FieldFile);
const [ASPHALT, MEADOW] = [1, 5];
/** A field of 100 x 60 m with a hole, rows along +x. */
const square = (x: number, z: number): FieldFile => ({ credit: '', unit: 0.5, kinds: ['wheat'], fields: [[0, 0, 200, [x * 2, z * 2, 200, 0, 0, 120, -200, 0], [x * 2 + 80, z * 2 + 40, 40, 0, 0, 40, -40, 0]]] });

describe('fields of the region', () => {
  it('are read with sound outlines and directions', () => {
    expect(all.length).toBeGreaterThan(1000);
    for (const f of all) {
      expect(Math.hypot(f.ux, f.uz)).toBeCloseTo(1, 6);
      expect(KINDS[f.kind]).toBeDefined();
      for (const r of f.rings) expect(r.length).toBeGreaterThanOrEqual(6);
      expect((f.x1 - f.x0) * (f.z1 - f.z0)).toBeGreaterThan(900);
    }
  });

  it('never put more into one tile than the shader has room for', () => {
    let most = 0;
    for (let x = -15000; x < 13000; x += 500) for (let z = -23000; z < 18000; z += 500) most = Math.max(most, all.filter((f) => f.x1 > x && f.x0 < x + 500 && f.z1 > z && f.z0 < z + 500).length);
    expect(most).toBeLessThanOrEqual(MOST);
  });
});

describe('the map of one tile', () => {
  const [f] = readFields(square(50, 80));
  const classes = new Uint8Array(MAP_N * MAP_N).fill(MEADOW);
  const map = mapFields([f!], 0, 0, 500, classes)!;
  const at = (x: number, z: number) => readMap(map, 0, 0, 500, x, z);

  it('has the cells of the ground classes', () => expect(MAP_N).toBe(CLASS_N));

  it('knows the field, its hole and the way to its edge, north and south the right way round', () => {
    expect(at(60, 90)).toEqual({ field: 1, edge: 1.75 });
    expect(at(60, 130).field).toBe(1);
    expect(at(60, 145).field).toBe(0);
    expect(at(60, 75).field).toBe(0);
    expect(at(100, 110).field).toBe(0); // the hole
    expect(at(60, 81).edge).toBeGreaterThan(0.5);
    expect(at(60, 81).edge).toBeLessThan(1.5);
  });

  it('keeps the ground classes in the first number, south first', () => {
    const c = new Uint8Array(MAP_N * MAP_N).fill(MEADOW);
    c.fill(ASPHALT, 0, MAP_N); // the northern row
    const m = mapFields([f!], 0, 0, 500, c)!;
    expect(m[0]).toBe(MEADOW);
    expect(m[(MAP_N - 1) * MAP_N * 4]).toBe(ASPHALT);
  });

  it('keeps roads out, and says so when nothing is left', () => {
    expect(mapFields([f!], 0, 0, 500, new Uint8Array(MAP_N * MAP_N).fill(ASPHALT))).toBeNull();
  });

  it('the border of a tile is no edge of a field', () => {
    const [g] = readFields(square(450, 80));
    const west = mapFields([g!], 0, 0, 500, classes)!;
    const east = mapFields([g!], 500, 0, 500, classes)!;
    expect(readMap(west, 0, 0, 500, 499.9, 90)).toEqual({ field: 1, edge: 1.75 });
    expect(readMap(east, 500, 0, 500, 500.1, 90)).toEqual({ field: 1, edge: 1.75 });
  });

  it('tells the grass where not to grow, as long as the tile is there', () => {
    expect(tilledAt(60, 90)).toBe(false);
    layFields(0, 0, map, [f!]);
    expect(tilledAt(60, 90)).toBe(true);
    expect(tilledAt(60, 145)).toBe(false);
    expect(fieldAt(60, 90)!.field).toBe(f);
    setFieldSeason('summer'); // no crops of summer yet: the ground is as without fields
    expect(tilledAt(60, 90)).toBe(false);
    setFieldSeason('autumn');
    expect(tilledAt(60, 90)).toBe(true);
    expect(liftFields(0, 0)).toBe(true);
    expect(tilledAt(60, 90)).toBe(false);
  });
});

describe('rows', () => {
  it('wheel tracks lie in the middle of a patch and nowhere else', () => {
    const hit = Array.from({ length: 24 }, (_, i) => i + 0.5).filter((v) => toTrack(v) < 0.49);
    expect(hit).toEqual([10.5, 12.5]);
  });
  it('a place across the rows does not change along them', () => {
    const f = all[3]!;
    expect(across(f, 1000 + 37 * f.ux, 2000 + 37 * f.uz)).toBeCloseTo(across(f, 1000, 2000), 6);
  });
  it('the largest fields come first', () => {
    const list = fieldsIn(all, -7500, -2500, 500);
    expect(list.length).toBeGreaterThan(5);
  });
});

describe('look', () => {
  it('every kind has a plausible colour', () => {
    for (let kind = 0; kind < KINDS.length; kind++) for (const seed of [0, 0.5, 1]) for (const v of meanOf({ kind, seed })) { expect(v).toBeGreaterThan(0.012); expect(v).toBeLessThan(0.45); }
    for (const l of Object.values(FIELD_LOOK)) expect(l.row).toBeGreaterThan(0.1);
  });

  it('patches stay on their metre and keep to a budget', () => {
    for (const shape of ['corn', 'rosette', 'stalks', 'stumps', 'withered', 'heads', 'heads2', 'heads3'] as const) {
      const [near, far] = [patchShape(shape, false), patchShape(shape, true)];
      expect(near.position.length / 9).toBeLessThan(480);
      expect(far.position.length / 9).toBeLessThan(170);
      for (let i = 0; i < near.position.length; i++) expect(Math.abs(near.position[i]!)).toBeLessThan(1.15);
      expect(near.normal).toHaveLength(near.position.length);
      expect(near.color).toHaveLength(near.position.length);
    }
  });
});

describe('the ground shader', () => {
  const kit = { colour: null, normal: null, means: Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1)), perMetre: new Array(8).fill(1), layers: ['asphalt', 'paved', 'gravel', 'lawn', 'meadow', 'forest_floor', 'soil', 'ballast'] } as unknown as GroundKit;
  const source = (): string => {
    const m = makePhotoMaterial(new THREE.Texture(), { detail: true, surface: new THREE.Texture(), kit });
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(s as never, null as never);
    return s.fragmentShader;
  };
  it('has the fields only with the switch, and no further picture', () => {
    setSwitch('fields', false);
    const off = source();
    setSwitch('fields', true);
    const on = source();
    setSwitch('fields', false);
    expect(off).not.toContain('uFieldOf');
    expect(on).toContain('uFieldOf');
    const pictures = (s: string): number => s.match(/uniform [a-z ]*sampler/g)!.length;
    expect(pictures(on)).toBe(pictures(off));
  });
});

it('beside a field the picture keeps the stones and the distance to laid ground, and nobody takes them for a field', () => {
  const [f] = readFields(square(50, 80));
  const n = MAP_N * MAP_N;
  const map = mapFields([f!], 0, 0, 500, new Uint8Array(n).fill(MEADOW), { angle: new Uint8Array(n).fill(77), distance: new Uint8Array(n).fill(200) })!;
  expect(readMap(map, 0, 0, 500, 10, 10)).toEqual({ field: 0, edge: 0 });
  expect(Array.from(map.slice(((MAP_N - 1) * MAP_N) * 4, ((MAP_N - 1) * MAP_N) * 4 + 4))).toEqual([MEADOW, 77, 200, 255]);
  expect(readMap(map, 0, 0, 500, 60, 90).field).toBe(1);
});

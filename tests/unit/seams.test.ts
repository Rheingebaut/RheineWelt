import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { atOnce } from '../../src/world/tiles/pace';
import { meetPavements, offWalls, outlines, seams } from '../../src/world/seams';

/** A level rectangle of two triangles. */
function slab(x0: number, z0: number, x1: number, z1: number, y = 0.1): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], 3));
  return g.setIndex([0, 2, 1, 0, 3, 2]);
}
const tile = { x0: 0, z0: 0, size: 50 };

it('the outline of two triangles is one closed line round both', () => {
  const lines = outlines([slab(10, 10, 20, 12)]);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ closed: true });
  expect(lines[0]!.points).toHaveLength(4);
});

it('a pavement between road and lawn gets its stone and worn strip on the lawn side only', async () => {
  const out = await seams([{ geometry: slab(0, 10, 50, 12), kind: 'pave_slabs' }, { geometry: slab(0, 5, 50, 10), kind: 'road_asphalt' }, { geometry: slab(0, 12, 50, 15), kind: 'verge_grass' }], () => 0, tile);
  expect(out.map((s) => s.kind)).toEqual(['kerb', 'path_earth_edge']);
  for (const { geometry } of out) {
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.z).toBeGreaterThan(11.8);
    expect(geometry.boundingBox!.max.z).toBeLessThan(12.5);
    const [P, I] = [geometry.getAttribute('position'), geometry.index!];
    const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(P, I.getX(k));
    expect(new THREE.Triangle(at(0), at(1), at(2)).getNormal(new THREE.Vector3()).y).toBeGreaterThan(0.5); // seen from above
  }
});

it('the edging stone lies on slabs that rise towards the kerb, in its full width', async () => {
  // from the lawn at z = 12 the pavement rises by 10 cm per metre
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.3, 10, 50, 0.3, 10, 50, 0.1, 12, 0, 0.1, 12], 3)).setIndex([0, 2, 1, 0, 3, 2]);
  const out = await seams([{ geometry: g, kind: 'pave_slabs' }, { geometry: slab(0, 5, 50, 10), kind: 'road_asphalt' }, { geometry: slab(0, 12, 50, 15), kind: 'verge_grass' }], () => 0, tile);
  const P = out.find((s) => s.kind === 'kerb')!.geometry.getAttribute('position');
  for (let k = 0; k < P.count; k++) if (P.getZ(k) < 11.98) expect(P.getY(k)).toBeGreaterThan(0.1 + (12 - P.getZ(k)) * 0.1);
});

it('paving on the roof of a tunnel gets no seam down to the trench beside it', async () => {
  const roof = [{ geometry: slab(0, 10, 50, 12, 7), kind: 'path_paving' }];
  const yards = (): number => 0;
  // its edging stone stays on the roof, and nothing hangs down
  for (const ground of [0, 5.5, 9]) {
    const made = await seams(roof, () => ground, tile, yards);
    expect(made.map((s) => s.kind)).toEqual(['kerb']);
    const P = made[0]!.geometry.getAttribute('position');
    for (let i = 0; i < P.count; i++) expect(Math.abs(P.getY(i) - 7)).toBeLessThan(0.1);
  }
  // a step is no other level
  expect((await seams(roof, () => 6.7, tile, yards)).map((s) => s.kind)).toEqual(['kerb', 'path_earth_edge', 'yard_paving']);
});

it('paving that hangs from the roof down the wall is taken out, a steep ramp stays', () => {
  const sheet = (run: number, fall: number): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 7, 0, 4, 7, 0, 4, 7, 3, 0, 7, 3, 4 + run, 7 - fall, 0, 4 + run, 7 - fall, 3], 3));
    g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4]);
    return g;
  };
  const counts = ([[2, 6.6], [6, 3], [0.05, 0.12]] as const).map(([run, fall]) => {
    const g = sheet(run, fall);
    atOnce(offWalls(g, () => true));
    return g.index!.count / 3;
  });
  expect(counts).toEqual([2, 4, 4]); // a wall, a ramp, a kerb
  const terrace = sheet(2, 6.6);
  atOnce(offWalls(terrace, () => false));
  expect(terrace.index!.count / 3).toBe(4);
});

it('no edging stone climbs from one level of paving to the other', async () => {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 7, 10, 20, 7, 10, 22, 0.1, 10, 40, 0.1, 10, 40, 0.1, 12, 22, 0.1, 12, 20, 7, 12, 0, 7, 12], 3));
  g.setIndex([0, 7, 6, 0, 6, 1, 1, 6, 5, 1, 5, 2, 2, 5, 4, 2, 4, 3]);
  const made = await seams([{ geometry: g, kind: 'path_paving' }], () => 0, tile);
  const { geometry } = made.find((s) => s.kind === 'kerb')!;
  const [P, I] = [geometry.getAttribute('position'), geometry.index!];
  for (let k = 0; k < I.count; k += 3) {
    const ys = [0, 1, 2].map((q) => P.getY(I.getX(k + q)));
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.2);
  }
});

describe('a path that leads to a pavement', () => {
  it('goes up to it at its end and nowhere else', async () => {
    const sheet = (kind: string, x0: number, x1: number, y: number): { kind: string; geometry: THREE.BufferGeometry } => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, 0, x1, y, 0, x1, y, 3, x0, y, 3], 3));
      geometry.setIndex([0, 2, 1, 0, 3, 2]);
      return { kind, geometry };
    };
    const [pavement, drive, deck] = [sheet('pave_slabs', 0, 2, 1.07), sheet('drive_sett', 2, 6, 1), sheet('path_asphalt', -3, 0, 2)];
    expect(await meetPavements([pavement, drive, deck])).toBe(2);
    const P = drive.geometry.getAttribute('position');
    expect([0, 1, 2, 3].map((k) => Math.round(P.getY(k) * 100))).toEqual([107, 100, 100, 107]);
    expect(deck.geometry.getAttribute('position').getY(1)).toBe(2);
  });
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { besideLinks, dressLinks, sections } from '../../src/world/tunnel-links';

const sheet = (kind: string, corners: number[][]): { kind: string; geometry: THREE.BufferGeometry } => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return { kind, geometry };
};
const flat = (kind: string, y: number) => sheet(kind, [[-7450, y, -7400], [-7450, y, -7050], [-7200, y, -7050], [-7200, y, -7400]]);
/** A wall 4.2 m to the right of the last long piece of the western link, which has none on its left. */
const wall = () => {
  const [ax, az, bx, bz] = [-7302.3, -7321.3, -7331.1, -7278.7];
  const l = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [(-(bz - az) / l) * 4.2, ((bx - ax) / l) * 4.2];
  return sheet('concrete_light', [[ax + nx, 29, az + nz], [bx + nx, 29, bz + nz], [bx + nx, 36, bz + nz], [ax + nx, 36, az + nz]]);
};

describe('the links of the tunnel under the bank', () => {
  it('has a cross section every metre, square to the way', () => {
    const cuts = sections([[0, 0], [0, -10], [10, -10]]);
    expect(cuts).toHaveLength(21);
    expect(cuts[5]!.n.map((v) => Math.round(v) + 0)).toEqual([1, 0]); // to the right of a way north is east
    expect(Math.hypot(...cuts[10]!.n)).toBeCloseTo(Math.SQRT2); // longer in the bend
  });
  it('leaves every other tile alone', async () => {
    expect(await dressLinks('0_0', [flat('road_asphalt', 30)])).toBeNull();
  });
  it('lays a kerb only where there is a wall, on the road and not above it', async () => {
    const { parts, streets } = (await dressLinks('-15_-15', [flat('road_asphalt', 30), flat('soffit', 35), wall()]))!;
    const P = parts.find((p) => p.kind === 'concrete')!.geometry.getAttribute('position');
    const N = parts.find((p) => p.kind === 'concrete')!.geometry.getAttribute('normal');
    expect(P.count).toBeGreaterThan(100);
    for (let i = 0; i < P.count; i++) {
      expect(P.getY(i)).toBeCloseTo(30.12);
      expect(N.getY(i)).toBeCloseTo(1);
      expect(P.getZ(i)).toBeLessThan(-7265); // the other link has no walls here
    }
    for (const kind of ['tunnel_lamp', 'steel_dark']) {
      const Y = parts.find((p) => p.kind === kind)!.geometry.getAttribute('position');
      for (let i = 0; i < Y.count; i++) expect(Y.getY(i)).toBeGreaterThan(34.5);
    }
    expect(streets.map((s) => s.kind)).toEqual(['mark_area', 'mark_area', 'mark_area']);
  });
});

it('a place at the end of a link is beside it, one on the bank of the old town is not', () => {
  const beside = besideLinks('-15_-15')!;
  expect([beside(-7331, -7198), beside(-7360, -7290)]).toEqual([true, false]);
  expect(besideLinks('-14_-18')).toBeNull();
});

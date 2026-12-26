// The look of tracks (src/world/tracks.ts): what is made of the bare strips, and that nothing moves.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { dressTracks, evenHeight, readSleepers, type Surface } from '../../src/world/tracks';

const geometry = (pos: number[], uv: number[], index: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g.setIndex(index);
};
/** 30 m of straight track along x at z = 0, as tools/bake/roads_geom.py writes it; the ground has bumps. */
const bump = (x: number): number => 40 + 0.05 * Math.sin(x * 2.1);
function strip(at: number, edges: [number, number, number][], step: number): THREE.BufferGeometry {
  const [pos, uv, idx]: number[][] = [[], [], []];
  for (let x = 0; x <= 30; x += step) for (const [t, up, u] of edges) (pos!.push(x, bump(x) + up, at + t), uv!.push(u, x));
  const n = edges.length;
  for (let i = 0; i < 30 / step; i++) for (let k = 0; k + 1 < n; k++) idx!.push(i * n + k, i * n + k + 1, (i + 1) * n + k, (i + 1) * n + k, i * n + k + 1, (i + 1) * n + k + 1);
  return geometry(pos!, uv!, idx!);
}
function railway(): Surface[] {
  const [pos, uv, idx]: number[][] = [[], [], []];
  for (let x = 0.3; x < 30; x += 0.6) {
    const n = pos!.length / 3;
    for (const [a, z] of [[-0.13, -1.3], [-0.13, 1.3], [0.13, 1.3], [0.13, -1.3]] as const) (pos!.push(x + a, bump(x) + 0.055, z), uv!.push(x + a, z));
    idx!.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const rail: [number, number, number][] = [[-0.036, 0.03, 0], [-0.034, 0.2, 0.17], [0.034, 0.2, 0.238], [0.036, 0.03, 0.408]];
  return [{ kind: 'sleeper', geometry: geometry(pos!, uv!, idx!) }, { kind: 'rail', geometry: strip(-0.7525, rail, 5) }, { kind: 'rail', geometry: strip(0.7525, rail, 5) },
    { kind: 'ballast', geometry: strip(0, [[-2.3, 0.03, 0], [0, 0.03, 2.3], [2.3, 0.03, 4.6]], 2) }];
}
const box = (list: Surface[], kind: string): THREE.Box3 => {
  const b = new THREE.Box3();
  for (const s of list) if (s.kind === kind) b.union(new THREE.Box3().setFromBufferAttribute(s.geometry.getAttribute('position') as THREE.BufferAttribute));
  return b;
};

describe('railway', () => {
  it('finds every sleeper once', () => expect(readSleepers([railway()[0]!.geometry])).toHaveLength(50));

  it('evens the bumps of the ground along the track', () => {
    const even = evenHeight(readSleepers([railway()[0]!.geometry]));
    for (let x = 5; x < 25; x++) expect(Math.abs(even(x, 0)!.y - 40)).toBeLessThan(0.012);
  });

  it('keeps the rails where they were and gives them a foot', () => {
    const b = box(dressTracks(railway()), 'rail');
    expect(b.max.z).toBeCloseTo(0.7525 + 0.074, 2);
    expect(b.min.z).toBeCloseTo(-0.7525 - 0.074, 2);
    expect(b.max.y).toBeGreaterThan(40.17);
    expect(b.max.y).toBeLessThan(40.25);
  });

  it('lets the ballast run out beyond the edge, all corners finite', () => {
    const out = dressTracks(railway());
    expect(box(out, 'ballast_edge').max.z).toBeCloseTo(2.95, 1);
    for (const { geometry: g } of out) for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('tram', () => {
  const rail: [number, number, number][] = [[-0.055, -0.03, 0], [-0.05, 0.008, 0.038], [0.05, 0.008, 0.138], [0.055, -0.03, 0.177]];
  const tram = (): Surface[] => [{ kind: 'tram_rail', geometry: strip(-0.7525, rail, 1.5) }, { kind: 'tram_rail', geometry: strip(0.7525, rail, 1.5) }, { kind: 'tram_bed', geometry: strip(0, [[-1.35, 0, 0], [1.35, 0, 2.7]], 1.5) }];

  it('has the groove on the inner side of both rails and one strip of setts', () => {
    const out = dressTracks(tram(), [{ line: [0, 0, 30, 0] }]);
    const g = out.find((s) => s.kind === 'track_groove')!.geometry;
    const [P, U] = [g.getAttribute('position'), g.getAttribute('uv')];
    for (let i = 0; i < P.count; i++) expect(Math.abs(P.getZ(i))).toBeCloseTo(0.7735 - U.getX(i), 3);
    expect(out.some((s) => s.kind === 'track_sett')).toBe(true);
    expect(out.some((s) => s.kind === 'track_asphalt' || s.kind === 'tram_rail')).toBe(false);
  });

  it('leaves trams alone where no tracks are mapped', () => expect(dressTracks(tram()).map((s) => s.kind)).toEqual(tram().map((s) => s.kind)));
});

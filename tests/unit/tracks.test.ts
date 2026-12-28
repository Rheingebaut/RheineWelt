// The look of tracks (src/world/tracks.ts): what is made of the bare strips, and that nothing moves.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { dressing, dressTracks, type Surface } from '../../src/world/tracks';
import { pointsOf } from '../../src/world/tracks/lines';
import { now } from '../../src/world/tracks/mesh';
import { kerbGone, sweptBy } from '../../src/world/tracks/gone';
import { evened, readSleepers, shared } from '../../src/world/tracks/railway';
import { sleeper } from '../../src/world/tracks/ballast';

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
  it('finds every sleeper once', () => expect(now(readSleepers([railway()[0]!.geometry]))).toHaveLength(50));

  it('evens the bumps of the ground along the track', () => {
    const even = now(evened(now(readSleepers([railway()[0]!.geometry]))));
    for (let x = 5; x < 25; x++) expect(Math.abs(even(x, 0)!.y - 40)).toBeLessThan(0.012);
  });

  it('keeps the rails where they were, as high as the trains run, and gives them a foot', () => {
    const b = box(dressTracks(railway()), 'rail');
    expect(b.max.z).toBeCloseTo(0.7525 + 0.072, 2);
    expect(b.min.z).toBeCloseTo(-0.7525 - 0.072, 2);
    expect(b.max.y).toBeGreaterThan(40.18);
    expect(b.max.y).toBeLessThan(40.23);
  });

  it('makes fittings and loose stones only on demand, all corners finite', () => {
    const steps = dressing(railway());
    let step = steps.next();
    while (!step.done) step = steps.next();
    const { surfaces, near } = step.value;
    expect(surfaces.map((s) => s.kind).sort()).toEqual(['ballast', 'ballast_edge', 'rail', 'sleeper']);
    expect(new Set(near.map((n) => n.tier))).toEqual(new Set([1, 2]));
    const made = near.flatMap((n) => {
      const making = n.make();
      let part = making.next();
      while (!part.done) part = making.next();
      return part.value;
    });
    expect(new Set(made.map((s) => s.kind))).toEqual(new Set(['sleeper', 'ballast']));
    for (const { geometry: g } of [...surfaces, ...made]) for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
  });

  it('sinks into a street that crosses it, without sleepers there', () => {
    const street: Surface = { kind: 'road_asphalt', geometry: strip(0, [[-6, 0, 0], [6, 0, 12]], 30) };
    const P = street.geometry.getAttribute('position');
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) < 15 ? 13 : 17, 40, P.getZ(i));
    const out = dressTracks([...railway(), street], { rails: [{ line: [0, 0, 30, 0], class: 'rail' }], groundAt: () => 40, isBorder: () => false });
    const top = (kind: string, from: number, to: number): number => {
      let y = -Infinity;
      for (const s of out) if (s.kind === kind) for (let i = 0, Q = s.geometry.getAttribute('position'); i < Q.count; i++) if (Q.getX(i) >= from && Q.getX(i) <= to) y = Math.max(y, Q.getY(i));
      return y;
    };
    expect(top('track_groove', 13, 17)).toBeLessThan(40.03);
    expect(top('rail', 0, 5)).toBeGreaterThan(40.17);
    expect(top('sleeper', 13.2, 16.8)).toBe(-Infinity);
  });

  it('carries two tracks that part on one long sleeper of wood', () => {
    const two = now(shared([sleeper(0, 0, 40, 1, 0), sleeper(0.1, 1.5, 40, 1, 0), sleeper(0.6, 0, 40, 1, 0), sleeper(0, 4.5, 40, 1, 0)]));
    expect(two).toHaveLength(3);
    expect(two[0]!.hi - two[0]!.lo).toBeCloseTo(4.1, 5);
    expect(two[0]!.wood).toBe(true);
    expect(two[2]!.wood).toBe(false);
  });

  it('finds the points where one track becomes two, and none where two lines only meet', () => {
    const p = pointsOf([{ line: [0, 0, 10, 0, 40, 0] }, { line: [10, 0, 40, 4] }]);
    expect(p.map((q) => q.at)).toEqual([[10, 0]]);
    expect(pointsOf([{ line: [0, 0, 10, 0] }, { line: [10, 0, 40, 4] }])).toEqual([]);
  });
});

describe('tram', () => {
  const rail: [number, number, number][] = [[-0.055, -0.03, 0], [-0.05, 0.008, 0.038], [0.05, 0.008, 0.138], [0.055, -0.03, 0.177]];
  const tram = (): Surface[] => [{ kind: 'tram_rail', geometry: strip(-0.7525, rail, 1.5) }, { kind: 'tram_rail', geometry: strip(0.7525, rail, 1.5) }, { kind: 'tram_bed', geometry: strip(0, [[-1.35, 0, 0], [1.35, 0, 2.7]], 1.5) }];
  const lay = (...more: Surface[]): ReturnType<typeof run> => run([...tram(), ...more]);
  const run = (items: Surface[], area?: { x0: number; z0: number; size: number }) => {
    const steps = dressing(items, { rails: [{ line: [0, 0, 30, 0], class: 'tram' }], groundAt: bump, isBorder: () => false, area });
    let s = steps.next();
    while (!s.done) s = steps.next();
    return { kinds: [...new Set(s.value.surfaces.filter((q) => q.geometry.index!.count).map((q) => q.kind))].sort(), ...s.value };
  };

  it('has the groove on the inner side of both rails', () => {
    const g = lay({ kind: 'road_asphalt', geometry: strip(0, [[-3, 0, 0], [3, 0, 6]], 1.5) }).surfaces.find((s) => s.kind === 'track_groove')!.geometry;
    const [P, U] = [g.getAttribute('position'), g.getAttribute('uv')];
    for (let i = 0; i < P.count; i++) expect(Math.abs(P.getZ(i))).toBeCloseTo(0.7735 - U.getX(i), 3);
  });

  it('leaves a street as it is and gives the bed beside it the same surface', () =>
    expect(lay({ kind: 'road_asphalt', geometry: strip(0, [[-3, 0.01, 0], [0.5, 0.01, 3.5]], 1.5) }).kinds).toEqual(['road_asphalt', 'track_groove']));

  it('lies in grass up to the kerb on a strip beside a street', () => {
    const out = lay({ kind: 'road_asphalt', geometry: strip(6, [[-3, 0, 0], [3, 0, 6]], 1.5) });
    expect(out.kinds).toEqual(['road_asphalt', 'track_groove', 'verge_grass']);
    expect(out.grass.length).toBeGreaterThan(15);
    expect(out.grass[5]!.room.map((v) => Math.round(v)).sort()).toEqual([1, 3]);
  });

  it('lies on sleepers in ballast on a way of its own', () => {
    const { kinds } = lay();
    expect(kinds).toEqual(['ballast', 'ballast_edge', 'rail', 'sleeper']);
  });

  it('cuts an island with its kerb out of the way of the tram and lays one field of setts to the street', () => {
    const island: Surface = { kind: 'bank_paved', geometry: strip(0.6, [[-2.2, 0.1, 0], [1.2, 0.1, 3.4]], 1.5) };
    const kerb: Surface = { kind: 'kerb', geometry: strip(0.6, [[-2.35, 0.11, 0], [-2.2, 0.11, 0.15]], 1.5) };
    const lane = (z: number): Surface => ({ kind: 'road_asphalt', geometry: strip(z, [[-2, 0, 0], [2, 0, 4]], 1.5) });
    const out = lay(island, kerb, lane(-3.75), lane(3.8));
    expect(out.kinds).toEqual(['road_asphalt', 'track_groove', 'track_sett', 'track_sill']);
    for (const q of out.surfaces) if (/^(bank|kerb)/.test(q.kind)) expect(q.geometry.index!.count).toBe(0);
    const g = out.surfaces.find((q) => q.kind === 'track_sett')!.geometry;
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeCloseTo(1.8, 0);
    expect(g.boundingBox!.min.z).toBeCloseTo(-1.75, 0);
  });

  it('has no pit where its own surface meets the street as it is', () => {
    const half = strip(0, [[-2, 0.1, 0], [2, 0.1, 4]], 1.5);
    half.setIndex(Array.from(half.index!.array).slice(0, half.index!.count / 2));
    const { surfaces } = lay({ kind: 'bank_paved', geometry: half }, { kind: 'road_asphalt', geometry: strip(0, [[-6, 0, 0], [6, 0, 12]], 1.5) });
    const low = surfaces.filter((q) => /^(road|track_sett)/.test(q.kind)).flatMap(({ geometry: g }) => Array.from(g.index!.array, (i) => g.getAttribute('position').getY(i)));
    expect(Math.min(...low)).toBeGreaterThan(39.8);
  });

  it('runs on to the edge of the tile and is cut there', () => {
    const out = run([...tram(), { kind: 'bank_paved', geometry: strip(0, [[-2, 0.1, 0], [2, 0.1, 4]], 1.5) }], { x0: 0, z0: -15, size: 30 });
    const drawn = out.surfaces.filter((q) => q.kind === 'track_sett').flatMap(({ geometry: g }) => Array.from(g.index!.array, (i) => g.getAttribute('position').getX(i)));
    expect([Math.min(...drawn), Math.max(...drawn)].map((v) => Number(v.toFixed(3)))).toEqual([0, 30]);
  });

  it('meets the next tile at one height on a slope, whatever lies under the tracks there', () => {
    const slope = (x: number): number => 40 + 0.03 * x;
    const sloping = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
      const P = g.getAttribute('position');
      for (let k = 0; k < P.count; k++) P.setY(k, P.getY(k) - bump(P.getX(k)) + slope(P.getX(k)));
      return g;
    };
    const items = [...tram(), { kind: 'road_asphalt', geometry: strip(0, [[-6, 0.042, 0], [6, 0.042, 12]], 1.5) }, { kind: 'bank_paved', geometry: strip(0, [[-2, 0.1, 0], [2, 0.1, 4]], 1.5) }];
    for (const i of items) sloping(i.geometry);
    const steps = dressing(items, { rails: [{ line: [0, 0, 30, 0], class: 'tram' }], groundAt: slope, isBorder: () => false, area: { x0: 0, z0: -15, size: 30 } });
    let s = steps.next();
    while (!s.done) s = steps.next();
    const ends = s.value.surfaces.filter((q) => q.kind === 'track_sett').flatMap(({ geometry: g }) => Array.from(g.index!.array, (i) => [g.getAttribute('position').getX(i), g.getAttribute('position').getY(i)] as const)).filter(([x]) => x < 0.001 || x > 29.999);
    expect(ends.length).toBeGreaterThan(5);
    for (const [x, y] of ends) expect(Math.abs(y - slope(x) - 0.042)).toBeLessThan(0.004);
  });

  it('leaves trams alone where no tracks are mapped', () => expect(dressTracks(tram()).map((s) => s.kind)).toEqual(tram().map((s) => s.kind)));
});

describe('what stands in the way of a tram', () => {
  const line = [0, 0, 50, 0];
  const tram = [{ class: 'tram', line }];

  it('drops the kerbs of an island that a tram runs over, and keeps those of the pavement beside the lane', () => {
    const gone = kerbGone(tram);
    expect(gone({ x: 20, z: 1, nx: 0, nz: 1 })).toBe(true); // under the tram
    expect(gone({ x: 20, z: 3, nx: 0, nz: -1 })).toBe(true); // the island lies towards the track
    expect(gone({ x: 20, z: 3, nx: 0, nz: 1 })).toBe(false); // the pavement lies away from it
    expect(gone({ x: 20, z: 9, nx: 0, nz: -1 })).toBe(false);
    // an island between two tracks, seen from the nearer one
    expect(kerbGone([...tram, { class: 'tram', line: [0, 5.5, 50, 5.5] }])({ x: 20, z: 1.9, nx: 0, nz: 1 })).toBe(true);
  });

  it('knows where trams run, and leaves railways, old sidings and tunnels alone', () => {
    expect(sweptBy(tram)(20, 1.4)).toBe(true);
    expect(sweptBy(tram)(20, 2)).toBe(false);
    for (const r of [{ class: 'rail', line }, { class: 'disused', line }, { class: 'tram', line, tunnel: true as const }]) expect(sweptBy([r])(20, 0)).toBe(false);
  });
});

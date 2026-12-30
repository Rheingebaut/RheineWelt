import { describe, expect, it } from 'vitest';
import { Form } from '../../../../src/world/boulevard/form';
import { buildArcades } from '../../../../src/world/koenigsallee/arcades';
import { buildFootbridge, buildRoadBridge } from '../../../../src/world/koenigsallee/bridges';
import { pave } from '../../../../src/world/koenigsallee/ground';
import { crest, edge, FOOT, inAvenue, paved, pieces, plainGone, promenade, ROAD, slabs, STREET } from '../../../../src/world/koenigsallee/plan';
import { buildBanks } from '../../../../src/world/koenigsallee/street';
import { floors } from '../../../../src/world/koenigsallee/tile';
import { ARCADE_FRONTS, ARCADES, hiddenByArcades } from '../../../../src/world/koenigsallee/walls';
import { RaisedGround } from '../../../../src/world/raised';

const finite = (f: Form): boolean => [...f.geometry().getAttribute('position').array].every(Number.isFinite);

describe('the moat', () => {
  it('has its banks on both sides of the water, and the crest behind them', () => {
    for (let z = -8220; z < -7650; z += 10) {
      expect(edge('east', z) - edge('west', z)).toBeGreaterThan(18);
      expect(crest('east', z)).toBeGreaterThan(edge('east', z));
      expect(crest('west', z)).toBeLessThan(edge('west', z));
    }
  });
  it('leaves the bridges open in kerb and railing', () => {
    for (const side of ['east', 'west'] as const) for (const [a, b] of pieces(side)) {
      expect(b).toBeGreaterThan(a);
      for (const z of [FOOT.middle[1], ROAD.middle[1], -8121]) expect(a < z && b > z).toBe(false);
    }
  });
  it('is paved from the crest to the street, but not on the bank or in the water', () => {
    expect(paved(crest('east', -7900) + 4, -7900)).toBe(true);
    expect(paved(crest('west', -7900) - 4, -7900)).toBe(true);
    expect(paved(edge('east', -7900) + 1, -7900)).toBe(false);
    expect(paved(-6104, -7900)).toBe(false);
    expect(paved(-6119, -7625)).toBe(true);
  });
  it('has a promenade in pieces that do not overlap, off the roads of both bridges', () => {
    const inside = (x: number, z: number): number => promenade().filter((o) => {
      const turns = o.map(([ax, az], i) => { const [bx, bz] = o[(i + 1) % 4]!; return (bx - ax) * (z - az) - (bz - az) * (x - ax); });
      return turns.every((v) => v > 0) || turns.every((v) => v < 0);
    }).length;
    for (let z = -8200.3; z < -7650; z += 7) for (const side of ['east', 'west'] as const) expect(inside(crest(side, z) + (side === 'east' ? 2 : -2), z)).toBeLessThan(2);
    expect(inside(crest('east', -7880.3) + 2, -7880.3)).toBe(1);
    expect(inside(crest('east', ROAD.middle[1]) + 2, ROAD.middle[1])).toBe(0);
  });
  it('knows which trees are between its house fronts', () => {
    expect(inAvenue(-6080, -8050)).toBe(true);
    expect(inAvenue(-6200, -8050)).toBe(false);
  });
});

describe('the ground plan', () => {
  it('turns lawn into paving and leaves water, streets and houses', () => {
    const n = 1024;
    const [x0, z0, metres] = [-6500, -8000, 500 / 1024];
    const at = (x: number, z: number): number => Math.floor((z - z0) / metres) * n + Math.floor((x - x0) / metres);
    const classes = new Uint8Array(n * n).fill(4);
    const [lawn, water, street, bank] = [at(crest('east', -7900) + 5, -7900), at(-6104, -7900), at(crest('east', -7900) + 9, -7900), at(edge('east', -7900) + 2, -7900)];
    classes[water] = 8;
    classes[street] = 1;
    const g = { classes, angle: new Uint8Array(n * n), distance: new Uint8Array(n * n) };
    expect(pave(g, x0, z0, metres)).toBeGreaterThan(5000);
    expect([classes[lawn], classes[water], classes[street], classes[bank]]).toEqual([2, 8, 1, 4]);
    expect(g.distance[lawn]).toBeGreaterThan(200);
    expect(g.distance[bank]).toBeLessThan(128);
  });
});

describe('the bridges', () => {
  it('have floors that carry whoever crosses them', () => {
    const ground = new RaisedGround(0.003);
    ground.add(floors());
    expect(ground.topAt(FOOT.middle[0], FOOT.middle[1])).toBeCloseTo(STREET.foot.deck, 2);
    const [x, z] = ROAD.at(0, 9);
    expect(ground.topAt(x, z)).toBeCloseTo(STREET.road.deck, 2);
    expect(slabs()).toHaveLength(2);
  });
  it('take only the plain concrete away', () => {
    expect(plainGone('concrete')).toHaveLength(1);
    expect(plainGone('road_asphalt')).toHaveLength(0);
  });
  it('are built, and nothing solid stands on the way across', () => {
    const [a, b] = [new Form([-6110, 36, -7803]), new Form([-6102, 36, -7972])];
    const solids = [...buildFootbridge(a), ...buildRoadBridge(b)];
    expect(finite(a) && finite(b)).toBe(true);
    expect(a.triangles).toBeLessThan(25000);
    expect(b.triangles).toBeLessThan(40000);
    for (const line of [FOOT, ROAD]) for (let t = -line.long / 2; t <= line.long / 2; t += 0.5) {
      const [x, z] = line.at(t, 0);
      const hit = solids.some((s) => {
        const [dx, dz] = [x - s.x, z - s.z];
        const [c, q] = [Math.cos(s.rotation ?? 0), Math.sin(s.rotation ?? 0)];
        return Math.abs(dx * c - dz * q) < s.hx && Math.abs(dx * q + dz * c) < s.hz && s.y1 > 37;
      });
      expect(hit).toBe(false);
    }
  });
  it('the banks between them too', () => {
    const f = new Form([-6097, 36, -7880]);
    expect(buildBanks(f, -7960, -7800, () => 36).length).toBeGreaterThan(50);
    expect(finite(f)).toBe(true);
  });
});

describe('the arcades', () => {
  it('have their streets outside', () => {
    for (const { frame } of ARCADE_FRONTS) {
      const p = frame.at(frame.long / 2, 5);
      const [cx, cz] = [-5960, -8235];
      const q = frame.at(frame.long / 2, 0);
      expect(Math.hypot(p.x - cx, p.z - cz)).toBeGreaterThan(Math.hypot(q.x - cx, q.z - cz));
    }
  });
  it('hide the old windows on the wall and nothing across the street', () => {
    const p = ARCADE_FRONTS[0]!.frame.at(20, 0);
    expect(hiddenByArcades(p.x, p.z, 45)).toBe(true);
    const q = ARCADE_FRONTS[0]!.frame.at(20, 12);
    expect(hiddenByArcades(q.x, q.z, 45)).toBe(false);
    // a window hanging in the way through goes, one above it stays
    expect([38, 45].map((y) => hiddenByArcades(-5955, -8229.8, y))).toEqual([true, false]);
  });
  it('are built', () => {
    const f = new Form([ARCADES.tower[0], 36, ARCADES.tower[1]]);
    const solids = buildArcades(f);
    const stands = (x: number, z: number): boolean => solids.some((s) => {
      const [dx, dz, c, q] = [x - s.x, z - s.z, Math.cos(s.rotation ?? 0), Math.sin(s.rotation ?? 0)];
      return Math.abs(dx * c - dz * q) <= s.hx && Math.abs(dx * q + dz * c) <= s.hz;
    });
    // nobody walks through a shop front, everybody through the way in
    for (const { frame } of ARCADE_FRONTS) for (let t = 0.5; t < frame.long; t += 0.5) {
      const p = frame.at(t, 0.1);
      expect(stands(p.x, p.z)).toBe(true);
    }
    for (let t = 0; t < 40; t += 0.2) expect(stands(-5999 + 0.929 * t, -8246.5 + 0.369 * t)).toBe(false);
    expect(finite(f)).toBe(true);
    expect(f.triangles).toBeLessThan(40000);
  });
});

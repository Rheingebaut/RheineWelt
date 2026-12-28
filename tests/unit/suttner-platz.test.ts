// The square behind the main station (src/world/suttner-platz/): one can walk from the station through every way out.
import { describe, expect, it } from 'vitest';
import { buildGlass, buildHands, buildHouses, buildLight, buildNear, buildWater, paving, roofs } from '../../src/world/suttner-platz/build';
import { floorAt, FRAME, free, gone, HOUSES, LOOK, MAP, people, posts, solids, strips, toLine, tunnels, upright, WALLS, within, YARD, type P2 } from '../../src/world/suttner-platz/plan';
import { inside } from '../../src/world/openings';
import { localOf, worldOf } from '../../src/world/underground/plan';

const cross = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const meet = (a: P2, b: P2, c: P2, d: P2): boolean => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
/** Is there nothing in the way of a person from a to b, at the height of his chest? */
function walks(a: P2, b: P2): string {
  for (const w of upright()) if (w.y0 < floorAt(a[0]) + 1.6 && w.y1 > floorAt(a[0]) + 0.6 && meet(a, b, w.a, w.b)) return `wall ${w.a} ${w.b}`;
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (const o of solids()) {
    const [t, u] = localOf(FRAME, o.x, o.z);
    // boxes turned any way: a round of their longer half is enough for posts
    const r = Math.min(o.hx, o.hz) + 0.35;
    const turn = o.rotation! - Math.atan2(-FRAME.dz, FRAME.dx);
    const along: [P2, P2] = o.hx > o.hz ? [[t - Math.cos(turn) * o.hx, u + Math.sin(turn) * o.hx], [t + Math.cos(turn) * o.hx, u - Math.sin(turn) * o.hx]] : [[t - Math.sin(turn) * o.hz, u - Math.cos(turn) * o.hz], [t + Math.sin(turn) * o.hz, u + Math.cos(turn) * o.hz]];
    for (let d = 0; d <= long; d += 0.3) if (toLine([a[0] + ((b[0] - a[0]) * d) / long, a[1] + ((b[1] - a[1]) * d) / long], along) < r) return `thing at ${t.toFixed(1)}, ${u.toFixed(1)}`;
  }
  return '';
}

/** Metres from a line. */
function offLine([a, b]: P2, [c, d]: P2, t: number, u: number): number {
  const k = Math.max(0, Math.min(1, ((t - a) * (c - a) + (u - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
  return Math.hypot(a + (c - a) * k - t, b + (d - b) * k - u);
}

describe('the square behind the main station', () => {
  it('lets one walk out of the station, across the square and through all four ways', () => {
    const [c, mid]: [P2, P2] = [[-120, 0], [-142, 0]];
    expect(walks([-101.5, 0], c)).toBe('');
    expect(walks(c, mid)).toBe('');
    for (const w of LOOK.ways) {
      const [f, b] = [w.front, w.back].map(([p, q]): P2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) as [P2, P2];
      const l = Math.hypot(f[0] - b[0], f[1] - b[1]);
      const before: P2 = [f[0] + ((f[0] - b[0]) / l) * 6, f[1] + ((f[1] - b[1]) / l) * 6];
      expect(within(YARD, ...before), `${f}`).toBe(true);
      expect(walks(before, [b[0] - (f[0] - b[0]) / l, b[1] - (f[1] - b[1]) / l]), `${w.kind} at ${f}`).toBe('');
    }
  });

  it('paves the whole yard once, level at the station and without steps', () => {
    const area = (r: readonly P2[]): number => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * p[1], 0)) / 2;
    const sum = paving().reduce((n, { p }) => n + area(p.map(([t, , u]): P2 => [t, u])), 0);
    expect(sum).toBeCloseTo(area(YARD), 0);
    expect(floorAt(-101)).toBe(FRAME.floor);
    for (let t = -100; t > -196; t -= 0.1) expect(Math.abs(floorAt(t) - floorAt(t - 0.1))).toBeLessThan(0.01);
    for (const q of strips()) for (const [t, y] of q) expect(Math.abs(y - floorAt(t))).toBeLessThan(0.4);
  });

  it('closes the square with walls, apart from the ways out', () => {
    for (const o of tunnels()) for (const w of LOOK.ways.filter((v) => inside(o, ...((q) => [q.x, q.z] as const)(worldOf(FRAME, ...v.front[0]))))) expect(w.back.every(([t, u]) => inside(o, worldOf(FRAME, t, u).x, worldOf(FRAME, t, u).z))).toBe(true);
    expect(tunnels().length).toBe(LOOK.ways.length);
    // from the middle outwards in every direction there is a wall or a way
    for (let i = 0; i < 360; i += 3) {
      const far: P2 = [-142 + Math.cos((i * Math.PI) / 180) * 90, -2 + Math.sin((i * Math.PI) / 180) * 90];
      const hit = upright().some((w) => w.y1 > 41 && meet([-142, -2], far, w.a, w.b)) || LOOK.ways.some((w) => meet([-142, -2], far, ...w.front));
      expect(hit, `${i} degrees`).toBe(true);
    }
    expect(WALLS.filter((w) => w.front).length).toBeGreaterThan(8);
    expect(gone().length).toBeGreaterThanOrEqual(HOUSES.length);
    // every corner of a house that goes lies in what is cut
    for (const h of MAP.houses) for (const [t, u] of h.ring) expect(MAP.gone.some((r) => within(r, t, u) || r.some((a, i) => offLine(a, r[(i + 1) % r.length]!, t, u) < 0.1)), `${h.part} ${t} ${u}`).toBe(true);
    expect(roofs().length).toBeGreaterThan(20);
  });

  it('stands everything on free paving, and nobody in the water', () => {
    for (const p of posts) expect(MAP.basins.some((r) => within(r, p.t, p.u)), `${p.t}, ${p.u}`).toBe(false);
    for (const [t, u] of LOOK.planters) expect(within(YARD, t, u) && !MAP.basins.some((r) => within(r, t, u)), `${t}, ${u}`).toBe(true);
    const all = people();
    expect(all.length).toBeGreaterThan(12);
    expect(all.length).toBeLessThan(60);
    for (const w of all) if (!w.sits) expect(free(...(localOf(FRAME, w.x, w.z) as [number, number]), 0.35)).toBe(true);
  });

  it('is made of sound triangles, and not of too many', () => {
    const sizes = Object.entries({ houses: buildHouses(), near: buildNear(), glass: buildGlass(), water: buildWater(), light: buildLight(), hands: buildHands(100) }).map(([name, g]) => {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) throw new Error(`${name}: no number at ${i}`);
      return [name, (g.index?.count ?? p.count) / 3] as const;
    });
    const all = Object.fromEntries(sizes);
    expect(all.houses, JSON.stringify(all)).toBeLessThan(40000);
    expect(all.near, JSON.stringify(all)).toBeLessThan(80000);
  });
});

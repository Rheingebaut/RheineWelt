import { expect, it } from 'vitest';
import { openCrossings, SLAB, toWall } from '../../src/world/brook-crossings/plan';
import { sampleTile } from '../../src/world/heightgrid';

// a brook along x at z = 50 in a ditch 2 m deep, filled up between x = 46 and 54 where a path crosses
const n = 51;
const made = (dam = true) => {
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = dam && i * 2 >= 46 && i * 2 <= 54 ? 40 : Math.min(40, 38 + Math.max(0, Math.abs(j * 2 - 50) - 2));
  return { x0: 0, z0: 0, size: 100, samples: n, heights };
};
const brook = { id: 'w', kind: 'stream', width: 2, line: [0, 50, 100, 50] };
const path = { id: 'p', line: [50, 44, 50, 56], width: 2, bridge: true, surface: 'asphalt' };
const dig = (t: ReturnType<typeof made>, way = path) => {
  const heights = t.heights.slice();
  return { ...openCrossings(t, heights, [way], [brook], [], () => false), now: { ...t, heights } };
};

it('lets the bed go on below the deck at one height', () => {
  const t = made();
  const { crossings: [c], now } = dig(t);
  expect(c).toBeDefined();
  for (let x = 30; x <= 70; x += 1) expect(sampleTile(now, x, 50)!).toBeCloseTo(38, 1);
  for (const s of c!.sides) {
    expect(s.open[1] - s.open[0]).toBeCloseTo(2, 1);
    expect(s.from).toBeLessThan(s.open[0]);
    expect(s.to).toBeGreaterThan(s.open[1]);
    expect(Math.min(...s.top) - SLAB - s.bed).toBeGreaterThan(1);
  }
  expect(toWall(c!, 50 + c!.sides[1].o, 50) + toWall(c!, 50 - c!.sides[1].o, 50)).toBeCloseTo(0, 1);
});

it('keeps the old ground between the edges as the deck, without a gap', () => {
  const t = made();
  const { deck, crossings: [c], now } = dig(t);
  const v = deck!.vertices;
  for (let i = 0; i < v.length; i += 3) {
    expect(v[i + 1]).toBeCloseTo(sampleTile(t, v[i]!, v[i + 2]!)!, 3);
    expect(Math.abs(v[i]! - 50)).toBeLessThan(c!.sides[1].o + 0.01);
  }
  const covered = (x: number, z: number): boolean => Array.from({ length: deck!.indices.length / 3 }, (_, k) => [0, 1, 2].map((e) => deck!.indices[k * 3 + e]! * 3)).some((p) => {
    const side = p.map((a, e) => { const b = p[(e + 1) % 3]!; return (v[b]! - v[a]!) * (z - v[a + 2]!) - (v[b + 2]! - v[a + 2]!) * (x - v[a]!); });
    return side.every((s) => s >= -1e-4) || side.every((s) => s <= 1e-4);
  });
  for (let z = 40.3; z < 60; z += 0.7) if (sampleTile(t, 50.3, z)! - sampleTile(now, 50.3, z)! > 0.05) expect(covered(50.3, z)).toBe(true);
});

it('leaves bridges alone that have no dam, are too low or too near to the border', () => {
  expect(dig(made(false)).crossings).toEqual([]);
  const low = made();
  low.heights.forEach((h, k) => (low.heights[k] = 38 + (h - 38) * 0.3));
  expect(dig(low).crossings).toEqual([]);
  const t = { ...made(), x0: 47, z0: 0 }; // the way lies 3 m from the border
  expect(dig(t).crossings).toEqual([]);
});

// The ski track of region 0211 as it is laid out: length, room, heights, who stands where.
import { describe, expect, it } from 'vitest';
import bastion from '@region/content/riverside/bastion.json';
import casemates from '@region/content/riverside/casemates.json';
import square from '@region/content/riverside/castle-square.json';
import steps from '@region/content/riverside/castle-steps.json';
import { SkiPlan, ahead, fans, ownGround, shotOver, snowLine } from '../../../src/game/events/ski/plan';
import { joint, pose } from '../../../src/game/events/ski/skier';
import { insideRing } from '../../../src/world/lines';
import { Bank, type Data } from '../../../src/world/riverside/bank';
import { loose } from '../../../src/world/riverside/plan';
import { VENUES } from '../../../src/game/events/ski/venues';

const SIZES = { boulevard: { length: [780, 950], shots: 28, west: [-6120, -8180] }, rhine: { length: [540, 620], shots: 50, west: [-6680, -8300] } } as const;
describe.each(Object.keys(VENUES) as (keyof typeof VENUES)[])('the ski track: %s', (name) => {
  const plan = new SkiPlan(VENUES[name]);
  const { loop, place } = plan;
  const size = SIZES[name];
  it('is a loop as long as the real ones, without kinks', () => {
    expect(loop.length).toBeGreaterThan(size.length[0]);
    expect(loop.length).toBeLessThan(size.length[1]);
    for (let s = 0; s < loop.length; s++) {
      const [a, b] = [loop.at(s), loop.at(s + 1)];
      expect(a.dx * b.dx + a.dz * b.dz, `at ${Math.round(a.x)}, ${Math.round(a.z)}`).toBeGreaterThan(0.95);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1, 1);
    }
  });
  it('runs against the clock: start, range, gate of the penalty loop, west side', () => {
    const from = (s: number): number => ahead(plan.start, s, loop.length);
    expect(from(plan.rangeIn)).toBeLessThan(from(plan.rangeOut));
    expect(from(plan.rangeOut)).toBeLessThan(from(plan.gate));
    expect(from(plan.gate)).toBeLessThan(from(loop.near(size.west[0], size.west[1]).s));
    expect(plan.penalty.length).toBeGreaterThan(55);
  });
  it('a place and its nearest point fit together', () => {
    for (const [s, u] of [[10, 1.2], [300, -2], [520, 0.4]] as const) {
      const p = loop.at(s, u);
      const q = loop.near(p.x, p.z);
      expect(q.s).toBeCloseTo(s, 0);
      expect(q.u).toBeCloseTo(u, 1);
    }
  });
  it('the snow lies over the ground without steps, and the hills can be skied', () => {
    const ground = (x: number, z: number): number => 36 + Math.sin(x * 0.05) * 0.2 + (Math.abs(z + 8121) < 5 ? 0.3 : 0);
    const top = snowLine(plan, ground);
    for (let i = 0; i < top.length; i++) {
      const p = loop.at((i * loop.length) / top.length);
      expect(top[i]!).toBeGreaterThan(ground(p.x, p.z) + 0.05);
      expect(Math.abs(top[(i + 1) % top.length]! - top[i]!)).toBeLessThan(0.17);
    }
    expect(Math.max(...top)).toBeGreaterThan(37.5);
  });
  it('room to the discs, a wall behind them, and nobody stands in between or on the snow', () => {
    expect(place.range.mats - place.range.targets).toBeCloseTo(size.shots, 0);
    expect(place.range.wall).toBeLessThan(place.range.targets);
    const people = fans(plan, () => true);
    expect(people.length).toBeGreaterThan(name === 'rhine' ? 350 : 600);
    for (const f of people) {
      expect(shotOver(place, f.x, f.z)).toBe(false);
      if (!f.up) expect(loop.near(f.x, f.z).off).toBeGreaterThan(place.width / 2 + 0.5);
    }
  });
  it('the wall keeps off the track behind it', () => {
    // it is two metres longer than the lanes at each end (`solids` in index.ts)
    const ends = [Math.min(...place.range.lanes) - 2, Math.max(...place.range.lanes) + 2];
    for (const z of [...ends, ...place.range.lanes]) expect(loop.near(place.range.wall - 0.3, z).off).toBeGreaterThan(place.width / 2);
  });
});

it('the promenade course leaves room for its barrier before the river wall', () => {
  const { loop } = new SkiPlan(VENUES.rhine);
  let least = Infinity;
  for (const { line } of [casemates, bastion, steps]) for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k <= 20; k++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    least = Math.min(least, loop.near(a[0]! + ((b[0]! - a[0]!) * k) / 20, a[1]! + ((b[1]! - a[1]!) * k) / 20).off);
  }
  expect(least).toBeGreaterThan(4.4); // the barrier stands at 3.7
});

describe('the furniture of the river bank makes room for the promenade race', () => {
  const plan = new SkiPlan(VENUES.rhine);
  const { loop, penalty, place } = plan;
  const rings = ownGround(plan);
  const taken = (x: number, z: number): boolean => rings.some((r) => insideRing(x, z, r));
  it('nothing stands on the snow, in the range, on the penalty loop or in the people beside them', () => {
    const all = [...square.things.map((t) => [t[1], t[2]] as [number, number]), ...square.benches.map((b) => [b[0], b[1]] as [number, number])];
    const inWay = all.filter(([x, z]) => loop.near(x, z).off < place.width / 2 + 2.7 || penalty.near(x, z).off < 2.5
      || (x > place.range.wall && x < place.range.mats + 2 && z > Math.min(...place.range.lanes) - 2 && z < Math.max(...place.range.lanes) + 2));
    expect(inWay.length).toBeGreaterThan(60);
    expect(inWay.filter(([x, z]) => !taken(x, z))).toEqual([]);
    for (const f of fans(plan, () => true)) expect(taken(f.x, f.z), `${f.x} ${f.z}`).toBe(true);
  });
  it('no trunk of the two rows of planes stands in the snow, and no arch or hill lies under their crowns', () => {
    const bank = new Bank(casemates as unknown as Data);
    // as src/world/riverside sets them: the row of the bank, and that of the walk half a step further
    const walk = square.areas.find((a) => a.id === 'walk')!.rows!.d[0]!;
    const trunks = [[bank.data.trees[0]!, 5], [walk, 8.8]].flatMap(([d, from]) => Array.from({ length: Math.ceil((bank.length - 2 - from!) / 7.6) }, (_, i) => bank.at(from! + i * 7.6, d!)));
    expect(trunks.length).toBeGreaterThan(40);
    for (const t of trunks) {
      expect(loop.near(t.x, t.z).off, `${t.x} ${t.z}`).toBeGreaterThan(place.width / 2 + 0.2);
      for (const { at } of [...place.arches, ...place.hills]) expect(Math.hypot(at[0] - t.x, at[1] - t.z)).toBeGreaterThan(place.width / 2 + 1 + 2.2);
    }
  });
  it('the play test finds benches of the bank where the people stand near the start (tests/play/ski-race.spec.ts)', () => {
    const p = loop.at(plan.start);
    expect(square.benches.filter(([x, z]) => loop.near(x!, z!).off < place.width / 2 + 3 && Math.hypot(x! - p.x, z! - p.z) < 60).length).toBeGreaterThan(2);
  });
  it('the bars below keep their awnings', () => {
    const bank = new Bank(casemates as unknown as Data);
    expect(loose(bank, taken).bars).toHaveLength(casemates.bars.length);
  });
});

describe('a skier', () => {
  it('has limbs of the same length in every moment', () => {
    for (const t of ['skate', 'pole', 'tuck', 'stand', 'aim', 'prone'] as const) for (let k = 0; k < 20; k++) {
      const q = pose(t, k / 20);
      for (const i of [0, 1] as const) {
        const e = joint(q.shoulders[i], q.hands[i], [0.29, 0.28], [0, -1, 0.5]);
        expect(Math.hypot(e[0] - q.shoulders[i][0], e[1] - q.shoulders[i][1], e[2] - q.shoulders[i][2])).toBeCloseTo(0.29, 2);
        expect(Math.hypot(q.hands[i][0] - q.shoulders[i][0], q.hands[i][1] - q.shoulders[i][1], q.hands[i][2] - q.shoulders[i][2]), `${t} ${k}`).toBeLessThan(0.62);
      }
    }
  });
  it('comes back to where a cycle began', () => {
    const [a, b] = [pose('skate', 0), pose('skate', 0.9999)];
    expect(a.hands[0][2]).toBeCloseTo(b.hands[0][2], 1);
    expect(a.feet[1][0]).toBeCloseTo(b.feet[1][0], 1);
  });
});

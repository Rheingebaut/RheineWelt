// Prints the bench's numbers for every vehicle on wheels, and holds the compact car against typical real figures.
//   BENCH=1 node_modules/.bin/vitest run tests/unit/driving/bench.test.ts --maxWorkers=1
//   BENCH_OUT=<file.json> keeps the numbers; BENCH_ALL=1 takes every vehicle.
// Not part of the ordinary test run: the targets say where driving should get to, not where it is.
import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../../../src/player/physics';
import { KINDS, STREET_KINDS } from '../../../src/vehicles/kinds';
import { RAIN, bends, bollard, brakesInBend, hump, kerb, numbers, pulls, stops } from './bench';
import { CLASSES, COMPACT, COMPACTS } from './targets';

const out: Record<string, unknown> = {};
const f = (v: number, d = 1): string => (Number.isFinite(v) ? v.toFixed(d) : '-').padStart(6);

const LANDED = new Set(['car', 'heavy']);
const all = [...KINDS.values(), ...STREET_KINDS.values()].filter((k) => LANDED.has(k.group)).map((k) => k.id);
const FEW = ['car_hatch_b', 'hatch_2000', 'estate', 'hatch', 'sport', 'gt_track', 'offroad', 'van', 'lorry', 'bus_12m', 'bus'];

describe.skipIf(!process.env.BENCH)('driving bench', () => {
  beforeAll(initPhysics);

  it('every vehicle: straight on, stopping, bends', () => {
    console.log('                    0-50  0-100    top | stop50 stop100  wet100 setts50 wsett50 |  g40    g60    g80   g100 | tail60  more60 answer | roll60  drawn |  dive  drawn');
    const table: Record<string, ReturnType<typeof numbers>> = {};
    for (const id of process.env.BENCH_ALL ? all : FEW) {
      const n = (table[id] = numbers(id));
      console.log(`${id.padEnd(18)}${f(n.to50)} ${f(n.to100)} ${f(n.top, 0)} | ${f(n.stop50)}  ${f(n.stop100)}  ${f(n.wet100)}  ${f(n.setts50)}  ${f(n.wetSetts50)} |${f(n.b40!.g, 2)} ${f(n.b60!.g, 2)} ${f(n.b80!.g, 2)} ${f(n.b100!.g, 2)} | ${f(n.b60!.tail)}  ${f(n.b60!.more)} ${f(n.b60!.answer, 2)} | ${f(n.b60!.roll)} ${f(n.b60!.drawn)} |${f(n.dive)} ${f(n.diveDrawn)}`);
    }
    out.vehicles = table;
  });

  it('obstacles', () => {
    console.log('                                up   kept  jolt g  air s heave cm  nose° turned through righted');
    const rows: Record<string, unknown> = {};
    const row = (name: string, o: ReturnType<typeof kerb>): void => {
      rows[name] = o;
      console.log(`${name.padEnd(30)}${f(o.up, 3)} ${f(o.kept, 2)} ${f(o.jolt)} ${f(o.air, 2)} ${f(o.heave)} ${f(o.nose)} ${f(o.turned)}  ${o.through ? 'yes' : 'no '}  ${o.recoveries}`);
    };
    for (const id of ['car_hatch_b', 'sport', 'van', 'bus_12m']) {
      for (const v of [15, 30, 50]) row(`${id} kerb 12 cm ${v}`, kerb(id, v));
      for (const v of [30, 50]) row(`${id} kerb 12 cm ${v} at 60°`, kerb(id, v, 0.12, 60));
      for (const v of [30, 50, 80]) row(`${id} hump 8 cm ${v}`, hump(id, v));
      row(`${id} short hump 8 cm 30`, hump(id, 30, 0.9));
    }
    let [least, worst, rights, hits] = [1, '', 0, 0];
    for (const id of ['car_hatch_b', 'estate', 'sport']) for (const step of [0, 0.12]) for (const v of [10, 20, 30, 45, 60, 90]) for (const off of [0, 0.3, 0.6, 0.75, 0.85, 0.95]) {
      const o = bollard(id, v, off, { step });
      hits++;
      rights += o.recoveries;
      if (o.up < least) [least, worst] = [o.up, `${id} ${v} km/h, ${off} m off, step ${step}`];
    }
    console.log(`bollard: ${hits} hits, least upright ${least.toFixed(3)} (${worst}), had to be righted ${rights} times`);
    out.obstacles = { rows, bollard: { hits, least, worst, rights } };
  });

  it('loose ground, and brakes in a bend', () => {
    const rows: Record<string, unknown> = {};
    for (const id of FEW) {
      const [gravel, grass] = [0.7, 0.6].map((grip) => ({ stop50: stops(id, 50, { grip }).metres, g40: bends(id, 40, { grip }).g }));
      const [dry, wet] = [1, RAIN.asphalt].map((sky) => brakesInBend(id, 70, { sky }));
      rows[id] = { gravel, grass, dry, wet };
      console.log(`${id.padEnd(18)} gravel: stop50 ${f(gravel!.stop50)} g40 ${f(gravel!.g40, 2)}  grass: stop50 ${f(grass!.stop50)} g40 ${f(grass!.g40, 2)}  brakes in a bend from 70: turned ${f(dry!.turned, 0)}° tail ${f(dry!.tail, 0)}° in ${f(dry!.metres)} m, wet ${f(wet!.turned, 0)}° tail ${f(wet!.tail, 0)}° in ${f(wet!.metres)} m`);
    }
    out.loose = rows;
  });

  it('steps and pictures per second', () => {
    const id = 'car_hatch_b';
    const rows: Record<string, unknown> = {};
    const say = (name: string, o: object): void => {
      const b = bends(id, 60, o);
      const n = { to100: pulls(id, o, false).to100, stop50: stops(id, 50, o).metres, stop100: stops(id, 100, o).metres, g60: b.g, answer: b.answer, kerbUp: kerb(id, 30, 0.12, 0, o).jolt };
      rows[name] = n;
      console.log(`${name.padEnd(24)} 0-100 ${f(n.to100, 2)}  stop50 ${f(n.stop50, 2)}  stop100 ${f(n.stop100, 2)}  g60 ${f(n.g60, 3)}  answer ${f(n.answer, 2)}  kerb jolt ${f(n.kerbUp)}`);
    };
    for (const n of [30, 60, 120]) say(`${n} steps a second`, { dt: 1 / n });
    for (const n of [120, 60, 30, 20, 15, 8]) say(`${n} pictures a second`, { pictures: n });
    out.rate = rows;
    if (process.env.BENCH_OUT) writeFileSync(process.env.BENCH_OUT, JSON.stringify(out, null, 1));
  });

  describe.each(COMPACTS)('%s against real compact cars', (id) => {
    let n: ReturnType<typeof numbers>;
    beforeAll(() => void (n = numbers(id)));
    it.each(COMPACT.map((t) => [t.what, t] as const))('%s', (_what, t) => {
      const v = t.of(n);
      expect(v, `${v.toFixed(2)}, wanted ${t.range[0]} to ${t.range[1]}`).toBeGreaterThanOrEqual(t.range[0]);
      expect(v, `${v.toFixed(2)}, wanted ${t.range[0]} to ${t.range[1]}`).toBeLessThanOrEqual(t.range[1]);
    });
  });

  it.each(CLASSES.map((c) => [`${c.id}: ${c.what}`, c] as const))('%s', (_name, c) => {
    expect(c.holds(numbers(c.id), numbers(COMPACTS[0]!))).toBe(true);
  });
});

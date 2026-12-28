// The trains' own sound by numbers: pitches follow the speed, the inverter chops as it should, nothing clicks or runs away,
// a curve squeals, joints knock as the axles pass, and the player in a train takes no steps.
import { describe, expect, test } from 'vitest';
import { RAIL_KINDS } from '../../src/traffic/rails/sound/kinds';
import { RAIL_SOUNDS, railSound, roomOf } from '../../src/traffic/rails/sound/made';
import { curveAt, hallAt, jointsOf, railLevel, wheelsOf, workOf } from '../../src/traffic/rails/sound/rules';
import { AT_REST, RailVoice, type RailState } from '../../src/traffic/rails/sound/voice';
import { RailPath, type RailLine } from '../../src/traffic/rails/path';
import { LOW, NEW, OLD, PAIR, formationsOf } from '../../src/traffic/rails/train';
import { bedsFor, shotsFor, type Scene } from '../../src/audio/world/scene';

const RATE = 32000;
/** Seconds of it in a steady state, the first one left out. */
function hear(kind: string, state: Partial<RailState>, seconds = 2, body = { axles: [] as number[], joints: [] as number[] }): Float32Array {
  const voice = new RailVoice(RATE, RAIL_KINDS[kind]!, body);
  const out = new Float32Array(RATE * (seconds + 1));
  const step = RATE / 20;
  let s = state.s ?? 0;
  for (let i = 0; i < out.length; i += step) {
    voice.set({ ...AT_REST, ...state, s });
    voice.render(out.subarray(i, i + step), new Float32Array(step));
    s += (state.v ?? 0) / 20;
  }
  return out.subarray(RATE);
}
const rms = (d: Float32Array): number => Math.sqrt(d.reduce((n, x) => n + x * x, 0) / d.length);
/** Strength of one pitch (Goertzel). */
function at(d: Float32Array, hz: number): number {
  const k = 2 * Math.cos((2 * Math.PI * hz) / RATE);
  let [a, b] = [0, 0];
  for (const x of d) [a, b] = [x + k * a - b, a];
  return Math.sqrt(Math.max(0, a * a + b * b - k * a * b)) / d.length;
}

describe('the voice', () => {
  test.each(Object.keys(RAIL_KINDS))('%s: sane at every speed, louder when it moves, quiet when it stands', (kind) => {
    const levels = [0, 3, 8, 14, 22, 36].map((v) => {
      const d = hear(kind, { v, pull: v ? 0.8 : 0, curve: 1 / 30, rub: 0.3, inside: 0.5 }, 1);
      expect(d.every((x) => Number.isFinite(x) && Math.abs(x) <= 1)).toBe(true);
      return rms(d);
    });
    expect(levels[0]).toBeLessThan(0.02);
    expect(levels[0]).toBeGreaterThan(0.0005);
    for (const l of levels.slice(1)) expect(l).toBeGreaterThan(levels[0]! * 2);
  });
  test('the gears whine at the pitch of the speed', () => {
    const k = RAIL_KINDS.tram_old!;
    for (const v of [6, 12]) {
      const hz = (v / (Math.PI * k.wheel)) * k.teeth;
      const d = hear('tram_old', { v, pull: 0.6 });
      expect(at(d, hz)).toBeGreaterThan(5 * at(d, hz * 1.21));
    }
  });
  test('the light rail car chops 15 times a turn at one speed and 9 times at a higher one', () => {
    const k = RAIL_KINDS.tram_pair!;
    const current = (v: number): number => (v / (Math.PI * k.wheel)) * k.gear * 2 + 1.2;
    const [slow, fast] = [3, 5.5];
    const [a, b] = [hear('tram_pair', { v: slow, pull: 1 }), hear('tram_pair', { v: fast, pull: 1 })];
    expect(at(a, 15 * current(slow))).toBeGreaterThan(4 * at(a, 9 * current(slow) + 5));
    expect(at(b, 9 * current(fast))).toBeGreaterThan(4 * at(b, 15 * current(fast) + 5));
  });
  test('it hums less when nobody pulls, and motors far along the train are hardly heard', () => {
    const v = 5;
    expect(rms(hear('tram_pair', { v, pull: 0 }))).toBeLessThan(0.6 * rms(hear('tram_pair', { v, pull: 1 })));
    expect(rms(hear('sbahn', { v, pull: 1, motor: 0.05 }))).toBeLessThan(0.5 * rms(hear('sbahn', { v, pull: 1, motor: 1 })));
  });
  test('a tight curve squeals, a wide one and a wet one hardly', () => {
    // above everything the wheels do otherwise
    const high = (s: Partial<RailState>): number => { const d = hear('tram_low', { v: 6, ...s }, 4); let n = 0; for (let hz = 1700; hz < 2400; hz += 0.5) n += at(d.subarray(0, 16000), hz) ** 2; return n; };
    const tight = high({ curve: 1 / 25 });
    expect(tight).toBeGreaterThan(6 * high({ curve: 1 / 300 }));
    expect(tight).toBeGreaterThan(3 * high({ curve: 1 / 25, wet: 1 }));
  });
  test('a joint knocks once for every axle', () => {
    // two axles 5 m apart at 5 m/s: a second between them
    const d = hear('tram_low', { s: 0, v: 5, ear: 5, inside: 1 }, 4, { axles: [2, 7], joints: [12] });
    const quiet = hear('tram_low', { s: 0, v: 5, ear: 5, inside: 1 }, 4, { axles: [2, 7], joints: [] });
    const diff = d.map((x, i) => Math.abs(x - quiet[i]!));
    const hits: number[] = [];
    diff.forEach((x, i) => x > 0.004 && (!hits.length || i - hits.at(-1)! > RATE * 0.5) && hits.push(i));
    expect(hits.length).toBe(2);
    expect((hits[1]! - hits[0]!) / RATE).toBeCloseTo(1, 1);
  });
  test('numbers that are none do not get in', () => {
    const voice = new RailVoice(RATE, RAIL_KINDS.sbahn!, { axles: [1], joints: [] });
    voice.set({ ...AT_REST, v: 10 });
    voice.set({ ...AT_REST, v: NaN });
    const d = new Float32Array(3200);
    voice.render(d, new Float32Array(3200));
    expect(d.every(Number.isFinite)).toBe(true);
  });
});

describe('what it follows', () => {
  const line = (points: [number, number][], more: Partial<RailLine> = {}): RailPath => new RailPath({ ref: 'x', kind: 'tram', to: '', stops: [], line: points.flatMap(([x, z]) => [x, 0, z]), speed: points.map(() => 50), ...more });
  test('axles and motors lie on the train', () => {
    for (const f of [LOW, NEW, OLD, PAIR, ...formationsOf({ kind: 'sbahn', to: 'Köln' } as RailLine), ...formationsOf({ kind: 'sbahn', to: 'Essen' } as RailLine)]) {
      const { axles, motors } = wheelsOf(f.bodies);
      expect(axles.length).toBeGreaterThanOrEqual(6);
      expect(motors.length).toBeGreaterThan(0);
      expect(axles[0]).toBeGreaterThan(0);
      expect(axles.at(-1)).toBeLessThan(f.kind.length);
      for (let i = 1; i < axles.length; i++) expect(axles[i]! - axles[i - 1]!).toBeGreaterThan(1.2);
    }
    expect(wheelsOf(PAIR.bodies).axles.length).toBe(12); // two cars on three bogies each
    expect(wheelsOf(formationsOf({ kind: 'sbahn', to: 'Essen' } as RailLine)[0]!.bodies).motors[0]).toBeGreaterThan(70); // pushed: the engine is far behind the cab
  });
  test('curves by their radius', () => {
    const round = line(Array.from({ length: 60 }, (_, i) => [Math.cos(i / 20) * 40, Math.sin(i / 20) * 40]));
    expect(1 / curveAt(round, 50)).toBeGreaterThan(36);
    expect(1 / curveAt(round, 50)).toBeLessThan(44);
    expect(curveAt(line([[0, 0], [0, 100]]), 50)).toBe(0);
    expect(curveAt(round, 1)).toBe(0);
  });
  test('joints in order, none twice', () => {
    expect(jointsOf(line([[0, 0], [0, 500]]), [{ s: 200 }, { s: 200.5 }, { s: 900 }], [{ from: 97, to: 153 }])).toEqual([100, 150, 200]);
  });
  test('motors brake first, blocks at the end and when it is urgent', () => {
    expect(workOf(12, 0.9, 1)).toMatchObject({ rub: 0 });
    expect(workOf(12, 0.9, 1).pull).toBeGreaterThan(0.9);
    expect(workOf(12, -1, 1)).toEqual({ pull: -1, rub: 0 });
    expect(workOf(12, -2, 1).rub).toBeGreaterThan(0.5);
    expect(workOf(1, -1, 1).pull).toBeCloseTo(0);
    expect(workOf(1, -1, 1).rub).toBeGreaterThan(0.8);
  });
  test('halls end where the platform does; far trains are silent', () => {
    expect(hallAt([{ s: 500 }], 56, 470)).toBe(1);
    expect(hallAt([{ s: 500 }], 56, 700)).toBe(0);
    expect(railLevel(0, 'tram')).toBe(1);
    expect(railLevel(130, 'tram')).toBe(0);
    expect(railLevel(130, 'sbahn')).toBeGreaterThan(0);
  });
});

test('horn, tone and chime are there and in bounds; rooms fade', () => {
  for (const s of RAIL_SOUNDS) {
    const { data } = railSound(s.id);
    expect(data.every((x) => Math.abs(x) < 1)).toBe(true);
    expect(rms(data)).toBeGreaterThan(0.02);
  }
  const r = roomOf(RATE, 1.9, 0.026, 0.45, 0);
  expect(rms(r.subarray(-3200))).toBeLessThan(0.02 * rms(r.subarray(0, 3200)));
});

test('below the ground no bird sings, and in a coach there are no wipers', () => {
  const scene: Scene = { built: 0.5, green: 0.5, forest: 0, river: 50, pond: 9e9, road: 20, motorway: 9e9, tram: 10, rail: 9e9, church: 9e9, school: 9e9, playground: 9e9, hour: 10, season: 'spring', rain: 0.6, snow: 0, wet: 1, puddles: 0, snowCover: 0, wind: 3, roof: false, seat: 'coach', speed: 0 };
  expect(bedsFor({ ...scene, below: true })).toEqual([]);
  expect(shotsFor({ ...scene, below: true })).toEqual([]);
  expect(bedsFor(scene).map((b) => b.id)).not.toContain('wipers');
  expect(bedsFor({ ...scene, seat: 'closed' }).map((b) => b.id)).toContain('wipers');
});

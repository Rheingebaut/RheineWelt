// The driver's cabs of trams, light rail and S-Bahn: every train that can be driven has one, its glass is where the body has glass,
// he sits inside with a free view, every shape is sound, and the instruments tell what the train does.
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { Interior } from '../../src/traffic/rails/cabin';
import { CABS, noseAt, type CabPlan } from '../../src/traffic/rails/cabin/plan';
import { Readings, type Doing } from '../../src/traffic/rails/cabin/readings';
import type { CabGauge } from '../../src/traffic/rails/cab';
import { jobLine, news } from '../../src/traffic/rails/drive';
import type { RailLine } from '../../src/traffic/rails/path';
import { roomOf } from '../../src/traffic/rails/ride/coach';
import { LOW, NEW, OLD, PAIR, formationsOf } from '../../src/traffic/rails/train';
import type { PartId } from '../../src/traffic/stock/parts';
import { SHAPES } from '../../src/traffic/stock/view';

const FRONTS = [LOW, NEW, OLD, PAIR, ...formationsOf({ kind: 'sbahn', to: 'Köln' } as RailLine), ...formationsOf({ kind: 'sbahn', to: 'Essen' } as RailLine)].map((f) => f.bodies[0]!.id);
const all = Object.entries(CABS) as [PartId, CabPlan][];
const kit = new THREE.MeshStandardMaterial({ vertexColors: true });
const gauge = (more: Partial<CabGauge> = {}): CabGauge => ({ kmh: 0, limit: 50, next: null, light: null, doors: 'closed', stop: null, guard: null, ...more });
const doing = (more: Partial<Doing> = {}): Doing => ({ kind: 'sbahn', v: 0, a: 0, lever: 0, hard: false, gauge: gauge(), ...more });

test('every train the player can drive has a cab at its front', () => {
  for (const id of FRONTS) expect(CABS[id], id).toBeDefined();
});

describe.each(all)('%s', (id, plan) => {
  const cab = new Interior(plan, kit);
  cab.root.visible = true;
  cab.root.updateMatrixWorld(true);

  test('no point is lost, no corner has a wrong direction', () => {
    cab.root.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (!g) return;
      for (const name of ['position', 'normal']) {
        const a = g.getAttribute(name);
        if (a) for (let i = 0; i < a.count; i++) expect(Number.isFinite(a.getX(i) + a.getY(i) + a.getZ(i))).toBe(true);
      }
    });
  });

  test('he sits inside, and sees the track through the windscreen', () => {
    const [x, y, z] = plan.eye;
    expect(Math.abs(x)).toBeLessThan(noseAt(plan, z).half - 0.3);
    expect(y - plan.floor).toBeGreaterThan(1.2);
    expect(y - plan.floor).toBeLessThan(1.5);
    expect(z).toBeLessThan(plan.back - 0.3);
    // straight on and at the rail 20 m ahead nothing is in the way
    const from = new THREE.Vector3(x, y, z);
    for (const to of [new THREE.Vector3(x, y, z - 20), new THREE.Vector3(0, 0, z - 20)]) {
      const hits = new THREE.Raycaster(from, to.sub(from).normalize(), 0.05, 3).intersectObject(cab.root, true);
      expect(hits.map((h) => `${h.object.name} ${h.point.toArray().map((v) => v.toFixed(2))}`)).toEqual([]);
    }
  });

  test('the panes are where the body has its glass', () => {
    const glass = SHAPES[id]().glass!;
    const body = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const [, y, z] = plan.eye;
    const through = (to: THREE.Vector3): boolean => {
      const from = new THREE.Vector3(0, y, z);
      return new THREE.Raycaster(from, to.sub(from).normalize(), 0, 5).intersectObject(body).length > 0;
    };
    for (const [a, b, c, d] of plan.glass) expect(through(new THREE.Vector3((a + b) / 2, (c + d) / 2, plan.nose[0]![0]))).toBe(true);
    const [p, q] = plan.side.at.at(-1)!;
    for (const side of [-1, 1]) expect(through(new THREE.Vector3(side * plan.nose.at(-1)![1], (plan.side.y0 + plan.side.y1) / 2, (p + q) / 2))).toBe(true);
  });

  test('the passengers sit behind him, seen through the wall', () => {
    const room = roomOf(id, true);
    if (id === 'loco') return expect(room).toBeNull();
    expect(room!.seats.length).toBeGreaterThan(5);
    for (const s of room!.seats) expect(s.z).toBeGreaterThan(plan.back);
    // through the opening beside or in the door into the coach
    const hole = plan.holes[0]!;
    const from = new THREE.Vector3(0, plan.eye[1], plan.eye[2]);
    const to = new THREE.Vector3((hole[0] + hole[1]) / 2, (hole[2] + hole[3]) / 2, plan.back).sub(from);
    const wall = new THREE.Group().add(cab.root, new THREE.Mesh(room!.geometry, kit));
    wall.updateMatrixWorld(true);
    const first = new THREE.Raycaster(from, to.normalize(), 0.05, 30).intersectObject(wall, true)[0]!;
    expect(first.point.z).toBeGreaterThan(plan.back + 0.5);
  });
});

describe('the instruments', () => {
  const settle = (d: Doing): Readings => {
    const r = new Readings();
    for (let i = 0; i < 400; i++) r.update(d, 0.05);
    return r;
  };
  test('speed, pull and current follow the train', () => {
    expect(settle(doing({ v: 20 })).now.speed).toBeCloseTo(72, 0);
    expect(settle(doing({ v: 10, a: 0.7, lever: 1 })).now.pull).toBeGreaterThan(100);
    expect(settle(doing({ v: 10, a: -0.6, lever: -1 })).now.pull).toBeLessThan(-70);
    const tram = settle(doing({ kind: 'tram_old', v: 6, a: 0.8, lever: 1 })).now;
    expect(tram.amps).toBeGreaterThan(150);
    expect(tram.volts).toBeLessThan(740);
  });
  test('the pipe loses air when he brakes, all of it in an emergency', () => {
    expect(settle(doing({ v: 20 })).now.pipe).toBeCloseTo(5, 1);
    expect(settle(doing({ v: 20, a: -0.7, lever: -1 })).now.pipe).toBeCloseTo(3.5, 1);
    const r = settle(doing({ v: 20, a: -2, lever: -1, hard: true })).now;
    expect(r.pipe).toBeLessThan(0.1);
    expect(r.cylinder).toBeGreaterThan(3);
  });
  test('lamps: doors, the next signal, the magnets of the railway', () => {
    const far = Readings.lamps(doing({ gauge: gauge({ light: { colour: 'red', metres: 700 } }) }));
    expect(far).toMatchObject({ doorsShut: true, doorsOpen: false, red: true, green: false, pzb1000: true, pzb500: false });
    expect(Readings.lamps(doing({ gauge: gauge({ light: { colour: 'red', metres: 100 }, doors: 'open' }) }))).toMatchObject({ doorsOpen: true, pzb500: true, pzb1000: false });
    expect(Readings.lamps(doing({ gauge: gauge({ light: { colour: 'green', metres: 100 } }) }))).toMatchObject({ green: true, red: false, pzb1000: false });
    expect(Readings.lamps(doing({ gauge: gauge({ guard: 'signal' }) })).guard).toBe(true);
  });
});

test('the one strip in the cab: signal, limit ahead, stop, and the job in a few words', () => {
  const g = gauge({ light: { colour: 'green', metres: 552 }, next: { kmh: 105, metres: 71 }, stop: { name: 'Wehrhahn', metres: 930 } } as Partial<CabGauge>);
  expect(news(g, 'Signal')).toBe('Signal grün 550 m · 105 in 70 m · Wehrhahn 930 m');
  expect(news(gauge({ doors: 'open' }), 'Ampel', 'Fahrgastwechsel …')).toBe('Fahrgastwechsel …');
  const bars = [{ id: 'job-time', label: 'Fahrplan', value: 1, text: '1:42' }, { id: 'job-care', label: 'Stimmung', value: 0.2, text: '20 %', alarm: true }, { id: 'job-open', label: 'Halt', value: 0, text: '1 / 9' }, { id: 'job-load', label: 'Fahrgäste', value: 0, text: '9' }];
  expect(jobLine(bars)).toEqual({ text: 'Fahrplan 1:42 · Stimmung 20 % · 9 Fahrgäste', alarm: true });
  expect(jobLine([])).toEqual({ text: '', alarm: false });
});

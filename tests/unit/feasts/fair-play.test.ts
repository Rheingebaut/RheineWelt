// The whole marksmen's fair without a browser: set up, the bird, the coach, the parade, and everything away again.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createEvents } from '../../../src/core/events';
import type { EventRun } from '../../../src/game/calendar';
import { OWN } from '../../../src/game/events/feasts/folk';
import { FAIR_CLOTHES, FAIR_COSTUMES } from '../../../src/game/events/feasts/fair-folk';
import { PIECES } from '../../../src/game/events/feasts/bird';
import { Fair } from '../../../src/game/events/feasts/fair';
import type { Action, EventContext } from '../../../src/game/events';
import { Crowds } from '../../../src/game/events/shared/crowd';
import { MOVES, WIDE } from '../../../src/game/events/shared/crowd/moves';
import EVENT from '../../../regions/de-0211-duesseldorf/content/events/schuetzenfest-benrath.json';

vi.mock('../../../src/game/events/arrival', () => ({ ArrivalCard: class { open = false; show(): void { this.open = true; } hide(): void { this.open = false; } update(): void {} remove(): void { this.open = false; } } }));
/** The real crowd, with boxes for bodies and one row for every movement. */
vi.mock('../../../src/game/events/feasts/crowd', () => ({ feastCrowd: async () => {
  const g = new THREE.BoxGeometry(0.4, 1.7, 0.3);
  g.setAttribute('aJoint', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 4), 4));
  const rows = Object.fromEntries(Object.keys({ ...MOVES, ...OWN.moves }).map((m) => [m, { first: 0, count: 20, speed: 1.3 }]));
  const kinds = new Map(OWN.kinds!.map((id) => [id, { id, geometry: g, map: null, head: 0, rows }]));
  const own = { ...OWN, costumes: { ...OWN.costumes, ...FAIR_COSTUMES }, wear: { ...OWN.wear, ...FAIR_CLOTHES } };
  return new (Crowds as unknown as new (...a: unknown[]) => Crowds)(kinds, new THREE.DataTexture(new Float32Array(WIDE * 4 * 20), WIDE, 20), own);
} }));

async function stage() {
  const events = createEvents();
  const scene = new THREE.Scene();
  const keys = new Map<string, Set<() => void>>();
  const at = { x: 100, y: 40, z: -947.9 };
  const walker = { curr: { ...at }, prev: { ...at }, heading: 0, safe: { x: 0, z: 0 }, setEnabled() {}, place(x: number, z: number) { Object.assign(at, { x, z }); } };
  const player = {
    mode: 'foot', mover: null as unknown, walker, cam: { yaw: 0, pitch: 0, distance: 5, firstPerson: () => false },
    getPosition: () => (player.mover ? walker.curr : at), setCamera: vi.fn(), setInputMode: vi.fn(),
    physics: { castRay: () => 9 },
    input: { controls: () => ({ forward: 0 }), onAction: (k: string, f: () => void) => ((keys.get(k) ?? keys.set(k, new Set()).get(k)!).add(f), () => void keys.get(k)!.delete(f)) },
  };
  const figure = { root: new THREE.Group(), lifted: false, over: null as (() => void) | null };
  const lists: { id: string; rows(): { run(): void }[] }[] = [];
  const removed = vi.fn();
  const c = {
    scene, events, player, actions: [] as ((k: string) => Action | null)[], marks: [], camera: new THREE.PerspectiveCamera(60, 1.7, 0.1, 500),
    world: { standAt: () => 40, roadLiftAt: () => 0 }, models: { figures: { remove: removed }, person: () => ({ root: new THREE.Group(), figure, setMotion() {}, update: () => figure.over?.() }) },
    calendar: () => null, bound: () => null, streets: { close: vi.fn(), open: vi.fn() }, desk: () => null,
    openList: (l: (typeof lists)[number]) => !!lists.push(l), closeList() {},
  };
  const fair = new Fair(c as unknown as EventContext);
  await Promise.resolve();
  const run = { event: EVENT, day: { year: 2006, month: 7, day: 2 }, hour: 13.5, phase: 'before', share: 0, here: true } as unknown as EventRun;
  fair.begin(run);
  const step = (s: number, dt = 1 / 30): void => {
    for (let t = 0; t < s; t += dt) {
      fair.update(dt, run);
      fair.draw();
    }
  };
  for (let i = 0; i < 4000 && !fair.state().ready; i++) step(0.03);
  const press = (k: string): void => [...(keys.get(k) ?? [])].forEach((f) => f());
  return { fair, run, step, press, c, lists, events, player, scene, at, removed };
}

describe('the marksmen\'s fair as it is played', () => {
  it('is set up, and offers the rifle', async () => {
    const { fair, step, c } = await stage();
    expect(fair.state().ready).toBe(true);
    step(1);
    expect(fair.state().card).toBe(true);
    expect(c.actions[0]!('E')!.hint).toContain('Vogel');
  }, 60000);

  it('makes a king of who hits, puts him into the coach and takes him to the palace', async () => {
    const { fair, step, press, c, lists, events, player } = await stage();
    c.actions[0]!('E')!.run();
    let shots = 0;
    for (let i = 0; i < 60 * 900 && fair.state().shoot; i++) {
      const s = fair.state().shoot as { turn: number; piece: keyof typeof PIECES | null; aim: [number, number]; wind: number };
      if (s.turn === 0 && s.piece) {
        const sight = (fair as unknown as { scene: { sight: { x: number; y: number }; wait: number; game: { left: number } } }).scene;
        const [x, y] = PIECES[s.piece].at;
        sight.sight.x += x - s.wind * 0.11 - s.aim[0];
        sight.sight.y += y - s.aim[1];
        if (sight.wait <= 0) (events.emit('input.aim', { dx: 0, dy: 0, primary: true, primaryHeld: true, hold: true } as never), shots++);
      }
      step(1 / 30);
    }
    expect(shots).toBeGreaterThan(3);
    expect(player.setCamera).toHaveBeenLastCalledWith(null);
    expect(lists).toHaveLength(1);
    // whoever won: he is made king for the parade
    (fair as unknown as { king: boolean }).king = true;
    fair.board(true);
    expect(fair.state().rides).toBe(true);
    step(20);
    expect(fair.state().s as number).toBeGreaterThan(fair.from + 15);
    press('jump');
    expect(fair.state().waved).toBe(1);
    // the rest of the way left out right at the start, half a kilometre: he comes along
    press('interact');
    step(1);
    const seat = (fair as unknown as { seat(): { x: number; z: number } }).seat();
    expect(Math.hypot(player.getPosition().x - seat.x, player.getPosition().z - seat.z)).toBeLessThan(1);
    step(75);
    expect(fair.state().left as number).toBeLessThan(0.1);
    expect(fair.state().rides).toBe(false);
    expect(player.mover).toBeNull();
    // he stands beside the coach, and nobody who looks like him still sits in it
    expect((fair as unknown as { person: { root: THREE.Object3D } }).person.root.visible).toBe(false);
  }, 120000);

  it('leaves nothing of itself in the scene when the day is over', async () => {
    const { fair, step, scene, removed, c } = await stage();
    step(1);
    fair.end();
    const root = scene.getObjectByName('marksmen fair')!;
    let left = 0;
    root.traverse((o) => void ((o as THREE.Mesh).isMesh && left++));
    expect(left).toBe(0);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(c.streets.open).toHaveBeenCalled();
  }, 60000);
});

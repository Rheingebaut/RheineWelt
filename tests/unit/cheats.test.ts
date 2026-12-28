// Cheats without the browser: words, button combinations, free spots for vehicles on the real terrain.
import { beforeAll, describe, expect, it } from 'vitest';
import { ComboReader, DISTURBING, MEANT, PATIENCE, WordReader, type Code } from '../../src/cheats/codes';
import { standSpot, vehicleFits, vehicleSpot, type Land } from '../../src/cheats/spots';
import { readFileSync } from 'node:fs';
import { nextWeather } from '../../src/cheats/weather';
import { VEHICLE_CODES, roomOf, vehicleKinds } from '../../src/cheats/vehicles';
import { PAD_BUTTONS, type PadButton } from '../../src/core/controller';
import { Car, yawQuat } from '../../src/player/car';
import { G_BUILDING, Physics, initPhysics } from '../../src/player/physics';
import { loadWorld } from './helpers';

// the other cheats need the browser: read their words where they are written
const source = readFileSync(new URL('../../src/cheats/extras.ts', import.meta.url), 'utf8');
const WORDS = [...source.matchAll(/word: '([^']+)'/g)].map((m) => m[1]!).concat(Object.values(VEHICLE_CODES).map((v) => v.word));
const COMBOS = [...source.matchAll(/pad: (\[[^\]]+\])/g)].map((m) => (JSON.parse(m[1]!.replaceAll("'", '"')) as string[]).join(' ')).concat(Object.values(VEHICLE_CODES).map((v) => v.pad.join(' ')));

const CODES: Code[] = [
  { id: 'one', word: 'hochhaus', pad: ['up', 'up', 'triangle'] },
  { id: 'two', word: 'zackzack', pad: ['right', 'up', 'circle'] },
  { id: 'three', word: 'huschhusch' },
];
const type = (r: WordReader, text: string, at = 0, step = 0.2) => [...text].map((c, i) => r.key(c, at + i * step));

describe('typed words', () => {
  it('hits on the last letter, in capitals too, and after other letters', () => {
    const r = new WordReader(() => CODES);
    expect(type(r, 'hochhaus').at(-1)!.hit).toBe('one');
    expect(type(r, 'wasdHOCHHAUS', 100).at(-1)!.hit).toBe('one');
    expect(type(r, 'zackzackzack', 200).filter((k) => k.hit)).toHaveLength(1);
    expect(type(r, 'huschhuschhusch', 300).filter((k) => k.hit)).toHaveLength(1);
    expect(type(r, 'hhochhaus', 400).at(-1)!.hit).toBe('one');
  });

  it('forgets after a pause and after another key', () => {
    const r = new WordReader(() => CODES);
    type(r, 'hochh');
    expect(type(r, 'aus', 5 * PATIENCE).at(-1)!.hit).toBeNull();
    type(r, 'hochh', 100);
    r.key(' ', 101);
    expect(type(r, 'aus', 101.1).at(-1)!.hit).toBeNull();
  });

  it('keeps keys from the game only once a word is clearly meant', () => {
    const r = new WordReader(() => CODES);
    expect(type(r, 'hochhaus').map((k) => k.take)).toEqual([false, false, true, true, true, true, true, true]);
    expect(type(r, 'wasdwasdewasd', 50).some((k) => k.take)).toBe(false);
  });

  it('the key of the camera waits: a word that goes on keeps it, anything else lets the camera out', () => {
    const r = new WordReader(() => [{ id: 'saloon', word: 'kurzheck' }, { id: 'hybrid', word: 'akkuladung' }]);
    for (const [word, id] of [['kurzheck', 'saloon'], ['akkuladung', 'hybrid']] as const) {
      const keys = type(r, word, word.length * 100);
      expect(keys.at(-1)!.hit).toBe(id);
      const first = keys[word.indexOf('k')]!;
      expect([first.take, first.late]).toEqual([true, true]);
      expect(keys.some((k) => k.due)).toBe(false);
      expect(r.release(), 'nothing left waiting').toBe(false);
    }
    expect(r.key('k', 5000)).toMatchObject({ take: true, late: true });
    expect(r.release(), 'no letter came: the camera').toBe(true);
    r.key('k', 6000);
    expect(r.key('w', 6000.2)).toMatchObject({ take: false, due: true });
    r.key('k', 7000);
    expect(r.key('k', 7000.2), 'twice: the first one counts').toMatchObject({ due: true });
  });

  it('the words of the game: unique, none inside another, harmless first letters, not typed by walking', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(25);
    for (const w of WORDS) {
      expect(w).toMatch(/^[a-zäöüß]{6,}$/);
      expect(WORDS.filter((o) => o.includes(w)), w).toHaveLength(1);
      expect([...w.slice(0, MEANT - 1)].filter((c) => DISTURBING.includes(c)), w).toEqual([]);
      expect(w.slice(0, MEANT), w).not.toMatch(/^[wasd]+$/);
    }
    expect(new Set(COMBOS).size).toBe(COMBOS.length);
    expect(COMBOS.length).toBe(WORDS.length);
  });
});

describe('button combinations', () => {
  const pad = (...on: PadButton[]) => ({ axes: [0, 0, 0, 0], buttons: PAD_BUTTONS.map((b) => (on.includes(b) ? 1 : 0)) });
  const enter = (r: ComboReader, buttons: PadButton[], hold: PadButton[] = ['L1', 'R1']) => {
    const seen = new Set<PadButton>();
    let hit: string | null = null;
    const read = (...on: PadButton[]) => {
      const got = r.read(pad(...on));
      hit = got.hit ?? hit;
      got.state.buttons.forEach((v, i) => v && seen.add(PAD_BUTTONS[i]!));
    };
    read(...hold);
    for (const b of buttons) {
      read(...hold, b);
      read(...hold, b);
      read(...hold);
    }
    return { hit, seen: [...seen], read };
  };

  it('hits with L1 and R1 held, and the game sees none of it', () => {
    const r = new ComboReader(() => CODES);
    expect(enter(r, ['up', 'up', 'triangle'])).toMatchObject({ hit: 'one', seen: [] });
    expect(enter(r, ['up', 'up', 'triangle']).hit, 'and again').toBe('one');
    expect(enter(r, ['up', 'up', 'circle']).hit).toBeNull();
  });

  it('leaves everything alone without both shoulder buttons', () => {
    const r = new ComboReader(() => CODES);
    const got = enter(r, ['up', 'up', 'triangle'], ['L1']);
    expect(got.hit).toBeNull();
    expect(got.seen.sort()).toEqual(['L1', 'triangle', 'up']);
  });

  it('a button of a combination still held afterwards stays hidden until it is let go', () => {
    const r = new ComboReader(() => CODES);
    r.read(pad('L1', 'R1'));
    r.read(pad('L1', 'R1', 'triangle'));
    expect(r.read(pad('triangle')).state.buttons.every((b) => b === 0)).toBe(true);
    r.read(pad());
    expect(r.read(pad('triangle')).state.buttons[PAD_BUTTONS.indexOf('triangle')]).toBe(1);
  });
});

it('repairs, jumps to the mark, and has none of the three that were taken out', () => {
  const ids = [...source.matchAll(/\bid: '([^']+)', name:/g)].map((m) => m[1]);
  expect(ids).toEqual(expect.arrayContaining(['mend', 'jump']));
  for (const gone of ['fly', 'map', 'tent', 'speed']) expect(ids).not.toContain(gone);
});

it('every kind of vehicle has a word and a combination, and knows how much room it needs', () => {
  expect(Object.keys(VEHICLE_CODES).sort()).toEqual(vehicleKinds().map((k) => k.id).sort());
  const bus = roomOf(vehicleKinds().find((k) => k.id === 'bus')!);
  expect(bus.z + bus.z + bus.behind!).toBeCloseTo(18.4, 0); // both parts
});

// ---------------------------------------------------------------- on the real terrain
const world = loadWorld();
let physics: Physics;
let land: Land;
const bounds = () => world.manifest.bounds;

beforeAll(async () => {
  await initPhysics();
  physics = new Physics();
  for (const t of world.tiles) physics.addTile(t);
  physics.setBounds(world.manifest.bounds, 30, 50);
  physics.step();
  land = { physics, groundAt: world.standAt, bounds, isWater: () => false };
});

const at = (x: number, z: number) => ({ x, y: world.standAt(x, z)!, z });
/** Solid house above this point? Then it is inside one (or under a roof). */
const roofed = (p: { x: number; y: number; z: number }) => physics.castRay(p.x, p.y + 0.5, p.z, 0, 1, 0, 120, G_BUILDING) !== null;

describe('free ground for a vehicle', () => {
  it('on the open square: right in front, looking the same way', () => {
    const s = vehicleSpot(land, at(200, -905), 0)!;
    expect(s.z).toBeLessThan(-905 - 3);
    expect(Math.abs(s.x - 200)).toBeLessThan(3);
    expect(s.heading).toBe(0);
    expect(Math.abs(s.y - world.standAt(s.x, s.z)!)).toBeLessThan(0.05);
  });

  it('facing the wall of the palace from 3 m: beside, never inside', () => {
    // the north face of the palace is at about z −905, x 73..122
    const from = at(98, -921);
    const s = vehicleSpot(land, from, Math.PI)!;
    expect(s).not.toBeNull();
    expect(roofed(s)).toBe(false);
    expect(vehicleFits(land, s.x, s.z, s.y, s.heading)).not.toBeNull();
  });

  it('not on a person, not on another car', () => {
    const from = at(200, -905);
    const free = vehicleSpot(land, from, 0)!;
    const beside = vehicleSpot(land, from, 0, undefined, [{ x: free.x, y: free.y, z: free.z }])!;
    expect(Math.hypot(beside.x - free.x, beside.z - free.z)).toBeGreaterThan(1);
    const car = new Car(physics, world.standAt, free.x, free.z, free.heading);
    physics.step();
    expect(vehicleFits(land, free.x, free.z, free.y, free.heading)).toBeNull();
    const second = vehicleSpot(land, from, 0)!;
    expect(Math.hypot(second.x - free.x, second.z - free.z)).toBeGreaterThan(1.8);
    car.dispose();
    physics.step();
  });

  it('everywhere in the area the spot is clear of houses', () => {
    let found = 0;
    for (let x = 60; x < 1000; x += 90) {
      for (let z = -960; z < 0; z += 90) {
        const from = standSpot(land, x, z);
        const s = from && vehicleSpot(land, from, x);
        if (!s) continue;
        found++;
        const box = physics.boxFits(s.x, s.y + 0.9, s.z, { x: 0.9, y: 0.4, z: 2 }, yawQuat(s.heading));
        // under a bridge is fine as long as the one who asked stands there too; from open ground it is not reached
        expect(box || roofed(s), `${x} ${z}`).toBe(true);
      }
    }
    expect(found).toBeGreaterThan(60);
  });
});

it('the weather goes round, also from an unknown one', () => {
  let now = 'klar';
  const w = { kinds: [{ id: 'klar', name: 'Klar' }, { id: 'regen', name: 'Regen' }], current: () => now, set: (id: string) => void (now = id) };
  expect(nextWeather(w).id).toBe('regen');
  w.set('regen');
  expect(nextWeather(w).id).toBe('klar');
  w.set('nie gehört');
  expect(nextWeather(w).id).toBe('klar');
});

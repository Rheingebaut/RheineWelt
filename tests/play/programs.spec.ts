// No shader is built while playing, or the picture stops (docs/dev/warm-up.md): a start, some minutes through the old town
// into a race, places all over the city, all weather by day, dusk and night, each quality, every kind of vehicle, with
// everything on that a player gets. Names each program that is built after loading and what is new about it.
// MINUTES=<of driving> RACE=<id>
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const MINUTES = Number(process.env.MINUTES ?? 4);
/** Through the old town and along the river: Mühlenstraße, Heinrich-Heine-Allee, Carlstadt, Königsallee, Hofgarten, back. */
const ROUND: [number, number][] = [[-6480, -8400], [-6250, -8300], [-6330, -7900], [-6620, -7850], [-6150, -7700], [-6080, -8250], [-6250, -8650], [-6560, -8750], [-6640, -8350]];
/** Other kinds of country: motorway, arena, harbour, wood, field, village, station. */
const FAR: [string, number, number][] = [['ferry', -1127, 2529], ['Unterbach', 1094, -4640], ['Elbsee', 2579, -4087], ['Oberkassel', -7636, -7920], ['Lörick', -8871, -11312], ['Volmerswerth', -6664, -3914], ['Benrath', 100, -500], ['Hauptbahnhof', -5450, -7250], ['Bilk', -6300, -6400], ['Gerresheim', -400, -8900], ['arena', -8600, -13300]];

/** Accepted, by the part of the test: the file it belongs to and why. */
const EXCEPTIONS: Record<string, string> = { photo: 'src/world/still.ts and the finishing passes of a photo: the world stands still for it, and it is off for players' };

test('a start, a drive, a race, far places, weather and night build no shader', async ({ page }) => {
  test.setTimeout(1_500_000);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  console.log(`warm-up: ${JSON.stringify(await page.evaluate(() => (window as any).__game.warmUp()))}`);
  await page.waitForTimeout(3000); // the start screen
  await watchPrograms(page);
  const all: Record<string, string[]> = {};
  const note = async (when: string): Promise<void> => {
    all[when] = await newPrograms(page);
    console.log(`${when}: ${all[when]!.length}`);
    for (const line of all[when]!) console.log(`  PROGRAM ${line}`);
  };
  await page.evaluate(() => (window as any).__game.start(true));
  await loaded(page);
  await page.waitForTimeout(4000);
  await note('start');
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.holdTime(true);
    g.player.enterVehicle(true);
  });
  // pictures are drawn all the while: a program is only built for what is seen
  const drive = await page.evaluate(async ({ round, seconds }) => {
    const g = (window as any).__game;
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    let [way, k, leg, stands, metres, put] = [[] as { x: number; z: number }[], 0, 0, 0, 0, 0];
    const trace: string[] = [];
    let was = { x: 0, z: 0 };
    for (let t = 0; t < seconds; t += 0.2) {
      const p = g.player.getPosition();
      if (k >= way.length - 1) {
        const [x, z] = round[leg++ % round.length]!;
        const goal = g.nearestRoad(x, z, { for: 'car', maxDistance: 120 }) ?? { x, z };
        const middle: { x: number; z: number }[] = g.route({ x: p.x, z: p.z }, { x: goal.x, z: goal.z }, { for: 'car' })?.points ?? [];
        // a point every 5 m, a little to the right of the middle
        way = middle.slice(1).flatMap((b, i) => {
          const a = middle[i]!;
          const l = Math.hypot(b.x - a.x, b.z - a.z);
          const [ux, uz] = l ? [(b.x - a.x) / l, (b.z - a.z) / l] : [0, 0];
          return Array.from({ length: Math.floor(l / 5) + 1 }, (_, n) => ({ x: a.x + ux * n * 5 - uz * 1.2, z: a.z + uz * n * 5 + ux * 1.2 }));
        });
        k = 0;
        if (!way.length) continue;
      }
      while (k < way.length - 1 && Math.hypot(way[k]!.x - p.x, way[k]!.z - p.z) < 7) k++;
      const aim = way[k]!;
      const v = g.player.getSpeed();
      const want = Math.atan2(-(aim.x - p.x), -(aim.z - p.z));
      const err = Math.atan2(Math.sin(want - g.player.getHeading()), Math.cos(want - g.player.getHeading()));
      const most = Math.abs(err) > 0.4 ? 5 : 12;
      stands += 0.2;
      if (Math.hypot(p.x - was.x, p.z - was.z) > 4) [stands, was] = [0, { x: p.x, z: p.z }];
      if (Math.round(t * 5) % 75 === 0) trace.push(`${Math.round(t)} s (${Math.round(p.x)}, ${Math.round(p.z)}) ${Math.round(v * 3.6)} km/h ${g.player.mode} ${k}/${way.length}`);
      if (g.player.mode === 'foot') g.player.enterVehicle(true);
      if (stands > 6) {
        // behind a queue or a post: on from 25 m further along the way
        const on = way[Math.min(way.length - 1, k + 6)]!;
        const after = way[Math.min(way.length - 1, k + 7)]!;
        g.player.placeCar(on.x, on.z, (Math.atan2(after.x - on.x, -(after.z - on.z)) * 180) / Math.PI);
        [stands, put, k] = [0, put + 1, Math.min(way.length - 1, k + 6)];
      }
      g.setInput({ forward: stands > 2.5 && stands < 4.5 ? -1 : v > most ? -0.5 : 0.8, right: Math.max(-1, Math.min(1, -err * 2)) });
      g.advance(0.2);
      metres += v * 0.2;
      await frame();
    }
    g.setInput(null);
    return { metres: Math.round(metres), legs: leg, put, trace };
  }, { round: ROUND, seconds: MINUTES * 60 });
  console.log(`drive: ${JSON.stringify(drive)}`);
  await note('drive');
  const race = await page.evaluate(async (wish) => {
    const g = (window as any).__game;
    const p = g.player.getPosition();
    const list = g.game.street.test.races().sort((a: any, b: any) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const r = list.find((q: any) => q.id === wish) ?? list[0];
    g.player.placeCar(r.x, r.z, 0);
    return r.id;
  }, process.env.RACE ?? '');
  await loaded(page);
  await page.waitForTimeout(12_000); // the course is there
  await note('way to the race');
  const ran = await page.evaluate(async (id) => {
    const g = (window as any).__game;
    if (g.player.mode === 'foot') g.player.enterVehicle(true);
    g.advance(0.5);
    const before = { mode: g.player.mode, job: !!g.state().game.street.jobs.running, race: !!g.state().game.street.race };
    const began = g.game.street.test.start(id);
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    let far = 0;
    for (let t = 0; t < 60; t += 0.1) {
      const r = g.state().game.street.race;
      if (!r) break;
      far = Math.max(far, r.s);
      const p = g.player.getPosition();
      const want = Math.atan2(-(r.aim.x - p.x), -(r.aim.z - p.z));
      const h = g.player.getHeading();
      const err = Math.atan2(Math.sin(want - h), Math.cos(want - h));
      const limit = Math.min(Math.sqrt(4.2 * Math.max(10, r.bend)), Math.abs(err) > 0.4 ? 9 : 30);
      g.setInput({ forward: g.player.getSpeed() > limit ? -0.6 : 1, right: Math.max(-1, Math.min(1, -err * 2.5)) });
      g.advance(0.1);
      await frame();
    }
    g.setInput(null);
    return { began, before, metres: Math.round(far) };
  }, race);
  console.log(`race ${race}: ${JSON.stringify(ran)}`);
  await note('race');
  for (const [name, x, z] of FAR) {
    await page.evaluate(([x, z]) => (window as any).__game.teleport(x, z, 0), [x, z] as const);
    await loaded(page);
    await page.evaluate(async () => {
      const g = (window as any).__game;
      // looks round once
      for (let i = 0; i < 24; i++) {
        g.player.cam.yaw += Math.PI / 12;
        g.advance(0.1);
        await new Promise((r) => requestAnimationFrame(r));
      }
    });
    await note(`at ${name}`);
  }
  for (const weather of ['fair', 'rain', 'storm', 'fog', 'snow']) for (const hour of ['day', 'dusk', 'night']) {
    await page.evaluate(([weather, hour]) => {
      const g = (window as any).__game;
      g.weather.setWeather(weather, { now: true });
      g.setPreset(hour, 'now');
      for (let i = 0; i < 12; i++) g.advance(0.2);
    }, [weather, hour]);
    await page.waitForTimeout(500);
  }
  await note('weather and hours');
  for (const level of ['low', 'high', 'medium']) {
    await page.evaluate((level) => {
      const g = (window as any).__game;
      g.setQuality(level);
      for (let i = 0; i < 5; i++) g.advance(0.1);
    }, level);
    await page.waitForTimeout(500);
  }
  await page.setViewportSize({ width: 1300, height: 760 });
  await page.waitForTimeout(1500);
  await note('quality and size');
  await page.evaluate(() => (window as any).__game.photo());
  await note('photo');
  await page.waitForTimeout(1500);
  await note('after the photo');
  expect(drive.metres).toBeGreaterThan(500);
  expect(ran.began).toBe(true);
  expect(Object.entries(all).flatMap(([where, lines]) => (EXCEPTIONS[where] ? [] : lines))).toEqual([]);
});

test('every kind of vehicle has its shaders after loading', async ({ page }) => {
  test.setTimeout(900_000);
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  const late = await page.evaluate(async () => {
    const g = (window as any).__game;
    // the game's own modules, served as they are
    const [kinds, tuning] = ['/src/vehicles/kinds.ts', '/src/game/street/view.ts'];
    const { KINDS, STREET_KINDS } = await import(/* @vite-ignore */ kinds!);
    const { darkGlass, repaint } = await import(/* @vite-ignore */ tuning!);
    const out: string[] = [];
    for (const k of [...KINDS.values(), ...STREET_KINDS.values()]) {
      const root = k.view(g.models).root;
      await g.models.settled(20_000);
      await new Promise((r) => setTimeout(r, 50));
      const { built } = await g.warmMore([root]);
      if (built) out.push(`${k.id}: ${built}`);
      darkGlass(root);
      repaint(root, '#335577');
      const tuned = await g.warmMore([root]);
      if (tuned.built) out.push(`${k.id} tuned: ${tuned.built}`);
    }
    return out;
  });
  expect(late, 'these belong into src/vehicles/examples.ts').toEqual([]);
});

// The call to the burning church, from the mark at the station to the plate at the end, through the keys a player has.
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import place from '../../regions/de-0211-duesseldorf/content/fire/kirchplatz.json' with { type: 'json' };
import { driveTo, game, loaded, open, press, toPlace } from './_driver';
/* eslint-disable @typescript-eslint/no-explicit-any */

const OUT = process.env.RIG_OUT ?? 'test-results';
const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/fire-${name}.png` });
};
const advance = (page: Page, s: number) => page.evaluate((t) => (window as any).__game.advance(t), s);
const fire = (page: Page) => page.evaluate(() => (window as any).__game.eventParts.churchFire.state());
const running = async (page: Page) => (await game(page)).street.jobs.running;
const programs = (page: Page): Promise<number> => page.evaluate(() => (window as any).__game.state().renderer.programs);

test('the church fire: offered at the station, driven, hose, basket, water with W A S D, plate', async ({ page }) => {
  test.setTimeout(1_500_000);
  const problems = await open(page, 'blaulicht', 'churchFire');
  const site = await toPlace(page, 'wache-1');
  console.log('mark', JSON.stringify(site), (await game(page)).hint);
  expect((await game(page)).hint).toContain('Einsatz fahren');
  await shot(page, '1-station');
  await press(page, 'interact');
  await shot(page, '2-offer');
  await press(page, 'menuConfirm');
  await advance(page, 1);
  await shot(page, '3-card');
  await advance(page, 5);
  await loaded(page);
  let job = await running(page);
  console.log('job', JSON.stringify(job), 'fire', JSON.stringify(await fire(page)));
  expect(job?.kind).toBe('feuerwehr');
  expect(await page.evaluate(() => (window as any).__game.player.drawn().kind)).toBe('loeschfahrzeug');
  await shot(page, '4-engine');
  const engine = await page.evaluate(() => (window as any).__game.player.getPosition());
  expect(Math.hypot(engine.x - place.station.engine.x, engine.z - place.station.engine.z)).toBeLessThan(10); // on the street, not in the yard
  const counts = [await programs(page)];
  const before = (await game(page)).money;

  // from where the engine stands, as a player does: it once stood in the closed yard behind the station
  // who moves aside for the horn, seen after every step
  await page.evaluate(() => {
    const g = (window as any).__game;
    const seen = ((window as any).__seen = { aside: new Set<number>(), ahead: new Set<number>(), held: [] as unknown[], pictures: [] as string[] });
    const step = g.advance.bind(g);
    let still = 0;
    g.advance = (t: number) => {
      step(t);
      const [p, h] = [g.player.getPosition(), g.player.getHeading()];
      const near: unknown[] = [];
      for (const v of g.traffic()?.sim.vehicles ?? []) {
        const [dx, dz] = [v.x - p.x, v.z - p.z];
        const along = -dx * Math.sin(h) - dz * Math.cos(h);
        const across = dx * Math.cos(h) - dz * Math.sin(h);
        if (v.side > 0.25) seen.aside.add(v.id);
        if (along > 0 && along < 65 && Math.abs(across) < 4 && Math.cos(v.heading - h) > 0.6) seen.ahead.add(v.id);
        if (Math.hypot(dx, dz) < 16) near.push([v.kind.id, +along.toFixed(1), +across.toFixed(1), +v.v.toFixed(1), v.reason]);
      }
      still = g.player.getSpeed() < 0.6 ? still + t : 0;
      // held up: who is there, and what it looks like
      if (still > 2 && seen.held.length < 4) {
        still = -8;
        seen.held.push({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), near });
        seen.pictures.push((document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.8));
      }
    };
  });
  const drive = await driveTo(page, job.goal, 300);
  const seen = await page.evaluate(() => { const s = (window as any).__seen; return { aside: s.aside.size, ahead: s.ahead.size, held: s.held, pictures: s.pictures as string[] }; });
  console.log(`in front ${seen.ahead}, moved aside ${seen.aside}, held up ${JSON.stringify(seen.held)}`);
  if (process.env.RIG_OUT) seen.pictures.forEach((d, i) => writeFileSync(`${process.env.RIG_OUT}/fire-held-${i + 1}.jpg`, Buffer.from(d.split(',')[1]!, 'base64')));
  console.log(`drive ${drive.there} ${drive.seconds.toFixed(0)} s\n${drive.trace.join('\n')}`);
  await shot(page, '5-square');
  counts.push(await programs(page));
  if (!drive.there) {
    // the scripted driver knows only roads: the last metres over the square are set down, and said so
    console.log('set down for the last metres');
    await page.evaluate((g0) => { const g = (window as any).__game; g.player.teleport(g0.x, g0.z, (-40 * Math.PI) / 180); g.advance(1.5); }, job.goal);
  }
  job = await running(page);
  console.log('at the pump', JSON.stringify(job), (await game(page)).hint);
  expect(job.goal.radius).toBe(1.5);
  await press(page, 'interact'); // out
  await advance(page, 0.5);
  expect(await page.evaluate(() => (window as any).__game.player.mode)).toBe('foot');

  const walk = async (to: { x: number; z: number }, near: number): Promise<number> => page.evaluate(({ to, near }) => {
    const g = (window as any).__game;
    let d = Infinity;
    for (let t = 0; t < 40; t += 0.1) {
      const p = g.player.getPosition();
      d = Math.hypot(to.x - p.x, to.z - p.z);
      if (d < near) break;
      const [want, h] = [Math.atan2(-(to.x - p.x), -(to.z - p.z)), g.player.cam?.yaw ?? g.player.getHeading()];
      g.setInput({ forward: Math.cos(want - h), right: -Math.sin(want - h) });
      g.advance(0.1);
    }
    g.setInput(null);
    g.advance(0.2);
    return d;
  }, { to, near });
  console.log('to the hydrant', await walk(job.goal, 1.6), (await game(page)).hint);
  await shot(page, '6-hydrant');
  expect((await game(page)).hint).toContain('Schlauch');
  await press(page, 'interact');
  await advance(page, 3.5);
  job = await running(page);
  console.log('to the ladder', await walk(job.goal, 1.6), (await game(page)).hint);
  await shot(page, '7-ladder');
  expect((await game(page)).hint).toContain('Korb');
  await press(page, 'interact');
  await advance(page, 1);
  expect((await fire(page)).manned).toBe(true);
  const linked = await programs(page);
  console.log('programs at the station, on the square, in the basket', ...counts, linked);

  // sweeps over the roof with the real keys and stays where the water finds heat
  const held = new Set<string>();
  const hold = async (keys: string[]): Promise<void> => {
    for (const k of [...held]) if (!keys.includes(k)) await page.keyboard.up(k), held.delete(k);
    for (const k of keys) if (!held.has(k)) await page.keyboard.down(k), held.add(k);
  };
  // side and pitch for each sector as table() in tests/unit/events/fire-job.test.ts finds them: what a player sees with his eyes
  const TOWER = { side: 1.14, pitch: 0.75 };
  const AIMS = new Map([[0, [1.02, 0.33]], [1, [0.84, 0.89]], [2, [0.66, 0.12]], [3, [0.6, 0.96]], [4, [0.12, 0.12]], [5, [0.18, 1.03]], [6, [-0.48, 0.26]], [7, [-0.06, 0.89]], [8, [-0.66, 0.75]]]);
  let [at, onTower, tower] = [0, 0, 0];
  for (let t = 0; t < 520; t += 0.5) {
    const s = await fire(page);
    if (!s.working) break;
    if (t === 20) await shot(page, '8-water');
    if (t === 100) await shot(page, '9-later');
    if (s.note.note.startsWith('Der Turm') && s.note.ago < 0.2) tower += 0.5;
    // the tower for eight seconds, then the hottest sector until it is nearly out, and the tower again after half a minute
    if (t % 38 === 0) onTower = 8;
    else onTower = Math.max(0, onTower - 0.5);
    if (s.heat[0] + s.heat[1] < 0.3) onTower = 0;
    if (s.heat[at] < 0.1) at = [...AIMS.keys()].sort((a, b) => s.heat[b] - s.heat[a])[0]!;
    const to = onTower ? TOWER : { side: AIMS.get(at)![0]!, pitch: AIMS.get(at)![1]! };
    const [dx, dy] = [to.side - s.nozzle.side, to.pitch - s.nozzle.pitch];
    await hold([...(Math.abs(dx) > 0.05 ? [dx > 0 ? 'KeyA' : 'KeyD'] : []), ...(Math.abs(dy) > 0.05 ? [dy > 0 ? 'KeyW' : 'KeyS'] : [])]);
    await advance(page, 0.5);
    if (t % 20 === 0) console.log(t, onTower ? 'tower' : at, JSON.stringify({ heat: s.heat, saved: s.saved, nozzle: s.nozzle, note: s.note }));
  }
  console.log(`water on the tower for ${tower} s`);
  await hold([]);
  await advance(page, 1);
  await shot(page, '10-end');
  const now = await game(page);
  console.log('end', JSON.stringify(now.menu), 'money', (now.money - before) / 100, 'programs', linked, await programs(page), JSON.stringify(await fire(page)));
  console.log('problems', problems);
  expect(now.menu?.id).toBe('race-result');
  expect(now.street.jobs.broken).toBe(false);
  expect(now.money).toBeGreaterThan(before);
  expect(await page.evaluate(() => (window as any).__game.player.mode)).toBe('foot');
  expect(tower).toBeGreaterThan(3);
  expect(problems).toEqual([]);
});

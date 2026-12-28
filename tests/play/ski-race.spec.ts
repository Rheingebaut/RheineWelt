// The ski races on the boulevard and on the promenade (switch `skiRace`) in the running game: the start is found, the list opens with E, and a whole race is
// skied and shot with keys alone. SHOTS=<folder> keeps pictures of it.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { loaded, open } from './_driver';
/* eslint-disable @typescript-eslint/no-explicit-any */

const BENCHES = (JSON.parse(readFileSync('regions/de-0211-duesseldorf/content/riverside/castle-square.json', 'utf8')) as { benches: number[][] }).benches;

for (const [PART, DAY, NAME] of [['ski', '2006-01-14', 'Biathlon'], ['skiRiver', '2005-10-22', 'Ski und Schießen']] as const) test(`a sprint with keys: two bouts, penalty loops, the table (${PART})`, async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page, 'none', `skiRace,clock,calendar${PART === 'skiRiver' ? ',riverside' : ''}`);
  const shot = async (name: string) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/race-${PART}-${name}.jpg`, type: 'jpeg', quality: 88 });
  const at = await page.evaluate((part) => { const { x, z } = (window as any).__game.eventParts[part].stand; return { x, z }; }, PART);
  await page.evaluate(({ x, z }) => (window as any).__game.teleport(x, z, 270), at);
  await loaded(page);
  // on any other day E offers the way to the day of the race
  const hint = () => page.evaluate(() => {
    const g = (window as any).__game;
    g.advance(0.2);
    return g.state().game.hint as string;
  });
  expect(await hint()).toContain(NAME);
  await shot('board');
  // the benches of the river bank that stand where the people beside the track will be: how high something solid is there, from above
  const benches = () => page.evaluate(({ part, list }) => {
    const g = (window as any).__game;
    const { loop, place, start } = g.eventParts[part].plan;
    const { y } = g.player.getPosition();
    const p = loop.at(start);
    return list.filter(([x, z]) => loop.near(x!, z!).off < place.width / 2 + 3 && Math.hypot(x! - p.x, z! - p.z) < 60).map(([x, z]) => {
      const down = g.player.physics.castRay(x, y + 4, z, 0, -1, 0, 12, 0x43) as number | null; // ground, buildings, things
      return down === null ? null : Math.round((y + 4 - down) * 100) / 100;
    });
  }, { part: PART, list: BENCHES });
  const before = PART === 'skiRiver' ? await benches() : [];
  await page.evaluate((day) => (window as any).__game.setDate(day, 14), DAY);
  await page.evaluate(() => { for (let i = 0; i < 80; i++) (window as any).__game.advance(0.1); });
  await loaded(page);
  await expect.poll(() => page.evaluate((part) => { (window as any).__game.advance(1); return (window as any).__game.eventParts[part].state().ready; }, PART), { timeout: 60_000 }).toBe(true);
  expect(await hint()).toContain('Startnummer');
  // the card that tells what this is came with the arrival, and goes by itself or with the list
  expect(await page.evaluate(() => document.querySelector('#arrival')?.textContent ?? 'gone')).toMatch(new RegExp(`${NAME}|gone`));
  await shot('arrival');
  if (PART === 'skiRiver') {
    const during = await benches();
    console.log('benches before', JSON.stringify(before), 'during', JSON.stringify(during));
    expect(before.length).toBeGreaterThan(2);
    before.forEach((h: number | null, i: number) => expect(h! - during[i]!, `bench ${i} is gone, also as a solid`).toBeGreaterThan(0.25));
  }
  await page.keyboard.press('KeyE');
  await hint();
  await shot('list');
  expect(await page.evaluate(() => (window as any).__game.state().game.menu)).toMatchObject({ id: 'ski-race' });
  await page.keyboard.press('Enter');

  /** Plays until `until` is true (or so many seconds of the race are over) and says how it stands. */
  const play = (until: string, most = 500) => page.evaluate(async ({ until, most, part }) => {
    const g = (window as any).__game;
    const key = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
    const w = window as any;
    w.bot ??= { side: 0, down: new Set<string>(), fired: 0 };
    const bot = w.bot;
    const hold = (code: string, on: boolean) => {
      if (on === bot.down.has(code)) return;
      key(code, on);
      if (on) bot.down.add(code); else bot.down.delete(code);
    };
    const done = new Function('run', `return ${until}`);
    for (let i = 0; i < most * 20; i++) {
      const run = g.eventParts[part].state().run;
      if (!run || done(run)) break;
      const { ski, shooting: s, race } = run;
      const me = race.me;
      for (const c of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space']) hold(c, false);
      if (s) {
        const next = s.hit.findIndex((h: boolean, k: number) => !h && k >= s.shots);
        // the first shot goes beside the disc on purpose: there is always a penalty loop to ski
        const beside = s.bout === 'prone' && s.shots === 0 ? 0.13 : 0;
        const [dx, dy] = [((next < 0 ? 4 : next) - 2) * 0.26 - beside - s.sight.x, -s.sight.y];
        hold('ShiftLeft', s.ready && s.breath > 0.6);
        if (Math.abs(dx) > 0.012) hold(dx > 0 ? 'KeyD' : 'KeyA', true);
        if (Math.abs(dy) > 0.012) hold(dy > 0 ? 'KeyW' : 'KeyS', true);
        if (s.ready && run.scope >= 1 && Math.hypot(dx, dy) < (s.bout === 'prone' ? 0.017 : 0.045)) hold('Space', true);
      } else {
        hold('ShiftLeft', false);
        const slow = (race.toRange(me) ?? 999) < 45 && ski.v > 4;
        if (!slow && ski.since >= ski.beat() - 0.03) hold((bot.side ^= 1) ? 'KeyA' : 'KeyD', true);
      }
      g.advance(1 / 30);
      if (i % 40 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const run = g.eventParts[part].state().run;
    if (!run) return null;
    const { race, ski } = run;
    return { stage: race.me.stage, d: Math.round(race.me.d), time: Math.round(race.time), kmh: Math.round(ski.v * 3.6), strength: +ski.strength.toFixed(2), beats: ski.beats, misses: race.me.misses, place: race.place(), shots: run.shooting?.shots ?? null };
  }, { until, most, part: PART });
  const told: Record<string, unknown> = {};
  const look = async (name: string, until: string) => {
    told[name] = await play(until);
    await page.waitForTimeout(700); // a few pictures
    told[`${name} costs`] = await page.evaluate(() => { const r = (window as any).__game.state().renderer; return [r.calls, r.triangles, r.programs]; });
    await shot(name);
  };
  await look('off', 'run.race.time > 9');
  expect((told.off as any).kmh).toBeGreaterThan(14);
  await look('west', 'run.race.me.d > run.race.marks.lap * 0.55');
  await look('prone', 'run.shooting && run.shooting.shots === 2');
  // from the range he first skis on to the gate of the loop; the second part is for a race where he never turns into it
  await look('penalty', '(run.race.me.stage === "penalty" && run.race.me.round > 25) || run.race.me.d > run.race.marks.lap * 2');
  expect(told.penalty).toMatchObject({ stage: 'penalty' });
  await look('back', 'run.race.me.misses.length === 1 && run.race.me.d > run.race.marks.lap * 2 + 40');
  await look('standing', 'run.shooting && run.race.me.misses.length === 1 && run.shooting.shots === 1');
  await look('in', 'run.race.me.stage === "done"');
  console.log(JSON.stringify(told, null, 1));
  expect((told.in as any).misses).toHaveLength(2);
  await play('false', 8);
  const menu = await page.evaluate(() => { const g = (window as any).__game; g.advance(0.2); return g.state().game.menu; });
  console.log(JSON.stringify(menu));
  await page.waitForTimeout(500);
  await shot('table');
  expect(menu).toMatchObject({ id: 'ski-result' });
  // his row in the list has the place that the title says (the first line is text, see src/ui/menu.ts)
  const list = await page.evaluate(() => ({ title: document.querySelector('#menu .title')?.textContent ?? '', rows: [...document.querySelectorAll('#menu .note li')].map((l) => l.className) }));
  expect(list.rows).toHaveLength(8);
  const mine = list.rows.indexOf('me') + 1;
  expect(mine).toBeGreaterThan(0);
  expect(list.title).toBe(mine === 1 ? 'Gewonnen!' : `Platz ${mine} von 8`);
  // nobody of the town is left on the snow
  const onSnow = await page.evaluate((part) => {
    const g = (window as any).__game;
    const { loop, place } = g.eventParts[part].plan;
    const seen = new Set<string>();
    for (let s = 0; s < loop.length; s += 6) {
      const q = loop.at(s);
      for (const w of g.walkers()?.near(q.x, q.z, 8) ?? []) if (loop.near(w.x, w.z).off < place.width / 2) seen.add(`${w.x.toFixed(1)} ${w.z.toFixed(1)}`);
    }
    return [...seen];
  }, PART);
  console.log('walkers on the snow', JSON.stringify(onSnow));
  expect.soft(onSnow).toEqual([]);
  const p = await page.evaluate(() => (window as any).__game.player.getPosition());
  expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeLessThan(6);
  expect(problems).toEqual([]);
});

// Driving the S6 and a tram oneself in the running game: in with the player's keys, the lever by keys, then a careful driver at the
// lever to the next stop, where doors and passengers are looked at. SHOTS=<folder> keeps pictures.
import { expect, test, type Page } from '@playwright/test';
import { loaded, open } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(700);
  const to = process.env.SHOTS ?? process.env.RIG_OUT;
  if (to) await page.screenshot({ path: `${to}/${name}.jpg`, type: 'jpeg', quality: 80 });
};
const beside = async (page: Page, at: { x: number; z: number }, sort: 'sbahn' | 'tram', body: number, to: string): Promise<void> => {
  await page.evaluate((p) => (window as any).__game.teleport(p.x, p.z), at);
  await loaded(page);
  await page.evaluate(({ sort, body, to }) => {
    const g = (window as any).__game;
    for (let i = 0; i < 900; i++) {
      g.advance(1);
      const me = g.player.getPosition();
      const v = g.traffic().trains().find((o: any) => o.kind.rail === sort && o.line.to === to && o.staying > 7 && Math.hypot(o.x - me.x, o.z - me.z) < 200);
      if (!v) continue;
      const b = v.boxes()[body];
      const off = (b.halfWidth + 1.3) * (sort === 'sbahn' ? -1 : 1);
      g.teleport(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, undefined, b.y + 0.8);
      g.advance(0.1);
      if (g.traffic().trains().includes(v)) return; // else it was taken off the street when he moved
    }
    throw new Error(`no ${sort} came`);
  }, { sort, body, to });
};
/** Into the cab by keys: getting in, "Selbst fahren". */
const take = async (page: Page, picture: string): Promise<void> => {
  await page.evaluate(() => (window as any).__game.holdTime(false));
  await page.waitForFunction(() => String((window as any).__hint).includes('einsteigen'), null, { timeout: 8000 }).catch(async () => {
    await shot(page, `${picture}-not`);
    throw new Error(`nobody asks: ${await page.evaluate(() => {
      const g = (window as any).__game;
      const p = g.player.getPosition();
      return JSON.stringify({ hint: (window as any).__hint, p, trains: g.traffic().trains().filter((t: any) => t.away(p.x, p.z) < 60).map((t: any) => ({ to: t.line.to, away: t.away(p.x, p.z), v: t.v, staying: t.staying, y: t.y, next: t.service.stops[0] })) });
    })}`);
  });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyS');
  await shot(page, picture);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__game.player.mover?.cab?.driven(), null, { timeout: 5000 });
};
/** A careful driver at the lever to the next stop, or to a red signal; `most` metres at most. Gives what the job and the train say. */
const drive = (page: Page, most = Infinity, untilRed = false) =>
  page.evaluate(async ({ most, untilRed }) => {
    const g = (window as any).__game;
    const { cab } = g.player.mover;
    const from = cab.train.end;
    let [top, guards] = [0, 0];
    for (let i = 0; i < 4500; i++) {
      const s = cab.gauge();
      const [v, brakes] = [cab.speed(), 0.7];
      if (cab.train.end - from > most) break;
      if (untilRed && s.light?.colour === 'red' && v < 0.1 && s.light.metres < 14) break;
      if (s.stop && s.stop.metres < 3 && v < 0.1 && cab.train.end - from > 30) break;
      const mark = cab.train.end - from > 30 || s.stop.metres > 30 ? s.stop.metres : Infinity; // not the stop it leaves
      const may = Math.min(s.limit / 3.6, Math.sqrt(2 * brakes * Math.max(0, mark - 1)), s.next ? Math.sqrt((s.next.kmh / 3.6) ** 2 + 2 * brakes * Math.max(0, s.next.metres - 5)) : Infinity, s.light?.colour === 'red' ? Math.sqrt(2 * brakes * Math.max(0, s.light.metres - 8)) : Infinity);
      g.setInput({ forward: Math.max(-0.95, Math.min(0.95, (may - v) * 1.2)) });
      g.advance(0.1);
      top = Math.max(top, v);
      if (s.guard) guards++;
      if (i % 100 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    g.setInput(null);
    const s = cab.gauge();
    return { kmh: Math.round(top * 3.6), metres: Math.round(cab.train.end - from), stop: s.stop, doors: s.doors, guards };
  }, { most, untilRed });
/** Who stands or rides near the train, and what each waits for: printed when a leg goes nowhere. */
const around = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__game;
    const t = g.player.mover.cab.train;
    const f = t.boxes()[0];
    const all = g.traffic().sim?.vehicles ?? g.traffic().vehicles?.() ?? g.traffic().ride.vehicles();
    return JSON.stringify({ train: { id: t.id, v: t.v, reason: t.reason, ahead: t.ahead, end: t.end }, gauge: g.player.mover.cab.gauge(), near: all.filter((o: any) => o !== t && Math.hypot(o.x - f.x, o.z - f.z) < 45).map((o: any) => ({ id: o.id, bicycle: !!o.kind.bicycle, rail: o.kind.rail, x: +o.x.toFixed(1), z: +o.z.toFixed(1), h: +o.heading.toFixed(2), v: +o.v.toFixed(1), why: o.reason, waited: Math.round(o.waited), gap: +o.ahead.gap.toFixed(1), hold: +o.hold.toFixed(1), behind: o.behind?.id, waitsFor: o.waitsFor?.id })) });
  });
const job = (page: Page) => page.evaluate(() => JSON.stringify((window as any).__game.state().game.street.jobs?.running ?? null).slice(0, 500));

test('driving trains', async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page);
  await page.evaluate(() => (window as any).__game.events.on('hint.show', (h: any) => ((window as any).__hint = h.text)));
  const hold = (on: boolean) => page.evaluate((on) => (window as any).__game.holdTime(on), on);

  await beside(page, { x: 672, z: -1004 }, 'sbahn', 1, 'Essen');
  await take(page, '1-s6-asks');
  await page.waitForTimeout(1500);
  await shot(page, '2-s6-cab');
  // the doors shut by themselves after the stop is served; then the lever by keys, notch by notch
  await page.waitForFunction(() => (window as any).__game.player.mover.cab.gauge().doors === 'closed', null, { timeout: 40_000 });
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('KeyW', { delay: 60 });
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(6000);
  const byKeys = await page.evaluate(() => ({ kmh: (window as any).__game.player.mover.cab.speed() * 3.6, plate: document.getElementById('tram-panel')?.textContent }));
  await shot(page, '3-s6-pulls');
  await hold(true);
  const on = await drive(page, 1100);
  await loaded(page);
  await hold(false);
  await shot(page, '4-s6-fast');
  await page.keyboard.press('KeyV');
  await shot(page, '5-s6-eyes');
  await page.keyboard.press('KeyV');
  await hold(true);
  const there = await drive(page);
  await hold(false);
  await page.waitForTimeout(2500);
  await shot(page, '6-s6-stop');
  const doors = await page.evaluate(() => (window as any).__game.player.mover.cab.gauge().doors);
  console.log(JSON.stringify({ byKeys, on, there, doors }), await job(page));
  await page.keyboard.press('KeyV');
  await shot(page, '7-s6-stop-eyes');
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(6000);
  // a red signal ahead: the lamp of the mast in the world
  const red = await page.evaluate(() => {
    const g = (window as any).__game;
    const t = g.player.mover.cab.train;
    const { signals } = g.traffic().trackOf(t);
    const next = signals.find((s: any) => s.s > t.end + 20);
    next.light = () => 'red';
    return { metres: Math.round(next.s - t.end), x: next.x, z: next.z };
  });
  await hold(true);
  const halted = await drive(page, 1e4, true);
  await loaded(page);
  await shot(page, '8-s6-red');
  console.log(JSON.stringify({ red, halted }));
  await hold(true);
  await page.evaluate(() => (window as any).__game.player.mover.stop());

  await beside(page, { x: 590, z: -925 }, 'tram', 1, 'D-Rath');
  await take(page, '9-tram-asks');
  const tram = await (async () => {
    await page.waitForFunction(() => (window as any).__game.player.mover.cab.gauge().doors === 'closed', null, { timeout: 40_000 });
    await hold(true);
    return drive(page);
  })();
  await hold(false);
  await page.waitForTimeout(2500);
  await shot(page, '10-tram-stop');
  console.log(JSON.stringify({ tram }), await job(page));
  expect(byKeys.kmh).toBeGreaterThan(8);
  expect(on.kmh).toBeGreaterThan(60);
  expect(there.stop?.metres).toBeLessThan(3);
  expect(doors).not.toBe('closed');
  expect(there.guards).toBe(0);
  expect(halted.guards).toBe(0);
  expect(halted.metres).toBeLessThan(red.metres);
  expect(tram.metres).toBeGreaterThan(100);
  expect(tram.stop?.metres).toBeLessThan(3);
  expect(problems).toEqual([]);
});

test('driving a U line', async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page);
  await page.evaluate(() => (window as any).__game.events.on('hint.show', (h: any) => ((window as any).__hint = h.text)));
  const hold = (on: boolean) => page.evaluate((on) => (window as any).__game.holdTime(on), on);
  await beside(page, { x: -6785, z: -10640 }, 'tram', 1, 'Hbf');
  await take(page, 'u-1-asks');
  await page.waitForFunction(() => (window as any).__game.player.mover.cab.gauge().doors === 'closed', null, { timeout: 40_000 });
  await page.keyboard.press('KeyV');
  await hold(true);
  const legs = [];
  for (const [i, most] of [250, Infinity, 700, Infinity].entries()) {
    legs.push(await drive(page, most));
    await loaded(page);
    await shot(page, `u-${i + 2}-eyes`);
    if (legs[i]!.metres < 50) throw new Error(`leg ${i} went ${legs[i]!.metres} m: ${await around(page)}`);
    if (i === 1) {
      await page.keyboard.press('KeyV');
      await shot(page, 'u-3b-behind');
      await page.keyboard.press('KeyV');
      // the stop is served and the doors shut
      await page.evaluate(() => { const g = (window as any).__game; for (let k = 0; k < 600 && (k < 30 || g.player.mover.cab.gauge().doors !== 'closed'); k++) g.advance(0.1); });
    }
  }
  console.log(JSON.stringify(legs), await job(page));
  expect(legs[1]!.stop?.metres).toBeLessThan(3);
  expect(legs[3]!.stop?.metres).toBeLessThan(3);
  expect(legs[3]!.stop?.name).not.toBe(legs[1]!.stop?.name);
  for (const leg of legs) expect(leg.guards).toBe(0);
  expect(problems).toEqual([]);
});

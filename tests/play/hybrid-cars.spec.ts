// The three hybrid prototypes as a player meets them: called by the typed word, driven off, braked; pictures from outside and from the seat.
// SHOTS=<folder>
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results/hybrid-cars';
const WORDS = { proto_hybrid_v4: 'zukunftsmusik', proto_hybrid_v6: 'donnerwetter', proto_hybrid_v8: 'akkuladung' };
const advance = (page: Page, s: number) => page.evaluate((s) => (window as any).__game.advance(s), s);
const gauge = (page: Page) => page.evaluate(() => (window as any).__game.player.vehicleGauge());
const input = (page: Page, i: unknown) => page.evaluate((i) => (window as any).__game.setInput(i), i);

test('the electric half pushes, runs down and is filled by braking', async ({ page }) => {
  test.setTimeout(800_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto('/?start=schloss&as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  // the longest straight piece on the way through the town
  const at = await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.weather?.setWeather?.('clear', { now: true });
    g.setPreset('day');
    g.advance(1);
    const p = g.route({ x: 603, z: -345 }, { x: 250, z: -2850 }, { for: 'car' }).points;
    let best = { x: 0, z: 0, heading: 0, long: 0 };
    for (let i = 0; i < p.length - 1; i++) {
      const way = Math.atan2(p[i + 1].x - p[i].x, -(p[i + 1].z - p[i].z));
      let k = i + 1;
      while (k < p.length - 1 && Math.abs(Math.atan2(p[k + 1].x - p[i].x, -(p[k + 1].z - p[i].z)) - way) < 0.02) k++;
      const long = Math.hypot(p[k].x - p[i].x, p[k].z - p[i].z);
      if (long > best.long) best = { x: p[i].x, z: p[i].z, heading: (way * 180) / Math.PI, long };
    }
    return best;
  });
  console.log('straight', JSON.stringify(at));
  for (const [id, word] of Object.entries(WORDS)) {
    await input(page, null);
    await page.evaluate((at) => {
      const g = (window as any).__game;
      if (g.player.mode === 'car') g.player.exitVehicle();
      g.teleport(at.x, at.z, at.heading);
      g.advance(1);
    }, at);
    await page.keyboard.type(word, { delay: 30 });
    await advance(page, 1);
    const car = await page.evaluate((id) => (window as any).__game.state().player.cars.filter((c: any) => c.kind === id).at(-1), id);
    expect(car, `${word} brings ${id}`).toBeTruthy();
    for (let i = 0; i < 30 && !(await page.evaluate(() => (window as any).__game.state().player.vehicleInReach)); i++) {
      await input(page, { forward: 1 });
      await advance(page, 0.1);
    }
    await input(page, null);
    await page.evaluate(() => (window as any).__game.press('interact'));
    await advance(page, 1);
    expect(await page.evaluate(() => (window as any).__game.state().player.car?.kind)).toBe(id);
    await page.evaluate((at) => {
      const g = (window as any).__game;
      g.placeCar(at.x, at.z, at.heading);
      g.player.setView('chase');
      g.advance(1);
    }, at);
    const rest = await gauge(page);
    await input(page, { forward: 1, right: 0, handbrake: false });
    await advance(page, 2.4);
    const pushed = await gauge(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${id}-push.jpg`, type: 'jpeg', quality: 85 });
    await input(page, { forward: -1, right: 0, handbrake: false });
    await advance(page, 0.6);
    const braked = await gauge(page);
    await page.evaluate(() => (window as any).__game.player.setView('seat'));
    await advance(page, 0.1);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${id}-seat.jpg`, type: 'jpeg', quality: 85 });
    await input(page, { forward: 0, handbrake: true });
    await advance(page, 3);
    console.log(id, JSON.stringify({ rest: rest.hybrid, pushed: [pushed.kmh, pushed.hybrid], braked: [braked.kmh, braked.hybrid] }));
    expect(pushed.hybrid.kw).toBeGreaterThan(50);
    expect(pushed.hybrid.charge).toBeLessThan(rest.hybrid.charge);
    expect(braked.hybrid.kw).toBeLessThan(0);
    // out of the way for the next one, and one picture of the whole car
    await page.evaluate(() => {
      const g = (window as any).__game;
      const c = g.state().player.car;
      g.player.setView('chase');
      g.freeCamera([c.x + 3.6, c.y + 1.5, c.z - 5.2], [c.x, c.y + 0.2, c.z]);
    });
    await advance(page, 0.1);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${id}-stand.jpg`, type: 'jpeg', quality: 85 });
    await page.evaluate(() => (window as any).__game.freeCamera(null));
  }
  expect(problems).toEqual([]);
});

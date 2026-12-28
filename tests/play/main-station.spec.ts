// The main station (switch `mainStation`): on foot from the forecourt through the hall and the passage up to a platform, and into the S-Bahn.
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';

const OUT = process.env.RIG_OUT ?? 'test-results';

test('main station: from the forecourt to platform 11 and into the train', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  const start = await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    const s = g.underground.halls.find((h: any) => h.s.name === 'Hauptbahnhof').s;
    (window as any).__at = (t: number, u: number) => ({ x: s.x + s.dx * t - s.dz * u, z: s.z + s.dz * t + s.dx * u });
    const p = (window as any).__at(140, 6);
    g.teleport(p.x, p.z, 0);
    return p;
  });
  expect(start).toBeTruthy();
  await loaded(page);
  await page.waitForFunction(() => { const g = (window as any).__game; g.advance(0.1); return g.mainStation.state().near && g.underground.state().halls.length > 0; }, null, { timeout: 90_000, polling: 300 });
  const shot = async (name: string) => { await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/walk-${name}.jpg`, type: 'jpeg', quality: 76 }); };
  /** By his own keys to a place in the frame of the station; what is left of the way, and his height. */
  const walk = (t: number, u: number) => page.evaluate(([t, u]) => {
    const g = (window as any).__game;
    const to = (window as any).__at(t, u);
    const me = () => g.player.walker.curr;
    for (let i = 0; i < 600 && Math.hypot(to.x - me().x, to.z - me().z) > 0.5; i++) {
      g.setCamera({ compassDeg: (Math.atan2(to.x - me().x, -(to.z - me().z)) * 180) / Math.PI, pitch: 0.1, distance: 4 });
      g.setInput({ forward: 1, right: 0 });
      g.advance(0.1);
    }
    g.setInput(null);
    return { left: Math.hypot(to.x - me().x, to.z - me().z), y: me().y as number };
  }, [t, u] as const);
  const way: [string, number, number][] = [['door', 127, 6], ['hall', 110, 3], ['passage', 60, 0], ['crossing', 8.1, 0], ['stair-foot', 8.1, 12], ['stair-head', 8.1, 25.5], ['platform', 11.5, 31]];
  const went: { name: string; left: number; y: number }[] = [];
  for (const [name, t, u] of way) {
    went.push({ name, ...(await walk(t, u)) });
    await shot(`${went.length}-${name}`);
  }
  console.log('way', JSON.stringify(went));
  const state = await page.evaluate(() => (window as any).__game.mainStation.state());
  console.log('state', JSON.stringify(state));
  // the S-Bahn to Cologne stops at track 11
  const came = await page.evaluate(() => {
    const g = (window as any).__game;
    const p = (window as any).__at(12.4, 31);
    for (let i = 0; i < 7000; i++) {
      g.advance(0.1);
      const v = g.traffic().trains().find((o: any) => o.service.line === 'S6' && o.staying > 12 && o.boxes().some((b: any) => Math.hypot(b.x - p.x, b.z - p.z) < 14));
      if (!v) continue;
      const near = v.boxes().map((b: any) => ({ x: b.x, z: b.z })).sort((a: any, b: any) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      const me = g.player.walker.curr;
      g.setCamera({ compassDeg: (Math.atan2(near.x - me.x, -(near.z - me.z)) * 180) / Math.PI, pitch: 0.1, distance: 5 });
      return { line: `${v.service.line} ${v.service.to}`, seconds: i / 10, boards: g.mainStation.state().text };
    }
    return null;
  });
  await shot('8-train');
  console.log('train', JSON.stringify(came));
  for (let i = 0; i < 4 && !(await page.evaluate(() => !!(window as any).__game.player.mover)); i++) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
    await page.evaluate(() => (window as any).__game.advance(0.1));
  }
  const aboard = await page.evaluate(() => !!(window as any).__game.player.mover);
  await page.evaluate(() => (window as any).__game.advance(30));
  await shot('9-ride');
  console.log('aboard', aboard, 'cost', JSON.stringify(await page.evaluate(() => (window as any).__game.state().renderer)));
  expect(errors).toEqual([]);
  for (const w of went) expect(w.left, w.name).toBeLessThan(0.6);
  expect(went.at(-1)!.y).toBeGreaterThan(42);
  expect(came).not.toBeNull();
  expect(aboard).toBe(true);
});

test('main station: every stair between the passage and the platforms, down and up', async ({ page }) => {
  test.setTimeout(900_000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  const flights = await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    const s = g.underground.halls.find((h: any) => h.s.name === 'Hauptbahnhof').s;
    (window as any).__at = (t: number, u: number) => ({ x: s.x + s.dx * t - s.dz * u, z: s.z + s.dz * t + s.dx * u });
    g.teleport(s.x, s.z, 0);
    return s.stairs.filter((f: any) => f.trains).map((f: any) => ({ t: (f.m0 + f.m1) / 2, a: f.a, b: f.b, way: Math.sign(f.b - f.a), low: f.low, high: f.high }));
  });
  await loaded(page);
  await page.waitForFunction(() => { const g = (window as any).__game; g.advance(0.1); return g.mainStation.state().near && g.underground.state().halls.length > 0; }, null, { timeout: 90_000, polling: 300 });
  const bad: string[] = [];
  for (const [i, f] of flights.entries()) {
    const went = await page.evaluate((f: any) => {
      const g = (window as any).__game;
      const me = () => g.player.walker.curr;
      const go = (u: number) => {
        const to = (window as any).__at(f.t, u);
        for (let i = 0; i < 300 && Math.hypot(to.x - me().x, to.z - me().z) > 0.5; i++) {
          g.setCamera({ compassDeg: (Math.atan2(to.x - me().x, -(to.z - me().z)) * 180) / Math.PI });
          g.setInput({ forward: 1, right: 0 });
          g.advance(0.1);
        }
        g.setInput(null);
        return { left: Math.hypot(to.x - me().x, to.z - me().z), y: me().y as number };
      };
      const foot = (window as any).__at(f.t, f.a - f.way * 1);
      g.player.walker.place(foot.x, foot.z, 0, f.low + 0.1);
      g.advance(0.3);
      return { up: go(f.b + f.way * 3.2), down: go(f.a - f.way * 1) };
    }, f);
    console.log(`stair ${i}`, JSON.stringify(f), JSON.stringify(went));
    if (went.up.left > 0.6 || went.up.y < f.high + 0.4 || went.down.left > 0.6 || Math.abs(went.down.y - f.low) > 0.15) bad.push(`${i} ${JSON.stringify(went)}`);
  }
  expect(flights.length).toBe(16);
  expect(bad).toEqual([]);
});

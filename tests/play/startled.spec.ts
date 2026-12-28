// Birds in the bushes (switch `startledBirds`): somebody walks through shrubs with the player's own keys, and they fly up, circle,
// land and leave.
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

test('birds fly up from a shrub one walks through', async ({ page }) => {
  test.setTimeout(500_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?as=player&off=traffic,walkers,cyclists,blaulicht,weather,clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
  });
  await loaded(page);
  await watchPrograms(page);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    const me = g.state().player.walker;
    const low = [...g.player.physics.foliage.near(me.x, me.z, 220)].filter((k: any) => k.shape === 'cylinder' && k.y0 - k.foot < 0.8 && k.y1 - k.foot < 4 && k.y1 - k.foot > 0.5);
    low.sort((a: any, b: any) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    let tried = 0;
    for (const k of low.slice(0, 40) as any[]) {
      // from the south, northwards through it
      g.teleport(k.x, k.z + 4, 0);
      g.setCamera({ compassDeg: 0, pitch: 0.1 });
      tried++;
      g.setInput({ forward: 1, right: 0, run: false, jump: false, handbrake: false });
      const before = g.birds().flocks;
      for (let i = 0; i < 16 && g.birds().flocks === before; i++) g.advance(0.1);
      g.setInput(null);
      if (g.birds().flocks > before) {
        g.advance(0.9);
        return { bushes: low.length, tried, birds: g.birds(), at: [k.x, k.z], me: g.state().player.walker, played: g.sounds()?.played ?? null };
      }
    }
    return { bushes: low.length, tried, birds: g.birds(), at: null, me: null, played: null };
  });
  console.log(JSON.stringify(out));
  await page.waitForTimeout(500);
  const shots = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
  await page.screenshot({ path: `${shots}/startled-behind.png` });
  const close = async (name: string, off: number, up: number): Promise<void> => {
    await page.evaluate(([off, up]) => {
      const g = (window as any).__game;
      const b = g.birds().at;
      if (b) g.freeCamera([b.x + off!, b.y + up!, b.z + off!], [b.x, b.y + 0.08, b.z]);
    }, [off, up]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}/${name}.png` });
  };
  await close('startled-close', 1.1, -0.2);
  await page.evaluate(() => (window as any).__game.advance(3));
  await close('startled-circling', 5, -2);
  const built = await newPrograms(page);
  for (const line of built) console.log('PROGRAM', line);
  expect(errors).toEqual([]);
  expect(out.birds.flocks).toBeGreaterThan(0);
  expect(out.birds.flying).toBeGreaterThan(0);
  expect(out.tried).toBeLessThan(12);
  expect(built.filter((l) => l.includes('bird'))).toEqual([]);
  // he goes away: they come down and peck, or leave where there is no room
  const rest = await page.evaluate(([x, z]) => {
    const g = (window as any).__game;
    g.freeCamera(null);
    g.teleport(x! + 16, z!, 270);
    let t = 0;
    for (; t < 50 && !['down', 'leave'].includes(g.birds().mode); t += 0.25) g.advance(0.25);
    g.advance(2.5);
    return { t, ...g.birds() };
  }, out.at!);
  console.log(JSON.stringify(rest));
  if (rest.sitting) {
    await close('startled-sitting', 0.7, 0.45);
    await close('startled-sitting-wide', 2.6, 1.3);
  }
  const later = await page.evaluate(() => {
    const g = (window as any).__game;
    g.freeCamera(null);
    for (let t = 0; t < 150 && g.birds().flying; t += 1) g.advance(1);
    return g.birds().flying;
  });
  expect(later).toBe(0);
});

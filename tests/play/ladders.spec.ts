// Quay ladders (switch `ladders`): a swimmer in front of the castle square climbs out to the promenade, and somebody
// on the quay climbs down into the river.
import { expect, test, type Page } from '@playwright/test';
import { loaded } from './_driver';

async function start(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?on=ladders,riverside,fullWorld,swimming,riverLevel');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.advance(0.5);
  });
  return errors;
}

test('ladders: from the water in front of the castle square up to the promenade', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await start(page);
  await page.evaluate(() => (window as any).__game.teleport(-6700, -8470, 90));
  await loaded(page);
  const swim = await page.evaluate(() => {
    const g = (window as any).__game;
    g.teleport(-6698, -8470, 90);
    g.advance(1);
    const from = g.player.getPosition();
    const wet = g.player.wet.swims;
    // the nearest ladder: swim to it until it is in reach
    const near = g.ladders.state().ladders.map((l: any) => ({ l, d: Math.hypot(l.stand[0] - from.x, l.stand[2] - from.z) })).sort((a: any, b: any) => a.d - b.d)[0].l;
    g.teleport(from.x, from.z, (Math.atan2(near.stand[0] - from.x, -(near.stand[2] - from.z)) * 180) / Math.PI);
    g.setInput({ forward: 1 });
    for (let i = 0; i < 200 && !g.ladders.state().reach; i++) g.advance(0.25);
    g.setInput(null);
    g.advance(0.3);
    return { wet, id: near.id, stand: near.stand, reach: g.ladders.state().reach, from, at: g.player.getPosition() };
  });
  expect(swim.wet, 'he starts swimming').toBe(true);
  expect(swim.reach).toBe(`${swim.id} up`);
  await expect(page.locator('body')).toContainText('Leiter hochklettern');
  const up = await page.evaluate(() => {
    const g = (window as any).__game;
    g.press('interact');
    g.advance(0.5);
    const took = g.ladders.state().climbing?.id ?? null;
    g.setInput({ forward: 1 });
    for (let i = 0; i < 120 && g.ladders.state().climbing; i++) g.advance(0.25);
    g.setInput(null);
    g.advance(2);
    return { took, at: g.player.getPosition(), swims: g.player.wet.swims, climbing: g.ladders.state().climbing };
  });
  expect(up.took).toBe(swim.id);
  expect(up.climbing).toBeNull();
  expect(up.swims).toBe(false);
  expect(Math.hypot(up.at.x - swim.stand[0], up.at.z - swim.stand[2])).toBeLessThan(0.5);
  expect(Math.abs(up.at.y - swim.stand[1])).toBeLessThan(0.3);
  expect(errors).toEqual([]);
});

test('ladders: down from the quay into the river, and back up', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await start(page);
  const stand = await page.evaluate(() => (window as any).__game.ladders.state().ladders.find((l: any) => l.id === 'ladder-altstadt-8').stand);
  await page.evaluate((s) => (window as any).__game.teleport(s[0], s[2], 90, s[1]), stand);
  await loaded(page);
  const down = await page.evaluate((s) => {
    const g = (window as any).__game;
    g.teleport(s[0], s[2], 90, s[1]);
    g.advance(1);
    const reach = g.ladders.state().reach;
    g.press('interact');
    g.advance(0.3);
    g.setInput({ forward: -1 });
    for (let i = 0; i < 120 && g.ladders.state().climbing; i++) g.advance(0.25);
    g.setInput(null);
    g.advance(1.5);
    return { reach, at: g.player.getPosition(), swims: g.player.wet.swims, after: g.ladders.state().reach };
  }, stand);
  expect(down.reach).toBe('ladder-altstadt-8 down');
  expect(down.swims).toBe(true);
  expect(down.at.y).toBeLessThan(stand[1] - 3);
  expect(down.after).toBe('ladder-altstadt-8 up');
  // half way up again, let go: back in the water
  const dropped = await page.evaluate(() => {
    const g = (window as any).__game;
    g.press('interact');
    g.advance(0.5);
    g.setInput({ forward: 1 });
    g.advance(2);
    const high = g.player.getPosition().y;
    g.setInput({ jump: true });
    g.advance(0.2);
    g.setInput(null);
    g.advance(3);
    return { high, at: g.player.getPosition(), swims: g.player.wet.swims, climbing: g.ladders.state().climbing };
  });
  expect(dropped.climbing).toBeNull();
  expect(dropped.swims).toBe(true);
  expect(dropped.high - dropped.at.y).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

// The smaller cheats by their real inputs: typed words, the simulated controller, the list in the bag. Pictures go to docs/screenshots/cheats/ — look at them.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'docs/screenshots/cheats';

const state = (page: Page) => page.evaluate(() => (window as any).__game.state());
const extras = (page: Page) => page.evaluate(() => (window as any).__game.cheats.extras.state());
const advance = (page: Page, seconds: number) => page.evaluate((t) => (window as any).__game.advance(t), seconds);
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const type = (page: Page, word: string) => page.keyboard.type(word, { delay: 30 });
const pictures = (page: Page, n = 2) =>
  page.evaluate(async (n) => {
    const g = (window as any).__game;
    const from = g.state().frames;
    while (g.state().frames < from + n) await new Promise((r) => setTimeout(r, 5));
  }, n);
/** Moves the mark of the open list to a row, by the keys. */
async function select(page: Page, id: string, down: () => Promise<void> = () => page.keyboard.press('s')) {
  for (let i = 0; i < 80; i++) {
    if ((await state(page)).game.menu?.selected === id) return;
    await down();
  }
  throw new Error(`no row ${id} in ${JSON.stringify((await state(page)).game.menu)}`);
}

async function boot(page: Page, problems: string[], fresh = true) {
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 120_000 });
  await page.evaluate((fresh) => {
    const g = (window as any).__game;
    g.start(fresh);
    g.holdTime(true);
  }, fresh);
}

test('the small ones: vehicle upright, money, Ärger, night, frame time', async ({ page }) => {
  const problems: string[] = [];
  await boot(page, problems);
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.teleport(200, -905, 0);
    const spot = g.cheats.spawn('hatch', { x: 200, z: -915 });
    g.teleport(spot.x + 1.9, spot.z);
    g.advance(0.5);
    g.player.enterVehicle();
    const car = g.player.car;
    car.body.setTranslation({ ...car.position(), y: car.position().y + 1 }, true);
    car.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
    g.advance(0.6);
    car.damage = { front: 100, rear: 40, left: 0, right: 0, flat: [0] };
  });
  expect((await state(page)).player.car.up).toBeLessThan(0.3);
  await type(page, 'flickflack');
  await advance(page, 1);
  expect((await state(page)).player.car.up).toBeGreaterThan(0.95);
  expect(await page.evaluate(() => (window as any).__game.player.car.damage)).toBeNull();

  await page.evaluate(() => (window as any).__game.events.emit('pursuit.changed', { stage: 3, searching: false }));
  await type(page, 'schuldlos');
  expect((await state(page)).game.aerger).toBe(0);
  await expect(page.locator('#pursuit .on')).toHaveCount(0);
  const money = (await state(page)).game.money;
  await type(page, 'zuschuss');
  expect((await state(page)).game.money).toBe(money + 10_000);
  await type(page, 'guckuck');
  await expect(page.locator('#frame-time')).toContainText('ms je Bild', { timeout: 20_000 });
  await type(page, 'wischiwaschi');
  await expect(page.locator('#toasts')).toContainText('Wetter');
  await type(page, 'schlafsack');
  expect((await extras(page)).night).toBe(true);
  await pictures(page, 3);
  await shot(page, '21-night-and-frame-time');

  // ---- the list: switches stay in it
  await page.keyboard.press('Tab');
  await select(page, 'cheats');
  await page.keyboard.press('e');
  await select(page, 'cheat:time');
  await page.keyboard.press('e');
  await expect(page.locator('#menu [data-id="cheat:time"]')).toContainText('Nacht: aus');
  await pictures(page, 3);
  await shot(page, '22-list');
  expect(problems).toEqual([]);
});

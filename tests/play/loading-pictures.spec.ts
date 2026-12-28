import { expect, test } from '@playwright/test';

const ready = () => (window as any).__game?.isReady();

test('pictures pass by while the town loads and are gone when it is there', async ({ page }) => {
  test.setTimeout(240_000);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?on=loadingPictures&off=traffic');
  await expect(page.locator('#start .pm-pictures img').first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: 'docs/screenshots/menu/loading-1.jpg', type: 'jpeg', quality: 82 });
  await page.waitForTimeout(6000);
  if (!(await page.evaluate(ready))) await page.screenshot({ path: 'docs/screenshots/menu/loading-2.jpg', type: 'jpeg', quality: 82 });
  await page.waitForFunction(ready, null, { timeout: 180_000 });
  await expect(page.locator('.pm-pictures')).toHaveCount(0);
  await expect(page.locator('#start .pm-entry').first()).toBeVisible();
});

test('without a list the plain screen loads as before', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/loading/**/list.json', (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/?on=loadingPictures&off=traffic');
  await page.waitForFunction(ready, null, { timeout: 180_000 });
  await expect(page.locator('.pm-pictures')).toHaveCount(0);
  await expect(page.locator('#start .pm-entry').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('the pictures change, and the next start goes on after the last one', async ({ page }) => {
  test.setTimeout(300_000);
  // the world is held back, so that there is time for two of them on a fast machine too
  let open = false;
  await page.routeWebSocket(/.*/, () => {});
  await page.route(/\/world[^?]*\.(json|glb|bin|pack)/, async (r) => {
    while (!open) await new Promise((done) => setTimeout(done, 100));
    await r.continue().catch(() => {});
  });
  const caption = page.locator('#start .pm-caption');
  await page.goto('/?on=loadingPictures&off=traffic');
  await expect(caption).not.toBeEmpty({ timeout: 60_000 });
  const first = await caption.textContent();
  await expect(caption).not.toHaveText(first!, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'docs/screenshots/menu/loading-change.jpg', type: 'jpeg', quality: 82 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'docs/screenshots/menu/loading-2.jpg', type: 'jpeg', quality: 82 });
  await expect(page.locator('.pm-pictures img')).toHaveCount(1); // the one before has left the page
  const last = await page.evaluate(() => localStorage.getItem('rheinewelt.loadingPicture'));
  const list = (await (await page.request.get('/loading/de-0211-duesseldorf/list.json')).json()) as { file: string; caption: string }[];
  const next = list[(list.findIndex((p) => p.file === last) + 1) % list.length]!;
  await page.reload();
  await expect(caption).toHaveText(next.caption, { timeout: 60_000 });
  open = true;
  await page.waitForFunction(ready, null, { timeout: 180_000 });
  await expect(page.locator('.pm-pictures')).toHaveCount(0);
});

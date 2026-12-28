// The camera in the player's hand (switch `photo`, docs/dev/photo-mode.md): out with the key, moved, a photo that arrives as a
// file of the right size, and away again; the same from the pause menu. PHOTO_OUT=<folder> keeps the two pictures.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 } });

/* eslint-disable @typescript-eslint/no-explicit-any */
test('camera: open, move, zoom, take a photo, put it away; pause menu; not over a list', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?on=photo${process.env.PHOTO_AS ? `&as=${process.env.PHOTO_AS}` : ''}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 180_000 });
  await page.evaluate(() => ((window as any).__game.start(true), document.body.focus()));
  await page.waitForTimeout(3000);
  const camera = () => page.evaluate(() => (window as any).__game.handheld());
  const game = () => page.evaluate(() => {
    const g = (window as any).__game;
    return { paused: g.state().paused, at: g.player.getPosition(), fov: g.camera.fov, seen: getComputedStyle(document.querySelector('#hud')!).opacity };
  });
  const out = process.env.PHOTO_OUT;
  if (out) mkdirSync(out, { recursive: true });

  // a list or a scene has the player: nothing happens
  await page.evaluate(() => (window as any).__game.events.emit('input.freeze', { frozen: true, reason: 'test' }));
  await page.evaluate(() => (window as any).__game.events.emit('photo.open', {}));
  expect((await camera()).open).toBe(false);
  await page.evaluate(() => (window as any).__game.events.emit('input.freeze', { frozen: false, reason: 'test' }));

  const before = await game();
  await page.keyboard.press('k');
  await expect(page.locator('#photo-keys')).toBeVisible();
  await expect(page.locator('#photo-keys')).toContainText('auslösen');
  expect(await game()).toMatchObject({ paused: true, seen: '0' });
  const from = (await camera()).pose;
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300);
  const to = (await camera()).pose;
  expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(1);
  expect(to.fov).toBeLessThan(from.fov);
  // far beyond the reach
  await page.keyboard.down('s');
  await page.waitForTimeout(9000);
  await page.keyboard.up('s');
  const far = (await camera()).pose;
  expect(Math.hypot(far.x - before.at.x, far.y - before.at.y, far.z - before.at.z)).toBeLessThan(30.1);
  await page.keyboard.down('w');
  await page.waitForTimeout(4500);
  await page.keyboard.up('w');
  expect((await game()).at).toEqual(before.at); // he has not moved a step
  if (out) await page.screenshot({ path: `${out}/camera-in-use.png` });

  const programs = () => page.evaluate(() => (window as any).__game.state().renderer.programs);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.keyboard.press('Enter')]);
  expect(download.suggestedFilename()).toMatch(/^rheinewelt-0211-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.png$/);
  const file = await download.path();
  const png = readFileSync(file);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2560, 1440]);
  if (out) copyFileSync(file, `${out}/camera-photo.png`);
  await expect(page.locator('#photo-note')).toContainText('Gespeichert');
  await expect(page.locator('#photo-dark')).toBeHidden();
  const [first, camOpen] = [await programs(), (await camera()).open];
  expect(camOpen).toBe(true);
  await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.keyboard.press('Enter')]);
  expect(await programs()).toBe(first); // a second photo of the same view makes nothing new

  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await camera()).open).toBe(false);
  await page.waitForTimeout(600);
  const after = await game();
  expect(after).toMatchObject({ paused: false, seen: '1' });
  expect(after.fov).toBeCloseTo(before.fov, 0);
  await expect(page.locator('#pause')).toBeHidden();

  // from the pause menu
  await page.keyboard.press('p');
  await expect(page.locator('#pause')).toBeVisible();
  await page.locator('#pm-photo').click();
  await expect(page.locator('#photo-keys')).toBeVisible();
  await expect(page.locator('#pause')).toBeHidden();
  expect((await game()).paused).toBe(true);
  await page.waitForTimeout(400);
  await page.keyboard.press('k');
  await expect.poll(async () => (await game()).paused).toBe(false);
  expect(problems).toEqual([]);
});

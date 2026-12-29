// Who the player plays (src/avatar/, docs/dev/avatar.md): asked at the start of a new game, once for an old saved game,
// changed in the settings. By keyboard and controller, as a player does it. SHOTS=<folder> keeps pictures.
import { expect, test, type Page } from '@playwright/test';
import { watchPrograms } from './_programs';

test.use({ viewport: { width: 1280, height: 720 } });

/* eslint-disable @typescript-eslint/no-explicit-any */
const FIGURES: Record<string, string> = { woman: 'teen_kira', man: 'teen_player', nonbinary: 'player_alex' };
const ADDRESS = `/?start=schloss&${process.env.AS_PLAYER ? 'as=player&off=clock' : 'on=street,figures,chooseFigure&off=traffic'}`;
const key = (page: Page, k: string) => page.keyboard.press(k);
const focused = (page: Page) => page.evaluate(() => document.activeElement?.id ?? '');
const saved = (page: Page) => page.evaluate(() => Object.values(localStorage).map((v) => { try { return JSON.parse(v); } catch { return null; } }).find((v) => v?.avatar)?.avatar ?? null);
const picture = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const ready = (page: Page) => page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000 });
const started = (page: Page) => page.waitForFunction(() => (window as any).__game.isStarted());
const hold = (page: Page) => page.evaluate(() => { const g = (window as any).__game; g.holdTime(true); g.advance(0.5); });
/** The figure that is drawn for the player: its name, and whether a body is there. */
const worn = (page: Page) => page.evaluate(() => {
  const root = (window as any).__game.player.drawn().figure;
  let bodies = 0;
  root.traverse((o: any) => void (bodies += o.isSkinnedMesh ? 1 : 0));
  return { name: root.name.replace('person ', ''), body: bodies > 0, visible: root.visible };
});
const wears = (page: Page, who: string) => expect.poll(() => worn(page), { timeout: 30_000 }).toEqual({ name: FIGURES[who], body: true, visible: true });
/** Along the row of cards to this one. */
async function toCard(page: Page, id: string, who: string): Promise<void> {
  const order = await page.locator(`[id^=${id}-]`).evaluateAll((l) => l.map((e) => e.id));
  expect(order).toHaveLength(3);
  const now = order.indexOf(await focused(page));
  const to = order.indexOf(`${id}-${who}`);
  expect(now, 'the highlight is on a card').toBeGreaterThanOrEqual(0);
  for (let i = now; i !== to; i += Math.sign(to - now)) await key(page, to > now ? 'ArrowRight' : 'ArrowLeft');
  expect(await focused(page)).toBe(`${id}-${who}`);
}

test('choice of the figure: new game, settings, on foot and in the car, saved game with and without it', async ({ page }) => {
  test.setTimeout(900_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  await page.routeWebSocket(/.*/, () => {});
  // a machine short of graphics memory takes the picture away; the shader errors after that are not the game's
  await page.addInitScript(() => addEventListener('webglcontextlost', () => console.error(`graphics context lost after ${Math.round(performance.now() / 1000)} s`), true));
  await page.goto(ADDRESS);
  await ready(page);

  await watchPrograms(page);

  // ---- a new game: the three cards stand there at once, nobody is marked
  const cards = page.locator('#start .pm-avatar');
  await expect(cards).toHaveCount(3);
  for (const label of ['Frau', 'Mann', 'Nicht-binär']) await expect(cards.filter({ hasText: label })).toBeVisible();
  await expect(page.locator('#start .pm-avatar.on')).toHaveCount(0);
  const boxes = await cards.evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.width), Math.round(b.height), b.bottom <= innerHeight && b.right <= innerWidth && (e.querySelector('img') as HTMLImageElement).naturalWidth > 0]; }));
  expect(new Set(boxes.map(String)).size, 'equal in size and height').toBe(1);
  expect(boxes[0]![3], 'whole in the window, with its picture').toBe(true);
  await key(page, 'Enter');
  expect(await page.evaluate(() => (window as any).__game.isStarted())).toBe(false);
  await toCard(page, 'play', 'nonbinary');
  expect(await cards.first().evaluate((e) => { for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollTop > 0 || (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1)) return p.id || p.className; return ''; }), 'the page needs no scrolling').toBe('');
  await picture(page, '1-new-game');
  await key(page, 'Enter');
  await started(page);
  await hold(page);
  await wears(page, 'nonbinary');
  expect(await saved(page)).toEqual({ who: 'nonbinary' });

  // ---- each of the three, on foot and at the wheel, changed in the settings
  const programs = () => page.evaluate(() => (window as any).__programs.found.filter((l: string) => l.includes('person ')) as string[]);
  for (const who of ['nonbinary', 'woman', 'man']) {
    if (who !== 'nonbinary') {
      await key(page, 'KeyP');
      await page.evaluate(() => document.getElementById('pm-settings')!.focus());
      await key(page, 'Enter');
      for (let i = 0; i < 6 && (await focused(page)) !== 'pm-tab-avatar'; i++) await key(page, 'ArrowRight');
      expect(await focused(page)).toBe('pm-tab-avatar');
      await expect(page.locator('#pause .pm-avatar.on')).toHaveCount(1);
      await key(page, 'ArrowDown');
      await toCard(page, 'pm-avatar', who);
      await key(page, 'Enter');
      await expect(page.locator(`#pm-avatar-${who}`)).toHaveClass(/on/);
      if (who === 'woman') await picture(page, '2-settings');
      await key(page, 'KeyP');
      expect(await saved(page)).toEqual({ who });
    }
    await wears(page, who);
    // seen from the front, on foot
    const look = (side: number, far: number, high: number) => page.evaluate(({ side, far, high }) => {
      const g = (window as any).__game;
      g.advance(0.3);
      const p = g.player.drawn().figure.position;
      const h = g.player.getHeading() + side;
      g.freeCamera([p.x - Math.sin(h) * far, p.y + high, p.z - Math.cos(h) * far], [p.x, p.y + 0.9, p.z]);
    }, { side, far, high });
    await look(0.35, 3.2, 1.5);
    await wears(page, who);
    await picture(page, `3-${who}-foot`);
    await page.evaluate(() => { const g = (window as any).__game; g.freeCamera(null); const p = g.player.getPosition(); g.player.placeCar(p.x + 3, p.z, g.player.getHeading()); g.player.enterVehicle(true); g.advance(0.5); });
    await look(1.1, 3.4, 1.3);
    await wears(page, who);
    await picture(page, `4-${who}-car`);
    await page.evaluate(() => { const g = (window as any).__game; g.freeCamera(null); g.press('interact'); g.advance(2); });
    expect(await page.evaluate(() => (window as any).__game.player.mode)).toBe('foot');
  }
  expect(await programs(), 'no shader is built for a body while playing').toEqual([]);

  // ---- the next visit: not asked again
  await page.reload();
  await ready(page);
  expect(await focused(page)).toBe('continue');
  await key(page, 'Enter');
  await started(page);
  await hold(page);
  await wears(page, 'man');

  // ---- a saved game from before there was a choice: asked once, the rest stays
  const money = await page.evaluate(() => (window as any).__game.state().game.money);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('aged')) return;
    sessionStorage.setItem('aged', '1');
    for (const k of Object.keys(localStorage)) {
      let v: any = null;
      try { v = JSON.parse(localStorage.getItem(k)!); } catch { /* a plain word, not a saved game */ }
      if (v?.avatar) (delete v.avatar, localStorage.setItem(k, JSON.stringify(v)));
    }
  });
  await page.reload();
  await ready(page);
  expect(await saved(page)).toBeNull();
  expect(await focused(page)).toBe('continue');
  await expect(page.locator('#start .pm-avatar:visible')).toHaveCount(3);
  // the controller's way: the same events its buttons raise
  await page.evaluate(() => (window as any).__game.events.emit('input.action', { action: 'menuConfirm' }));
  await toCard(page, 'continue', 'woman');
  await picture(page, '5-old-save');
  await page.evaluate(() => (window as any).__game.events.emit('input.action', { action: 'menuConfirm' }));
  await started(page);
  await hold(page);
  await wears(page, 'woman');
  expect(await saved(page)).toEqual({ who: 'woman' });
  expect(await page.evaluate(() => (window as any).__game.state().game.money)).toBe(money);

  // ---- a new game over an old one: first the question, then the choice
  await page.reload();
  await ready(page);
  await key(page, 'ArrowDown');
  await key(page, 'Enter');
  expect(await focused(page)).toBe('play-no');
  await page.click('#play-yes');
  await picture(page, '6-new-over-old');
  await page.click('#play-man');
  await started(page);
  await hold(page);
  await wears(page, 'man');
  expect(problems, problems.join('\n')).toEqual([]);
});

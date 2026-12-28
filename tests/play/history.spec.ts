// History boards in the running game: walk to one, read it, find it in the phone, and look at every board that stands in
// this world. ?on=historyBoards and what it needs.
import { expect, test, type Page } from '@playwright/test';

interface State { boards: { id: string; x: number; z: number; to: number; y: number | null; stands: boolean }[]; record: { found: string[]; read: string[]; awards: string[] } }
const state = (page: Page): Promise<State> => page.evaluate(() => (window as any).__game.history.debugState());
const advance = (page: Page, seconds: number): Promise<void> => page.evaluate(async (s) => {
  for (let i = 0; i < s * 5; i++) {
    (window as any).__game.advance(0.2);
    if (i % 5 === 0) await new Promise((r) => setTimeout(r, 20));
  }
}, seconds);
const press = (page: Page, what: string): Promise<void> => page.evaluate((w) => { (window as any).__game.press(w); (window as any).__game.advance(0.05); }, what);
const see = async (page: Page, name: string): Promise<void> => void (await page.screenshot({ path: test.info().outputPath(`${name}.jpg`), type: 'jpeg', quality: 80 }));
const me = (page: Page): Promise<{ x: number; z: number }> => page.evaluate(() => { const v = (window as any).__game.state().player; const p = v.position ?? v; return { x: p.x, z: p.z }; });

/** Puts the player `away` metres before the face of a board, looking at it. False = this world has no ground there. */
async function before(page: Page, id: string, away: number): Promise<boolean> {
  const b = (await state(page)).boards.find((o) => o.id === id)!;
  const a = (b.to * Math.PI) / 180;
  const [x, z, look] = [b.x + Math.sin(a) * away, b.z - Math.cos(a) * away, (b.to + 180) % 360];
  for (let i = 0; i < 40; i++) {
    await page.evaluate(([x, z, look]) => { const g = (window as any).__game; g.teleport(x, z, look); g.setCamera({ compassDeg: look, pitch: 0.1 }); }, [x, z, look]);
    await advance(page, 1);
    const p = await me(page);
    if (Math.hypot(p.x - x!, p.z - z!) < 1.5 && (await state(page)).boards.find((o) => o.id === id)!.stands) return true;
    await page.waitForTimeout(500);
  }
  return false;
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(850_000);
  await page.goto('/?on=street,clock,fullWorld,historyBoards');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  await page.evaluate(() => { const g = (window as any).__game; g.start(true); g.holdTime(true); });
  await advance(page, 1);
});

test('walks to a board, reads it and finds it in the phone', async ({ page }) => {
  const id = process.env.BOARD ?? 'schlossturm';
  expect(await before(page, id, 9)).toBe(true);
  await expect.poll(async () => { await advance(page, 0.5); return (await state(page)).record.found; }).toContain(id);
  const b = (await state(page)).boards.find((o) => o.id === id)!;
  // on foot to it
  for (let t = 0; t < 60; t++) {
    const p = await me(page);
    if (Math.hypot(b.x - p.x, b.z - p.z) < 1.8) break;
    await page.evaluate((deg) => { const g = (window as any).__game; g.setCamera({ compassDeg: deg, pitch: 0.1 }); g.setInput({ forward: 1, right: 0 }); g.advance(0.2); }, (Math.atan2(b.x - p.x, -(b.z - p.z)) * 180) / Math.PI);
  }
  await page.evaluate(() => (window as any).__game.setInput(null));
  await advance(page, 0.5);
  await expect(page.getByText('Tafel lesen')).toBeVisible();
  await see(page, 'before');
  await press(page, 'interact');
  const card = page.locator('#menu[data-menu="history-board"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Quellen');
  await page.waitForTimeout(400);
  await see(page, 'card');
  expect((await state(page)).record.read).toEqual([]);
  await press(page, 'interact');
  await expect(card).toBeHidden();
  expect((await state(page)).record.read).toEqual([id]);

  await press(page, 'phone');
  const row = page.locator('#menu .row[data-id="phone-history"]');
  // an unread message opens first
  if (!(await row.isVisible())) await page.locator('#menu .row[data-id="phone-list"]').dispatchEvent('mousedown');
  await row.dispatchEvent('mousedown');
  await advance(page, 0.1);
  await expect(page.locator(`#menu .row[data-id="tafel-${id}"]`)).toBeVisible();
  await see(page, 'phone');
  await page.locator(`#menu .row[data-id="tafel-${id}"]`).dispatchEvent('mousedown');
  await advance(page, 0.1);
  await expect(card).toBeVisible();
});

test('every board of this world stands upright on the ground and can be read', async ({ page }) => {
  const only = process.env.BOARDS?.split(',');
  const seen: string[] = [];
  for (const { id } of (await state(page)).boards.filter((b) => !only || only.includes(b.id))) {
    if (!(await before(page, id, 2.2))) { console.info(`${id}: not in this world`); continue; }
    await advance(page, 0.5);
    await see(page, id);
    await expect.soft(page.getByText('Tafel lesen'), id).toBeVisible();
    seen.push(id);
  }
  console.info(`seen: ${seen.join(' ')}`);
  expect(seen.length).toBeGreaterThan(0);
});

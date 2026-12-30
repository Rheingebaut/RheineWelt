// The page "Bausteine" of the start menu (docs/dev/switches.md): search, all parts, on a narrow window; a part turned off is off after
// the reload; a saved game keeps what a part had saved while that part is off; back to standard. About six starts of the whole game.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loaded } from './_driver';

const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
/* eslint-disable @typescript-eslint/no-explicit-any */
const ready = (page: Page) => page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
const switches = (page: Page) => page.evaluate(() => (window as any).__game.switches() as Record<string, boolean>);
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('suedwaerts.settings.v1') ?? '{}').switches ?? null);
const street = (page: Page) => page.evaluate(() => (window as any).__game.save.get('street'));
const picture = async (page: Page, name: string) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80 });
};
const toPage = async (page: Page) => {
  await page.click('#start-settings');
  await page.click('#start-tab-parts');
  await expect(page.locator('#parts-search')).toBeVisible();
};
/** Finds a part by the search and presses it. */
const press = async (page: Page, id: string) => {
  await page.fill('#parts-search', id);
  await page.click(`#part-${id}`);
};
const reload = async (page: Page) => {
  await page.evaluate(() => ((window as any).__before = true));
  await page.click('#parts-reload');
  await page.waitForFunction(() => !(window as any).__before);
  await ready(page);
};
const begin = (page: Page, fresh: boolean) =>
  page.evaluate((fresh) => {
    const g = (window as any).__game;
    g.start(fresh);
    g.holdTime(true);
    g.advance(0.5);
  }, fresh);
/** Over the tram's track in Benrath, looking along it. */
const track = async (page: Page, name: string) => {
  await page.evaluate(() => (window as any).__game.teleport(500, -990));
  await loaded(page);
  await page.evaluate(() => {
    const g = (window as any).__game;
    const y = g.world.standAt(500, -995.6);
    g.freeCamera([500, y + 3, -995.6], [440, y + 5, -997]);
  });
  await picture(page, name);
  await page.evaluate(() => (window as any).__game.freeCamera(null));
};

test('Bausteine: search, all parts, off after a reload, the save stays whole, back to standard', async ({ page }) => {
  test.setTimeout(2_400_000);
  mkdirSync(OUT, { recursive: true });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text().slice(0, 300)}`));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?start=schloss&as=player');
  await ready(page);
  const before = await switches(page);
  expect(before.tramWires).toBe(true);

  // ---- the page
  await toPage(page);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('start-tab-parts');
  await picture(page, '1-page');
  await page.click('#parts-3');
  await picture(page, '2-group-open');
  // letters that are keys of the menu are only letters here
  await page.focus('#parts-search');
  await page.keyboard.type('wasde p');
  await expect(page.locator('#parts-search')).toHaveValue('wasde p');
  await page.fill('#parts-search', 'bahn');
  await picture(page, '3-search');
  // by keyboard from the field into the list and back out of the page
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => document.activeElement?.id)).not.toBe('parts-search');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('start-settings');
  await toPage(page);
  await page.fill('#parts-search', '');
  await page.click('#parts-all');
  await page.click('#parts-8');
  await page.locator('#part-warmUp').scrollIntoViewIfNeeded();
  await picture(page, '4-all-shown');
  await expect(page.locator('#part-perf')).toHaveCount(0);

  // ---- one part off
  await press(page, 'tramWires');
  await expect(page.locator('#part-tramWires')).toHaveAttribute('aria-checked', 'false');
  await picture(page, '5-changed');
  expect(await stored(page)).toEqual({ tramWires: false });
  expect((await switches(page)).tramWires, 'not before the reload').toBe(true);

  // ---- as narrow as a phone
  await page.setViewportSize({ width: 390, height: 844 });
  await picture(page, '6-phone-changed');
  await page.fill('#parts-search', '');
  await page.click('#parts-0');
  await picture(page, '7-phone-group');
  const wide = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#start .pm-page :is(button, input, b, small)')].filter((e) => e.offsetParent && e.getClientRects().length && (e.getBoundingClientRect().right > innerWidth || e.getBoundingClientRect().left < 0)).map((e) => e.id || e.textContent));
  expect(wide, 'sticks out of the window').toEqual([]);
  await page.click('#start .pm-out');
  await picture(page, '8-phone-list');
  await toPage(page);
  await page.setViewportSize({ width: 1440, height: 810 });

  await reload(page);
  expect(await switches(page)).toEqual({ ...before, tramWires: false });

  // ---- a new game with some progress, saved with every part on but the wires
  await begin(page, true);
  await track(page, '9-wires-off');
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.game.street.career.setLevel(3);
    g.game.street.test.give('crossover');
    g.game.street.test.clock(300);
    g.advance(12);
  });
  const full = await street(page);
  expect(full.career.level).toBe(3);
  expect(full.owned).toContain('crossover');

  // ---- the same save played with career, clock, camping, new cars, police and traffic off
  await page.reload();
  await ready(page);
  await toPage(page);
  await page.click('#parts-all');
  const off = ['career', 'clock', 'camping', 'ruhrsideCars', 'blaulicht', 'traffic'];
  for (const id of off) await press(page, id);
  await picture(page, '10-more-off');
  await reload(page);
  const now = await switches(page);
  for (const id of [...off, 'tramWires', 'calendar', 'arrest']) expect(now[id], id).toBe(false);
  await begin(page, false);
  await page.evaluate(() => (window as any).__game.advance(12));
  const lean = await street(page);
  expect(lean.career).toEqual(full.career);
  expect(lean.calendar).toBe(full.calendar);
  expect(lean.camp).toEqual(full.camp);
  expect(lean.owned).toEqual(full.owned);

  // ---- all back
  await page.reload();
  await ready(page);
  await toPage(page);
  await page.click('#parts-reset');
  expect(await stored(page)).toBeNull();
  await reload(page);
  expect(await switches(page)).toEqual(before);
  await begin(page, false);
  await page.evaluate(() => (window as any).__game.advance(2));
  expect(await page.evaluate(() => (window as any).__game.game.street.career.stand().level)).toBe(3);
  expect((await street(page)).owned).toContain('crossover');
  await track(page, '11-wires-on');
  expect(problems).toEqual([]);
});

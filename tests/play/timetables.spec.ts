// Pictures of the timetable at a stop from three distances, the hint, and the sheet large on the screen, with what a player gets;
// then the same views without the worn film over the sheets, for comparison and cost.
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Stops: name, id of the pole, a place close by. No id: the case with the most sticker remains round there. */
const STOPS: [string, string, number, number][] = [['orangerie', 'stop:243_-546', 243, -546], ['stickers', '', 605, -921]];

async function begin(page: Page, more: string): Promise<void> {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?as=player${more}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000, polling: 500 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.setPreset('day');
  });
}
const go = async (page: Page, x: number, z: number, deg: number, wait: number): Promise<void> => {
  await page.evaluate(([x, z, deg]) => (window as any).__game.teleport(x, z, deg), [x, z, deg]);
  await page.waitForFunction(([x, z]) => (window as any).__game.world.isLoaded(x, z), [x, z], { timeout: 120_000, polling: 500 });
  await page.waitForTimeout(wait);
};
/** Views of the case: from 1.5 m, 0.5 m and 6 m. Says what each costs. */
async function views(page: Page, c: any, path: (name: string) => string): Promise<Record<string, any>> {
  const cost: Record<string, any> = {};
  for (const view of ['1.5m', '0.5m', '6m'] as const) {
    await page.evaluate(({ c, view }) => {
      const g = (window as any).__game;
      const y = g.world.standAt(c.x, c.z) ?? g.world.groundAt(c.x, c.z);
      g.teleport(c.x + c.nx * 8, c.z + c.nz * 8, 0); // out of the picture
      const eye = [c.x + c.nx * parseFloat(view), y + 1.5, c.z + c.nz * parseFloat(view)];
      g.freeCamera(eye, [c.x, y + 1.5, c.z]);
    }, { c, view });
    await page.waitForTimeout(4000);
    cost[view] = await page.evaluate(() => (window as any).__game.state().renderer);
    await page.screenshot({ path: path(view) });
  }
  await page.evaluate(() => (window as any).__game.freeCamera(null));
  return cost;
}

test('the timetable at the stop and large on the screen', async ({ page }, info) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, '');
  const seen: any[] = [];
  const names = new Map<string, string>();
  for (const [name, wish, x, z] of STOPS) {
    await page.evaluate(() => (window as any).__game.holdTime(true));
    await go(page, x, z, 0, 8000);
    const find = (): Promise<any> => page.evaluate(async ([x, z, wish]) => {
      const t = (window as any).__game.world.dressing?.timetables();
      const all: any[] = t?.near(x, z, wish ? 300 : 700) ?? [];
      if (wish) return all.find((q) => q.id === wish) ?? null;
      // the game's own modules, served as they are
      const [film, board] = ['/src/world/stops/film.ts', '/src/world/stops/board.ts'];
      const { wearOf } = await import(/* @vite-ignore */ film!);
      const { boardFor, departures } = await import(/* @vite-ignore */ board!);
      const stuck = (q: any): number => (departures(t.times, q.id).length ? wearOf(q.id, boardFor(t.times, q.id)).remains.length : 0);
      return all.filter((q) => stuck(q) > 0).sort((a, b) => stuck(b) - stuck(a))[0] ?? null;
    }, [x, z, wish] as const);
    await expect.soft.poll(find, { message: `the case ${name}`, timeout: 60_000 }).toBeTruthy();
    const c = await find();
    if (!c) continue;
    const id: string = c.id;
    names.set(id, name);
    seen.push(c);
    console.log(name, 'film', JSON.stringify(await views(page, c, (v) => info.outputPath(`${name}-${v}.png`))));
    const deg = (Math.atan2(-c.nx, c.nz) * 180) / Math.PI;
    await page.evaluate(() => (window as any).__game.holdTime(false)); // the hint is renewed only while time runs
    await go(page, c.x + c.nx * 1.6, c.z + c.nz * 1.6, deg, 4000);
    await page.screenshot({ path: info.outputPath(`${name}-hint.png`) });
    const hint = await page.evaluate(() => document.querySelector('#hint')?.textContent ?? '');
    console.log(name, JSON.stringify(c), `hint: ${hint}`);
    expect.soft(hint).toContain('Fahrplan ansehen');
    const reading = (): Promise<string | null> => page.evaluate(() => (window as any).__game.timetable.reading);
    for (const close of ['KeyE', 'Escape', 'KeyW']) {
      await page.keyboard.press('KeyE');
      await expect.soft.poll(reading, { message: `opens before ${close}` }).toBe(id);
      if ((await reading()) !== id) await page.evaluate(() => (window as any).__game.timetable.action('E')?.run());
      await page.waitForTimeout(700);
      if (close === 'KeyE') await page.screenshot({ path: info.outputPath(`${name}-large.png`) });
      await page.keyboard.press(close);
      await expect.soft.poll(reading, { message: `${close} closes` }).toBeNull();
      await page.waitForTimeout(500);
    }
  }
  await begin(page, '&off=timetableFilm');
  for (const [i, c] of seen.entries()) {
    const name = names.get(c.id)!;
    await go(page, c.x + c.nx * 8, c.z + c.nz * 8, 0, i ? 8000 : 12_000);
    console.log(name, 'plain', JSON.stringify(await views(page, c, (v) => info.outputPath(`${name}-${v}-plain.png`))));
  }
  expect(errors).toEqual([]);
});

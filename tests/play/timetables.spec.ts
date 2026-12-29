// Pictures of the timetable at a stop from three distances, the hint, and the sheet large on the screen, with what a player gets;
// then the same views without the timetables, for the cost.
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Stops: name, id of the pole, a place close by. */
const STOPS: [string, string, number, number][] = [['orangerie', 'stop:243_-546', 243, -546], ['benrath-s', 'n478483195', 418, -996]];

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
/** Views of the case: from 1.5 m, from 6 m, from the road. Says what each costs. */
async function views(page: Page, c: any, path: (name: string) => string): Promise<Record<string, any>> {
  const cost: Record<string, any> = {};
  for (const view of ['1.5m', '6m', 'road', 'behind'] as const) {
    await page.evaluate(({ c, view }) => {
      const g = (window as any).__game;
      const y = g.world.standAt(c.x, c.z) ?? g.world.groundAt(c.x, c.z);
      const road = g.nearestRoad(c.x + c.nx * 8, c.z + c.nz * 8, { for: 'car', maxDistance: 60 }) ?? { x: c.x + c.nx * 9, z: c.z + c.nz * 9 };
      const eye = view === 'behind' ? [c.x - c.nx * 1.5, y + 1.6, c.z - c.nz * 1.5] : view === 'road' ? [road.x, y + 1.2, road.z] : [c.x + c.nx * parseFloat(view), y + 1.6, c.z + c.nz * parseFloat(view)];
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
  for (const [name, id, x, z] of STOPS) {
    await go(page, x, z, 0, 8000);
    const find = (): Promise<any> => page.evaluate(([x, z, id]) => (window as any).__game.world.dressing?.timetables()?.near(x, z, 300).find((q: any) => q.id === id) ?? null, [x, z, id] as const);
    await expect.soft.poll(find, { message: `the case ${id}`, timeout: 60_000 }).toBeTruthy();
    const c = await find();
    if (!c) continue;
    seen.push(c);
    if (name === 'orangerie') console.log('on', JSON.stringify(await views(page, c, (v) => info.outputPath(`${name}-${v}.png`))));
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
  await begin(page, '&off=stopTimetables');
  const c = seen[0];
  if (!c) throw new Error('no case found');
  await go(page, c.x + c.nx * 1.6, c.z + c.nz * 1.6, (Math.atan2(-c.nx, c.nz) * 180) / Math.PI, 12_000);
  expect(await page.evaluate(() => (window as any).__game.timetable)).toBeNull();
  console.log('off', JSON.stringify(await views(page, c, (v) => info.outputPath(`orangerie-${v}-off.png`))));
  expect(errors).toEqual([]);
});

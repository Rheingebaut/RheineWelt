// The long-term campers at the lake in the running game: they stand and sit there in summer, are shut in winter, sleep at night,
// and the player drives to his own pitch between them. PICTURES=<folder> also keeps pictures.
import { existsSync, mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loaded, open, setDown } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
test.skip(!existsSync('public/world-full/manifest.json'), 'needs the larger world');
test.use({ viewport: { width: 1920, height: 1080 } });
const OUT = process.env['PICTURES'];
if (OUT) mkdirSync(OUT, { recursive: true });

const state = (page: Page) => page.evaluate(() => (window as any).__game.campers.state());
/** To an hour of a month. */
const when = (page: Page, month: number, hour: number) =>
  page.evaluate(([month, hour]) => {
    const g = (window as any).__game;
    // as the settings do it: the trees follow at once. Turning the clock's seconds would leave them until nightfall
    g.setDate(`2006-${String(month).padStart(2, '0')}-15`, hour);
    // the light follows, and those who came for the hour before go
    for (let i = 0; i < 40; i++) g.advance(1);
    return g.game.street.date();
  }, [month, hour] as const);
/** A picture from `from` to `to`, both (x, height over the ground, z). */
async function shot(page: Page, name: string, from: number[], to: number[]): Promise<void> {
  await page.evaluate(([a, b]) => {
    const g = (window as any).__game;
    const up = (p: number[]) => [p[0], (g.world.standAt(p[0], p[2]) ?? 42) + p[1]!, p[2]];
    g.freeCamera(up(a!), up(b!));
    g.advance(1);
  }, [from, to]);
  await page.waitForTimeout(OUT ? 2500 : 300);
  if (OUT) await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 86 });
}

test('the camp site through the year', async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page, 'traffic,walkers');
  await setDown(page, { x: 874, z: -4618, heading: Math.PI / 2 });
  await loaded(page);
  const summer = await when(page, 7, 18);
  expect(summer.month).toBe(7);
  expect([18, 19]).toContain(summer.hour); // it runs on while the light follows
  let s = await state(page);
  const sued = () => s.places.find((p: any) => p.id === 'sued');
  console.info(JSON.stringify(s));
  expect(sued().stands).toBeGreaterThan(100);
  expect(sued().people).toBeGreaterThan(50);
  await shot(page, '1-lane', [908, 1.8, -4623.3], [960, 1, -4616]);
  await shot(page, '2-over', [800, 22, -4640], [745, 0, -4600]);
  await shot(page, '3-own-pitch', [882, 5, -4628], [858, 0.5, -4608]);
  await shot(page, '4-gate', [826, 1.8, -4531], [832.5, 1.6, -4527.5]);
  await shot(page, '5-kiosk', [866, 2.2, -4595], [874, 1.4, -4588]);
  await shot(page, '6-garden', [905, 2.1, -4622], [908, 0.8, -4614]);
  // a grill in use, the man at it, children where there are some
  const [grill, child] = await page.evaluate(() => {
    const p = (window as any).__game.campers.places[0];
    const near = (list: any[]) => list.sort((a, b) => Math.hypot(a.x - 880, a.z + 4615) - Math.hypot(b.x - 880, b.z + 4615))[0];
    return [near([...p.smoke]), near(p.lot.list.filter((r: any) => r.move === 'plays'))].map((o) => (o ? [o.x, o.z] : null));
  });
  expect(grill).toBeTruthy();
  await shot(page, '6-grill', [grill![0] + 3.5, 1.9, grill![1] - 3.5], [grill![0], 0.9, grill![1]]);
  if (child) await shot(page, '6-children', [child[0] + 4, 2, child[1] - 4], [child[0], 0.8, child[1]]);
  await when(page, 7, 22);
  await shot(page, '7-night', [908, 1.8, -4623.3], [960, 1, -4616]);
  await when(page, 7, 3);
  s = await state(page);
  expect(sued().people).toBe(0);
  await when(page, 1, 13);
  s = await state(page);
  expect(sued().people).toBeLessThan(8);
  await shot(page, '8-winter', [908, 1.8, -4623.3], [960, 1, -4616]);
  expect(problems.filter((p) => /campers|crowd|NaN/i.test(p))).toEqual([]);
});

test('the site on the north shore', async ({ page }) => {
  test.setTimeout(600_000);
  const problems = await open(page, 'traffic,walkers');
  await setDown(page, { x: 1343, z: -5118, heading: -Math.PI / 2 });
  await loaded(page);
  await when(page, 7, 17);
  const nord = (await state(page)).places.find((p: any) => p.id === 'nord');
  expect(nord.stands).toBeGreaterThan(100);
  expect(nord.people).toBeGreaterThan(50);
  await shot(page, '10-north-gate', [1326, 1.9, -5119], [1340, 1.7, -5118]);
  await shot(page, '11-north-over', [1400, 24, -5140], [1450, 0, -5050]);
  expect(problems.filter((p) => /campers|crowd|NaN/i.test(p))).toEqual([]);
});

test('the lane to his own pitch is free for a car', async ({ page }) => {
  test.setTimeout(600_000);
  await open(page, 'traffic,walkers');
  await setDown(page, { x: 826, z: -4529, heading: Math.atan2(-(843.6 - 826), 4556.4 - 4529) });
  await loaded(page);
  // from the gate along the lanes and onto the grass of his pitch, by the stick
  const drive = await page.evaluate(() => {
    const g = (window as any).__game;
    const way = [...g.route({ x: 826, z: -4529 }, { x: 860, z: -4610 }, { for: 'car' }).points, { x: 860, z: -4613.5 }];
    const trace: string[] = [];
    let k = 1;
    for (let t = 0; t < 150; t += 0.1) {
      const [p, v, h] = [g.player.getPosition(), g.player.getSpeed(), g.player.getHeading()];
      while (k < way.length - 1 && Math.hypot(way[k].x - p.x, way[k].z - p.z) < 4) k++;
      const rest = Math.hypot(860 - p.x, -4613.5 - p.z);
      if (rest < 3) return { there: true, t, trace };
      if (Math.round(t * 10) % 30 === 0) trace.push(`${Math.round(t)}s ${p.x.toFixed(1)},${p.z.toFixed(1)} ${(v * 3.6).toFixed(0)} km/h`);
      const want = Math.atan2(-(way[k].x - p.x), -(way[k].z - p.z));
      const err = Math.atan2(Math.sin(want - h), Math.cos(want - h));
      g.setInput({ forward: v > 4 ? -0.2 : 0.5, right: Math.max(-1, Math.min(1, -err * 2)) });
      g.advance(0.1);
    }
    return { there: false, t: 150, trace };
  });
  await page.evaluate(() => (window as any).__game.setInput(null));
  console.info(JSON.stringify(drive));
  expect(drive.there).toBe(true);
  expect((await state(page)).places[0].stands).toBeGreaterThan(100);
  if (OUT) await page.waitForTimeout(1500), await page.screenshot({ path: `${OUT}/9-arrived.jpg`, type: 'jpeg', quality: 86 });
});

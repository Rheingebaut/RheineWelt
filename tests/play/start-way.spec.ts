// A new player's first minutes: start screen, first view, the greeting, the walk to the car and the drive along the arrows
// to the first race, with everything on. Needs public/world-full. SHOTS=<folder>
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
test.use({ viewport: { width: 1440, height: 810 } });

test('from the start screen to the first race', async ({ page }) => {
  test.setTimeout(1_200_000);
  const shot = (name: string) => page.screenshot({ path: `${OUT}/start-${name}.jpg`, type: 'jpeg', quality: 82, timeout: 120_000 });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  await page.waitForTimeout(4000);
  await shot('screen');
  await page.locator('#play').click();
  const greeting = page.locator('#toasts', { hasText: 'Rheinufer am Schlossturm' });
  await expect(greeting).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await expect(greeting).toBeVisible();
  await shot('first-view');
  await page.evaluate(() => (window as any).__game.holdTime(true));
  await loaded(page);
  const feet = await page.evaluate(() => {
    const g = (window as any).__game;
    const p = g.player.getPosition();
    return p.y - g.world.standAt(p.x, p.z);
  });
  expect(Math.abs(feet)).toBeLessThan(0.15);

  // on foot to the car, by walking
  const walk = await page.evaluate(() => {
    const g = (window as any).__game;
    const car = g.player.cars()[0].car.position();
    const goal = g.game.street.goal();
    if (Math.hypot(goal.x - car.x, goal.z - car.z) > 1) return { there: false, why: 'the arrows do not lead to the car', goal };
    const from = g.player.getPosition();
    const way = g.route({ x: from.x, z: from.z }, goal, { for: 'foot' }).points;
    let k = 0;
    for (let t = 0; t < 120; t += 0.1) {
      const p = g.player.getPosition();
      const off = Math.hypot(car.x - p.x, car.z - p.z);
      if (g.player.vehicleInReach()) return { t, off, there: true };
      while (k < way.length - 1 && Math.hypot(way[k].x - p.x, way[k].z - p.z) < 2) k++;
      const to = off < 8 || k >= way.length - 1 ? car : way[k];
      g.player.cam.yaw = Math.atan2(-(to.x - p.x), -(to.z - p.z));
      g.setInput({ forward: 1, right: 0 });
      g.advance(0.1);
    }
    return { there: false, at: g.player.getPosition() };
  });
  await page.evaluate(() => (window as any).__game.setInput(null));
  console.log('walk', JSON.stringify(walk));
  await shot('at-car');
  expect(walk.there).toBe(true);
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.press('interact');
    g.advance(3);
  });
  expect(await page.evaluate(() => (window as any).__game.player.mode)).toBe('car');

  await page.evaluate(() => {
    const g = (window as any).__game;
    const deeds: string[] = ((window as any).__deeds = []);
    g.events.on('deed.done', (d: any) => {
      const p = g.player.getPosition();
      deeds.push(`${d.deed} at ${p.x.toFixed()},${p.z.toFixed()}`);
    });
  });
  const drive = (most: number) => page.evaluate((most) => {
    const g = (window as any).__game;
    const w = ((window as any).__way ??= (() => {
      const goal = g.game.street.goal();
      const p = g.player.getPosition();
      const pts: any[] = [];
      const r = g.route({ x: p.x, z: p.z }, goal, { for: 'car' }).points;
      for (let i = 0; i + 1 < r.length; i++) {
        const l = Math.hypot(r[i + 1].x - r[i].x, r[i + 1].z - r[i].z);
        const [ux, uz] = [(r[i + 1].x - r[i].x) / l, (r[i + 1].z - r[i].z) / l];
        for (let d = 0; d < l; d += 3) {
          // in the lane of the traffic, or it stands nose to nose with who comes the other way; in the small streets parked cars have the edges
          const [x, z] = [r[i].x + ux * d, r[i].z + uz * d];
          const on = g.nearestRoad(x, z, { for: 'car', maxDistance: 3 });
          // the lanes of the traffic have moved to the middle where parked cars stand
          const lane = (g.traffic()?.lanes.edges ?? []).find((e: any) => {
            const [px, pz] = [x - e.ax, z - e.az];
            const t = px * e.ux + pz * e.uz;
            return e.ux * ux + e.uz * uz > 0.95 && t > -1 && t < e.len + 1 && Math.abs(px * e.uz - pz * e.ux) < 1;
          });
          const off = lane ? lane.right : !on || on.width < 6 ? 0 : 0.4;
          pts.push({ x: x - uz * off, z: z + ux * off });
        }
      }
      return { goal, pts, k: 0, t: 0, still: 0, longest: 0, back: 0, stars: 0, trace: [] as string[] };
    })());
    for (let n = 0; n < most * 10; n++) {
      const p = g.player.getPosition();
      const v = g.player.getSpeed();
      const h = g.player.getHeading();
      const rest = Math.hypot(w.goal.x - p.x, w.goal.z - p.z);
      if (rest < 9 && v < 1) return { ...w, pts: 0, there: true, rest };
      while (w.k < w.pts.length - 1 && Math.hypot(w.pts[w.k + 1].x - p.x, w.pts[w.k + 1].z - p.z) <= Math.hypot(w.pts[w.k].x - p.x, w.pts[w.k].z - p.z)) w.k++;
      const at = (i: number) => w.pts[Math.min(w.pts.length - 1, i)];
      const aim = at(w.k + 1 + Math.round(v * 0.25));
      const err = Math.atan2(Math.sin(Math.atan2(-(aim.x - p.x), -(aim.z - p.z)) - h), Math.cos(Math.atan2(-(aim.x - p.x), -(aim.z - p.z)) - h));
      const far = at(w.k + 8);
      const bend = Math.abs(Math.atan2(Math.sin(Math.atan2(-(far.x - p.x), -(far.z - p.z)) - h), Math.cos(Math.atan2(-(far.x - p.x), -(far.z - p.z)) - h)));
      const [fx, fz] = [-Math.sin(h), -Math.cos(h)];
      const gap = (list: any[], wide: number): number => Math.min(Infinity, ...list.map((o) => [(o.x - p.x) * fx + (o.z - p.z) * fz, Math.abs((o.x - p.x) * -fz + (o.z - p.z) * fx), (o.kind?.length ?? 1) / 2]).filter(([a, c]) => a! > 0 && a! < 30 && c! < wide).map(([a, , half]) => a! - half! - 2.4));
      const ahead = Math.min(gap([...(g.traffic()?.sim.vehicles ?? [])], 2.2), gap([...(g.walkers()?.near(p.x, p.z, 30) ?? []), ...(g.cyclists()?.near(p.x, p.z, 30) ?? [])], 1.6));
      const limit = Math.min(bend > 0.5 ? 2.5 : bend > 0.2 ? 6 : 11, Math.sqrt(2 * 3 * Math.max(0, ahead - 2)), rest < 40 ? Math.max(0, (rest - 5) / 4) : 99);
      w.still = v < 0.5 ? w.still + 0.1 : 0;
      w.longest = Math.max(w.longest, w.still);
      if (w.still > 4 && ahead > 6 && w.back <= 0) w.back = 1.5;
      w.back -= 0.1;
      w.stars = Math.max(w.stars, g.game.police?.state().stage ?? 0);
      if (Math.round(w.t * 10) % 50 === 0) {
        const wait = [...(g.traffic()?.sim.vehicles ?? [])].filter((o: any) => Math.hypot(o.x - p.x, o.z - p.z) < 150 && o.waited > 20).map((o: any) => `${o.x.toFixed()},${o.z.toFixed()} ${o.reason} ${o.waited.toFixed()}s`);
        w.trace.push(`${w.t.toFixed()}s ${p.x.toFixed()},${p.z.toFixed()} ${(v * 3.6).toFixed()} km/h, ${rest.toFixed()} m, gap ${ahead.toFixed()}${wait.length ? ` | waiting: ${wait.join('; ')}` : ''}`);
      }
      g.setInput({ forward: w.back > 0 ? -1 : v > limit + 0.6 ? -1 : v > limit ? 0 : 0.7, right: Math.max(-1, Math.min(1, -err * 2)) * (w.back > 0 ? -1 : 1) });
      g.advance(0.1);
      w.t += 0.1;
    }
    return { ...w, pts: 0, there: false, rest: Math.hypot(w.goal.x - g.player.getPosition().x, w.goal.z - g.player.getPosition().z) };
  }, most);
  let d = await drive(20);
  for (let i = 1; i < 16 && !d.there; i++) {
    if (i < 6) await shot(`drive-${i}`);
    await loaded(page);
    d = await drive(20);
  }
  await shot('at-race');
  console.log(d.trace.join('\n'));
  console.log('deeds', await page.evaluate(() => (window as any).__deeds.join('; ')));
  console.log(JSON.stringify({ there: d.there, seconds: d.t, longest: d.longest, stars: d.stars, rest: d.rest }));
  expect(problems).toEqual([]);
  expect(d.there).toBe(true);
  expect(d.longest).toBeLessThan(60);
  expect(d.stars).toBe(0);
});

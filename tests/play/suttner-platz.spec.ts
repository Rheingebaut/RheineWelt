// The square behind the main station (switch `suttnerPlatz`): on foot out of the passage, across the square and through its ways out.
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';

const OUT = process.env.RIG_OUT ?? 'test-results';

test('Bertha-von-Suttner-Platz: from the passage across the square and out by all four ways', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    const s = g.underground.halls.find((h: any) => h.s.name === 'Hauptbahnhof').s;
    (window as any).__at = (t: number, u: number) => ({ x: s.x + s.dx * t - s.dz * u, z: s.z + s.dz * t + s.dx * u });
    const p = (window as any).__at(-125, 0);
    g.teleport(p.x, p.z, 0);
  });
  await loaded(page);
  await page.waitForFunction(() => { const g = (window as any).__game; g.advance(0.1); return g.suttnerPlatz.state().near && g.mainStation.state().near; }, null, { timeout: 90_000, polling: 300 });
  const place = (t: number, u: number, y: number) => page.evaluate(([t, u, y]) => { const g = (window as any).__game; const p = (window as any).__at(t, u); g.player.walker.place(p.x, p.z, 0, y); g.advance(0.3); }, [t, u, y] as const);
  /** By his own keys to a place in the frame of the station; what is left of the way, and his height. */
  const walk = (t: number, u: number) => page.evaluate(([t, u]) => {
    const g = (window as any).__game;
    const to = (window as any).__at(t, u);
    const me = () => g.player.walker.curr;
    for (let i = 0; i < 500 && Math.hypot(to.x - me().x, to.z - me().z) > 0.5; i++) {
      g.setCamera({ compassDeg: (Math.atan2(to.x - me().x, -(to.z - me().z)) * 180) / Math.PI, pitch: 0.1, distance: 4 });
      g.setInput({ forward: 1, right: 0 });
      g.advance(0.1);
    }
    g.setInput(null);
    return { left: Math.hypot(to.x - me().x, to.z - me().z), y: me().y as number };
  }, [t, u] as const);
  // out of the passage, under the arcade and to the middle, then out by each way; the corners keep off basins and plinths
  const ways: Record<string, [number, number][]> = {
    station: [[-99, 0], [-106, 0], [-120, 0], [-142, 0]],
    'north gate': [[-142.7, 14], [-142.7, 30], [-146.6, 41], [-156, 50]],
    'south gate': [[-128, 0], [-124, -14], [-134, -29], [-142.5, -38.5], [-145.3, -46.4], [-153, -54]],
    'west way': [[-148, 2.6], [-163, 2.6], [-176, 0], [-183.9, -9], [-193, -18.5]],
    'south way': [[-128, 0], [-122, -14], [-125.2, -24.6], [-120.9, -29.1], [-111.5, -38.2]],
  };
  const went: Record<string, { left: number; y: number }[]> = {};
  for (const [name, way] of Object.entries(ways)) {
    if (name === 'station') await place(-90, 0, 37);
    else await place(-142, 0, 37.4);
    went[name] = [];
    for (const [t, u] of way) went[name]!.push(await walk(t, u));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/square-${name.replace(' ', '-')}.jpg`, type: 'jpeg', quality: 76 });
  }
  console.log('ways', JSON.stringify(went));
  console.log('state', JSON.stringify(await page.evaluate(() => (window as any).__game.suttnerPlatz.state())));
  for (const [name, list] of Object.entries(went)) list.forEach((w, i) => {
    expect(w.left, `${name}, corner ${i + 1}`).toBeLessThan(0.7);
    expect(w.y, `${name}, corner ${i + 1}: on the paving`).toBeGreaterThan(36.6);
    expect(w.y, `${name}, corner ${i + 1}: on the paving`).toBeLessThan(37.8);
  });
  expect(errors).toEqual([]);
});

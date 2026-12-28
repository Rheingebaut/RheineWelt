// The jet on the meadows at Lörick: it stands there, is flown off with the real keys, pulls its gear in, and the pictures
// show it from outside and from the seat. Needs a world that holds Lörick. SHOTS=<folder>
import { expect, test } from '@playwright/test';
import { newPrograms, watchPrograms } from './_programs';

const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
test.use({ viewport: { width: 1600, height: 900 } });

test('the jet stands ready, takes off and flies', async ({ page }) => {
  test.setTimeout(800_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /shader|program|WebGL|jet/i.test(m.text()))) && problems.push(m.text().slice(0, 400)));
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/?start=schloss&as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  const shot = (name: string): Promise<unknown> => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 85 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.weather?.setWeather?.('fair', { now: true });
    g.setPreset('day');
    g.teleport(-8470, -10915, 250);
  });
  await page.waitForFunction(() => (window as any).__game.player.cars().some((c: any) => c.kind === 'jet'), null, { timeout: 200_000 });
  await page.waitForTimeout(6000);
  await watchPrograms(page);
  const stands = await page.evaluate(() => (window as any).__game.player.cars().filter((c: any) => c.kind === 'jet' || c.kind === 'plane').map((c: any) => ({ kind: c.kind, y: c.car.position().y, up: c.car.upY() })));
  // from the side and from ahead: the nose points to 120 degrees
  const look = (dx: number, dy: number, dz: number): Promise<unknown> => page.evaluate(([dx, dy, dz]) => {
    const g = (window as any).__game;
    const p = g.player.cars().find((c: any) => c.kind === 'jet').car.position();
    g.freeCamera([p.x + dx!, p.y + dy!, p.z + dz!], [p.x, p.y + 0.3, p.z]);
  }, [dx, dy, dz]);
  await look(8, 2.5, -14);
  await page.waitForTimeout(1200);
  await shot('jet-stand-side');
  await look(15, 3, 3);
  await page.waitForTimeout(800);
  await shot('jet-stand-front');
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.freeCamera(null);
    // on foot to the left of the jet, then in with the key a player presses
    g.teleport(-8477.3, -10912.9, 210);
  });
  await page.waitForTimeout(1500);
  await shot('jet-at-the-door');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__game.player.cars()[0].car.profile.id === 'jet' && (window as any).__game.player.mode !== 'foot', null, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  const now = (): Promise<{ kind: string; kmh: number; height: number; x: number; z: number; up: number; folded: number; recoveries: number; programs: number }> => page.evaluate(() => {
    const g = (window as any).__game;
    const c = g.player.cars()[0].car;
    const p = c.position();
    return { kind: c.profile.id, kmh: c.forwardSpeed() * 3.6, height: c.height, x: p.x, z: p.z, up: c.upY(), folded: c.folded, recoveries: c.recoveries, programs: g.state().renderer.programs };
  });
  const from = await now();
  await shot('jet-ready');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 80 && (await now()).kmh < 220; i++) await page.waitForTimeout(250);
  await shot('jet-run');
  await page.keyboard.down('Space');
  for (let i = 0; i < 80 && (await now()).height < 2; i++) await page.waitForTimeout(150);
  const off = await now();
  await shot('jet-off');
  for (let i = 0; i < 80 && (await now()).height < 90; i++) await page.waitForTimeout(250);
  await page.keyboard.up('Space');
  await page.waitForTimeout(2500);
  const up = await now();
  await shot('jet-air');
  await page.evaluate(() => (window as any).__game.player.setView('seat'));
  await page.waitForTimeout(900);
  await shot('jet-seat');
  await page.evaluate(() => { (window as any).__game.player.inside.head.look = { yaw: 0.5, pitch: -0.7 }; });
  await page.waitForTimeout(120);
  await shot('jet-seat-down');
  await page.evaluate(() => { const g = (window as any).__game; g.player.inside.head.look = { yaw: 0, pitch: 0 }; g.player.setView('chase'); });
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(4000);
  await shot('jet-turn');
  await page.keyboard.up('KeyD');
  await page.waitForTimeout(12_000);
  const later = await now();
  await shot('jet-later');
  await page.keyboard.up('KeyW');
  const built = (await newPrograms(page)).filter((s) => /jet/i.test(s));
  console.log(`jet: ${JSON.stringify({ stands, from, off, up, later })}\nrun to lift-off ${Math.hypot(off.x - from.x, off.z - from.z).toFixed(0)} m\nprograms built for the jet after it stood there: ${built.length} ${built.slice(0, 4).join(' | ')}\nproblems: ${problems.slice(0, 8).join(' | ') || 'none'}`);
  expect(stands.map((s: any) => s.kind).sort()).toContain('jet');
  expect(from.kind).toBe('jet');
  expect(up.height).toBeGreaterThan(60);
  expect(up.folded).toBe(1);
  expect(later.recoveries).toBe(0);
  expect(problems).toEqual([]);
});

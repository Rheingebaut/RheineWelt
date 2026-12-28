// Out of the plane in the air (switch `parachute`), with the player's own keys: jump, open the canopy, steer, land; a
// second jump over the river ends swimming. The plane is lifted by hand. SHOTS=<folder>
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';

test('jumps, steers, lands on foot; and into the Rhine', async ({ page }) => {
  test.setTimeout(700_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /shader|program/i.test(m.text()))) && problems.push(m.text().slice(0, 300)));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?as=player&off=traffic,walkers,cyclists,blaulicht,weather,clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
  });
  await loaded(page);
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 85 });
  };
  /** Into a plane `high` metres over this place, flying along the compass direction. */
  const lift = (x: number, z: number, high: number, nose: number): Promise<any> => page.evaluate(([x, z, high, nose]) => {
    const g = (window as any).__game;
    const { player } = g;
    if (player.mode === 'foot') player.enterVehicle(true);
    player.swapCar('plane', { x, z, heading: (-nose! * Math.PI) / 180 });
    const c = player.cars()[0].car;
    const home = { ...c.position() };
    const q = c.body.translation();
    [c.prop, c.lever] = [1, 0.6];
    c.body.setTranslation({ x: q.x, y: q.y + high!, z: q.z }, true);
    const f = c.forward();
    c.body.setLinvel({ x: f.x * 40, y: 0, z: f.z * 40 }, true);
    g.advance(1);
    return { home, jumps: g.jumps(), height: c.height };
  }, [x, z, high, nose]);

  const me = await page.evaluate(() => (window as any).__game.state().player.walker);
  const start = await lift(me.x, me.z, 330, 180);
  expect(start.jumps.may).toBe(true);
  await shot('1-in-the-plane');
  await watchPrograms(page);
  await page.waitForTimeout(1500);
  await newPrograms(page);
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.press('interact');
    g.advance(1.6);
  });
  await shot('2-falling');
  const fell = await page.evaluate(() => {
    const g = (window as any).__game;
    g.setInput({ jump: true });
    g.advance(0.7);
    return g.jumps();
  });
  await shot('3-opening');
  const hangs = await page.evaluate(() => {
    const g = (window as any).__game;
    g.setInput({ right: 1 });
    g.advance(2.5);
    return { ...g.jumps(), fps: g.state().player.camera };
  });
  await shot('4-canopy');
  await page.evaluate(() => {
    const g = (window as any).__game;
    const w = g.state().player.walker;
    g.freeCamera([w.x + 7, w.y + 2, w.z + 9], [w.x, w.y + 3, w.z]);
  });
  await shot('5-from-the-side');
  const built = await newPrograms(page);
  for (const line of built) console.log('PROGRAM', line);
  expect(built.filter((l) => l.includes('parachute'))).toEqual([]);
  const landed = await page.evaluate(() => {
    const g = (window as any).__game;
    g.freeCamera(null);
    g.setInput({ right: 0.25 });
    let t = 0;
    for (; t < 120 && g.jumps().height > 14 && g.jumps().phase; t += 0.2) g.advance(0.2);
    return { t, ...g.jumps() };
  });
  await shot('6-low');
  const down = await page.evaluate(() => {
    const g = (window as any).__game;
    g.setInput({ forward: -1 });
    for (let t = 0; t < 40 && g.jumps().phase; t += 0.1) g.advance(0.1);
    g.setInput(null);
    g.advance(0.4);
    return { ...g.jumps(), player: g.state().player, plane: g.player.cars()[0].car.position() };
  });
  await shot('7-landed');
  const after = await page.evaluate(() => {
    const g = (window as any).__game;
    g.advance(3);
    const w = g.state().player;
    return { jumps: g.jumps(), mode: w.mode, walker: w.walker, plane: g.player.cars()[0].car.position() };
  });
  console.log(JSON.stringify({ start, fell, hangs, landed, down: { ...down, player: down.player.walker }, after }));

  // ---- over the river
  const river = await page.evaluate(([x, z]) => {
    const g = (window as any).__game;
    const water = g.player.waters();
    for (let r = 60; r < 900; r += 20) for (let a = 0; a < 16; a++) {
      const [px, pz] = [x! + Math.cos(a * 0.39) * r, z! + Math.sin(a * 0.39) * r];
      if (water.typeAt(px, pz) === 'river' && (water.bank(px, pz, 100)?.distance ?? 100) > 90) return { x: px, z: pz };
    }
    return null;
  }, [me.x, me.z]);
  let wet: any = null;
  if (river) {
    await page.evaluate(([x, z]) => (window as any).__game.teleport(x, z, 0), [me.x, me.z]);
    await lift(river.x, river.z, 130, 0);
    wet = await page.evaluate(() => {
      const g = (window as any).__game;
      g.press('interact');
      g.advance(0.3);
      const out = g.jumps().phase;
      g.setInput({ right: 1 }); // in circles over the same place
      for (let t = 0; t < 90 && g.jumps().phase; t += 0.2) g.advance(0.2);
      g.setInput(null);
      g.advance(2.5);
      return { out, jumps: g.jumps(), water: g.state().player.water, walker: g.state().player.walker };
    });
    await shot('8-in-the-river');
  }
  console.log(JSON.stringify({ river, wet }));
  expect(problems).toEqual([]);
  expect(hangs.phase).toBe('canopy');
  expect(down.phase).toBeNull();
  expect(down.last.sink).toBeLessThan(4);
  expect(after.mode).toBe('foot');
  expect(Math.hypot(after.plane.x - start.home.x, after.plane.z - start.home.z)).toBeLessThan(80);
  if (river) expect(wet.water.state).toBe('swim');
});

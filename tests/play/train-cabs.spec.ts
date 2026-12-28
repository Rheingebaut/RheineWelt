// The driver's cabs (switch `trainCabs`): into each kind of train by the keys, a look round from the seat, the lever and the needles
// while it pulls away, in the tunnel, by night and in the rain; and no shader is built for any of it.
import { expect, test } from '@playwright/test';
import { board } from './_trains';
import { watchPrograms } from './_programs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.RIG_OUT ?? 'test-results';
/** Kind, and the body at its front. */
const CABS = (process.env.CABS ?? 'tram_new/new_head,sbahn/loco,sbahn/control,tram_old/old_front,tram_low/low_head,tram_pair/u_front').split(',').map((c) => c.split('/') as [string, string]);

test('a driver sits in his cab', async ({ page }) => {
  test.setTimeout(2_400_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  const built: string[] = [];
  const count = async (): Promise<void> => void built.push(...(await page.evaluate(() => ((window as any).__programs?.found ?? []) as string[])));
  const begin = async (): Promise<void> => {
    await page.goto('/?start=schloss&as=player&off=overview');
    await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 600_000 });
    await page.evaluate(() => { const g = (window as any).__game; g.start(true); g.events.on('hint.show', (h: any) => ((window as any).__hint = h.text)); });
    await watchPrograms(page);
  };
  await begin();
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/cab-${name}.jpg`, type: 'jpeg', quality: 72 });
  };
  /** Looks from the train's own direction: radians to the left, and down; and lets time pass. */
  const look = (left: number, down: number, seconds = 0.1): Promise<void> => page.evaluate(({ left, down, seconds }) => {
    const g = (window as any).__game;
    g.advance(seconds);
    const { cam, mover } = g.player;
    [cam.yaw, cam.pitch] = [mover.cab.seat().heading + left, down];
    g.advance(0.04);
  }, { left, down, seconds });
  const done: string[] = [];
  for (const [kind, front] of CABS) {
    if (!(await board(page, kind, true, front, async () => (await count(), begin())))) continue;
    const seat = await page.evaluate(() => {
      const g = (window as any).__game;
      g.holdTime(true);
      g.setInput({ forward: 0 });
      g.setDate('2005-10-14', 13);
      g.weather.setWeather('clear', { now: true });
      g.player.setFirstPerson(true);
      g.advance(3);
      const { cab } = g.player.mover;
      const [me, s, eye] = [g.camera.position, cab.seat(), g.player.mover.glass()];
      const root = g.scene.getObjectsByProperty('name', 'driver cab').filter((o: any) => o.visible);
      return { cabs: root.length, glass: !!eye, off: Math.hypot(me.x - s.x, me.z - s.z), high: me.y - s.y, body: cab.train.parts[0].id, within: cab.train.parts[0].within };
    });
    console.log(front, JSON.stringify(seat));
    expect(seat).toMatchObject({ cabs: 1, glass: true, body: front, within: true });
    expect(seat.off).toBeLessThan(3);
    await shot(`${front}-1-seat`);
    await look(0, 0.62);
    await shot(`${front}-2-desk`);
    await look(1.2, 0.3);
    await shot(`${front}-3-left`);
    await look(-1.2, 0.3);
    await shot(`${front}-4-right`);
    await look(Math.PI - 0.15, 0.12);
    await shot(`${front}-5-behind`);
    // away with full power: the lever is over, the needles stand somewhere else
    const moved = await page.evaluate(() => {
      const g = (window as any).__game;
      const { cab } = g.player.mover;
      cab.doors(false);
      g.setInput({ forward: 1 });
      for (let i = 0; i < 90 && cab.speed() < 7; i++) g.advance(1);
      return +(cab.speed() * 3.6).toFixed(0);
    });
    console.log(front, `${moved} km/h`);
    expect(moved).toBeGreaterThan(8);
    await look(0, 0.4);
    await shot(`${front}-6-${kind === 'tram_pair' ? 'tunnel' : 'drives'}`);
    await page.evaluate(() => { const g = (window as any).__game; g.weather.setWeather('rain', { now: true }); g.advance(3); });
    if (kind !== 'tram_pair') {
      await look(0, 0.2);
      await shot(`${front}-7-rain`);
    }
    await page.evaluate(() => {
      const g = (window as any).__game;
      g.weather.setWeather('clear', { now: true });
      g.setDate('2005-10-14', 23.5);
      g.setInput({ forward: 0 });
      g.advance(12); // the lamps come on
      g.setInput({ forward: -1 });
      g.advance(2);
    });
    await look(0, 0.4);
    await shot(`${front}-8-night`);
    await page.evaluate(() => { const g = (window as any).__game; g.setInput(null); g.player.mover.stop(); g.advance(0.2); });
    expect(await page.evaluate(() => (window as any).__game.scene.getObjectsByProperty('name', 'driver cab').filter((o: any) => o.visible).length)).toBe(0);
    done.push(front);
  }
  await count();
  console.log(`programs built while playing: ${built.length}\n${built.join('\n').slice(0, 3000)}`);
  expect(built.filter((b) => /driver cab|inside |dials/.test(b))).toEqual([]);
  expect(problems).toEqual([]);
  expect(done.length).toBe(CABS.length);
});

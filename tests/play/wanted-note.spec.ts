// The note "Gesucht: …" in the running game: a star in the car the game starts with, another car unseen and seen, a
// bicycle, on foot, and a respray at Lutz's. The rules are in tests/unit/blaulicht*.test.ts. SHOTS=<folder>
import { expect, test, type Page } from '@playwright/test';
import { loaded } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
const START = { x: 454, z: -760 };
/** Behind the houses, seen from no street (tests/play/verstecken.spec.ts). */
const YARD = { x: 583.3, z: -571.8 };

const police = (page: Page) => page.evaluate(() => {
  const b = (window as any).__game.state().game.blaulicht;
  return { phase: b.phase, stage: b.stage, note: b.note as string[], look: b.look?.vehicle as string | null, known: b.known as boolean, seen: b.report.seen as boolean };
});
/** Time passes until the police state answers; returns the seconds, or -1. */
const until = (page: Page, condition: string, most: number) => page.evaluate(([condition, most]) => {
  const g = (window as any).__game;
  const holds = new Function('p', `return ${condition}`);
  for (let t = 0; t < (most as number); t += 0.1) {
    if (holds(g.state().game.blaulicht)) return t;
    g.advance(0.1);
  }
  return -1;
}, [condition, most] as const);
/** A patrol car in the road, looking at him from `far` metres. */
const patrol = (page: Page, far: number) => page.evaluate((far) => {
  const g = (window as any).__game;
  const p = g.player.getPosition();
  const r = g.nearestRoad(p.x, p.z, { for: 'car' });
  const [x, z] = [r.x - Math.sin(r.heading) * far, r.z - Math.cos(r.heading) * far];
  g.game.police.crew.clear();
  g.game.police.test.patrol(x, z, r.heading + Math.PI);
}, far);
const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};
const text = (page: Page) => page.locator('#pursuit-panel').innerText();
/** Out of everybody's sight until the search is on; there he may change. */
const hide = async (page: Page): Promise<void> => {
  await page.evaluate((y) => {
    const g = (window as any).__game;
    g.game.police.crew.clear();
    g.player.teleport(y.x, y.z, 0);
  }, YARD);
  expect(await until(page, "p.phase === 'suche'", 90), 'they have lost him').toBeGreaterThanOrEqual(0);
};
const back = (page: Page) => page.evaluate((at) => {
  const g = (window as any).__game;
  const r = g.nearestRoad(at.x, at.z, { for: 'car' });
  g.game.police.crew.clear();
  g.player.teleport(r.x, r.z, r.heading);
  g.advance(1.2);
}, START);

test('the note names what they last saw him in', async ({ page }) => {
  test.setTimeout(800_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?start=schloss&as=player&off=fullWorld,traffic,walkers,cyclists,weather,clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  await page.evaluate((at) => {
    const g = (window as any).__game;
    g.start(true);
    g.teleport(at.x, at.z, 0);
  }, START);
  // a new game puts him beside his car once more after the start: he jumps until he stays
  await page.waitForFunction(({ x, z }) => {
    const g = (window as any).__game;
    const p = g.player.getPosition();
    if (Math.hypot(p.x - x, p.z - z) > 60) g.teleport(x, z, 0);
    return g.world.isLoaded(x, z) && Math.hypot(p.x - x, p.z - z) < 60 && !!g.nearestRoad(x, z, { for: 'car' });
  }, START, { timeout: 120_000, polling: 1000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => (window as any).__game.holdTime(true));
  await loaded(page);
  await page.evaluate((at) => {
    const g = (window as any).__game;
    g.advance(0.5);
    g.game.police.test.calm();
    const r = g.nearestRoad(at.x, at.z, { for: 'car' });
    g.player.placeCar(r.x, r.z, r.heading);
    g.player.enterVehicle(true);
    g.advance(1);
  }, START);

  // 1: a star in the car the game starts with
  await patrol(page, 25);
  expect(await until(page, 'p.report.seen', 6)).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => (window as any).__game.events.emit('deed.done', { deed: 'fahrzeugklau' }));
  await until(page, 'p.note.length > 0', 2);
  expect((await police(page)).note[0]).toBe('Kombi, dunkelblau');
  await shot(page, '1-starter-car');
  expect(await text(page)).toContain('Gesucht: Kombi, dunkelblau');

  // 2: another car behind their backs: the note stays, and they look twice
  await hide(page);
  await page.evaluate((y) => {
    const g = (window as any).__game;
    g.player.exitVehicle();
    // far enough from his own, or he would get back into that one
    g.player.addCar('coupe_70s', { x: y.x, z: y.z + 14, heading: 0 }, 'auto-green');
    g.player.teleport(y.x - 1.9, y.z + 14, 0);
    g.advance(0.2);
    g.player.enterVehicle();
    if (g.player.vehicleNow().id !== 'auto-green') throw new Error(`he sits in ${JSON.stringify(g.player.vehicleNow())}`);
    g.player.carView.root.traverse((o: any) => { if (o.material?.name === 'paint') o.material.color.set('#5b7f1f'); });
    g.advance(1);
  }, YARD);
  await back(page);
  await patrol(page, 25);
  expect(await until(page, 'p.report.seen', 6)).toBeGreaterThanOrEqual(0);
  await until(page, 'false', 0.3);
  const two = await police(page);
  console.log('unseen', JSON.stringify(two));
  expect([two.phase, two.known, two.note[0]]).toEqual(['suche', false, 'Kombi, dunkelblau']);
  await shot(page, '2-other-car-unseen');

  // 3: a longer look, and the note has the new one
  let passes = 1;
  for (; passes < 8 && (await until(page, "p.phase === 'jagd'", 3)) < 0; passes++) await patrol(page, 25);
  await until(page, 'false', 0.2);
  const three = await police(page);
  console.log('seen', passes, JSON.stringify(three));
  expect(three.note[0]).toMatch(/^Coupé .+, olivgrün$/);
  await shot(page, '3-other-car-seen');

  // 4: resprayed at Lutz's, by his own list
  await hide(page);
  await page.evaluate(() => {
    const g = (window as any).__game;
    const at = g.content.places.get('lackiererei');
    g.game.police.crew.clear();
    g.player.teleport(at.x, at.z, at.heading);
  });
  await loaded(page);
  await page.evaluate(() => (window as any).__game.advance(6));
  const list = await page.evaluate(() => {
    const g = (window as any).__game;
    g.game.police.crew.clear();
    g.advance(0.1);
    const { hint } = g.state().game;
    g.press('interact');
    g.advance(0.2);
    return { hint, menu: g.state().game.menu };
  });
  console.log('lutz', JSON.stringify(list).slice(0, 600));
  await page.evaluate(() => {
    const g = (window as any).__game;
    const i = 4; // Feuerrot
    g.events.emit('input.menu_pick', { index: i });
    for (let k = 0; k < 40; k++) g.advance(0.1);
  });
  const painted = await police(page);
  console.log('painted', JSON.stringify(painted));
  expect(painted.look).toMatch(/, rot$/);
  expect(painted.note[0], 'nobody has seen it yet').toMatch(/olivgrün$/);
  await shot(page, '4-resprayed-unseen');
  await back(page);
  await patrol(page, 25);
  expect(await until(page, 'p.report.seen', 6)).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => (window as any).__game.events.emit('deed.done', { deed: 'fahrzeugklau' }));
  await until(page, 'false', 0.3);
  expect((await police(page)).note[0]).toMatch(/^Coupé .+, rot$/);
  await shot(page, '5-resprayed-seen');

  // 5: he gets out before their eyes
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.player.exitVehicle();
    g.advance(0.3);
  });
  console.log('on foot', JSON.stringify(await police(page)));
  expect((await police(page)).note[0]).toBe('Person zu Fuß, dunkler Kapuzenpulli');
  await shot(page, '6-on-foot');
  expect(problems).toEqual([]);
});

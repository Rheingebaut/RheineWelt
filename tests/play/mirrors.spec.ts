// What the mirrors show from the driver's seat, by day and at night, and what they cost in drawing calls.
// KINDS=hatch_turbo,saloon_v8 AT=x,z,compass
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
const KINDS = (process.env.KINDS ?? 'hatch_turbo,saloon_v8').split(',');
const AT = (process.env.AT ?? '-5216,-7698,297').split(',').map(Number);
test.use({ viewport: { width: 1920, height: 1080 } });

/** PARTS=1: what the mirrors draw, by part of the scene: triangles and calls for each picture of a mirror, the largest first. */
const byPart = (page: Page): Promise<string> => page.evaluate(async () => {
  const g = (window as any).__game;
  let scene = g.player.carView.root;
  while (scene.parent) scene = scene.parent;
  const sums = new Map<string, [number, number]>();
  const undo: (() => void)[] = [];
  scene.traverse((o: any) => {
    if (!o.isMesh && !o.isPoints) return;
    const names = [];
    for (let p = o; p && p !== scene; p = p.parent) if (p.name) names.unshift(p.name.replace(/[-\d_/]+/g, '#'));
    const key = `${names.slice(0, 1).concat(names.slice(1).slice(-2)).join(' > ')} [${[o.material].flat()[0]?.name ?? ''}]`;
    const own = Object.hasOwn(o, 'onBeforeRender');
    const was = o.onBeforeRender;
    o.onBeforeRender = function (r: any, ...more: any[]) {
      if (r.getRenderTarget()?.texture?.name === 'mirrors') {
        const { index, attributes, drawRange, instanceCount } = o.geometry;
        const n = Math.min(index?.count ?? attributes.position.count, drawRange.count) / 3;
        const s = sums.get(key) ?? [0, 0];
        sums.set(key, [s[0] + n * (o.isInstancedMesh ? o.count : Number.isFinite(instanceCount) ? instanceCount : 1), s[1] + 1]);
      }
      return was.call(this, r, ...more);
    };
    undo.push(() => (own ? (o.onBeforeRender = was) : delete o.onBeforeRender));
  });
  const from = g.mirrors().drawn;
  for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r));
  const n = Math.max(1, g.mirrors().drawn - from);
  undo.forEach((u) => u());
  return [...sums].sort((a, b) => b[1][0] - a[1][0]).slice(0, 45).map(([k, [t, c]]) => `${Math.round(t / n)} ${(c / n).toFixed(1)}  ${k}`).join('\n');
});

test('the mirrors show the street behind', async ({ page }) => {
  test.setTimeout(1_500_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /shader|program|WebGL/i.test(m.text()))) && problems.push(m.text().slice(0, 600)));
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => localStorage.clear());
  await page.goto(`/?start=schloss&as=player&off=blaulicht,clock${process.env.OFF ? `,${process.env.OFF}` : ''}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.setQuality('high');
    g.weather?.setWeather?.('fair', { now: true });
  });
  const settle = (): Promise<unknown> => page.evaluate(async () => {
    const g = (window as any).__game;
    for (let i = 0, calm = 0; i < 240 && calm < 12; i++) {
      g.advance(0.05);
      await new Promise((r) => setTimeout(r, 150));
      const s = g.world.stream?.stats();
      calm = s && s.missing + s.coming ? 0 : calm + 1;
    }
  });
  const costs: Record<string, unknown> = {};
  for (const kind of KINDS) {
    await page.evaluate(({ kind, at }) => {
      const g = (window as any).__game;
      if (g.player.mode === 'foot') g.player.enterVehicle(true);
      g.player.swapCar(kind, { x: at[0], z: at[1], heading: (-at[2]! * Math.PI) / 180 });
      if (g.player.mode === 'foot') g.player.enterVehicle(true);
      g.advance(0.5);
    }, { kind, at: AT });
    await settle();
    await page.evaluate(() => (window as any).__game.player.setView('seat'));
    for (const time of ['day', 'night']) {
      await page.evaluate((t) => (window as any).__game.setPreset(t), time);
      await page.evaluate(() => (window as any).__game.advance(3));
      await page.waitForTimeout(2500);
      await page.evaluate(() => (window as any).__game.advance(0.3)); // the cabin follows the darkness only in steps
      await page.waitForTimeout(500);
      costs[`${kind} ${time}`] = await page.evaluate(async () => {
        const g = (window as any).__game;
        const seen = [];
        const from = g.mirrors()?.drawn ?? 0;
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          const m = g.mirrors();
          if (m) seen.push([m.calls, m.triangles, Math.round(m.ms * 10) / 10]);
        }
        return { pictures: 40, drawn: (g.mirrors()?.drawn ?? 0) - from, inView: g.mirrors()?.seen, each: [...new Set(seen.map(String))], all: g.state().renderer };
      });
      if (process.env.PARTS) console.log(`${kind} ${time}, by part:\n${await byPart(page)}`);
      await page.screenshot({ path: `${OUT}/${kind}-${time}.jpg`, type: 'jpeg', quality: 90 });
    }
    await page.evaluate(() => { const g = (window as any).__game; g.setPreset('day'); g.hold('lookRight', true); g.advance(2); }); // time is held: the head turns only in steps
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${kind}-right.jpg`, type: 'jpeg', quality: 90 });
    await page.evaluate(() => (window as any).__game.hold('lookRight', false));
  }
  // at the lowest quality the mirrors rest
  const atLow = await page.evaluate(async () => {
    const g = (window as any).__game;
    g.setQuality('low');
    g.advance(0.3);
    const wait = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
    await wait(10);
    const from = g.mirrors()?.drawn ?? 0;
    await wait(30);
    return (g.mirrors()?.drawn ?? 0) - from;
  });
  console.log(`mirrors: ${JSON.stringify(costs, null, 1)}\nproblems: ${problems.slice(0, 8).join(' | ') || 'none'}`);
  if (Object.values(costs).some((c) => (c as { drawn: number }).drawn > 0)) expect(atLow, 'mirror pictures at the lowest quality').toBe(0);
  expect(problems).toEqual([]);
});
